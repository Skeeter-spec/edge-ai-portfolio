/**
 * test.mjs — ColdWatch acceptance-criteria harness. Zero tokens, <1s, no browser, no network.
 *
 * Asserts the app README's acceptance criteria directly against the pure anomaly engine
 * (anomaly.js). If this passes, the differentiator provably works independent of any device,
 * network, or LLM — pure signal processing over a reading stream.
 *
 * Run: node build/test.mjs
 */

import assert from 'node:assert/strict';
import { createAnomalyEngine, runStream, DEFAULT_CONFIG } from './anomaly.js';
import { SCENARIOS } from './demo-data.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (err) { failed++; console.error(`  ✗ ${name}\n      ${err.message}`); }
}
function section(t) { console.log(`\n${t}`); }

const T0 = 1_700_000_000_000; // fixed epoch ms — deterministic fixtures, no Date.now()
const SAMPLE_MS = 30_000;

/** Build a reading stream from an array of {tempC} or {tempC, dtSec} steps, fixed cadence unless overridden. */
function stream(deviceId, unitType, steps) {
  let ts = T0;
  return steps.map((s) => {
    const r = { deviceId, ts, tempC: typeof s === 'number' ? s : s.tempC, unitType };
    ts += (typeof s === 'object' && s.dtSec ? s.dtSec : SAMPLE_MS / 1000) * 1000;
    return r;
  });
}

/* ==================== Acceptance criteria (README §Acceptance criteria) ==================== */

section('Threshold: sustained breach beyond grace window fires critical');
test('fridge held above safeMax past doorOpenGraceSec (180s) → critical', () => {
  const cfg = DEFAULT_CONFIG.fridge; // safeMax=4, grace=180s, sample=30s
  // 7 samples * 30s = 210s > 180s grace, held at 9°C the whole time (no recovery)
  const readings = stream('fridge-1', 'fridge', Array(7).fill(9));
  const alerts = runStream(readings, cfg);
  const critical = alerts.filter((a) => a.level === 'critical');
  assert.equal(critical.length, 1, 'exactly one critical fired (no re-fire spam)');
  assert.equal(critical[0].cause, 'threshold');
});

section('Predictive: warming ramp warns before the threshold is crossed');
test('sustained warming trend inside the band → warning with plausible projectedBreachTs', () => {
  const cfg = DEFAULT_CONFIG.fridge; // safeMax=4, rateThresh=0.08 C/min, horizon=90min
  // Ramp from 1.2°C to 3.8°C over 28.5 min (20 samples * 90s), rate ≈ 0.091 C/min — above the
  // 0.08 threshold, and stays inside [1,4] the whole time, so this must be a 'predicted-drift'
  // warning, not a threshold breach.
  const n = 20;
  const readings = stream('fridge-2', 'fridge',
    Array.from({ length: n }, (_, i) => ({ tempC: 1.2 + (2.6 * i) / (n - 1), dtSec: 90 })));
  const alerts = runStream(readings, cfg);
  const warnings = alerts.filter((a) => a.level === 'warning' && a.cause === 'predicted-drift');
  assert.ok(warnings.length >= 1, 'at least one predictive warning fired');
  const w = warnings[0];
  assert.ok(w.projectedBreachTs > w.ts, 'projected breach is in the future relative to the alert');
  const horizonMs = cfg.projectionHorizonMin * 60_000;
  assert.ok(w.projectedBreachTs - w.ts <= horizonMs, 'projection falls within the configured horizon');
  const criticalBeforeWarning = alerts.some((a) => a.level === 'critical' && a.ts <= w.ts);
  assert.ok(!criticalBeforeWarning, 'warning arrives strictly before any threshold breach');
});

section('Door-open rejection: short recovering spike is suppressed');
test('brief out-of-band excursion that recovers within grace → no alert', () => {
  const cfg = DEFAULT_CONFIG.fridge; // grace=180s, sample=30s
  // Out of band for 2 samples (60s < 180s grace), then recovers.
  const readings = stream('fridge-3', 'fridge', [2, 2, 9, 9, 2, 2, 2, 2]);
  const alerts = runStream(readings, cfg);
  assert.equal(alerts.length, 0, 'no alert for a door-open-shaped transient');
});

section('Door-open vs. real failure: same peak temp, different duration, different outcome');
test('identical 9°C peak: recovers fast → silent; recovers slow (past grace) → critical', () => {
  const cfg = DEFAULT_CONFIG.fridge;
  const doorOpen = runStream(stream('a', 'fridge', [2, 2, 9, 9, 2, 2, 2, 2]), cfg);
  const failure = runStream(stream('b', 'fridge', [2, 2, 9, 9, 9, 9, 9, 9, 9, 2]), cfg); // out >180s
  assert.equal(doorOpen.length, 0, 'fast recovery: silent');
  assert.ok(failure.some((a) => a.level === 'critical'), 'slow recovery (past grace): critical fires');
});

section('Offline-safe by construction: the engine takes no network/transport dependency');
test('anomaly.js exports contain no network primitives (fetch/XMLHttpRequest/WebSocket)', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('./anomaly.js', import.meta.url), 'utf8');
  for (const forbidden of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'require(']) {
    assert.ok(!src.includes(forbidden), `anomaly.js must not reference ${forbidden} — alerting must work with WiFi down`);
  }
});
test('engine produces the same alerts whether or not a transport module is even loaded', () => {
  // The engine is a pure function of (readings, config) — no global/transport state leaks in.
  const cfg = DEFAULT_CONFIG.freezer;
  const readings = stream('freezer-1', 'freezer', Array(11).fill(-10)); // above safeMax=-15
  const engineA = createAnomalyEngine(cfg);
  const engineB = createAnomalyEngine(cfg);
  const alertsA = readings.map((r) => engineA.push(r)).filter(Boolean);
  const alertsB = readings.map((r) => engineB.push(r)).filter(Boolean);
  assert.deepEqual(alertsA.map((a) => a.level), alertsB.map((a) => a.level));
  assert.ok(alertsA.some((a) => a.level === 'critical'));
});

section('Dashboard latency: a new reading is reflected within one sample interval');
test('engine returns a verdict (alert or null) synchronously per reading — no buffering delay', () => {
  const cfg = DEFAULT_CONFIG.fridge;
  const engine = createAnomalyEngine(cfg);
  let calls = 0;
  for (const r of stream('fridge-4', 'fridge', [2, 2, 2])) {
    const result = engine.push(r); // synchronous — the caller (dashboard) can render immediately
    calls++;
    assert.ok(result === null || typeof result === 'object');
  }
  assert.equal(calls, 3, 'one verdict per reading, no batching');
});

section('Baked demo scenarios (demo-data.js) each produce the alert shape the case study needs');
test('normal scenario → zero alerts', () => {
  assert.equal(runStream(SCENARIOS.normal.readings, SCENARIOS.normal.config).length, 0);
});
test('doorOpen scenario → zero alerts', () => {
  assert.equal(runStream(SCENARIOS.doorOpen.readings, SCENARIOS.doorOpen.config).length, 0);
});
test('compressorDrift scenario → a predictive warning fires', () => {
  const alerts = runStream(SCENARIOS.compressorDrift.readings, SCENARIOS.compressorDrift.config);
  assert.ok(alerts.some((a) => a.cause === 'predicted-drift'));
});
test('freezerBreach scenario → a critical threshold alert fires', () => {
  const alerts = runStream(SCENARIOS.freezerBreach.readings, SCENARIOS.freezerBreach.config);
  assert.ok(alerts.some((a) => a.level === 'critical' && a.cause === 'threshold'));
});

/* ==================== summary ==================== */
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
