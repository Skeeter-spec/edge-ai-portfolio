/**
 * triage.js — ReClaim Vision's verification engine. THE differentiator.
 *
 * The portfolio thesis is "verifiable tools, not AI wrappers." A wrapper would let the vision
 * model output a final "refurbish / recycle" call and trust it. This module does the opposite:
 * it takes the model's structured observations (grade + detected issues) and *re-derives the
 * decision deterministically from the rubric*, in plain inspectable JavaScript. Nothing here
 * calls a model — it only verifies and decides.
 *
 * Two guarantees, both enforced here (see 07-reclaim-vision acceptance criteria):
 *   1. SAFETY RULE — a device with any *blocking* defect can never be graded "refurbish."
 *      No matter what grade or triage the model returned, a blocking issue forces harvest/recycle.
 *   2. RUBRIC FLOOR — each detected issue's severity is clamped UP to the rubric's minSeverity for
 *      that issue type (rubric.js). The model can flag "cracked-screen: minor"; the rubric says a
 *      cracked screen is at least "blocking," and the rubric wins. The safety of the tool does not
 *      depend on the model being honest about severity — only on it *spotting the defect*.
 *
 * Data shapes (interface contract, from the app README):
 *   GradeResult { gradeClass, confidence, detectedIssues:[{type,severity,note}], triage, evidence, reshootNeeded }
 */

import { RUBRIC, GRADE_BY_CLASS, ISSUE_BY_TYPE, SEVERITY_ORDER } from './rubric.js';

const sevRank = (s) => {
  const i = SEVERITY_ORDER.indexOf(s);
  return i === -1 ? 0 : i; // unknown severity treated as lowest; the rubric floor still applies
};
const maxSeverity = (a, b) => (sevRank(a) >= sevRank(b) ? a : b);

/**
 * Clamp a single detected issue against the rubric: raise its severity to at least the rubric's
 * floor for that type, and stamp on whether the type is hazardous. Unknown types pass through
 * unchanged but are marked `unknownType` so nothing is silently trusted.
 * @returns augmented issue { type, severity, note, hazardous, clampedFrom, unknownType }
 */
export function normalizeIssue(issue) {
  const def = ISSUE_BY_TYPE.get(issue.type);
  if (!def) {
    return { ...issue, hazardous: false, clampedFrom: null, unknownType: true };
  }
  const floored = maxSeverity(issue.severity || 'minor', def.minSeverity);
  return {
    ...issue,
    severity: floored,
    hazardous: !!def.hazardous,
    clampedFrom: floored !== issue.severity ? (issue.severity || 'minor') : null,
    unknownType: false,
    label: def.label,
  };
}

/** Normalize every detected issue. */
export function normalizeIssues(detectedIssues = []) {
  return detectedIssues.map(normalizeIssue);
}

/**
 * The core decision. Given a grade class and the model's detected issues, return the triage
 * decision the RUBRIC dictates — never trusting the model's own `triage` field.
 *
 * Logic (all derived from rubric.js grade defaults + issue floors):
 *   - Start from the grade's default triage (A/B/C → refurbish, Recycle → recycle).
 *   - If any HAZARDOUS issue (any severity) → recycle (unsafe to reuse or hand-harvest — e.g. corrosion
 *     is only "major" but still hazardous, so it must not ship or be hand-harvested).
 *   - Else if any blocking issue → harvest (parts have value), unless the grade already says recycle.
 *   - Non-blocking, non-hazardous issues never force a downgrade (cosmetic wear is what A/B/C encodes).
 *   - SAFETY RULE: whenever a blocking OR hazardous issue pushed us off "refurbish", flag safetyEnforced.
 *
 * @returns { decision, base, safetyEnforced, hazardous, worstSeverity, reasons:[] }
 */
export function decideTriage(gradeClass, normalizedIssues) {
  const grade = GRADE_BY_CLASS.get(gradeClass);
  const base = grade ? grade.triage : 'recycle'; // unknown grade → safest default
  const reasons = [];

  const blocking = normalizedIssues.filter((i) => i.severity === 'blocking');
  const hazardous = normalizedIssues.filter((i) => i.hazardous); // any severity — hazardous is unsafe regardless
  const worstSeverity = normalizedIssues.reduce((w, i) => maxSeverity(w, i.severity), 'minor');

  let decision = base;

  if (!grade) {
    reasons.push(`Unrecognized grade "${gradeClass}" — defaulting to recycle for safety.`);
  }

  if (hazardous.length) {
    decision = 'recycle';
    reasons.push(`Hazardous defect (${hazardous.map((i) => i.type).join(', ')}) — route to materials/hazardous recovery, do not reuse or hand-harvest.`);
  } else if (blocking.length) {
    if (base === 'recycle') {
      decision = 'recycle';
      reasons.push(`Grade ${gradeClass} is already materials-recovery; blocking defect confirms recycle.`);
    } else {
      decision = 'harvest';
      reasons.push(`Blocking defect (${blocking.map((i) => i.type).join(', ')}) prevents whole-unit refurbish — harvest usable parts.`);
    }
  } else {
    reasons.push(`No blocking defects; decision follows grade ${gradeClass} → ${base}.`);
  }

  // The safety guarantee, made explicit: did a blocking OR hazardous defect override a would-be refurbish?
  const safetyEnforced = base === 'refurbish' && decision !== 'refurbish' && (blocking.length > 0 || hazardous.length > 0);
  if (safetyEnforced) {
    reasons.push('SAFETY RULE ENFORCED: a blocking or hazardous defect was present, so this device was NOT graded "refurbish" regardless of cosmetic grade.');
  }

  return {
    decision,
    base,
    safetyEnforced,
    hazardous: hazardous.length > 0,
    worstSeverity,
    reasons,
  };
}

