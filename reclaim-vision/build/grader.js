/**
 * grader.js — ReClaim Vision's VLM adapter. Hybrid by design (see ai-portfolio skill § hybrid demo-LLM).
 *
 * Click-to-try on a free host and "runtime = local Ollama VLM" are in tension — a visitor has no
 * Ollama, and a tiny VLM on a free CPU box is slow. So there are two modes:
 *
 *   'demo' (default) — returns pre-baked, REAL GradeResults (see demo-data.js), produced by running
 *                      an actual VLM against real device photos. Instant, reliable, offline. The
 *                      deterministic verification in triage.js still runs LIVE on these outputs, so
 *                      the differentiator (rubric-grounded decision + safety rule) is genuinely
 *                      demonstrated, not just displayed.
 *   'live'          — sends the captured image to a local Ollama vision model (moondream / Qwen2-VL /
 *                      LLaVA). This is the portfolio's true runtime path — free, offline, on his own
 *                      hardware, reinforcing the edge story. A technical reviewer flips it on to run
 *                      it for real.
 *
 * Whichever mode produces the GradeResult, triage.js is the arbiter: it re-derives the decision from
 * the rubric and enforces the safety rule. The model is swappable; the verification is not.
 */

import { RUBRIC } from './rubric.js';

export const MODES = { DEMO: 'demo', LIVE: 'live' };

const OLLAMA_DEFAULT = 'http://localhost:11434';
const OLLAMA_MODEL = 'moondream'; // tiny open VLM; runs on modest hardware. Swap for qwen2-vl / llava.

/* ------------------------------------------------------------------ *
 * The grading prompt — the actual instruction used in live mode, and the
 * task the baked demo outputs were produced against. Exported so the case
 * study / reviewers can see exactly what the model is asked, and how the
 * rubric is injected. The model only OBSERVES; triage.js decides.
 * ------------------------------------------------------------------ */

function rubricSummaryForPrompt() {
  const grades = RUBRIC.gradeClasses.map((g) => `  - ${g.class} (${g.label}): ${g.definition}`).join('\n');
  const issues = RUBRIC.issueTypes.map((i) => i.type).join(', ');
  return `GRADE CLASSES:\n${grades}\n\nRECOGNIZED ISSUE TYPES (use these exact strings): ${issues}`;
}

export const PROMPTS = {
  grade: () => `You are a hardware refurbishment inspector grading a single donated electronic device from ONE photo, for a nonprofit that refurbishes computers to close the digital divide. Grade ONLY what is visible in the image — do not guess at internal components you cannot see.

${rubricSummaryForPrompt()}

Return a JSON object EXACTLY in this shape:
{
  "gradeClass": one of "A" | "B" | "C" | "Recycle",
  "confidence": number 0..1,
  "detectedIssues": [ { "type": one of the issue types above, "severity": "minor" | "major" | "blocking", "note": short phrase } ],
  "evidence": "one sentence describing what you actually SEE in the photo that supports this grade — reference visible features only",
  "reshootNeeded": true only if the photo is too blurry/dark/cropped to judge, else false
}

Rules:
- The "evidence" must describe something actually visible in THIS image. Do not invent components or damage you cannot see.
- If you see cracked glass, a swollen battery, corrosion, liquid stains, or mold, you MUST include it in detectedIssues — these are safety-critical.
- Do NOT output a final refurbish/recycle decision — only the grade and the issues. The decision is computed separately from your observations.
- Return the JSON object only, no prose.`,
};

/* ------------------------------------------------------------------ *
 * Demo mode — return the baked real outputs, keyed by sample id.
 * ------------------------------------------------------------------ */

function demoAdapter(demoData) {
  return {
    mode: MODES.DEMO,
    async grade({ sampleId } = {}) {
      const baked = demoData.samples.find((s) => s.id === sampleId);
      if (!baked) {
        throw new Error(`No baked result for sample "${sampleId}". In Demo mode, grade one of the provided sample devices, or switch to Live mode to grade your own photo.`);
      }
      return baked.result;
    },
  };
}

/* ------------------------------------------------------------------ *
 * Live mode — call an Ollama vision model. Robust JSON extraction.
 * ------------------------------------------------------------------ */

/** Strip a data-URL prefix ("data:image/png;base64,") → bare base64 that Ollama expects. */
function toBareBase64(dataUrlOrB64) {
  const s = String(dataUrlOrB64 || '');
  const comma = s.indexOf(',');
  return s.startsWith('data:') && comma !== -1 ? s.slice(comma + 1) : s;
}

async function ollamaVision(endpoint, prompt, imageB64) {
  let res;
  try {
    res = await fetch(`${endpoint.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        images: [toBareBase64(imageB64)],
        stream: false,
        format: 'json',
        options: { temperature: 0 }, // determinism (consistency acceptance criterion)
      }),
    });
  } catch {
    // fetch() throws a bare "Failed to fetch" TypeError for any network-level failure — surface
    // something a non-technical user can act on instead of a raw stack trace.
    throw new Error(`Can't reach Ollama at ${endpoint} — make sure \`ollama serve\` is running and a vision model is pulled (\`ollama pull ${OLLAMA_MODEL}\`), or switch back to Demo mode.`);
  }
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status} — is \`ollama serve\` running with a vision model (\`${OLLAMA_MODEL}\`) pulled?`);
  const data = await res.json();
  return data.response;
}

function parseJsonLoose(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const match = String(text).match(/\{[\s\S]*\}/);
  if (match) { try { return JSON.parse(match[0]); } catch { /* fall through */ } }
  throw new Error('The vision model did not return parseable JSON. Try a stronger VLM (e.g. qwen2-vl) or switch to Demo mode.');
}

/** Coerce a loose model object into the GradeResult shape (defensive — small VLMs are sloppy). */
function coerceGradeResult(obj) {
  const validGrades = new Set(RUBRIC.gradeClasses.map((g) => g.class));
  const gradeClass = validGrades.has(obj.gradeClass) ? obj.gradeClass : 'Recycle'; // unknown → safest
  const detectedIssues = Array.isArray(obj.detectedIssues)
    ? obj.detectedIssues
        .filter((i) => i && i.type)
        .map((i) => ({ type: String(i.type), severity: i.severity || 'minor', note: i.note || '' }))
    : [];
  return {
    gradeClass,
    confidence: typeof obj.confidence === 'number' ? obj.confidence : null,
    detectedIssues,
    triage: obj.triage || null, // ignored by triage.js except for agreement display
    evidence: typeof obj.evidence === 'string' ? obj.evidence : '',
    reshootNeeded: !!obj.reshootNeeded,
  };
}

function liveAdapter(endpoint) {
  return {
    mode: MODES.LIVE,
    async grade({ imageB64 } = {}) {
      if (!imageB64) throw new Error('Live mode needs a captured image. Upload a photo or use the webcam first.');
      const raw = await ollamaVision(endpoint, PROMPTS.grade(), imageB64);
      return coerceGradeResult(parseJsonLoose(raw));
    },
  };
}

/**
 * Factory. `getGrader('demo', {demoData})` or `getGrader('live', {endpoint})`.
 */
export function getGrader(mode = MODES.DEMO, { demoData, endpoint = OLLAMA_DEFAULT } = {}) {
  if (mode === MODES.LIVE) return liveAdapter(endpoint);
  if (!demoData) throw new Error('demo mode requires demoData');
  return demoAdapter(demoData);
}
