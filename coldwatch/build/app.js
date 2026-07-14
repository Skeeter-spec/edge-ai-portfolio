/**
 * app.js — ColdWatch dashboard orchestration.
 *
 * Wires the pure anomaly engine (anomaly.js) to a baked reading stream (demo-data.js) and
 * replays it through the timeseries chart at a configurable speed, exactly as the ESP32 would
 * feed the dashboard sample-by-sample over WiFi. The engine call itself is identical to what
 * runs on-device (see firmware/coldwatch.ino) — this file only adds playback + rendering.
 *
 * The offline toggle is a literal demo of the design's central claim: local alert fires whether
 * or not "WiFi" (the simulated transport) is up. See README §Acceptance criteria: Offline-safe.
 */

import { createAnomalyEngine } from './anomaly.js';
import { SCENARIOS, SCENARIO_ORDER } from './demo-data.js';
import { createTimeseriesChart } from './timeseries-dashboard.js';

const chartEl = document.getElementById('chart');
const chart = createTimeseriesChart(chartEl, { unit: '°C' });

const scenarioListEl = document.getElementById('scenario-list');
const playBtn = document.getElementById('play-btn');
const speedSelect = document.getElementById('speed-select');
const offlineToggle = document.getElementById('offline-toggle');
const alertBanner = document.getElementById('alert-banner');
const alertLog = document.getElementById('alert-log');
const buzzerEl = document.getElementById('buzzer');
const ledEl = document.getElementById('led');
const wifiEl = document.getElementById('wifi-status');
const descEl = document.getElementById('scenario-desc');
const statTemp = document.getElementById('stat-temp');
const statTrend = document.getElementById('stat-trend');
const statLatency = document.getElementById('stat-latency');

let state = {
  scenarioKey: 'normal',
  engine: null,
  index: 0,
  alerts: [],
  playing: false,
  timer: null,
  offline: false,
};

function currentScenario() {
  return SCENARIOS[state.scenarioKey];
}

function resetScenario(key) {
  state.scenarioKey = key;
  state.engine = createAnomalyEngine(currentScenario().config);
  state.index = 0;
  state.alerts = [];
  state.playing = false;
  clearInterval(state.timer);
  playBtn.textContent = '▶ Play';
  buzzerEl.classList.remove('active');
  ledEl.classList.remove('active');
  alertBanner.hidden = true;
  alertLog.innerHTML = '';
  descEl.textContent = currentScenario().description;
  renderFrame();
}

function stepOnce() {
  const scenario = currentScenario();
  if (state.index >= scenario.readings.length) {
    state.playing = false;
    clearInterval(state.timer);
    playBtn.textContent = '▶ Play';
    return;
  }
  const reading = scenario.readings[state.index];
  const alert = state.engine.push(reading);
  if (alert) {
    state.alerts.push(alert);
    fireAlert(alert);
  }
  state.index++;
  renderFrame();
}

function fireAlert(alert) {
  // Local alert (buzzer/LED) fires regardless of the "WiFi" toggle — this is the offline-safe
  // acceptance criterion, demonstrated live rather than just asserted.
  buzzerEl.classList.add('active');
  ledEl.classList.add('active');
  setTimeout(() => { buzzerEl.classList.remove('active'); }, 600);

  alertBanner.hidden = false;
  alertBanner.className = `alert-banner alert-banner--${alert.level}`;
  alertBanner.textContent = `${alert.level === 'critical' ? '⛔ CRITICAL' : '⚠ WARNING'} — ${alert.message}`;

  const row = document.createElement('li');
  row.className = `alert-row alert-row--${alert.level}`;
  const time = new Date(alert.ts).toLocaleTimeString();
  const transport = state.offline ? '(buffered — WiFi down, local alarm still fired)' : '(published to collector)';
  row.textContent = `${time} · ${alert.level.toUpperCase()} · ${alert.cause} · ${alert.message} ${transport}`;
  alertLog.prepend(row);
}

function renderFrame() {
  const scenario = currentScenario();
  const n = scenario.readings.length;
  const idx = Math.max(0, state.index - 1);
  const visible = scenario.readings.slice(0, Math.max(1, state.index));
  const latest = visible[visible.length - 1];

  chart.render({
    readings: scenario.readings,
    safeMin: scenario.config.safeMin,
    safeMax: scenario.config.safeMax,
    alerts: state.alerts,
    nowIndex: idx,
  });

  statTemp.textContent = latest ? `${latest.tempC.toFixed(1)}°C` : '—';
  statTrend.textContent = `${(state.engine.trendCperMin || 0).toFixed(3)}°C/min`;
  statLatency.textContent = `${scenario.config.sampleSec}s sample interval`;
  wifiEl.textContent = state.offline ? 'WiFi: down (buffering)' : 'WiFi: up';
  wifiEl.className = `wifi-status ${state.offline ? 'wifi-status--down' : 'wifi-status--up'}`;

  const progress = document.getElementById('progress-fill');
  if (progress) progress.style.width = `${(state.index / n) * 100}%`;
}

function togglePlay() {
  if (state.playing) {
    state.playing = false;
    clearInterval(state.timer);
    playBtn.textContent = '▶ Play';
    return;
  }
  state.playing = true;
  playBtn.textContent = '⏸ Pause';
  const speed = Number(speedSelect.value);
  state.timer = setInterval(stepOnce, Math.max(16, 400 / speed));
}

scenarioListEl.querySelectorAll('button[data-scenario]').forEach((btn) => {
  btn.addEventListener('click', () => {
    scenarioListEl.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    resetScenario(btn.dataset.scenario);
  });
});

playBtn.addEventListener('click', togglePlay);
offlineToggle.addEventListener('change', () => { state.offline = offlineToggle.checked; renderFrame(); });
speedSelect.addEventListener('change', () => {
  if (state.playing) { clearInterval(state.timer); togglePlay(); togglePlay(); }
});

/* ---------------- init ---------------- */
resetScenario('normal');
scenarioListEl.querySelector('button[data-scenario="normal"]').classList.add('active');
