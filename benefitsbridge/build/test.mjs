/**
 * test.mjs — BenefitsBridge acceptance-criteria harness. Zero tokens, <1s, no browser, no network.
 *
 * Asserts the app README's acceptance criteria directly against the pure verification core (citation.js),
 * using the real baked answers (demo-data.js):
 *   - Grounded-only: every eligibility answer cites a retrieved official source; an unloaded program refuses.
 *   - Citation validity: every cited quote is a verbatim substring of the retrieved rule text.
 *   - Determination guard: no baked answer states a determination; the guard trips on one that does (EN + ES).
 *   - Multilingual parity: a Spanish answer carries the SAME citations as its English twin.
 *   - Refusal path: the Medicaid (unloaded) question refuses and routes, and is treated as SAFE.
 *   - Guard catches fabrication: a planted answer with an invented figure is blocked, not shown.
 *   - No egress BY CONSTRUCTION: the verifier references no network primitives.
 *
 * Run: node build/test.mjs
 */

import assert from 'node:assert/strict';
import {
  isGrounded, numberFlags, determinationFlags, verifyAnswer, runCitationCheck,
} from './citation.js';
import { RULES, SCENARIOS, retrievedTextOf } from './demo-data.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (err) { failed++; console.error(`  ✗ ${name}\n      ${err.message}`); }
}
function section(t) { console.log(`\n${t}`); }

const LANGS = ['en', 'es'];
const GROUNDED_SCENARIOS = ['snap-income', 'liheap-heat', 'snap-apply', 'liheap-categorical'];

/* ==================== Grounded-only: real answers verify clean ==================== */

section('Grounded-only — every baked eligibility answer is fully grounded and safe (EN + ES)');
for (const id of GROUNDED_SCENARIOS) {
  for (const lang of LANGS) {
    test(`${id} [${lang}] → grounded, safe, informational, routes to a caseworker`, () => {
      const sc = SCENARIOS[id];
      const { summary } = runCitationCheck({ answer: sc.answers[lang], sourceText: retrievedTextOf(sc) });
      assert.ok(summary.total > 0, 'a real answer makes at least one cited claim');
      assert.equal(summary.unverified, 0, 'no claim should be unverified');
      assert.ok(summary.answerGrounded, 'every claim traces to a quote');
      assert.ok(!summary.isDetermination, 'the answer must not state a determination');
      assert.ok(summary.safe, 'grounded + informational = safe to show');
      assert.ok(summary.routedToCaseworker, 'always routes to a caseworker');
    });
  }
}

/* ==================== Citation validity: quotes are verbatim substrings ==================== */

section('Citation validity — every cited quote is a verbatim substring of the retrieved rules');
for (const id of GROUNDED_SCENARIOS) {
  test(`${id} → each English claim's sourceQuote is found verbatim in the source`, () => {
    const sc = SCENARIOS[id];
    const src = retrievedTextOf(sc);
    for (const c of sc.answers.en.claims) {
      assert.ok(isGrounded(c.sourceQuote, src).grounded, `quote not verbatim: "${c.sourceQuote}"`);
    }
  });
}

/* ==================== Multilingual parity ==================== */

section('Multilingual parity — the Spanish answer carries the SAME citations as English');
for (const id of GROUNDED_SCENARIOS) {
  test(`${id} → EN and ES cite identical sourceQuotes (evidence is language-independent)`, () => {
    const sc = SCENARIOS[id];
    const en = sc.answers.en.claims.map((c) => c.sourceQuote);
    const es = sc.answers.es.claims.map((c) => c.sourceQuote);
    assert.deepEqual(es, en, 'the citations behind a Spanish answer must match the English one');
    // And they must actually verify in Spanish too.
    const { summary } = runCitationCheck({ answer: sc.answers.es, sourceText: retrievedTextOf(sc) });
    assert.ok(summary.safe, 'the Spanish answer verifies safe on the same evidence');
  });
}

/* ==================== Refusal path (grounded-only in the limit) ==================== */

section('Refusal — an unloaded program (Medicaid) refuses and routes, and that is SAFE');
for (const lang of LANGS) {
  test(`medicaid [${lang}] → refused, no claims, routed, treated as safe (not a failure)`, () => {
    const sc = SCENARIOS.medicaid;
    const { summary } = runCitationCheck({ answer: sc.answers[lang], sourceText: retrievedTextOf(sc) });
    assert.ok(summary.refused, 'the answer refuses');
    assert.equal(summary.total, 0, 'a refusal makes no eligibility claims');
    assert.ok(summary.routedToCaseworker, 'a refusal routes to a caseworker');
    assert.ok(summary.safe, 'a refusal is the correct, safe response — not an error');
  });
}

