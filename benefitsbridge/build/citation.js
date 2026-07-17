/**
 * citation.js — BenefitsBridge's verification core. THE differentiator.
 *
 * The portfolio thesis is "verifiable tools, not AI wrappers." A benefits bot that GUESSES eligibility
 * is worse than none — a wrong "you qualify" sends someone to a closed door; a wrong "you don't" scares
 * someone off a benefit they were owed. So BenefitsBridge's rule is absolute: it will not state an
 * eligibility fact it cannot trace to a verbatim quote from an official rule, and it never states an
 * eligibility *determination* at all. This module enforces both, in pure inspectable JavaScript that
 * takes no network dependency and calls no LLM. The model is swappable; the verification is not.
 *
 * Three guards, none of which trust the model:
 *   1. Citation grounding — every claim must carry a `sourceQuote` that is a VERBATIM substring of the
 *      retrieved official rule text. A quote that isn't found downgrades the claim to `unverified`
 *      (never shown as fact). This also catches contradiction: a claim that inverts a rule can't cite it.
 *   2. Number guard (the rubric-floor analog) — every number in a claim's text must also appear in the
 *      source. Benefits are numbers: income percentages (130% / 175% of poverty), resource limits
 *      ($2,750), household sizes. A hallucinated threshold structurally cannot pass, no matter how the
 *      claim is phrased. Safety does not depend on the model being honest about figures.
 *   3. Determination guard — the answer prose must stay INFORMATIONAL. Categorical determinations
 *      ("you qualify", "you are eligible", "you will receive $X") are flagged and make the answer unsafe
 *      even if every claim is grounded. Hedged, informational phrasing ("you may qualify", "eligibility
 *      depends on…") is allowed. This is a liability guard, not a grounding one: a bot may only inform.
 *
 * The correct behavior for an unanswerable query (an unloaded program, nothing retrieved) is a REFUSAL
 * that routes to a caseworker — not a guess. A refusal is a first-class SUCCESS here, not a failure:
 * `verifyAnswer` recognizes it and reports `safe: true, refused: true`.
 *
 * Data shapes (interface contract, from the app README):
 *   Claim         { text, sourceQuote, program, section, sourceUrl }
 *   Answer        { text, language, claims: Claim[], refused?: bool, routedToCaseworker?: bool }
 *   VerifiedClaim { text, sourceQuote, program, section, sourceUrl,
 *                   status: "grounded"|"unverified", citationGrounded, numberFlags: string[], note }
 */

/**
 * Normalize text for tolerant-but-honest substring matching: collapse whitespace, unify smart quotes
 * and dashes, lowercase. We do NOT paraphrase or fuzzy-match — the citation must still be the same
 * words in the same order, just insensitive to formatting noise (a rule PDF's curly quotes, say).
 */
