/**
 * app.js — ReClaim Vision orchestration.
 *
 * Flow (see 07-reclaim-vision/README.md § Data flow):
 *   1. Capture a device photo (upload / webcam / baked sample).
 *   2. Quality gate (preprocess.js) — reject blurry/dark/tiny frames as reshootNeeded, live.
 *   3. Grade (grader.js) — demo mode returns a baked real GradeResult; live mode calls a local Ollama VLM.
 *   4. Verify (triage.js) — re-derive the decision from the rubric + enforce the safety rule.
 *   5. Render the grade card: class, confidence, evidence, issues, decision; human can override.
 *
 * The DOM plumbing is deliberately vanilla — no framework, self-contained for a free static host.
 */

import { assessElement } from './preprocess.js';
import { getGrader, MODES, PROMPTS } from './grader.js';
import { verifyGrade, applyOverride } from './triage.js';
import { RUBRIC } from './rubric.js';
import { DEMO } from './demo-data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  mode: MODES.DEMO,
  endpoint: 'http://localhost:11434',
  sampleId: null,       // set when a baked sample is loaded (demo mode grades by id)
  imageB64: null,       // set for uploaded/webcam images (live mode grades these pixels)
  quality: null,        // last QualityReport
  verified: null,       // last verified GradeResult
  camStream: null,
};

/* ---------- status ---------- */
function setStatus(msg, kind = 'info') {
  const el = $('status');
  el.textContent = msg;
  el.className = `status status-${kind}`;
}
function setGradeBtn(enabled, busy = false) {
  const b = $('grade-btn');
  b.disabled = !enabled || busy;
  b.textContent = busy ? 'Grading…' : 'Grade device →';
}

/* ---------- capture: show an image/video in the stage ---------- */
function showImage(src) {
  const img = $('preview');
  $('capture-placeholder').hidden = true;
  $('webcam').hidden = true;
  stopWebcam();
  img.hidden = false;
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load that image.'));
    img.src = src;
  });
}

/** Show the image attribution caption for a baked sample (openly-licensed web photos need credit). */
function showCredit(credit) {
  const el = $('img-credit');
  if (!credit) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `Image: ${esc(credit.author)} · ${esc(credit.license)} · <a href="${esc(credit.source)}" target="_blank" rel="noopener">source</a>`;
}

/** Run the live quality gate on the currently-shown preview element and render the verdict. */
function runQualityGate(el) {
  const q = $('quality');
  q.hidden = false;
  let report;
  try {
    report = assessElement(el);
  } catch (err) {
    // Canvas read blocked or element not ready — don't block the demo, but be honest we skipped it.
    console.error(err);
    q.className = 'quality';
    q.innerHTML = `<h3>Quality check skipped</h3><p class="muted">${esc(err.message)}</p>`;
    state.quality = { ok: true, reshootNeeded: false, skipped: true };
    return state.quality;
  }
  state.quality = report;
  q.className = `quality ${report.ok ? 'ok' : 'bad'}`;
  q.innerHTML = report.ok
    ? `<h3>✓ Photo quality OK</h3>
       <div class="metrics">sharpness ${report.metrics.blurScore} · brightness ${report.metrics.brightness} · ${report.metrics.width}×${report.metrics.height}px</div>`
    : `<h3>⚠ Reshoot needed</h3>
       <ul>${report.issues.map((i) => `<li>${esc(i.note)}</li>`).join('')}</ul>
       <div class="metrics">sharpness ${report.metrics.blurScore} · brightness ${report.metrics.brightness} · ${report.metrics.width}×${report.metrics.height}px</div>`;
  return report;
}

/* ---------- load sources ---------- */
async function loadSample(id) {
  const sample = DEMO.samples.find((s) => s.id === id);
  if (!sample) return;
  state.sampleId = id;
  state.imageB64 = null; // demo grades by id, not pixels
  clearGradeCard();
  showCredit(sample.credit);
  const img = await showImage(sample.image);
  const q = runQualityGate(img);
  if (q.reshootNeeded) {
    setGradeBtn(false);
    setStatus('This sample fails the quality gate, grading is blocked until you provide a clearer photo.', 'warn');
  } else {
    setGradeBtn(true);
    setStatus(`Loaded "${sample.name}". Click “Grade device”.`);
  }
}

async function loadFile(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('Could not read that file.'));
    fr.readAsDataURL(file);
  });
  state.sampleId = null;
  state.imageB64 = dataUrl;
  $('sample-select').value = '';
  clearGradeCard();
  showCredit(null);
  const img = await showImage(dataUrl);
  const q = runQualityGate(img);
  if (q.reshootNeeded) {
    setGradeBtn(false);
    setStatus('This photo fails the quality gate, see the notes above and reshoot before grading.', 'warn');
  } else if (state.mode === MODES.DEMO) {
    setGradeBtn(false);
    setStatus('Photo looks gradeable. Your own photo can only be graded in Live mode (your Ollama VLM); switch modes, or load a sample for Demo mode.', 'warn');
  } else {
    setGradeBtn(true);
    setStatus('Photo looks gradeable. Click “Grade device”.');
  }
}

