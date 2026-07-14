/**
 * rubric.js — ReClaim Vision's grading standard. THE IP.
 *
 * The portfolio thesis is "verifiable tools, not AI wrappers." A wrapper asks a vision model
 * "what grade is this laptop?" and trusts the answer. ReClaim instead grades against a
 * *versioned, human-readable rubric grounded in real, published refurbishment standards*, and
 * the triage/safety logic (triage.js) re-derives the decision deterministically. Swapping the
 * standard is a data edit here, not a code change — exactly the fab-inspection discipline
 * (a documented, auditable spec) pointed at a donation warehouse.
 *
 * PROVENANCE (see research/refurb-grading-standards.md for verbatim source quotes + URLs):
 *   - Cosmetic grade tiers A/B/C synthesized from the industry-consensus 3-tier scale used by
 *     Dell Refurbished, CompuCycle (C-field), Reboot IT, GreenWave, RefurbMe, Affordable Computers.
 *   - "Recycle / Materials Recovery" tier + the blocking conditions from SERI R2v3 (reuse-first
 *     hierarchy + Appendix B data-sanitization requirement) and CompuCycle C1–C2 ("for materials recovery").
 *   All grade language paraphrases those public standards; this is a portfolio artifact, not an
 *   official certification.
 *
 * Interface contract (from 07-reclaim-vision/README.md):
 *   Rubric { version, standard, gradeClasses:[{class,definition,triage}], issueTypes:[...] }
 *   GradeResult { gradeClass, confidence, detectedIssues:[{type,severity,note}],
 *                 triage, evidence, reshootNeeded }
 */

/** Severity ordering, lowest → highest. Used by triage.js to clamp reported severity up to the
 *  rubric floor (a model must never be able to downgrade a cracked screen below "blocking"). */
export const SEVERITY_ORDER = ['minor', 'major', 'blocking'];

