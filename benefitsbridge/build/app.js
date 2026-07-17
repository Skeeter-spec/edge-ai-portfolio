/**
 * app.js — BenefitsBridge UI wiring. Thin by design: it moves data between the LLM adapter (llm.js)
 * and the verification core (citation.js), and renders the result. All the trust logic lives in
 * citation.js; the UI only displays its verdict.
 *
 * Flow (see 03-benefitsbridge/README.md § Data flow):
 *   1. User asks (a preset chip, or free text in Live mode), in English or Spanish.
 *   2. DEMO mode → return the baked answer + baked retrieved rules for that question (network-free).
 *      LIVE mode → embed the loaded rules (rag-scaffold), retrieve top-k, ask the local Ollama.
 *   3. citation.js verifies EVERY claim's quote against the retrieved official rule text, checks the
 *      prose for determination language, and treats a refusal as a safe, caseworker-routed outcome.
 *   4. Render: a cited answer, a refusal+route card, or a determination-blocked warning.
 *
 * The DOM plumbing is deliberately vanilla — no framework, self-contained for a free static host.
 */

import { loadEmbedder, chunkText, buildIndex } from './rag-scaffold.js';
import { getLLM, MODES, LANGS } from './llm.js';
import { runCitationCheck } from './citation.js';
import { RULES, PRESETS, SCENARIOS, retrievedTextOf } from './demo-data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  mode: MODES.DEMO,
  lang: LANGS.EN,
  endpoint: 'http://localhost:11434',
  index: null,   // live-mode RAG index (built lazily)
  embed: null,
};

/* UI copy that itself needs translating (the app chrome, not the answers). */
const UI = {
  en: {
    thinking: 'Checking the official rules…',
    demoOnly: 'Demo mode answers the sample questions above (their answers are generated in advance and verified live). To ask your own question, switch to Live mode with a local Ollama running.',
    blank: 'Type a question first. For example, "What is the income limit for SNAP?"',
    ask: 'Ask', asking: 'Checking…',
    nextStep: 'Next step:',
    route: 'A caseworker can confirm your situation and help you apply.',
    disclaimer: 'Informational only. This is <b>not</b> an eligibility determination. A caseworker makes the real decision. BenefitsBridge only explains official rules and shows you the source.',
    tryHint: 'Try one of these, or type your own question:',
    placeholder: 'Ask about LIHEAP or SNAP eligibility…',
    verdictSafe: 'Every statement is quoted from an official rule',
    verdictRefused: 'Not in the loaded rules. Routed to a caseworker.',
    verdictBlocked: 'Held back: this read as a determination, not information',
    grounded: 'quoted from the rule', unverified: 'could not verify',
    notFound: 'not found in the official rules',
  },
  es: {
    thinking: 'Consultando las reglas oficiales…',
    demoOnly: 'El modo Demo responde las preguntas de ejemplo de arriba (sus respuestas están generadas de antemano y verificadas en vivo). Para hacer su propia pregunta, cambie al modo Live con un Ollama local en ejecución.',
    blank: 'Escriba una pregunta primero. Por ejemplo, "¿Cuál es el límite de ingresos para SNAP?"',
    ask: 'Preguntar', asking: 'Verificando…',
    nextStep: 'Siguiente paso:',
    route: 'Un trabajador social puede confirmar su situación y ayudarle a solicitar.',
    disclaimer: 'Solo informativo. Esto <b>no</b> es una determinación de elegibilidad. Un trabajador social toma la decisión real. BenefitsBridge solo explica reglas oficiales y le muestra la fuente.',
    tryHint: 'Pruebe una de estas, o escriba su propia pregunta:',
    placeholder: 'Pregunte sobre elegibilidad de LIHEAP o SNAP…',
    verdictSafe: 'Cada afirmación está citada de una regla oficial',
    verdictRefused: 'No está en las reglas cargadas. Derivado a un trabajador social.',
    verdictBlocked: 'Retenido: esto se leyó como una determinación, no información',
    grounded: 'citado de la regla', unverified: 'no se pudo verificar',
    notFound: 'no encontrado en las reglas oficiales',
  },
};
const t = () => UI[state.lang];

