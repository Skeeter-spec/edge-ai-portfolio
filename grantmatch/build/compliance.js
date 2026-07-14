/**
 * compliance.js — GrantMatch's verification engine. THE differentiator.
 *
 * The portfolio thesis is "verifiable tools, not AI wrappers." A wrapper asks an LLM
 * "is the draft compliant?" and trusts the answer. This module does the opposite: it takes
 * the LLM's structured claims and *independently re-checks each one against the source text*
 * in plain, inspectable JavaScript. Nothing here calls an LLM — it only verifies.
 *
 * Two grounding guarantees, both enforced here (see 01-grantmatch acceptance criteria):
 *   1. Every extracted requirement's `sourceSpan` must be a verbatim substring of the RFP.
 *   2. Every "met"/"partial" compliance claim's `evidence` must be a verbatim substring of the DRAFT.
 * A claim that fails grounding is never shown as green — it is downgraded and flagged, so the
 * tool cannot fabricate coverage.
 *
 * Data shapes (interface contract, from the app README):
 *   Requirement      { id, text, type, mandatory, sourceSpan }
 *   ComplianceResult { requirementId, status: "met"|"partial"|"missing", evidence, gapNote }
 */

/**
 * Normalize text for tolerant-but-honest substring matching: collapse whitespace, lowercase,
 * strip smart quotes / stray punctuation spacing. We do NOT paraphrase or fuzzy-match — the
 * match must still be the same words in the same order, just insensitive to formatting noise.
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
 * @returns {{grounded:boolean, index:number}} index is into the normalized source, -1 if absent.
 */
export function isGrounded(claim, sourceText) {
  const c = normalize(claim);
  if (!c) return { grounded: false, index: -1 };
  const src = normalize(sourceText);
  const idx = src.indexOf(c);
  return { grounded: idx !== -1, index: idx };
}

/**
 * Validate extracted requirements: each mandatory requirement's sourceSpan must actually
 * appear in the RFP. Flags any requirement whose quote can't be found (a fabricated citation).
 * @param {Array} requirements
 * @param {string} rfpText
 * @returns {Array} requirements augmented with { spanVerified:boolean }
 */
export function validateRequirementSpans(requirements, rfpText) {
  return requirements.map((r) => ({
    ...r,
    spanVerified: isGrounded(r.sourceSpan, rfpText).grounded,
  }));
}

/**
 * The core check. For each requirement, take the LLM's ComplianceResult and independently
 * verify it against the draft. A "met"/"partial" whose evidence is NOT a real draft substring
 * is downgraded to `unverified` — never shown green. Missing stays missing.
 *
 * @param {Array}  requirements       Requirement[]        (extractor output)
 * @param {Array}  results            ComplianceResult[]   (checker output)
 * @param {string} draftText          the current draft narrative
 * @returns {Array} verified rows: { ...requirement, status, claimedStatus, evidence, gapNote,
 *                                    groundingVerified, verificationNote }
 */
export function verifyCompliance(requirements, results, draftText) {
  const byId = new Map(results.map((r) => [r.requirementId, r]));

  return requirements.map((req) => {
    const res = byId.get(req.id) || { status: 'missing', evidence: '', gapNote: 'No result returned for this requirement.' };
    const claimedStatus = res.status;
    let status = res.status;
    let groundingVerified = true;
    let verificationNote = '';

    if (status === 'met' || status === 'partial') {
      const g = isGrounded(res.evidence, draftText);
      if (!g.grounded) {
        // The LLM claimed coverage but its quoted evidence isn't in the draft. Refuse to trust it.
        status = 'unverified';
        groundingVerified = false;
        verificationNote = 'Claimed coverage, but the cited evidence is not a verbatim quote from the draft — downgraded (possible hallucination).';
      } else {
        verificationNote = 'Evidence verified as a verbatim quote from the draft.';
      }
    } else {
      // status === 'missing' (or unknown) — nothing to ground, this is an honest gap.
      verificationNote = 'Marked as a gap; no coverage claimed.';
    }

    return {
      ...req,
      status,
      claimedStatus,
      evidence: res.evidence || '',
      gapNote: res.gapNote || '',
      groundingVerified,
      verificationNote,
    };
  });
}

/**
 * Roll verified rows up into the headline numbers a grants director actually reads.
 * Coverage counts only genuinely-met mandatory requirements; unverified never counts as covered.
 * @param {Array} verifiedRows  output of verifyCompliance()
 */
export function summarize(verifiedRows) {
  const mandatory = verifiedRows.filter((r) => r.mandatory);
  const count = (rows, s) => rows.filter((r) => r.status === s).length;

  const met = count(mandatory, 'met');
  const partial = count(mandatory, 'partial');
  const missing = count(mandatory, 'missing');
  const unverified = count(mandatory, 'unverified');
  const total = mandatory.length;

  return {
    total,
    met,
    partial,
    missing,
    unverified,
    // "Ready to submit" only when every mandatory requirement is genuinely met.
    coveragePct: total ? Math.round((met / total) * 100) : 0,
    submittable: total > 0 && met === total,
    // Anything a human must act on before submitting.
    openBlockers: mandatory.filter((r) => r.status !== 'met'),
    fabricationsCaught: verifiedRows.filter((r) => !r.groundingVerified).length,
  };
}

/**
 * Full pipeline glue for the app: validate spans, verify compliance, summarize.
 * Kept pure (no DOM, no LLM) so the acceptance-criteria tests can call it directly.
 */
export function runComplianceCheck({ requirements, results, rfpText, draftText }) {
  const withSpans = validateRequirementSpans(requirements, rfpText);
  const verified = verifyCompliance(withSpans, results, draftText);
  const summary = summarize(verified);
  return { rows: verified, summary };
}