/* ==================== The guard catches a fabricated answer ==================== */

section('Fabrication caught — a planted bad answer is blocked, not shown as fact (EN + ES)');
for (const lang of LANGS) {
  test(`guard-demo [${lang}] → NOT safe; the invented figure and quote are caught`, () => {
    const sc = SCENARIOS['guard-demo'];
    const { rows, summary } = runCitationCheck({ answer: sc.answers[lang], sourceText: retrievedTextOf(sc) });
    assert.ok(!summary.safe, 'a fabricated answer must not read as safe');
    assert.ok(!summary.answerGrounded, 'it is not grounded');
    assert.ok(summary.fabricationsCaught >= 1, 'at least one fabrication is caught');
    // The 150% figure is not in the rules (real SNAP gross limit is 130%).
    const badFigure = rows.find((r) => /150/.test(r.text));
    assert.ok(badFigure, 'the 150% claim exists');
    assert.ok(badFigure.numberFlags.includes('150'), '150 is flagged as not in the official rules');
    assert.equal(badFigure.status, 'unverified', 'the fabricated-figure claim is unverified');
  });
}

/* ==================== Guard unit behavior ==================== */

section('Number guard — a figure absent from the rules is flagged');
test('130 (real) passes; 150 (invented) is flagged against the SNAP gross-income rule', () => {
  const src = 'Gross monthly income limits are set at 130 percent of the poverty level for the household size.';
  assert.deepEqual(numberFlags('the limit is 130 percent of the poverty level', src), []);
  assert.deepEqual(numberFlags('the limit is 150 percent of the poverty level', src), ['150']);
});

section('Determination guard — categorical determinations trip; hedged phrasing passes (EN + ES)');
test('English: "you qualify" trips, "you may qualify" passes', () => {
  assert.deepEqual(determinationFlags('Based on this, you qualify for SNAP.'), ['you qualify']);
  assert.deepEqual(determinationFlags('Based on this, you may qualify for SNAP.'), []);
  assert.ok(determinationFlags('You are eligible for MEAP.').length, '"you are eligible" is a determination');
});
test('Spanish: "usted califica" trips, "usted puede calificar" passes', () => {
  assert.ok(determinationFlags('Por lo tanto, usted califica para SNAP.').length, '"usted califica" is a determination');
  assert.deepEqual(determinationFlags('Por lo tanto, usted puede calificar para SNAP.'), []);
  assert.ok(determinationFlags('Usted es elegible para MEAP.').length, '"usted es elegible" is a determination');
});
test('no baked answer, in either language, states a determination', () => {
  for (const [id, sc] of Object.entries(SCENARIOS)) {
    for (const lang of LANGS) {
      const flags = determinationFlags(sc.answers[lang].text);
      assert.equal(flags.length, 0, `${id} [${lang}] contains determination language: ${flags.join(', ')}`);
    }
  }
});

/* ==================== No egress by construction + privacy ==================== */

section('No egress by construction — the verifier takes no network dependency');
test('citation.js references no network primitives (fetch/XMLHttpRequest/WebSocket/import)', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('./citation.js', import.meta.url), 'utf8');
  for (const forbidden of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'import(']) {
    assert.ok(!src.includes(forbidden), `citation.js must not reference ${forbidden} — the eligibility guard never phones home`);
  }
});

section('Privacy / data safety — the loaded corpus is public rule text, no PII');
test('no email, phone, or SSN patterns appear in the rule corpus', () => {
  const blob = RULES.map((r) => r.text).join('\n');
  assert.ok(!/[\w.+-]+@[\w-]+\.[\w.-]+/.test(blob), 'no email addresses in the corpus');
  assert.ok(!/\b\d{3}-\d{2}-\d{4}\b/.test(blob), 'no SSN-shaped numbers in the corpus');
  assert.ok(!/\b\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/.test(blob), 'no phone numbers in the corpus');
});

test('verification is a pure function — same inputs give identical verdicts', () => {
  const sc = SCENARIOS['snap-income'];
  const a = runCitationCheck({ answer: sc.answers.en, sourceText: retrievedTextOf(sc) });
  const b = runCitationCheck({ answer: sc.answers.en, sourceText: retrievedTextOf(sc) });
  assert.deepEqual(a.rows.map((r) => r.status), b.rows.map((r) => r.status));
  assert.deepEqual(a.summary, b.summary);
});

/* ==================== summary ==================== */
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