/* ---------- presets ---------- */
function renderPresets() {
  $('question-chips').innerHTML = PRESETS.map((p) => `
    <button class="chip${p.trap ? ' trap' : ''}" data-preset="${esc(p.id)}">
      ${esc(p.label[state.lang] || p.label.en)}
      ${p.sublabel ? `<span class="chip-tag">${esc(p.sublabel[state.lang] || p.sublabel.en)}</span>` : ''}
    </button>`).join('');
  $('question-chips').querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = PRESETS.find((p) => p.id === btn.dataset.preset);
      askPreset(preset);
    });
  });
}

/* ---------- ask ---------- */
async function askPreset(preset) {
  const scenario = SCENARIOS[preset.id];
  const query = (preset.label[state.lang] || preset.label.en);
  addUserTurn(query);
  await answerFlow({ scenario, query });
}

async function askTyped(query) {
  addUserTurn(query);
  // Demo mode can only serve its baked scenarios. Try a loose match to a preset; otherwise be honest.
  if (state.mode === MODES.DEMO) {
    const match = matchPreset(query);
    if (match) { await answerFlow({ scenario: SCENARIOS[match.id], query }); return; }
    addBotNote(t().demoOnly);
    return;
  }
  await answerFlow({ scenario: null, query });
}

/** Loose keyword match of free text to a baked preset (demo convenience only). */
function matchPreset(query) {
  const q = query.toLowerCase();
  let best = null, bestScore = 0;
  for (const p of PRESETS) {
    const words = (p.match || []);
    const score = words.reduce((n, w) => n + (q.includes(w) ? 1 : 0), 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return bestScore >= (best?.matchMin || 2) ? best : null;
}

async function answerFlow({ scenario, query }) {
  const thinking = addThinking();
  setBusy(true);
  try {
    let answer, sourceText;

    if (state.mode === MODES.DEMO) {
      // Baked answer + baked retrieved rules for this scenario. Verification still runs live.
      const llm = getLLM(MODES.DEMO, { demoData: { SCENARIOS } });
      answer = await llm.answer(scenario, state.lang);
      sourceText = retrievedTextOf(scenario);
    } else {
      // Live: build the index once, retrieve, ask the local model against the retrieved rules only.
      if (!state.index) {
        thinking.textContent = 'Loading the embedding model (first run downloads ~25 MB)…';
        state.embed = state.embed || await loadEmbedder({ onProgress: (e) => {
          if (e.status === 'progress' && e.progress != null) thinking.textContent = `Loading model… ${Math.round(e.progress)}%`;
        } });
        const chunks = RULES.flatMap((r) => chunkText(r.text, { source: r.program, section: r.section })
          .map((c) => ({ ...c, sourceUrl: r.sourceUrl, program: r.program, section: r.section })));
        state.index = await buildIndex(chunks, state.embed);
      }
      thinking.textContent = t().thinking;
      const hits = await state.index.retrieve(query, 5);
      sourceText = hits.map((h) => h.text).join('\n\n');
      const llm = getLLM(MODES.LIVE, { endpoint: state.endpoint });
      answer = await llm.answer({ query, retrievedRules: sourceText }, state.lang);
    }

    const verified = runCitationCheck({ answer, sourceText });
    thinking.remove();
    renderAnswer(answer, verified);
  } catch (err) {
    console.error(err);
    thinking.remove();
    addBotNote(esc(err.message || String(err)));
  } finally {
    setBusy(false);
  }
}

/* ---------- transcript builders ---------- */
function addUserTurn(text) {
  const turn = document.createElement('div');
  turn.className = 'turn';
  turn.innerHTML = `<div class="msg-user">${esc(text)}</div>`;
  $('chat').appendChild(turn);
  turn.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return turn;
}
function addThinking() {
  const el = document.createElement('div');
  el.className = 'thinking';
  el.textContent = t().thinking;
  $('chat').appendChild(el);
  el.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return el;
}
function addBotNote(html) {
  const turn = document.createElement('div');
  turn.className = 'turn msg-bot';
  turn.innerHTML = `<div class="answer"><div class="answer-body"><p class="answer-text">${html}</p></div></div>`;
  $('chat').appendChild(turn);
  turn.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

/* ---------- answer rendering ---------- */
function renderAnswer(answer, verified) {
  const s = verified.summary;
  const turn = document.createElement('div');
  turn.className = 'turn msg-bot';

  // Verdict class + label: safe / refused / blocked (determination or an unverifiable claim).
  let vClass = 'safe', vText = t().verdictSafe, vIcon = '✓';
  if (s.refused) { vClass = 'refused'; vText = t().verdictRefused; vIcon = '↪'; }
  else if (!s.safe) { vClass = 'blocked'; vText = s.isDetermination ? t().verdictBlocked : `${s.unverified} ${t().unverified}`; vIcon = '⚠'; }

  const citesHtml = verified.rows.map((r) => {
    const badge = r.status === 'grounded'
      ? `<span class="cite-badge grounded">✓ ${t().grounded}</span>`
      : `<span class="cite-badge unverified">✕ ${t().unverified}</span>`;
    const quote = r.citationGrounded
      ? `<span class="cite-quote">“${esc(r.sourceQuote)}”</span>`
      : `<span class="cite-quote">“${esc(r.sourceQuote)}”</span><span class="cite-flag">(${t().notFound})</span>`;
    const src = r.sourceUrl
      ? `<span class="cite-src"><a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${esc(r.program)} · ${esc(r.section)}</a></span>`
      : `<span class="cite-src">${esc(r.program)} · ${esc(r.section)}</span>`;
    const numFlag = r.numberFlags.length ? `<span class="cite-flag">figure not in rules: ${esc(r.numberFlags.join(', '))}</span>` : '';
    return `<li class="cite">
      <p class="cite-claim">${esc(r.text)}</p>
      ${quote}
      <div class="cite-meta">${badge} ${src} ${numFlag}</div>
    </li>`;
  }).join('');

  const showRoute = s.routedToCaseworker;
  turn.innerHTML = `
    <div class="answer">
      <div class="answer-verdict ${vClass}"><span>${vIcon}</span><span>${esc(vText)}</span></div>
      <div class="answer-body">
        <p class="answer-text">${esc(answer.text)}</p>
      </div>
      ${verified.rows.length ? `<ul class="cites">${citesHtml}</ul>` : ''}
      ${showRoute ? `<div class="route"><b>${t().nextStep}</b> ${t().route}</div>` : ''}
    </div>`;
  $('chat').appendChild(turn);
  turn.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

/* ---------- controls ---------- */
function setBusy(b) {
  $('ask-btn').disabled = b;
  $('ask-btn').textContent = b ? t().asking : t().ask;
}
function wireControls() {
  // Language
  ['lang-en', 'lang-es'].forEach((id) => $(id).addEventListener('click', () => {
    state.lang = $(id).dataset.lang;
    $('lang-en').classList.toggle('active', state.lang === 'en');
    $('lang-es').classList.toggle('active', state.lang === 'es');
    applyLangChrome();
    renderPresets();
  }));
  // Mode
  ['mode-demo', 'mode-live'].forEach((id) => $(id).addEventListener('click', () => {
    state.mode = $(id).dataset.mode;
    $('mode-demo').classList.toggle('active', state.mode === 'demo');
    $('mode-live').classList.toggle('active', state.mode === 'live');
    $('endpoint-ctl').hidden = state.mode !== 'live';
  }));
  $('endpoint').addEventListener('input', (e) => { state.endpoint = e.target.value.trim(); });
  // Composer
  $('composer').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('q-input').value.trim();
    if (!q) { addBotNote(t().blank); return; }
    $('q-input').value = '';
    askTyped(q);
  });
}
function applyLangChrome() {
  $('disclaimer-text').innerHTML = t().disclaimer;
  $('try-hint').textContent = t().tryHint;
  $('q-input').placeholder = t().placeholder;
  $('ask-btn').textContent = t().ask;
}

/* ---------- init ---------- */
function init() {
  renderPresets();
  applyLangChrome();
  wireControls();
}

/* Inline-module boot timing differs from a classic script — guard it. */
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