/* ---------- webcam ---------- */
async function startWebcam() {
  try {
    state.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch (err) {
    setStatus(`Camera unavailable: ${err.message || 'permission denied'}. Upload a photo or load a sample instead.`, 'error');
    return;
  }
  const v = $('webcam');
  $('preview').hidden = true;
  $('capture-placeholder').hidden = true;
  showCredit(null);
  v.hidden = false;
  v.srcObject = state.camStream;
  await v.play();
  $('shot-btn').hidden = false;
  setStatus('Camera live. Frame the device and click “Capture frame”.');
}
function stopWebcam() {
  if (state.camStream) {
    state.camStream.getTracks().forEach((t) => t.stop());
    state.camStream = null;
  }
  $('shot-btn').hidden = true;
}
async function captureFrame() {
  const v = $('webcam');
  const canvas = $('work-canvas');
  canvas.width = v.videoWidth;
  canvas.height = v.videoHeight;
  canvas.getContext('2d').drawImage(v, 0, 0);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  await loadFile(dataURLtoFile(dataUrl));
}
function dataURLtoFile(dataUrl) {
  // Reuse loadFile's reader path by wrapping the data URL back into a Blob/File.
  const [head, b64] = dataUrl.split(',');
  const mime = head.match(/data:([^;]+)/)[1];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], 'capture.jpg', { type: mime });
}

/* ---------- grade + verify ---------- */
async function grade() {
  setGradeBtn(true, true);
  try {
    if (state.quality && state.quality.reshootNeeded) {
      renderReshoot(state.quality);
      setStatus('Grading blocked: the photo did not pass the quality gate.', 'warn');
      return;
    }
    const grader = getGrader(state.mode, { demoData: DEMO, endpoint: state.endpoint });
    setStatus(state.mode === MODES.LIVE ? 'Sending image to your local Ollama VLM…' : 'Grading against the rubric…');
    const result = await grader.grade({ sampleId: state.sampleId, imageB64: state.imageB64 });

    // The differentiator: re-derive the decision from the rubric, don't trust the model's own call.
    state.verified = verifyGrade(result);
    renderGradeCard(state.verified);
    setDoneStatus(state.verified);
  } catch (err) {
    console.error(err);
    setStatus(err.message || String(err), 'error');
  } finally {
    setGradeBtn(true, false);
  }
}

function setDoneStatus(v) {
  if (!v) return;
  if (v.reshootNeeded) { setStatus('Photo needs a reshoot before it can be graded.', 'warn'); return; }
  const kind = v.triage === 'refurbish' ? 'ok' : (v.triage === 'recycle' ? 'error' : 'warn');
  setStatus(
    `Graded ${v.gradeClass} → ${v.triage}`
    + (v.safetyEnforced ? ' · safety rule caught a blocking defect the model rated too low' : ''),
    kind,
  );
}

/* ---------- rendering ---------- */
function clearGradeCard() {
  state.verified = null;
  $('gradecard').innerHTML = '<p class="muted">Capture or load a device, then click <b>Grade device</b>.</p>';
  $('override-wrap').hidden = true;
  $('override-note').textContent = '';
  $('override-select').value = '';
}

function renderReshoot(q) {
  $('override-wrap').hidden = true;
  $('gradecard').innerHTML = `
    <div class="reshoot">
      <h3>⚠ Reshoot needed: not graded</h3>
      <p>ReClaim will not emit a confident grade for a photo it can't read. Fix the following and try again:</p>
      <ul>${(q.issues || []).map((i) => `<li>${esc(i.note)}</li>`).join('')}</ul>
    </div>`;
}

const DECISION_ICON = { refurbish: '♻', harvest: '🔧', recycle: '🗑' };
const SEV_ORDER_UI = { minor: 0, major: 1, blocking: 2 };

