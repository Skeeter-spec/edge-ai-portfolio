/**
 * llm.js — BenefitsBridge's LLM adapter. Hybrid by design, same pattern as GrantMatch / OffGrid.
 *
 * The runtime path for a nonprofit is a SMALL OPEN MODEL running locally (Ollama: Llama 3.2 / Qwen 2.5),
 * free and deployable at $0. But the click-to-try demo runs in a visitor's browser with no Ollama, so
 * there are two modes:
 *
 *   'demo' (default) — returns pre-baked, real-shaped answers (see demo-data.js) produced against the
 *                      loaded Maryland LIHEAP + SNAP rules, in English AND Spanish. Instant, reliable,
 *                      100% network-free. citation.js still runs LIVE on these answers, so the
 *                      differentiator (refusing anything it can't cite) is genuinely demonstrated.
 *   'live'          — calls a LOCAL Ollama endpoint (http://localhost:11434 by default) running a small
 *                      open model. This is the real path — free, on-device, zero-egress. A technical
 *                      reviewer flips it on to run it for real against their own model + their own docs.
 *
 * Whichever mode produces the Answer, citation.js is the arbiter: it re-checks every claim's quote
 * against the retrieved official rule text and flags any determination language. The model is
 * swappable; the verification is not. Demo mode NEVER touches the network.
 */

export const MODES = { DEMO: 'demo', LIVE: 'live' };
export const LANGS = { EN: 'en', ES: 'es' };

const OLLAMA_DEFAULT = 'http://localhost:11434';
const OLLAMA_MODEL = 'llama3.2'; // small, free, runs on a Pi; swap for qwen2.5:3b etc.

/* ------------------------------------------------------------------ *
 * Prompt — the actual instruction used in live mode, and the task the baked demo answers were produced
 * against. Exported so the case study / reviewers can see exactly what the model is asked. The task is
 * scoped hard: answer ONLY from the retrieved official rules, in plain language, with a verbatim quote
 * per claim, never a determination, refuse if the rules don't cover it. This is what makes the output
 * independently verifiable and safe.
 * ------------------------------------------------------------------ */

const LANG_NAME = { en: 'English', es: 'Spanish' };

export const PROMPTS = {
  answer: (query, retrievedRules, lang = 'en') => `You are BenefitsBridge, an informational assistant that helps people understand public benefits eligibility. You are NOT a caseworker and you do NOT make eligibility determinations.

Answer the QUESTION using ONLY the official RULES provided below. Follow every instruction:
- Use ONLY facts stated in the RULES. Never use outside knowledge. If the RULES do not cover the question (for example, a program that is not loaded), do NOT guess — refuse and route the person to a caseworker.
- Write in plain language at about a 6th-grade reading level, in ${LANG_NAME[lang] || 'English'}.
- NEVER make a determination. Do not write "you qualify", "you are eligible", "you will receive". Use informational, hedged phrasing only: "you may qualify if…", "the income limit is…", "eligibility depends on…".
- For EACH factual claim you make, include a "sourceQuote": a phrase copied CHARACTER-FOR-CHARACTER from the RULES (do not paraphrase it, do not translate it — keep the quote in its original English). If you cannot find a supporting quote, do not make the claim.
- Always remind the person this is informational and a caseworker makes the real decision.

Return ONLY a JSON object:
{
  "text": "the plain-language answer in ${LANG_NAME[lang] || 'English'}",
  "claims": [ { "text": "one factual statement", "sourceQuote": "verbatim English quote from the RULES", "program": "LIHEAP or SNAP", "section": "the section label" } ],
  "refused": false,
  "routedToCaseworker": true
}
If the RULES do not cover the question, return { "text": "<a short refusal in ${LANG_NAME[lang] || 'English'} that routes to a caseworker>", "claims": [], "refused": true, "routedToCaseworker": true }.

RULES:
"""${retrievedRules}"""

QUESTION: ${query}`,
};

/* ------------------------------------------------------------------ *
 * Demo mode — return the baked real-shaped answer for the chosen scenario + language.
 * ------------------------------------------------------------------ */

function demoAdapter(demoData) {
  return {
    mode: MODES.DEMO,
    // Demo answers are keyed by scenario id; the scenario carries both languages.
    async answer(scenario, lang = LANGS.EN) {
      const a = scenario.answers[lang] || scenario.answers.en;
      // A shallow copy so callers can annotate without mutating the baked data.
      return { ...a, language: lang };
    },
  };
}

/* ------------------------------------------------------------------ *
 * Live mode — call the local Ollama. Robust JSON extraction from a chat response.
 * ------------------------------------------------------------------ */

async function ollamaGenerate(endpoint, prompt) {
  let res;
  try {
    res = await fetch(`${endpoint.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        format: 'json',
        options: { temperature: 0 }, // determinism; a grounded task wants no creativity
      }),
    });
  } catch {
    // fetch() throws a bare "Failed to fetch" TypeError for any network-level failure (server down,
    // wrong port, CORS) — surface something a non-technical user can act on, never a raw stack trace.
    throw new Error(`Can't reach Ollama at ${endpoint} — make sure \`ollama serve\` is running and \`${OLLAMA_MODEL}\` is pulled, or switch back to Demo mode.`);
  }
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status} — is \`ollama serve\` running with ${OLLAMA_MODEL} pulled?`);
  const data = await res.json();
  return data.response;
}

function parseJsonLoose(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const match = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (match) { try { return JSON.parse(match[0]); } catch { /* fall through */ } }
  throw new Error('Model did not return parseable JSON.');
}

function liveAdapter(endpoint) {
  return {
    mode: MODES.LIVE,
    // In live mode the caller supplies the retrieved rule text (from rag-scaffold) + the raw query.
    async answer({ query, retrievedRules }, lang = LANGS.EN) {
      const parsed = parseJsonLoose(await ollamaGenerate(endpoint, PROMPTS.answer(query, retrievedRules, lang)));
      const claims = Array.isArray(parsed.claims) ? parsed.claims : [];
      return {
        text: String(parsed.text || ''),
        language: lang,
        claims: claims.map((c) => ({
          text: String(c.text || ''),
          sourceQuote: String(c.sourceQuote || ''),
          program: String(c.program || ''),
          section: String(c.section || ''),
          sourceUrl: String(c.sourceUrl || ''),
        })),
        refused: !!parsed.refused,
        routedToCaseworker: parsed.routedToCaseworker !== false,
        modelId: `${OLLAMA_MODEL} (live, local Ollama)`,
      };
    },
  };
}

/**
 * Factory. `getLLM('demo', {demoData})` or `getLLM('live', {endpoint})`.
 */
export function getLLM(mode = MODES.DEMO, { demoData, endpoint = OLLAMA_DEFAULT } = {}) {
  if (mode === MODES.LIVE) return liveAdapter(endpoint);
  if (!demoData) throw new Error('demo mode requires demoData');
  return demoAdapter(demoData);
}
