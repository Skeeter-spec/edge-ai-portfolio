/**
 * app.js — GrantMatch orchestration.
 *
 * Flow (see 01-grantmatch/README.md § Data flow):
 *   1. Load RFP + prior-grant corpus (from demo-data by default; editable in the UI).
 *   2. Build the in-browser RAG index over the prior grants (rag-scaffold).
 *   3. Extract requirements from the RFP  (LLM pass 1).
 *   4. Draft each section, grounded in retrieved passages (LLM pass 2).
 *   5. Check compliance of draft vs. requirements (LLM pass 3).
 *   6. Independently VERIFY every claim against source text (compliance.js) and render the table.
 *
 * The DOM plumbing is deliberately vanilla — no framework, self-contained for a free static host.
 */

import { loadEmbedder, chunkText, buildIndex } from './rag-scaffold.js';
import { getLLM, MODES, PROMPTS } from './llm.js';
import { runComplianceCheck } from './compliance.js';
import { DEMO } from './demo-data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  mode: MODES.DEMO,
  endpoint: 'http://localhost:11434',
  rfpText: DEMO.rfpText,
  corpus: DEMO.corpus,        // [{source, text}]
  requirements: [],
  draft: '',
  results: [],
  verified: null,
  index: null,
  embed: null,
};

/* ---------- status / progress ---------- */
function setStatus(msg, kind = 'info') {
  const el = $('status');
  el.textContent = msg;
  el.className = `status status-${kind}`;
}
function setBusy(b) {
  $('run-btn').disabled = b;
  $('run-btn').textContent = b ? 'Analyzing…' : 'Analyze RFP →';
}

/* ---------- the run ---------- */
async function run() {
  setBusy(true);
  try {
    state.rfpText = $('rfp-input').value.trim() || DEMO.rfpText;
    const llm = getLLM(state.mode, { demoData: DEMO, endpoint: state.endpoint });

    // 1. Requirements extraction
    setStatus('Extracting requirements from the RFP…');
    state.requirements = await llm.extractRequirements(state.rfpText);

    // 2. RAG index (live in-browser embeddings) — only needed to draft; demo drafts are pre-baked.
    if (state.mode === MODES.LIVE) {
      setStatus('Loading embedding model (first run downloads ~25 MB)…');
      if (!state.embed) state.embed = await loadEmbedder({ onProgress: onModelProgress });
      const chunks = state.corpus.flatMap((d) => chunkText(d.text, { source: d.source }));
      setStatus(`Embedding ${chunks.length} passages from prior grants…`);
      state.index = await buildIndex(chunks, state.embed, {
        onProgress: (n, t) => setStatus(`Embedding passages… ${n}/${t}`),
      });
    }

    // 3. Draft (grounded in retrieval)
    setStatus('Drafting the narrative, grounded in your prior grants…');
    if (state.mode === MODES.LIVE) {
      const hits = await state.index.retrieve('mission, programs served, and outcomes', 5);
      state.draft = await llm.draft('Organizational Narrative', hits);
    } else {
      state.draft = await llm.draft();
    }
    $('draft-input').value = state.draft;

    // 4. Compliance check + independent verification
    await verifyAndRender();
    setDoneStatus();
  } catch (err) {
    console.error(err);
    setStatus(err.message || String(err), 'error');
  } finally {
    setBusy(false);
  }
}

/** Re-run compliance against the CURRENT draft (used on first run and after user edits). */
async function verifyAndRender() {
  if (!state.requirements.length) {
    setStatus('Click "Analyze RFP" first — there are no requirements to check the draft against yet.', 'warn');
    return;
  }
  const llm = getLLM(state.mode, { demoData: DEMO, endpoint: state.endpoint });
  state.draft = $('draft-input').value;
  setStatus('Checking the draft against every requirement…');
  state.results = await llm.checkCompliance(state.draft, state.requirements);
  state.verified = runComplianceCheck({
    requirements: state.requirements,
    results: state.results,
    rfpText: state.rfpText,
    draftText: state.draft,
  });
  renderRequirements();
  renderComplianceTable();
  renderScorecard();
}

/** Concise final status line, shared by Analyze and Re-check. No-op if verifyAndRender bailed early. */
function setDoneStatus() {
  if (!state.verified) return;
  const s = state.verified.summary;
  setStatus(
    `Done — ${s.met}/${s.total} mandatory requirements met`
    + (s.fabricationsCaught ? ` · ${s.fabricationsCaught} unverifiable claim(s) caught` : ''),
    s.submittable ? 'ok' : 'warn',
  );
}