function renderGradeCard(v) {
  if (v.reshootNeeded) { renderReshoot(v); return; }

  const conf = v.confidence != null ? Math.round(v.confidence * 100) : null;
  const issues = [...v.issues].sort((a, b) => (SEV_ORDER_UI[b.severity] || 0) - (SEV_ORDER_UI[a.severity] || 0));

  const issuesHtml = issues.length
    ? `<div class="issues">${issues.map((i) => `
        <div class="issue">
          <span class="sev sev-${esc(i.severity)}">${esc(i.severity)}</span>
          <span class="issue-type">${esc(i.label || i.type)}${i.hazardous ? ' ⚠' : ''}</span>
          <span class="issue-note">${esc(i.note || '')}${
            i.clampedFrom ? ` <b>· rubric raised this from “${esc(i.clampedFrom)}”</b>` : ''
          }${i.unknownType ? ' <b>· unrecognized issue type</b>' : ''}</span>
        </div>`).join('')}</div>`
    : '<p class="muted">No issues detected.</p>';

  const hasBlockingOrHazard = v.issues.some((i) => i.severity === 'blocking' || i.hazardous);
  const safetyHtml = v.safetyEnforced
    ? `<div class="safety-note enforced">🛡️ Safety rule enforced: a blocking or hazardous defect is present, so this device was <b>not</b> graded “refurbish,” even though the model’s grade/decision was more lenient.</div>`
    : (hasBlockingOrHazard
        ? `<div class="safety-note enforced">🛡️ Blocking or hazardous defect present: decision is ${esc(v.triage)}, never “refurbish.”</div>`
        : `<div class="safety-note clear">🛡️ No blocking or hazardous defects; the grade based decision stands.</div>`);

  const auditHtml = (v.modelTriage && !v.triageAgreed)
    ? `<p class="muted" style="font-size:12px">Model suggested “${esc(v.modelTriage)}”; ReClaim’s rubric-derived decision is “${esc(v.triage)}”. The rubric decides.</p>`
    : '';

  $('gradecard').innerHTML = `
    <div class="gc-head">
      <div class="grade-badge ${esc(v.triage)}${v.gradeClass.length > 2 ? ' long' : ''}">${esc(v.gradeClass)}</div>
      <div class="gc-headline">
        <div class="gc-class">Grade ${esc(v.gradeClass)}: ${esc(v.gradeLabel)}</div>
        <div class="gc-def">${esc(v.gradeDefinition || '')}</div>
        <span class="decision-pill ${esc(v.triage)}">${DECISION_ICON[v.triage] || ''} ${esc(v.triage)}</span>
      </div>
    </div>

    ${conf != null ? `<div class="confidence">model confidence <div class="conf-bar"><div class="conf-fill" style="width:${conf}%"></div></div> ${conf}%</div>` : ''}

    <div class="gc-section">
      <h3>Evidence: what the model saw</h3>
      <div class="evidence-box">“${esc(v.evidence || 'No evidence returned.')}”</div>
    </div>

    <div class="gc-section">
      <h3>Detected issues</h3>
      ${issuesHtml}
    </div>

    ${safetyHtml}
    ${auditHtml}`;

  // Show the human-override panel now that there's a decision to override.
  $('override-wrap').hidden = false;
  $('override-note').textContent = '';
  $('override-select').value = '';
}

/* ---------- human override ---------- */
function doOverride() {
  if (!state.verified || state.verified.reshootNeeded) return;
  const desired = $('override-select').value;
  if (!desired) { $('override-note').textContent = 'Pick a decision to override to.'; $('override-note').className = 'override-note'; return; }
  const { result, applied, blocked, message } = applyOverride(state.verified, desired);
  const note = $('override-note');
  note.textContent = message;
  note.className = `override-note ${blocked ? 'blocked' : (applied ? 'applied' : '')}`;
  if (applied) {
    state.verified = result;
    renderGradeCard(result);
    // re-render blanks the note/select; restore the applied message
    note.textContent = message;
    note.className = 'override-note applied';
  }
}

/* ---------- mode toggle ---------- */
function wireModeToggle() {
  $('mode-demo').addEventListener('change', () => { state.mode = MODES.DEMO; $('live-config').hidden = true; reevaluateGradeAvailability(); });
  $('mode-live').addEventListener('change', () => { state.mode = MODES.LIVE; $('live-config').hidden = false; reevaluateGradeAvailability(); });
  $('endpoint').addEventListener('input', (e) => { state.endpoint = e.target.value.trim(); });
}
/** When mode changes, re-decide whether Grade is available for the current source. */
function reevaluateGradeAvailability() {
  if (state.quality && state.quality.reshootNeeded) { setGradeBtn(false); return; }
  if (state.sampleId) { setGradeBtn(true); return; }                 // baked sample works in either mode (demo baked / live pixels)
  if (state.imageB64) { setGradeBtn(state.mode === MODES.LIVE); }     // own photo only gradeable live
}

/* ---------- init ---------- */
function init() {
  // populate sample dropdown, grouped by rubric class (the set is large — group for scannability)
  const sel = $('sample-select');
  const groups = new Map();
  for (const s of DEMO.samples) {
    const g = s.group || 'Samples';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  for (const [label, list] of groups) {
    const og = document.createElement('optgroup');
    og.label = label;
    for (const s of list) {
      const opt = document.createElement('option');
      opt.value = s.id; opt.textContent = s.name;
      og.appendChild(opt);
    }
    sel.appendChild(og);
  }
  sel.addEventListener('change', (e) => { if (e.target.value) loadSample(e.target.value).catch((err) => setStatus(err.message, 'error')); });
  $('file-input').addEventListener('change', (e) => { if (e.target.files[0]) loadFile(e.target.files[0]).catch((err) => setStatus(err.message, 'error')); });
  $('cam-btn').addEventListener('click', () => startWebcam());
  $('shot-btn').addEventListener('click', () => captureFrame().catch((err) => setStatus(err.message, 'error')));
  $('grade-btn').addEventListener('click', grade);
  $('override-btn').addEventListener('click', doOverride);

  $('rubric-peek').textContent =
    `Rubric v${RUBRIC.version}: ${RUBRIC.standard.name}\nBasis: ${RUBRIC.standard.basis.join('; ')}\n\n` +
    PROMPTS.grade().slice(0, 900) + '…';

  wireModeToggle();
  setStatus('Load a sample device (or upload a photo) to begin.');

}

document.addEventListener('DOMContentLoaded', init);
