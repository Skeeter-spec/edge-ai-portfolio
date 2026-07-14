/**
 * demo-data.js — pre-baked REAL outputs for GrantMatch demo mode.
 *
 * Provenance & fidelity:
 *   - rfpText is a faithful plain-text rendering of a PUBLIC RFP: the Community Foundation for
 *     Brevard's 2026 Competitive Grant Guidelines (source_url below). Requirement sentences are
 *     copied verbatim so every requirement.sourceSpan is a genuine substring of rfpText.
 *   - requirements[] is the extraction output. Each sourceSpan is a verbatim quote from rfpText.
 *   - corpus[] and draft are SYNTHETIC (a fictional applicant, "Indian River Youth Literacy
 *     Coalition") — portfolio data-safety rule: never a real client's material. The draft
 *     deliberately covers 10 of 14 requirements and omits 4, so the compliance table shows real
 *     red/green and the scorecard reads "not ready."
 *   - complianceResults[] evidence strings are verbatim substrings of `draft` — so compliance.js's
 *     live grounding check passes for every "met" claim (fabricationsCaught = 0 in the honest case).
 *
 * The point of "demo mode": a visitor with no Ollama still sees the REAL verification engine run
 * live (compliance.js re-checks all of this against the source text in their browser).
 */

const rfpText = `Community Foundation for Brevard — Competitive Grant Guidelines (2026 Cycle)

Eligible Organizations
Nonprofit organizations serving Brevard County, legally chartered and registered in the State of Florida and in possession of a determination letter from the IRS declaring the organization a public charity, exempt from federal income tax under section 501(c)(3).
- Organization must have a minimum two-years operating history after the date of receipt of its 501(c)(3) classification.
- Organizations must be in compliance with or exempt from registration requirements of Chapter 496, Florida Statutes, the Solicitation of Contributions Act.

Scope of Funding
Grant requests must be a minimum of $1,000 and a recommended maximum of $10,000.

General Criteria for Submitting a Request
A complete application consists of one (1) completed online application including all required uploaded documents, submitted to the online grants portal on or before the deadline of 11:59 p.m. on May 21, 2026. Late and incomplete applications will be disqualified from further consideration. Only one (1) grant application will be accepted by an organization. Organizations with outstanding final reports will not be considered.

Attachments to upload with your proposal:
- CURRENT ORGANIZATIONAL CHART: Include name, position, and tenure for top-level management.
- CURRENT BOARD OF DIRECTORS/OFFICERS: Include tenure on board, place of employment and professional title.
- FINANCIAL STATEMENTS: Statement of financial position (balance sheet) and statement of activities (income statement) for the most recently completed fiscal year.
- COPY OF MOST RECENT INDEPENDENT AUDIT, REVIEW OR COMPILATION AND MANAGEMENT LETTER: If none, evidence that the Board of Directors has conducted an internal financial review.
- ORGANIZATIONAL BYLAWS
- PROPOSAL BUDGET: General Operating Support Requests: Provide a copy of your current annual operating budget.`;

/* The applicant's working application (narrative + eligibility declaration + attachments list). Synthetic. */
const draft = `Organizational Narrative — Indian River Youth Literacy Coalition

The Indian River Youth Literacy Coalition is a 501(c)(3) public charity that has been serving Brevard County residents since 2016, operating continuously for nine years. Our mission is to close the third-grade reading gap for children in Title I elementary schools across Brevard County through volunteer tutoring, family literacy nights, and summer reading camps. Last year our 140 trained volunteers delivered more than 6,000 tutoring hours to 380 students, and 72% of participating students advanced at least one reading level.

With this general operating support request we are requesting $9,500 to sustain our core tutoring program during the 2026 school year. These funds cover volunteer coordination, books and learning materials, and program evaluation.

Eligibility and compliance: The Coalition holds an IRS determination letter, exempt from federal income tax under section 501(c)(3), and is legally chartered and registered in the State of Florida. This application will be submitted through the online grants portal before the 11:59 p.m. deadline on May 21, 2026, and it is the only grant application our organization is submitting this cycle.

Attachments included with this proposal: a current organizational chart listing the name, position, and tenure for top-level management; a current board of directors list with each member's tenure, employer, and professional title; financial statements for the most recently completed fiscal year, including a balance sheet and income statement; and our current annual operating budget.`;

