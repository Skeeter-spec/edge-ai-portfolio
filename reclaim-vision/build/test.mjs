/**
 * test.mjs — ReClaim Vision acceptance-criteria harness. Zero tokens, <1s, no browser.
 *
 * Asserts the app README's acceptance criteria directly against the pure verification core
 * (triage.js), the quality gate (preprocess.js), the rubric (rubric.js), and the baked samples
 * (demo-data.js). If this passes, the differentiator provably works independent of any model.
 *
 * Run: node build/test.mjs
 */

import assert from 'node:assert/strict';
import { RUBRIC, GRADE_BY_CLASS, TRIAGE_DECISIONS, SEVERITY_ORDER } from './rubric.js';
import { normalizeIssue, decideTriage, verifyGrade, applyOverride, summarizeBatch } from './triage.js';
import { assessQuality, QUALITY } from './preprocess.js';
import { DEMO } from './demo-data.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (err) { failed++; console.error(`  ✗ ${name}\n      ${err.message}`); }
}
function section(t) { console.log(`\n${t}`); }

/* ---------------- fixtures ---------------- */
const gr = (over = {}) => ({
  gradeClass: 'A', confidence: 0.9, detectedIssues: [], triage: 'refurbish',
  evidence: 'clean housing, intact screen', reshootNeeded: false, ...over,
});
/** Build an RGBA ImageData-like checkerboard (block=1) of two luma values → known sharpness/brightness. */
function checker(w, h, a, b) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = (x + y) % 2 === 0 ? a : b;
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}
function flat(w, h, v) { return checker(w, h, v, v); }

/* ================= SAFETY RULE — the core acceptance criterion ================= */
section('Safety rule: no blocking defect may be graded "refurbish"');

test('every grade + a blocking defect never yields refurbish', () => {
  for (const g of RUBRIC.gradeClasses) {
    for (const it of RUBRIC.issueTypes.filter((i) => i.minSeverity === 'blocking')) {
      const issues = [normalizeIssue({ type: it.type, severity: 'minor', note: '' })];
      const d = decideTriage(g.class, issues);
      assert.notEqual(d.decision, 'refurbish', `grade ${g.class} + ${it.type} → ${d.decision}`);
    }
  }
});

test('rubric floor clamps a "minor" cracked screen up to blocking', () => {
  const n = normalizeIssue({ type: 'cracked-screen', severity: 'minor', note: '' });
  assert.equal(n.severity, 'blocking');
  assert.equal(n.clampedFrom, 'minor');
});

test('showcase sample cracked-b: model said refurbish/B, rubric forces off refurbish + flags safety', () => {
  const baked = DEMO.samples.find((s) => s.id === 'cracked-b');
  assert.equal(baked.result.triage, 'refurbish'); // what the model claimed
  const v = verifyGrade(baked.result);
  assert.notEqual(v.triage, 'refurbish');          // rubric overrides
  assert.equal(v.triage, 'harvest');               // parts salvage, not scrap
  assert.equal(v.safetyEnforced, true);
});

test('hazardous blocking defect routes to recycle, not harvest', () => {
  const v = verifyGrade(gr({ gradeClass: 'C', detectedIssues: [{ type: 'swelling-battery', severity: 'blocking', note: '' }] }));
  assert.equal(v.triage, 'recycle');
  assert.equal(v.hazardous, true);
});

test('non-hazardous blocking defect on a reusable grade → harvest', () => {
  const v = verifyGrade(gr({ gradeClass: 'B', detectedIssues: [{ type: 'cracked-screen', severity: 'blocking', note: '' }] }));
  assert.equal(v.triage, 'harvest');
});

test('every grade + a hazardous defect never yields refurbish', () => {
  for (const g of RUBRIC.gradeClasses) {
    for (const it of RUBRIC.issueTypes.filter((i) => i.hazardous)) {
      const issues = [normalizeIssue({ type: it.type, severity: 'minor', note: '' })];
      const d = decideTriage(g.class, issues);
      assert.notEqual(d.decision, 'refurbish', `grade ${g.class} + ${it.type} → ${d.decision}`);
    }
  }
});