export const RUBRIC = {
  version: '1.0.0',
  standard: {
    name: 'ReClaim coarse refurbishment grade — grounded in industry A/B/C cosmetic tiers + SERI R2v3 reuse rules',
    basis: ['Dell Refurbished cosmetic grades', 'CompuCycle cosmetic/functional grading', 'Reboot IT', 'SERI R2v3 (reuse hierarchy + Appendix B data sanitization)'],
    note: 'Portfolio artifact synthesizing public standards; not an official certification. See research/refurb-grading-standards.md for sources.',
    accessed: '2026-07-13',
  },

  /**
   * Coarse grade classes (kept to 4 on purpose — coarse classes make human/model agreement
   * measurable, per the acceptance criteria). `triage` is the DEFAULT decision for a clean device
   * of this grade; triage.js may override it downward when blocking issues are present (never upward).
   */
  gradeClasses: [
    {
      class: 'A',
      label: 'Excellent — near-mint',
      definition: 'Near-new appearance: no visible scratches, dents, or cracks on screen or housing. All ports/keys intact. Deploy-ready after a standard data wipe.',
      cosmetic: 'No visible wear to minimal light marks.',
      triage: 'refurbish',
      source: 'Dell Grade A / CompuCycle C6–C8 / Reboot IT Grade A',
    },
    {
      class: 'B',
      label: 'Good — light wear',
      definition: 'Obvious but minor cosmetic wear: light scratches, a few small dents/scuffs, some key shine. All hardware functional. Fully reusable.',
      cosmetic: 'Light scratches, 1–3 small dents, readable keys.',
      triage: 'refurbish',
      source: 'Dell Grade B / RefurbMe Grade B / Reboot IT Grade B',
    },
    {
      class: 'C',
      label: 'Fair — heavy wear',
      definition: 'Heavy cosmetic wear: multiple scratches/dents, discoloration, possibly worn or missing trim. Hardware still functional. Lowest reusable tier (budget/backup use).',
      cosmetic: 'Multiple scratches/dents, faded keys, minor non-structural trim loss.',
      triage: 'refurbish',
      source: 'RefurbMe/GreenCitizen Grade C / CompuCycle C3 / Affordable Computers Grade C',
    },
    {
      class: 'Recycle',
      label: 'Materials recovery — not reusable',
      definition: 'Inoperable or unsafe to reuse: major hardware failure, shattered/unrepairable display, hazardous condition, or a device whose data-bearing media cannot be sanitized. Route to parts harvest or materials recovery, not resale.',
      cosmetic: 'Structural damage: cracked casing/screen, missing major components.',
      triage: 'recycle',
      source: 'SERI R2v3 (reuse-first; Appendix B sanitization) / CompuCycle C1–C2 "for materials recovery"',
    },
  ],

  /**
   * Recognized issue types. `minSeverity` is the FLOOR triage.js clamps a detected issue up to —
   * the rubric's guarantee that certain defects can never be treated as trivial, no matter what
   * the model reports. `hazardous:true` means the device is unsafe to hand-harvest → recycle whole.
   */
  issueTypes: [
    { type: 'cracked-screen',        label: 'Cracked / shattered screen',   minSeverity: 'blocking', hazardous: false, note: 'Display integrity gone; not deploy-ready. Salvageable for parts.' },
    { type: 'missing-drive',         label: 'Storage drive missing',         minSeverity: 'major',    hazardous: false, note: 'No boot media; harvestable, but cannot ship as-is.' },
    { type: 'missing-ram',           label: 'RAM missing',                   minSeverity: 'major',    hazardous: false, note: 'Incomplete; add RAM to refurbish or harvest.' },
    { type: 'missing-component',     label: 'Major component missing/broken', minSeverity: 'blocking', hazardous: false, note: 'Keyboard, board connector, or similar critical part gone.' },
    { type: 'dead-board',            label: 'No power / dead logic board',   minSeverity: 'blocking', hazardous: false, note: 'Core failure; harvest usable parts.' },
    { type: 'data-sanitization-fail',label: 'Drive cannot be wiped',         minSeverity: 'blocking', hazardous: true,  note: 'R2v3 Appendix B: data-bearing media that cannot be sanitized must be destroyed, not reused.' },
    { type: 'swelling-battery',      label: 'Swollen / damaged battery',     minSeverity: 'blocking', hazardous: true,  note: 'Fire risk. Do not reuse or hand-harvest; route to hazardous recovery.' },
    { type: 'corrosion',             label: 'Corrosion',                     minSeverity: 'major',    hazardous: true,  note: 'Contact/board corrosion; unreliable and potentially hazardous.' },
    { type: 'liquid-damage',         label: 'Liquid damage',                 minSeverity: 'blocking', hazardous: true,  note: 'Internal corrosion likely; unsafe/unreliable to reuse.' },
    { type: 'mold',                  label: 'Mold / contamination',          minSeverity: 'blocking', hazardous: true,  note: 'Biohazard; do not hand-handle for reuse.' },
    { type: 'dented-chassis',        label: 'Dented chassis',                minSeverity: 'minor',    hazardous: false, note: 'Cosmetic unless structural.' },
    { type: 'scratches',             label: 'Surface scratches',             minSeverity: 'minor',    hazardous: false, note: 'Cosmetic wear only.' },
    { type: 'worn-keys',             label: 'Worn / faded keys',             minSeverity: 'minor',    hazardous: false, note: 'Cosmetic; keys still functional.' },
    { type: 'discoloration',         label: 'Discoloration / staining',      minSeverity: 'minor',    hazardous: false, note: 'Cosmetic wear only.' },
  ],
};

/** Convenience lookups (built once). */
export const GRADE_BY_CLASS = new Map(RUBRIC.gradeClasses.map((g) => [g.class, g]));
export const ISSUE_BY_TYPE = new Map(RUBRIC.issueTypes.map((i) => [i.type, i]));

/** The set of valid triage decisions, in escalating "severity of outcome" order. */
export const TRIAGE_DECISIONS = ['refurbish', 'harvest', 'recycle'];
