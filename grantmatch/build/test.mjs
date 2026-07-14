/**
 * test.mjs — asserts GrantMatch's acceptance criteria against the pure engine (no browser, no LLM).
 * Run: node test.mjs
 */
import { runComplianceCheck, isGrounded } from './compliance.js';
import { DEMO } from './demo-data.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; } else { fail++; console.error('  ✗ FAIL:', msg); } };

// --- AC: extraction grounding — every requirement.sourceSpan is verbatim in the RFP ---
for (const r of DEMO.requirements) {
  ok(isGrounded(r.sourceSpan, DEMO.rfpText).grounded, `sourceSpan not found in RFP for ${r.id}: "${r.sourceSpan.slice(0, 40)}…"`);
}

// --- Baseline run against the honest demo draft ---
const base = runComplianceCheck({
  requirements: DEMO.requirements,
  results: DEMO.complianceResults,
  rfpText: DEMO.rfpText,
  draftText: DEMO.draft,
});

// AC: no fabricated coverage — every "met"/"partial" evidence is a real draft substring.
for (const row of base.rows) {
  if (row.status === 'met' || row.status === 'partial') {
    ok(row.groundingVerified, `ungrounded evidence slipped through as ${row.status}: ${row.id}`);
    ok(isGrounded(row.evidence, DEMO.draft).grounded, `evidence not verbatim in draft: ${row.id}`);
  }
}

// AC: miss detection — the 4 deliberately-omitted requirements are marked missing (no false "met").
const expectedMissing = ['r-ch496', 'r-reports', 'r-audit', 'r-bylaws'];
for (const id of expectedMissing) {
  const row = base.rows.find((r) => r.id === id);
  ok(row && row.status === 'missing', `expected ${id} to be missing, got ${row && row.status}`);
}
ok(base.summary.met === 10, `expected 10 met, got ${base.summary.met}`);
ok(base.summary.missing === 4, `expected 4 missing, got ${base.summary.missing}`);
ok(base.summary.coveragePct === 71, `expected 71% coverage, got ${base.summary.coveragePct}%`);
ok(base.summary.submittable === false, 'should not be submittable with open gaps');
ok(base.summary.fabricationsCaught === 0, `honest demo should catch 0 fabrications, got ${base.summary.fabricationsCaught}`);

// --- AC: fabrication guard — if the LLM claims "met" with evidence NOT in the draft, it is downgraded ---
const tampered = runComplianceCheck({
  requirements: DEMO.requirements,
  // Inject a hallucinated "met" claim whose evidence does not exist in the draft.
  results: DEMO.complianceResults.map((r) => r.requirementId === 'r-audit'
    ? { requirementId: 'r-audit', status: 'met', evidence: 'A full independent audit is attached and reconciled.', gapNote: '' }
    : r),
  rfpText: DEMO.rfpText,
  draftText: DEMO.draft,
});
const auditRow = tampered.rows.find((r) => r.id === 'r-audit');
ok(auditRow.status === 'unverified', `hallucinated "met" should downgrade to unverified, got ${auditRow.status}`);
ok(auditRow.groundingVerified === false, 'hallucinated claim should be flagged not-grounded');
ok(tampered.summary.fabricationsCaught === 1, `should catch 1 fabrication, got ${tampered.summary.fabricationsCaught}`);
ok(tampered.summary.met === 10, 'fabricated claim must NOT inflate the met count');

// --- AC: determinism — same inputs, same output twice ---
const a = runComplianceCheck({ requirements: DEMO.requirements, results: DEMO.complianceResults, rfpText: DEMO.rfpText, draftText: DEMO.draft });
const b = runComplianceCheck({ requirements: DEMO.requirements, results: DEMO.complianceResults, rfpText: DEMO.rfpText, draftText: DEMO.draft });
ok(JSON.stringify(a.summary) === JSON.stringify(b.summary), 'non-deterministic summary across runs');

console.log(`\n${fail === 0 ? '✅ ALL PASSED' : '❌ FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