test('hazardous-but-major defect (corrosion) forces off refurbish → recycle + safety enforced', () => {
  // corrosion is minSeverity "major" (NOT blocking) yet hazardous — must not ship or be hand-harvested.
  const v = verifyGrade(gr({ gradeClass: 'B', detectedIssues: [{ type: 'corrosion', severity: 'major', note: '' }] }));
  assert.equal(v.triage, 'recycle');
  assert.equal(v.hazardous, true);
  assert.equal(v.safetyEnforced, true);
});

/* ================= GRADE → DECISION defaults ================= */
section('Grade defaults & decision validity');

test('clean grades map to their rubric default decision', () => {
  assert.equal(verifyGrade(gr({ gradeClass: 'A' })).triage, 'refurbish');
  assert.equal(verifyGrade(gr({ gradeClass: 'B', evidence: 'x' })).triage, 'refurbish');
  assert.equal(verifyGrade(gr({ gradeClass: 'C', evidence: 'x' })).triage, 'refurbish');
  assert.equal(verifyGrade(gr({ gradeClass: 'Recycle', evidence: 'x' })).triage, 'recycle');
});

test('unknown grade class defaults to recycle (safe)', () => {
  assert.equal(verifyGrade(gr({ gradeClass: 'Z', evidence: 'x' })).triage, 'recycle');
});

test('minor cosmetic issues never change a refurbish decision', () => {
  const v = verifyGrade(gr({ gradeClass: 'B', detectedIssues: [
    { type: 'scratches', severity: 'minor', note: '' },
    { type: 'worn-keys', severity: 'minor', note: '' },
  ], evidence: 'x' }));
  assert.equal(v.triage, 'refurbish');
});

test('every decision is one of the valid triage decisions', () => {
  for (const s of DEMO.samples.filter((s) => s.result)) {
    const v = verifyGrade(s.result);
    if (!v.reshootNeeded) assert.ok(TRIAGE_DECISIONS.includes(v.triage), `${s.id} → ${v.triage}`);
  }
});

/* ================= CONSISTENCY ================= */
section('Consistency (same input → same decision)');

test('verifyGrade is deterministic across repeated calls', () => {
  const input = gr({ gradeClass: 'B', detectedIssues: [{ type: 'cracked-screen', severity: 'minor', note: '' }], evidence: 'x' });
  const a = verifyGrade(input), b = verifyGrade(input);
  assert.equal(a.triage, b.triage);
  assert.equal(a.gradeClass, b.gradeClass);
  assert.deepEqual(a.issues.map((i) => i.severity), b.issues.map((i) => i.severity));
});

/* ================= EVIDENCE ================= */
section('Evidence-bearing output');

test('every graded baked sample carries non-empty evidence', () => {
  for (const s of DEMO.samples.filter((s) => s.result && !s.result.reshootNeeded)) {
    assert.ok(s.result.evidence && s.result.evidence.trim().length > 0, `${s.id} has no evidence`);
  }
});

/* ================= HUMAN OVERRIDE ================= */
section('Human override respects the safety rule');

test('a human cannot override a blocking device back up to refurbish', () => {
  const v = verifyGrade(gr({ gradeClass: 'B', detectedIssues: [{ type: 'cracked-screen', severity: 'minor', note: '' }], evidence: 'x' }));
  const o = applyOverride(v, 'refurbish');
  assert.equal(o.applied, false);
  assert.equal(o.blocked, true);
  assert.equal(o.result.triage, 'harvest'); // unchanged
});

test('a human cannot override a hazardous (non-blocking) device back up to refurbish', () => {
  const v = verifyGrade(gr({ gradeClass: 'B', detectedIssues: [{ type: 'corrosion', severity: 'major', note: '' }], evidence: 'x' }));
  const o = applyOverride(v, 'refurbish');
  assert.equal(o.applied, false);
  assert.equal(o.blocked, true);
  assert.equal(o.result.triage, 'recycle'); // unchanged
});

