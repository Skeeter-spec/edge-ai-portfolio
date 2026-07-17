/**
 * demo-data.js — ColdWatch's recorded + simulated reading streams.
 *
 * The physical rig can't be shipped in a click-to-try demo, so this file stands in for
 * "recorded readings" (see README §Dependency table: "Recorded + simulated reading stream").
 * Every stream is generated with a deterministic seeded PRNG (never Math.random) so the demo
 * is reproducible run to run and the case-study screenshots never drift.
 *
 * Four scenarios, each { label, description, config, readings }, chosen to walk a viewer
 * through exactly the three things a $5 thermometer can't do (README §Why this isn't a toy):
 *   normal          — healthy fridge, gentle noise, nothing happens (the boring-but-necessary control)
 *   doorOpen        — a real door-open spike that recovers → correctly SILENT (the trust-builder)
 *   compressorDrift — a failing compressor's slow warm creep → predictive WARNING, ahead of the alarm
 *   freezerBreach   — sustained freezer failure past the grace window → CRITICAL, offline-safe
 */

import { DEFAULT_CONFIG } from './anomaly.js';

/** Deterministic PRNG (mulberry32) — same seed always produces the same stream. */
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const T0 = 1_700_000_000_000; // fixed epoch ms so every load renders identically

/**
 * Build a reading stream from a temp-generating function.
 * @param {string} deviceId
 * @param {'fridge'|'freezer'} unitType
 * @param {number} sampleSec  cadence
 * @param {number} n          number of samples
 * @param {(i:number, rand:()=>number)=>number} tempFn
 */
function buildStream(deviceId, unitType, sampleSec, n, tempFn, seed = 1) {
  const rand = mulberry32(seed);
  const readings = [];
  let ts = T0;
  for (let i = 0; i < n; i++) {
    readings.push({ deviceId, ts, tempC: Math.round(tempFn(i, rand) * 100) / 100, unitType });
    ts += sampleSec * 1000;
  }
  return readings;
}

const jitter = (rand, amp) => (rand() - 0.5) * 2 * amp;

export const SCENARIOS = {
  normal: {
    label: 'Normal operation',
    description: 'Healthy fridge holding steady in the safe band with realistic sensor noise. Nothing fires — the control case.',
    config: DEFAULT_CONFIG.fridge,
    readings: buildStream('fridge-a1', 'fridge', 30, 240, (i, rand) => 2.5 + jitter(rand, 0.6), 11),
  },

  doorOpen: {
    label: 'Door-open transient',
    description: 'Someone opens the fridge for ~90s to restock. Temp spikes well past safeMax, then recovers fast. Correctly stays SILENT — a thermometer would nuisance-alarm here.',
    config: DEFAULT_CONFIG.fridge,
    readings: buildStream('fridge-b2', 'fridge', 30, 240, (i, rand) => {
      const base = 2.5 + jitter(rand, 0.5);
      if (i >= 60 && i < 63) return 7.5 + jitter(rand, 0.8); // ~90s spike (3 samples * 30s)
      return base;
    }, 22),
  },

  compressorDrift: {
    label: 'Failing compressor — caught early',
    description: 'A compressor starts losing efficiency: a slow, sustained warming creep. The predictive-drift test fires a WARNING while still inside the safe band, ahead of the threshold alarm, and names the projected lead time in minutes.',
    config: DEFAULT_CONFIG.fridge,
    readings: buildStream('fridge-c3', 'fridge', 60, 200, (i, rand) => {
      const rampStart = 40;
      const base = 1.2 + jitter(rand, 0.3);
      if (i < rampStart) return base;
      const rampMin = ((i - rampStart) * 60) / 60; // minutes since ramp start
      return 1.2 + rampMin * 0.11 + jitter(rand, 0.25); // ~0.11 C/min creep
    }, 33),
  },

  freezerBreach: {
    label: 'Freezer failure — offline-safe critical',
    description: 'Sustained freezer failure holding above safeMax well past the door-open grace window. Fires CRITICAL — and on the real device this drives the local buzzer/LED with no WiFi required.',
    config: DEFAULT_CONFIG.freezer,
    readings: buildStream('freezer-d4', 'freezer', 30, 220, (i, rand) => {
      const failStart = 80;
      const base = -18.5 + jitter(rand, 0.5);
      if (i < failStart) return base;
      const warmMin = ((i - failStart) * 30) / 60;
      // Warms toward and past safeMax(-15), then holds — a real sustained failure, not a spike.
      return Math.min(-6, -18.5 + warmMin * 0.9) + jitter(rand, 0.3);
    }, 44),
  },
};

export const SCENARIO_ORDER = ['normal', 'doorOpen', 'compressorDrift', 'freezerBreach'];