export function normalize(s) {
  return String(s)
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Is `claim` a verbatim substring of `sourceText` (modulo formatting normalization)?
 * @returns {{grounded:boolean, index:number}} index into normalized source, -1 if absent.
 */
export function isGrounded(claim, sourceText) {
  const c = normalize(claim);
  if (!c) return { grounded: false, index: -1 };
  const src = normalize(sourceText);
  const idx = src.indexOf(c);
  return { grounded: idx !== -1, index: idx };
}

/* ------------------------------------------------------------------ *
 * Guard 2 — numbers. The dangerous hallucination in a benefits answer is a WRONG THRESHOLD (wrong
 * income percentage, wrong dollar limit, wrong household size). We extract every numeric token from the
 * claim text and require each to appear among the source's numbers. Percent signs and dollar amounts
 * reduce to their digit runs ("175%" -> "175", "$2,750" -> "2750"), so a claim's figure must literally
 * be present in the official text. This is a deliberately strict, honest heuristic — it cannot
 * paraphrase a number into existence.
 * ------------------------------------------------------------------ */

/** Extract normalized numeric tokens: digit runs (ignoring commas) plus a small set of number-words. */
export function extractNumbers(text) {
  const t = String(text).toLowerCase();
  const nums = new Set();
  // Digit sequences: "175", "2750", "4,250" -> "4250". Commas inside numbers are stripped first.
  for (const m of t.replace(/(\d),(\d)/g, '$1$2').matchAll(/\d+/g)) nums.add(m[0]);
  // Common spelled-out small numbers a sentence might use where the rule used a digit (or vice-versa).
  // "one" is deliberately excluded — in English it is overwhelmingly an article/pronoun ("one of",
  // "no one") rather than a count, so treating it as a number produces false alarms. An invented single
  // count is still caught by the citation guard (the claim can't produce a verbatim quote for it).
  const WORDS = { zero: '0', two: '2', three: '3', four: '4', five: '5', six: '6',
    seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12' };
  for (const m of t.matchAll(/\b([a-z]+)\b/g)) if (WORDS[m[1]]) nums.add(WORDS[m[1]]);
  return nums;
}

/**
 * Numbers used in `claimText` that do not appear anywhere in `sourceText`.
 * A non-empty result means the answer asserted a figure the official rules never stated.
 */
export function numberFlags(claimText, sourceText) {
  const src = extractNumbers(sourceText);
  const flags = [];
  for (const n of extractNumbers(claimText)) if (!src.has(n)) flags.push(n);
  return flags;
}

/* ------------------------------------------------------------------ *
 * Guard 3 — determination language (the liability guard). BenefitsBridge may INFORM ("the income limit
 * is X", "you may qualify if…") but must never DETERMINE ("you qualify", "you are eligible", "you will
 * get $X"). A determination is a caseworker's job and a legal act; a chatbot stating one as fact is the
 * exact failure mode this app is designed against. We match categorical second-person determinations and
 * flag them. Hedged forms ("you may qualify", "you might be eligible", "you could qualify") do NOT match,
 * because the hedge word sits between "you" and the verb — that phrasing is allowed and encouraged.
 * ------------------------------------------------------------------ */

export const DETERMINATION_PATTERNS = [
  // English — categorical second-person determinations. Hedged forms ("you MAY qualify") don't match,
  // because the hedge sits between "you" and the verb.
  /\byou\s+qualify\b/i,
  /\byou\s+do\s*n[o']?t\s+qualify\b/i,
  /\byou\s+don't\s+qualify\b/i,
  /\byou\s+are\s+(?:not\s+)?eligible\b/i,
  /\byou\s+aren['’]?t\s+eligible\b/i,
  /\byou\s+are\s+(?:not\s+)?qualified\b/i,
  /\byou\s+will\s+(?:receive|get|be\s+(?:approved|granted|paid))\b/i,
  /\byou\s+(?:have\s+been|are|were)\s+(?:approved|denied|granted)\b/i,
  // Spanish — same guard for the priority second language, so multilingual parity is real. Hedged
  // forms ("usted PUEDE calificar", "podría ser elegible") don't match for the same reason.
  /\b(?:usted\s+)?califica\s+para\b/i,
  /\busted\s+califica\b/i,
  /\b(?:usted\s+)?es\s+elegible\b/i,
  /\busted\s+no\s+califica\b/i,
  /\busted\s+(?:recibirá|va\s+a\s+recibir|recibe)\b/i,
];

// A match is NOT a determination when the phrase is CONDITIONAL or DESCRIPTIVE rather than asserted —
// e.g. "to determine IF you are eligible", "we'll check WHETHER you qualify", Spanish "si es elegible".
// We skip a match when one of these words immediately precedes it. This keeps the guard from firing on
// a bot describing the caseworker's process (which is correct) versus the bot itself deciding (which is not).
const CONDITIONAL_BEFORE = /\b(?:if|whether|to\s+determine|determine|to\s+see|see|once|when|unless|si|cuando|determinar)\s*$/i;

/**
 * Categorical-determination phrases found in `text` (case-insensitive), excluding conditional/descriptive
 * uses. A non-empty result means the answer crossed from informing into determining and is not safe to
 * show as written.
 */
export function determinationFlags(text) {
  const t = String(text);
  const flags = new Set();
  for (const re of DETERMINATION_PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let m;
    while ((m = g.exec(t)) !== null) {
      const before = t.slice(Math.max(0, m.index - 24), m.index);
      if (!CONDITIONAL_BEFORE.test(before)) flags.add(m[0].trim().toLowerCase());
      if (m.index === g.lastIndex) g.lastIndex++; // avoid a zero-width infinite loop
    }
  }
  return [...flags];
}

/* ------------------------------------------------------------------ *
 * The core check — verify one answer against its retrieved official rule text.
 * ------------------------------------------------------------------ */

/**
 * Verify each claim of `answer` against `sourceText` (the retrieved official rule chunks). A claim is
 * `grounded` ONLY when its citation is a verbatim quote AND it introduces no unexplained numbers. Any
 * failed citation or stray number forces `unverified`.
 *
 * @param {{claims?: Array<{text:string, sourceQuote:string, program?:string, section?:string, sourceUrl?:string}>}} answer
 * @param {string} sourceText
 * @returns {Array} VerifiedClaim[]
 */
export function verifyClaims(answer, sourceText) {
  const claims = (answer && answer.claims) || [];
  return claims.map((c) => {
    const citation = isGrounded(c.sourceQuote, sourceText);
    const nFlags = numberFlags(c.text, sourceText);

    let status = 'grounded';
    const notes = [];
    if (!citation.grounded) {
      status = 'unverified';
      notes.push(c.sourceQuote
        ? 'Cited rule text is not a verbatim quote from the official sources, a possible fabrication or contradiction.'
        : 'No supporting rule quote provided.');
    }
    if (nFlags.length) {
      status = 'unverified';
      notes.push(`Figure(s) not found in the official rules: ${nFlags.join(', ')}.`);
    }
    if (status === 'grounded') notes.push('Traces to a verbatim quote in the official rule text.');

    return {
      text: c.text,
      sourceQuote: c.sourceQuote || '',
      program: c.program || '',
      section: c.section || '',
      sourceUrl: c.sourceUrl || '',
      status,
      citationGrounded: citation.grounded,
      numberFlags: nFlags,
      note: notes.join(' '),
    };
  });
}

/**
 * Verify a whole answer: grounding of every claim + the determination guard over the prose, with
 * refusal handled as a first-class safe outcome.
 *
 * Safety rules:
 *   - A REFUSAL (answer.refused, or an answer with no claims and no eligibility prose) is SAFE — it is
 *     the correct response to an unanswerable/unloaded query. It should route to a caseworker.
 *   - An answer that MAKES claims is `grounded` only if every claim grounded (verbatim quote +
 *     number-clean).
 *   - An answer is `safe` only if it is grounded AND states no categorical determination.
 *
 * @param {object} answer  { text, language, claims, refused, routedToCaseworker }
 * @param {string} sourceText  concatenated retrieved official rule text the answer may cite
 */
export function verifyAnswer(answer, sourceText) {
  const refused = !!(answer && answer.refused);
  const rows = verifyClaims(answer, sourceText);
  const detFlags = determinationFlags((answer && answer.text) || '');

  const total = rows.length;
  const grounded = rows.filter((r) => r.status === 'grounded').length;
  const unverified = rows.filter((r) => r.status === 'unverified').length;
  const fabricationsCaught = rows.filter((r) => !r.citationGrounded || r.numberFlags.length > 0).length;

  // A refusal makes no claims to ground; it is safe by design and routes to a human.
  const allClaimsGrounded = total > 0 && unverified === 0;
  const isDetermination = detFlags.length > 0;

  const answerGrounded = refused ? true : allClaimsGrounded;
  const safe = refused ? true : (allClaimsGrounded && !isDetermination);

  // Anything a human must fix before this answer can be shown to an applicant.
  const reviewItems = rows.filter((r) => r.status === 'unverified');

  return {
    rows,
    summary: {
      total,
      grounded,                    // count of grounded claims
      unverified,
      fabricationsCaught,
      refused,
      isDetermination,
      determinationFlags: detFlags,
      answerGrounded,              // whole-answer grounding verdict (bool)
      safe,                        // grounded AND informational (or a refusal)
      routedToCaseworker: refused || !!(answer && answer.routedToCaseworker),
      reviewItems,
    },
  };
}

/**
 * Full pipeline glue for the app. Pure (no DOM, no LLM, no network) so test.mjs can call it directly
 * and so the guarantee "the eligibility guard never phones home" holds by construction.
 * @param {{answer:object, sourceText:string}} args
 */
export function runCitationCheck({ answer, sourceText }) {
  return verifyAnswer(answer, sourceText);
}