test('a human may downgrade a clean refurbish to recycle', () => {
  const v = verifyGrade(gr({ gradeClass: 'A' }));
  const o = applyOverride(v, 'recycle');
  assert.equal(o.applied, true);
  assert.equal(o.result.triage, 'recycle');
  assert.equal(o.result.overridden, true);
});

/* ================= QUALITY GATE ================= */
section('Quality gate (reshoot instead of a confident wrong grade)');

test('a sharp, well-lit, large photo passes', () => {
  const q = assessQuality(checker(300, 300, 90, 165));
  assert.equal(q.ok, true, JSON.stringify(q.issues));
  assert.equal(q.reshootNeeded, false);
});

test('a flat (blurry) image is rejected for blur', () => {
  const q = assessQuality(flat(300, 300, 128));
  assert.equal(q.reshootNeeded, true);
  assert.ok(q.issues.some((i) => i.type === 'blur'));
  assert.ok(q.metrics.blurScore < QUALITY.BLUR_MIN);
});

test('a dark image is rejected for darkness', () => {
  const q = assessQuality(checker(300, 300, 5, 30)); // textured (passes blur) but mean < DARK_MIN
  assert.ok(q.metrics.brightness < QUALITY.DARK_MIN);
  assert.ok(q.issues.some((i) => i.type === 'dark'));
});

test('a blown-out image is rejected for glare', () => {
  const q = assessQuality(checker(300, 300, 240, 255)); // textured, mean > BRIGHT_MAX
  assert.ok(q.metrics.brightness > QUALITY.BRIGHT_MAX);
  assert.ok(q.issues.some((i) => i.type === 'bright'));
});

test('a too-small image is rejected as tiny', () => {
  const q = assessQuality(checker(120, 90, 90, 165));
  assert.ok(q.issues.some((i) => i.type === 'tiny'));
});

test('a reshootNeeded result short-circuits verifyGrade (no confident grade)', () => {
  const v = verifyGrade(gr({ reshootNeeded: true }));
  assert.equal(v.reshootNeeded, true);
  assert.equal(v.triage, null);
  assert.equal(v.gradeClass, null);
});

/* ================= RUBRIC INTEGRITY ================= */
section('Rubric integrity (the IP is well-formed)');

test('every grade class has a valid default triage decision', () => {
  for (const g of RUBRIC.gradeClasses) assert.ok(TRIAGE_DECISIONS.includes(g.triage), `${g.class}: ${g.triage}`);
});

test('every issue type has a valid minSeverity', () => {
  for (const i of RUBRIC.issueTypes) assert.ok(SEVERITY_ORDER.includes(i.minSeverity), `${i.type}: ${i.minSeverity}`);
});

test('rubric is versioned and cites its basis standards', () => {
  assert.match(RUBRIC.version, /^\d+\.\d+\.\d+$/);
  assert.ok(RUBRIC.standard.basis.length >= 2);
});

/* ================= BATCH SUMMARY (case-study dashboard) ================= */
section('Batch summary');

test('summarizeBatch counts decisions and safety catches across the sample lot', () => {
  const verified = DEMO.samples.map((s) => s.result ? verifyGrade(s.result) : verifyGrade(gr({ reshootNeeded: true })));
  const sum = summarizeBatch(verified);
  assert.equal(sum.total, DEMO.samples.length);
  assert.ok(sum.counts.refurbish >= 2);   // clean-a, light-b, heavy-c
  assert.ok(sum.counts.harvest >= 1);     // cracked-b
  assert.ok(sum.counts.recycle >= 1);     // swollen
  assert.ok(sum.safetyCatches >= 1);      // cracked-b
  assert.equal(sum.rubricVersion, RUBRIC.version);
});

/* ---------------- report ---------------- */
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