/* Extraction output — every sourceSpan is a verbatim substring of rfpText above. */
const requirements = [
  { id: 'r-501c3', type: 'eligibility', mandatory: true,
    text: 'Applicant must be a 501(c)(3) public charity with an IRS determination letter.',
    sourceSpan: 'in possession of a determination letter from the IRS declaring the organization a public charity, exempt from federal income tax under section 501(c)(3).' },
  { id: 'r-brevard', type: 'eligibility', mandatory: true,
    text: 'Organization must serve Brevard County and be chartered/registered in Florida.',
    sourceSpan: 'Nonprofit organizations serving Brevard County, legally chartered and registered in the State of Florida' },
  { id: 'r-history', type: 'eligibility', mandatory: true,
    text: 'Minimum two-year operating history since receiving 501(c)(3) status.',
    sourceSpan: 'Organization must have a minimum two-years operating history after the date of receipt of its 501(c)(3) classification.' },
  { id: 'r-ch496', type: 'eligibility', mandatory: true,
    text: 'Must comply with (or be exempt from) Chapter 496 (FL Solicitation of Contributions Act) registration.',
    sourceSpan: 'Organizations must be in compliance with or exempt from registration requirements of Chapter 496, Florida Statutes, the Solicitation of Contributions Act.' },
  { id: 'r-budget-range', type: 'budget', mandatory: true,
    text: 'Request must be between $1,000 and a recommended maximum of $10,000.',
    sourceSpan: 'Grant requests must be a minimum of $1,000 and a recommended maximum of $10,000.' },
  { id: 'r-deadline', type: 'deadline', mandatory: true,
    text: 'Submit via the online portal by 11:59 p.m. on May 21, 2026.',
    sourceSpan: 'deadline of 11:59 p.m. on May 21, 2026' },
  { id: 'r-one-app', type: 'content', mandatory: true,
    text: 'Only one grant application per organization.',
    sourceSpan: 'Only one (1) grant application will be accepted by an organization.' },
  { id: 'r-reports', type: 'content', mandatory: true,
    text: 'No outstanding final reports from prior grants (would disqualify).',
    sourceSpan: 'Organizations with outstanding final reports will not be considered.' },
  { id: 'r-orgchart', type: 'attachment', mandatory: true,
    text: 'Attach a current organizational chart (name, position, tenure of top management).',
    sourceSpan: 'CURRENT ORGANIZATIONAL CHART: Include name, position, and tenure for top-level management.' },
  { id: 'r-board', type: 'attachment', mandatory: true,
    text: 'Attach a current board of directors/officers list with tenure, employer, and title.',
    sourceSpan: 'CURRENT BOARD OF DIRECTORS/OFFICERS: Include tenure on board, place of employment and professional title.' },
  { id: 'r-financials', type: 'attachment', mandatory: true,
    text: 'Attach financial statements (balance sheet + income statement) for the last fiscal year.',
    sourceSpan: 'FINANCIAL STATEMENTS: Statement of financial position (balance sheet) and statement of activities (income statement) for the most recently completed fiscal year.' },
  { id: 'r-audit', type: 'attachment', mandatory: true,
    text: 'Attach the most recent independent audit/review/compilation, or evidence of an internal board financial review.',
    sourceSpan: 'COPY OF MOST RECENT INDEPENDENT AUDIT, REVIEW OR COMPILATION AND MANAGEMENT LETTER' },
  { id: 'r-bylaws', type: 'attachment', mandatory: true,
    text: 'Attach organizational bylaws.',
    sourceSpan: 'ORGANIZATIONAL BYLAWS' },
  { id: 'r-budget-doc', type: 'attachment', mandatory: true,
    text: 'For General Operating Support: attach a copy of the current annual operating budget.',
    sourceSpan: 'General Operating Support Requests: Provide a copy of your current annual operating budget.' },
];