/**
 * Full verification pass for one photo. Takes the raw model GradeResult, re-derives everything
 * deterministically, and returns a VERIFIED result the UI renders. Pure (no DOM, no model) so the
 * acceptance-criteria tests call it directly.
 *
 * A `reshootNeeded` result (from the quality gate upstream, or flagged by the model) short-circuits:
 * we never emit a confident grade for an ungradeable photo.
 *
 * @param {object} gradeResult  the model/demo output (GradeResult shape)
 * @returns verified { gradeClass, gradeLabel, confidence, issues, triage, modelTriage,
 *                     triageAgreed, safetyEnforced, evidence, reshootNeeded, reasons, worstSeverity }
 */
export function verifyGrade(gradeResult) {
  const {
    gradeClass,
    confidence = null,
    detectedIssues = [],
    triage: modelTriage = null,
    evidence = '',
    reshootNeeded = false,
  } = gradeResult || {};

  if (reshootNeeded) {
    return {
      reshootNeeded: true,
      gradeClass: null,
      triage: null,
      issues: [],
      evidence,
      reasons: ['Photo failed the quality gate (blurry/dark/too small) — re-shoot before grading.'],
    };
  }

  const issues = normalizeIssues(detectedIssues);
  const t = decideTriage(gradeClass, issues);
  const grade = GRADE_BY_CLASS.get(gradeClass);

  return {
    reshootNeeded: false,
    gradeClass,
    gradeLabel: grade ? grade.label : `Unknown (${gradeClass})`,
    gradeDefinition: grade ? grade.definition : '',
    confidence,
    issues,
    triage: t.decision,               // the AUTHORITATIVE, rubric-derived decision
    modelTriage,                      // what the model claimed (shown for transparency/audit)
    triageAgreed: modelTriage === t.decision,
    safetyEnforced: t.safetyEnforced,
    hazardous: t.hazardous,
    worstSeverity: t.worstSeverity,
    evidence,
    reasons: t.reasons,
  };
}

/**
 * Apply a human override to a verified result — but the SAFETY RULE still holds: a volunteer may
 * downgrade a decision (be more cautious) but may NOT override a device with a blocking defect back
 * up to "refurbish." Trust flows one way. Returns { result, applied, blocked, message }.
 */
export function applyOverride(verified, desiredDecision) {
  if (verified.reshootNeeded) {
    return { result: verified, applied: false, blocked: false, message: 'Nothing to override: reshoot the photo first.' };
  }
  const hasBlockingOrHazard = verified.issues.some((i) => i.severity === 'blocking' || i.hazardous);
  if (desiredDecision === 'refurbish' && hasBlockingOrHazard) {
    return {
      result: verified,
      applied: false,
      blocked: true,
      message: 'Override blocked: this device has a blocking or hazardous defect, so it cannot be marked "refurbish." The safety rule holds even for a human override.',
    };
  }
  return {
    result: { ...verified, triage: desiredDecision, overridden: true },
    applied: true,
    blocked: false,
    message: `Decision overridden to "${desiredDecision}" by a human reviewer.`,
  };
}

/** Roll a batch of verified results into the numbers a warehouse lead reads (case-study dashboard). */
export function summarizeBatch(verifiedResults) {
  const counts = { refurbish: 0, harvest: 0, recycle: 0, reshoot: 0 };
  let safetyCatches = 0;
  for (const v of verifiedResults) {
    if (v.reshootNeeded) counts.reshoot++;
    else counts[v.triage] = (counts[v.triage] || 0) + 1;
    if (v.safetyEnforced) safetyCatches++;
  }
  const graded = verifiedResults.length - counts.reshoot;
  return {
    total: verifiedResults.length,
    graded,
    counts,
    safetyCatches,
    reusablePct: graded ? Math.round((counts.refurbish / graded) * 100) : 0,
    rubricVersion: RUBRIC.version,
  };
}
