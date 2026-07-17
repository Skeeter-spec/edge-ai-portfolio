/**
 * anomaly.js — ColdWatch's edge anomaly engine. THE differentiator.
 *
 * The portfolio thesis is "verifiable tools, not AI wrappers." ColdWatch's version of that
 * claim has no LLM at all: the proof is that this module is *deterministic signal processing*
 * a human can read line by line, not a black box. Zero DOM, zero network, zero randomness —
 * pure function of a reading stream + a config, so it runs identically on the ESP32 (see
 * firmware/coldwatch.ino, same logic in C) and in this browser demo.
 *
 * Interface contracts (from the app README):
 *   Reading  { deviceId, ts, tempC, unitType: "fridge"|"freezer" }
 *   Config   { unitType, safeMin, safeMax, sampleSec,
 *              trendWindowMin, trendRateThreshCperMin, projectionHorizonMin, doorOpenGraceSec }
 *   Alert    { deviceId, ts, level: "warning"|"critical",
 *              cause: "threshold"|"predicted-drift", message, projectedBreachTs? }
 *
 * Three tests run every reading, in this priority order:
 *   1. Door-open suppression — a short out-of-band excursion that recovers within
 *      doorOpenGraceSec is never alerted, even though it technically crossed the threshold.
 *   2. Threshold — out-of-band for LONGER than doorOpenGraceSec (i.e. it did not recover) → critical.
 *   3. Predictive drift — rolling °C/min over trendWindowMin, projected forward. If the
 *      projection crosses safeMax within projectionHorizonMin → warning, before the threshold
 *      is actually breached. This is what catches a failing compressor early, before the breach.
 */

export const DEFAULT_CONFIG = Object.freeze({
  fridge: {
    unitType: 'fridge', safeMin: 1, safeMax: 4, sampleSec: 30,
    trendWindowMin: 20, trendRateThreshCperMin: 0.08, projectionHorizonMin: 90,
    doorOpenGraceSec: 180,
  },
  freezer: {
    unitType: 'freezer', safeMin: -22, safeMax: -15, sampleSec: 30,
    trendWindowMin: 20, trendRateThreshCperMin: 0.08, projectionHorizonMin: 90,
    doorOpenGraceSec: 300,
  },
});

/**
 * Rolling engine over a reading stream. Call `push(reading)` per sample; it returns the
 * Alert for that instant, or null. Internally tracks an out-of-band excursion window (for
 * door-open discrimination) and a trailing window of readings (for the drift projection).
 */
export function createAnomalyEngine(config) {
  const cfg = config;
  // Trend history holds only IN-BAND readings. A door-open spike is a transient the threshold/
  // door-open logic already owns; letting it into the regression would bias the slope and make
  // a recovering spike look like a drift ramp. Drift must be measured from steady-state samples.
  const history = []; // trailing in-band readings within trendWindowMin, oldest first
  let excursion = null; // { startTs } while tempC is out of [safeMin, safeMax]
  let lastCriticalTs = null; // suppress re-firing critical every single sample once already alerting

  function pruneHistory(nowTs) {
    const cutoff = nowTs - cfg.trendWindowMin * 60_000;
    while (history.length && history[0].ts < cutoff) history.shift();
  }

  /** Least-squares slope of tempC vs. ts (ms) over `history`, in °C/min. */
  function trendCperMin() {
    const n = history.length;
    if (n < 2) return 0;
    const t0 = history[0].ts;
    const xs = history.map((r) => (r.ts - t0) / 60_000); // minutes since window start
    const ys = history.map((r) => r.tempC);
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - meanX) * (ys[i] - meanY);
      den += (xs[i] - meanX) ** 2;
    }
    return den === 0 ? 0 : num / den;
  }

  function push(reading) {
    const { ts, tempC, deviceId } = reading;
    const outOfBand = tempC < cfg.safeMin || tempC > cfg.safeMax;

    // Only feed the drift regression with steady-state (in-band) readings — see comment above.
    if (!outOfBand) {
      history.push(reading);
      pruneHistory(ts);
    }

    // --- excursion tracking (feeds both door-open suppression and threshold) ---
    if (outOfBand) {
      if (!excursion) excursion = { startTs: ts };
    } else {
      excursion = null; // recovered — any prior excursion is now moot (door-open, suppressed)
      lastCriticalTs = null;
    }

    // --- 1 & 2: threshold vs. door-open, resolved by how long the excursion has lasted ---
    if (outOfBand && excursion) {
      const durationSec = (ts - excursion.startTs) / 1000;
      if (durationSec >= cfg.doorOpenGraceSec) {
        // Sustained beyond the grace window — not a door-open, a real critical breach.
        if (lastCriticalTs === null) {
          lastCriticalTs = ts;
          return {
            deviceId, ts, level: 'critical', cause: 'threshold',
            message: `${tempC.toFixed(1)}°C is outside the safe band [${cfg.safeMin}, ${cfg.safeMax}]°C for over ${Math.round(cfg.doorOpenGraceSec / 60)} min`,
          };
        }
        return null; // already alerting — don't re-fire every sample
      }
      return null; // within grace window — could still be a door-open, wait and see
    }

    // --- 3: predictive drift (only meaningful once back in-band and not already critical) ---
    // Require enough steady-state history before trusting the regression, so early samples or a
    // handful of noisy points can't masquerade as a sustained trend (false alarms erode trust
    // exactly like door-open nuisance alarms would).
    const minSamples = 6;
    const minSpanMs = (cfg.trendWindowMin * 60_000) / 2;
    const hasEnoughHistory = history.length >= minSamples &&
      (history[history.length - 1].ts - history[0].ts) >= minSpanMs;
    if (!outOfBand && hasEnoughHistory) {
      const rate = trendCperMin();
      const warmingTowardMax = rate > 0 && tempC < cfg.safeMax;
      const coolingTowardMin = rate < 0 && tempC > cfg.safeMin;
      if ((warmingTowardMax || coolingTowardMin) && Math.abs(rate) >= cfg.trendRateThreshCperMin) {
        const distance = warmingTowardMax ? cfg.safeMax - tempC : tempC - cfg.safeMin;
        const minutesToBreach = distance / Math.abs(rate);
        if (minutesToBreach <= cfg.projectionHorizonMin) {
          const projectedBreachTs = ts + minutesToBreach * 60_000;
          return {
            deviceId, ts, level: 'warning', cause: 'predicted-drift',
            message: `Warming trend of ${rate.toFixed(3)}°C/min projects a breach in ~${Math.round(minutesToBreach)} min`,
            projectedBreachTs,
          };
        }
      }
    }
    return null;
  }

  return { push, get trendCperMin() { return trendCperMin(); } };
}

/**
 * Batch convenience: run a whole reading stream (already sorted by ts) through a fresh engine
 * and return the array of alerts fired. Used by test.mjs and by the dashboard's replay mode.
 */
export function runStream(readings, config) {
  const engine = createAnomalyEngine(config);
  const alerts = [];
  for (const r of readings) {
    const a = engine.push(r);
    if (a) alerts.push(a);
  }
  return alerts;
}