function onModelProgress(e) {
  if (e.status === 'progress' && e.progress != null) {
    setStatus(`Loading embedding model… ${Math.round(e.progress)}%`);
  }
}

/* ---------- rendering ---------- */
function renderScorecard() {
  const s = state.verified.summary;
  const badge = s.submittable
    ? '<span class="pill pill-ok">Ready to submit</span>'
    : '<span class="pill pill-warn">Not ready — gaps remain</span>';
  $('scorecard').innerHTML = `
    <div class="score-ring ${s.submittable ? 'ok' : 'warn'}" style="--p:${s.coveragePct}">
      <span class="score-num">${s.coveragePct}%</span>
      <span class="score-lbl">mandatory<br>covered</span>
    </div>
    <div class="score-detail">
      <div>${badge}</div>
      <ul class="score-counts">
        <li class="c-met">${s.met} met</li>
        <li class="c-partial">${s.partial} partial</li>
        <li class="c-missing">${s.missing} missing</li>
        ${s.unverified ? `<li class="c-unverified">${s.unverified} unverified</li>` : ''}
      </ul>
      ${s.fabricationsCaught
        ? `<p class="fab-note">🛡️ ${s.fabricationsCaught} compliance claim(s) cited evidence not found in the draft — the checker refused to count them as met.</p>`
        : `<p class="fab-note ok">🛡️ Every "met" claim was verified against a verbatim quote in your draft.</p>`}
    </div>`;
}

function renderRequirements() {
  const rows = state.verified.rows;
  $('req-count').textContent = `${rows.length} requirements extracted`;
  $('requirements').innerHTML = rows.map((r) => `
    <div class="req">
      <span class="req-type type-${esc(r.type)}">${esc(r.type)}</span>
      <span class="req-text">${esc(r.text)}${r.mandatory ? ' <b class="req-mand">· mandatory</b>' : ''}</span>
      <span class="req-span ${r.spanVerified ? 'verified' : 'unverified'}"
            title="${r.spanVerified ? 'Quote verified in the RFP' : 'WARNING: this quote was not found verbatim in the RFP'}">
        ${r.spanVerified ? '“' + esc(r.sourceSpan) + '”' : '⚠ unverifiable citation'}
      </span>
    </div>`).join('');
}

function renderComplianceTable() {
  const rows = state.verified.rows;
  const icon = { met: '✅', partial: '🟡', missing: '❌', unverified: '⚠️' };
  $('compliance').innerHTML = `
    <table class="ctable">
      <thead><tr><th>Status</th><th>Requirement</th><th>Evidence in draft</th><th>Gap</th></tr></thead>
      <tbody>
        ${rows.map((r) => `
          <tr class="row-${r.status}">
            <td class="c-status">${icon[r.status] || ''} <span>${r.status}</span></td>
            <td>${esc(r.text)}</td>
            <td class="c-evidence">${r.evidence
              ? (r.groundingVerified
                  ? '<q class="grounded">' + esc(r.evidence) + '</q>'
                  : '<q class="ungrounded">' + esc(r.evidence) + '</q><span class="flag">not found in draft</span>')
              : '<span class="muted">—</span>'}</td>
            <td class="c-gap">${esc(r.gapNote || '')}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

/* ---------- mode toggle ---------- */
function wireModeToggle() {
  $('mode-demo').addEventListener('change', () => { state.mode = MODES.DEMO; $('live-config').hidden = true; });
  $('mode-live').addEventListener('change', () => { state.mode = MODES.LIVE; $('live-config').hidden = false; });
  $('endpoint').addEventListener('input', (e) => { state.endpoint = e.target.value.trim(); });
}

/* ---------- init ---------- */
function init() {
  $('rfp-input').value = DEMO.rfpText;
  $('draft-input').value = DEMO.draft; // pre-fill so "Re-check" works immediately and the sample is visible
  $('rfp-source').textContent = DEMO.meta.org_name ? `Sample: ${DEMO.meta.org_name} — ${DEMO.meta.title}` : 'Sample RFP loaded';
  $('rfp-source').href = DEMO.meta.source_url || '#';
  $('run-btn').addEventListener('click', run);
  $('recheck-btn').addEventListener('click', () => verifyAndRender().then(setDoneStatus).catch((e) => setStatus(e.message, 'error')));
  $('prompt-peek').textContent = PROMPTS.extract('‹your RFP text›').slice(0, 600) + '…';
  wireModeToggle();
  setStatus('Demo data loaded. Click “Analyze RFP” to run the pipeline.');
}

document.addEventListener('DOMContentLoaded', init);