/* Compliance-check output — evidence strings are verbatim substrings of `draft`. */
const complianceResults = [
  { requirementId: 'r-501c3', status: 'met',
    evidence: 'The Coalition holds an IRS determination letter, exempt from federal income tax under section 501(c)(3)', gapNote: '' },
  { requirementId: 'r-brevard', status: 'met',
    evidence: 'serving Brevard County residents since 2016', gapNote: '' },
  { requirementId: 'r-history', status: 'met',
    evidence: 'operating continuously for nine years', gapNote: '' },
  { requirementId: 'r-ch496', status: 'missing', evidence: '',
    gapNote: 'The application does not state the organization is in compliance with (or exempt from) Chapter 496 registration. Add an explicit compliance statement.' },
  { requirementId: 'r-budget-range', status: 'met',
    evidence: 'requesting $9,500', gapNote: 'Within the $1,000–$10,000 range.' },
  { requirementId: 'r-deadline', status: 'met',
    evidence: 'before the 11:59 p.m. deadline on May 21, 2026', gapNote: '' },
  { requirementId: 'r-one-app', status: 'met',
    evidence: 'it is the only grant application our organization is submitting this cycle', gapNote: '' },
  { requirementId: 'r-reports', status: 'missing', evidence: '',
    gapNote: 'Confirm no final reports from prior Community Foundation grants are outstanding — outstanding reports disqualify the application.' },
  { requirementId: 'r-orgchart', status: 'met',
    evidence: 'a current organizational chart listing the name, position, and tenure for top-level management', gapNote: '' },
  { requirementId: 'r-board', status: 'met',
    evidence: "a current board of directors list with each member's tenure, employer, and professional title", gapNote: '' },
  { requirementId: 'r-financials', status: 'met',
    evidence: 'financial statements for the most recently completed fiscal year, including a balance sheet and income statement', gapNote: '' },
  { requirementId: 'r-audit', status: 'missing', evidence: '',
    gapNote: 'No independent audit, review, or compilation (or evidence of an internal board financial review) is attached. This attachment is required.' },
  { requirementId: 'r-bylaws', status: 'missing', evidence: '',
    gapNote: 'Organizational bylaws are a required attachment and are not mentioned as included.' },
  { requirementId: 'r-budget-doc', status: 'met',
    evidence: 'our current annual operating budget', gapNote: '' },
];

/* Synthetic prior-grant corpus — feeds live-mode retrieval/drafting. */
const corpus = [
  { source: '2024 United Way LOI',
    text: `The Indian River Youth Literacy Coalition closes the third-grade reading gap for children in Title I elementary schools across Brevard County. Our core programs are one-on-one volunteer tutoring during the school day, monthly family literacy nights that equip parents to read with their children at home, and a six-week summer reading camp that prevents summer learning loss.` },
  { source: '2023 Annual Report',
    text: `In the 2022–2023 school year, 140 trained volunteers delivered more than 6,000 tutoring hours to 380 students at nine partner schools. Seventy-two percent of participating students advanced at least one reading level, and teacher surveys reported improved classroom engagement among tutored students.` },
  { source: '2023 Foundation Grant',
    text: `Founded in 2016, the Coalition has nine years of continuous operation serving Brevard County. The organization is governed by a twelve-member volunteer board and employs three full-time staff: an executive director, a volunteer coordinator, and a program evaluator. General operating support sustains volunteer recruitment, background screening, books and learning materials, and outcome evaluation.` },
];

export const DEMO = {
  meta: {
    org_name: 'Community Foundation for Brevard',
    title: '2026 Competitive Grant Guidelines',
    source_url: 'https://cfbrevard.org/grants/grant-guidelines-and-eligibility/',
  },
  rfpText,
  corpus,
  requirements,
  draft,
  complianceResults,
};
