/**
 * llm.js — GrantMatch's LLM adapter. Hybrid by design (confirmed 2026-07-13).
 *
 * The demo is click-to-try on a free host, where a visitor has no Ollama. So there are two modes:
 *
 *   'demo' (default) — returns pre-baked, REAL outputs (see demo-data.js), produced against the
 *                      real sample RFP. Instant, reliable, offline. The verification in compliance.js
 *                      still runs LIVE on these outputs, so the differentiator is genuinely demonstrated.
 *   'live'          — calls a local Ollama endpoint (http://localhost:11434 by default) running a
 *                      small open model. This is the portfolio's true runtime path — free, nonprofit-
 *                      deployable, zero-egress. A technical reviewer flips this on to run it for real.
 *
 * Whichever mode produces the Requirement[] / draft / ComplianceResult[], compliance.js is the arbiter:
 * it re-checks every claim against source text. The LLM is swappable; the verification is not.
 */

export const MODES = { DEMO: 'demo', LIVE: 'live' };

const OLLAMA_DEFAULT = 'http://localhost:11434';
const OLLAMA_MODEL = 'llama3.2'; // small, free, runs on modest hardware

/* ------------------------------------------------------------------ *
 * Prompts — these are the actual instructions used in live mode, and
 * the same task the baked demo outputs were produced against. Exported
 * so the case study / reviewers can see exactly what the model is asked.
 * ------------------------------------------------------------------ */

export const PROMPTS = {
  extract: (rfpText) => `You are a grants-compliance analyst. Read the RFP below and extract EVERY stated requirement an applicant must satisfy. Be conservative: if something reads as required, include it and mark mandatory:true. For each requirement return JSON with fields:
  id (short slug), text (the requirement in plain words), type (one of: eligibility, format, content, attachment, budget, deadline), mandatory (boolean), sourceSpan (a SHORT VERBATIM quote copied exactly from the RFP that states this requirement).
The sourceSpan MUST be copied character-for-character from the RFP — do not paraphrase it. Return a JSON array only.

RFP:
"""${rfpText}"""`,

  draft: (section, retrieved) => `You are writing one section ("${section}") of a grant application narrative for a small nonprofit. Ground it ONLY in the applicant's own prior-grant passages provided below — do not invent facts, numbers, or program names not present in them. Write 1–2 concise paragraphs.

Applicant's prior material (retrieved):
"""${retrieved}"""`,

  check: (draftText, requirements) => `You are a grants-compliance checker. For EACH requirement below, decide whether the DRAFT addresses it. Return JSON array of: requirementId, status ("met" | "partial" | "missing"), evidence (a VERBATIM quote copied exactly from the DRAFT that satisfies it — empty string if missing), gapNote (what is still needed, if not fully met).
The evidence MUST be copied character-for-character from the DRAFT. If the draft does not address a requirement, use status "missing" and empty evidence — never invent evidence.

REQUIREMENTS:
${JSON.stringify(requirements.map((r) => ({ id: r.id, text: r.text })), null, 2)}

DRAFT:
"""${draftText}"""`,
};

/* ------------------------------------------------------------------ *
 * Demo mode — return the baked real outputs.
 * ------------------------------------------------------------------ */

function demoAdapter(demoData) {
  return {
    mode: MODES.DEMO,
    async extractRequirements() { return demoData.requirements; },
    async draft() { return demoData.draft; },
    async checkCompliance() { return demoData.complianceResults; },
  };
}

/* ------------------------------------------------------------------ *
 * Live mode — call Ollama. Robust JSON extraction from a chat response.
 * ------------------------------------------------------------------ */

async function ollamaChat(endpoint, prompt, { format = 'json' } = {}) {
  let res;
  try {
    res = await fetch(`${endpoint.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        format: format === 'json' ? 'json' : undefined,
        options: { temperature: 0 }, // determinism (acceptance criterion)
      }),
    });
  } catch {
    // fetch() throws a bare "Failed to fetch" TypeError for any network-level failure
    // (server down, wrong port, CORS) — surface something a non-technical user can act on.
    throw new Error(`Can't reach Ollama at ${endpoint} — make sure \`ollama serve\` is running and \`${OLLAMA_MODEL}\` is pulled, or switch back to Demo mode.`);
  }
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status} — is \`ollama serve\` running with ${OLLAMA_MODEL} pulled?`);
  const data = await res.json();
  return data.response;
}

function parseJsonLoose(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const match = text.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
  if (match) { try { return JSON.parse(match[0]); } catch { /* fall through */ } }
  throw new Error('Model did not return parseable JSON.');
}

function liveAdapter(endpoint) {
  return {
    mode: MODES.LIVE,
    async extractRequirements(rfpText) {
      const arr = parseJsonLoose(await ollamaChat(endpoint, PROMPTS.extract(rfpText)));
      return Array.isArray(arr) ? arr : (arr.requirements || []);
    },
    async draft(section, retrievedPassages) {
      const retrieved = retrievedPassages.map((h) => h.text).join('\n\n');
      return (await ollamaChat(endpoint, PROMPTS.draft(section, retrieved), { format: 'text' })).trim();
    },
    async checkCompliance(draftText, requirements) {
      const arr = parseJsonLoose(await ollamaChat(endpoint, PROMPTS.check(draftText, requirements)));
      return Array.isArray(arr) ? arr : (arr.results || []);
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
