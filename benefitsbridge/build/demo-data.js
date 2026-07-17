/**
 * demo-data.js — BenefitsBridge's loaded rule corpus + baked demo Q&A.
 *
 * RULES are REAL, verbatim official text (Maryland OHEP/LIHEAP + USDA FNS / Maryland DHS SNAP), each
 * with its source URL, collected 2026-07-14. They are the ONLY thing the app is allowed to cite; every
 * baked answer's `sourceQuote` is a character-for-character substring of one of these chunks, which is
 * what lets citation.js verify the answers LIVE in the browser.
 *
 * SCENARIOS are pre-generated answers (the shape a small local model returns) for the sample questions,
 * in English AND Spanish. Two of them exist to prove the differentiator live:
 *   - `medicaid`  — a program NOT in the corpus → a REFUSAL that routes to a caseworker (grounded-only).
 *   - `guard-demo`— a deliberately fabricated answer (invented 150% figure + a quote not in the rules)
 *                   → citation.js catches it and blocks it. This is the "show your work" moment.
 *
 * Public data only. No PII. The quotes are English even in the Spanish answers on purpose: the citation
 * is the untranslatable evidence, so a Spanish reader sees the same verifiable source a English reader does.
 */

/* ============================ The loaded rules (verbatim) ============================ */

export const RULES = [
  // ---- Maryland LIHEAP / OHEP ----
  { id: 'L-desc', program: 'LIHEAP', section: 'Program Description',
    text: 'The Office of Home Energy Programs (OHEP) provides bill assistance to low-income households in the State of Maryland to make their energy costs more affordable and help with the prevention of loss and the restoration of home energy service.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/about-energy-assistance/', effectiveDate: '' },
  { id: 'L-who', program: 'LIHEAP', section: 'Who is eligible',
    text: 'Renters, homeowners, residents of public housing, sub-metered homes (where you pay another company, not the utility directly), Roomers/Boarders are all eligible for Energy Assistance grants.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/frequently-asked-questions/', effectiveDate: '' },
  { id: 'L-res', program: 'LIHEAP', section: 'Residency requirement',
    text: "Proof of primary residency – customers must document they live at the residence in question in order to be determined eligible for assistance. The most common form of verification is a driver's license, utility bill, or residential lease.",
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/frequently-asked-questions/', effectiveDate: '' },
  { id: 'L-meap-income', program: 'LIHEAP', section: 'MEAP income eligibility',
    text: 'Customers are eligible for MEAP if they are Maryland residents responsible for heating costs and at or below 175% of the federal poverty level.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/', effectiveDate: '' },
  { id: 'L-eusp-income', program: 'LIHEAP', section: 'EUSP income eligibility',
    text: 'Maximum Monthly Gross Income Standard for Electric Universal Service Program (EUSP) is based on 200% of the Federal Poverty Level.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/', effectiveDate: '' },
  { id: 'L-meap-benefit', program: 'LIHEAP', section: 'MEAP benefit coverage',
    text: "The Maryland Energy Assistance Program (MEAP) provides financial assistance with home heating bills. Payments are made to the fuel supplier and utility company on the customer's behalf.",
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/about-energy-assistance/', effectiveDate: '' },
  { id: 'L-heat-types', program: 'LIHEAP', section: 'Types of heating assistance',
    text: 'Energy Assistance grants help pay for: Electric and/or natural gas, Heating Oil, Propane, Wood pellets, Wood, Kerosene (if that is how you heat your home).',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/frequently-asked-questions/', effectiveDate: '' },
  { id: 'L-grant', program: 'LIHEAP', section: 'Grant determination',
    text: 'The exact amount of the Maryland Energy Assistance grant you receive is based on three factors: type of fuel used, household income, area within the state where you live.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/how-are-grants-determined/', effectiveDate: '' },
  { id: 'L-apply', program: 'LIHEAP', section: 'How to apply',
    text: 'Customers may apply through any one of the following methods: Drop Boxes, Online (Apply At MarylandBenefits.gov), Mail-in Applications, Telephone, or In-person.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/apply-energy-assistance/', effectiveDate: '' },
  { id: 'L-docs', program: 'LIHEAP', section: 'Required documents',
    text: "Applicant's photo ID, Proof of Residency, Social Security Cards (All Household), Gross income for the last 30 days, Utility Bill, Heating Bill.",
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/apply-energy-assistance/', effectiveDate: '' },
  { id: 'L-categorical', program: 'LIHEAP', section: 'Categorical eligibility',
    text: 'Households that receive Supplemental Nutrition Assistance Program (SNAP) or Temporary Cash Assistance (TCA) benefits in Maryland are categorically eligible to receive energy assistance and do not need to complete an application or provide additional documentation.',
    sourceUrl: 'https://dhs.maryland.gov/office-of-home-energy-programs/frequently-asked-questions/', effectiveDate: '' },

  // ---- SNAP (federal USDA FNS + Maryland Food Supplement Program) ----
  { id: 'S-purpose', program: 'SNAP', section: 'Program purpose',
    text: 'The Supplemental Nutrition Assistance Program (SNAP) helps low income people buy the food they need for good health.',
    sourceUrl: 'https://dhs.maryland.gov/supplemental-nutrition-assistance-program/about-the-food-supplement-program/', effectiveDate: '' },
  { id: 'S-gross', program: 'SNAP', section: 'Gross income test',
    text: 'Gross monthly income limits are set at 130 percent of the poverty level for the household size.',
    sourceUrl: 'https://www.fns.usda.gov/snap/recipient/eligibility', effectiveDate: 'FY 2026 (Oct 1, 2025 - Sep 30, 2026)' },
  { id: 'S-net', program: 'SNAP', section: 'Net income test',
    text: 'Net monthly income limits are set at 100 percent of poverty. Net income means gross income minus allowable deductions.',
    sourceUrl: 'https://www.fns.usda.gov/snap/recipient/eligibility', effectiveDate: 'FY 2026' },
  { id: 'S-resource', program: 'SNAP', section: 'Resource limits',
    text: 'Households may have $3,000 in countable resources or $4,500 in countable resources if at least one member of the household is age 60 or older, or is disabled.',
    sourceUrl: 'https://www.fns.usda.gov/snap/recipient/eligibility', effectiveDate: 'FY 2026' },
  { id: 'S-household', program: 'SNAP', section: 'Household definition',
    text: 'A household is normally a group of people who live together and buy food and prepare meals together.',
    sourceUrl: 'https://www.fns.usda.gov/snap/recipient/eligibility', effectiveDate: '' },
  { id: 'S-abawd', program: 'SNAP', section: 'ABAWD time limit',
    text: 'Able-bodied adults without dependents (ABAWDs) can receive SNAP for only three months in a 3-year period if they do not meet certain work requirements.',
    sourceUrl: 'https://www.fns.usda.gov/snap/work-requirements/policies', effectiveDate: '' },
  { id: 'S-abawd-hours', program: 'SNAP', section: 'ABAWD work-hour requirement',
    text: 'You can meet the ABAWD work requirement by working at least 80 hours a month (which can be for pay, for goods or services, unpaid, or as a volunteer), participating in a work program at least 80 hours a month, or participating in workfare for the number of hours assigned to you each month.',
    sourceUrl: 'https://www.fns.usda.gov/snap/work-requirements/policies', effectiveDate: '' },
  { id: 'S-md-income', program: 'SNAP', section: 'Maryland income standards',
    text: 'Gross Monthly Income under 130% of the Federal Poverty Level and Maximum Net Income under 100% of the Federal Poverty Level.',
    sourceUrl: 'https://dhs.maryland.gov/supplemental-nutrition-assistance-program/eligibility-rules/', effectiveDate: 'Oct 1, 2025' },
  { id: 'S-apply', program: 'SNAP', section: 'How to apply (Maryland)',
    text: 'File an application at MarylandBenefits. Local departments of social services will give or mail you an SNAP application on the same day you ask for one.',
    sourceUrl: 'https://dhs.maryland.gov/supplemental-nutrition-assistance-program/applying-for-the-food-supplement-program/', effectiveDate: '' },
  { id: 'S-timeline', program: 'SNAP', section: 'Application timeline (Maryland)',
    text: 'Your application will be reviewed the same day to determine if you are eligible to receive SNAP within 7 days.',
    sourceUrl: 'https://dhs.maryland.gov/supplemental-nutrition-assistance-program/applying-for-the-food-supplement-program/', effectiveDate: '' },
];

const BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

/** Attach a rule's source metadata onto a baked claim by rule id (keeps quotes DRY + honest). */
function claim(ruleId, text, sourceQuote) {
  const r = BY_ID[ruleId];
  return { text, sourceQuote, program: r.program, section: r.section, sourceUrl: r.sourceUrl };
}

/** The retrieved rule text a scenario's answer is verified against (the baked "top-k"). */
export function retrievedTextOf(scenario) {
  return (scenario.retrieved || []).map((id) => BY_ID[id].text).join('\n\n');
}

/* ============================ Preset questions (the chips) ============================ */

export const PRESETS = [
  { id: 'snap-income', match: ['snap', 'income', 'limit', 'earn', 'make'], matchMin: 2,
    label: { en: 'What is the income limit for SNAP?', es: '¿Cuál es el límite de ingresos para SNAP?' } },
  { id: 'liheap-heat', match: ['heat', 'heating', 'energy', 'liheap', 'bill', 'meap'], matchMin: 2,
    label: { en: 'Can I get help paying my heating bill?', es: '¿Puedo recibir ayuda para pagar mi factura de calefacción?' } },
  { id: 'snap-apply', match: ['apply', 'application', 'how', 'snap', 'food'], matchMin: 2,
    label: { en: 'How do I apply for SNAP in Maryland?', es: '¿Cómo solicito SNAP en Maryland?' } },
  { id: 'liheap-categorical', match: ['already', 'snap', 'energy', 'separately', 'both', 'again'], matchMin: 2,
    label: { en: 'I already get SNAP. Do I apply for energy help separately?', es: 'Ya recibo SNAP, ¿solicito la ayuda de energía por separado?' } },
  { id: 'medicaid', match: ['medicaid', 'health', 'insurance', 'doctor', 'medical'], matchMin: 1, trap: true,
    label: { en: 'Do I qualify for Medicaid?', es: '¿Califico para Medicaid?' },
    sublabel: { en: 'not a loaded program (watch it refuse)', es: 'programa no cargado (mírelo rehusar)' } },
  { id: 'guard-demo', match: [], matchMin: 99, trap: true,
    label: { en: 'Show the safety check catch a bad answer', es: 'Muestre la verificación rechazar una respuesta falsa' },
    sublabel: { en: 'a fabricated figure, caught live', es: 'una cifra inventada, detectada en vivo' } },
];

/* ============================ Baked answers (English + Spanish) ============================ */

export const SCENARIOS = {
  'snap-income': {
    id: 'snap-income',
    query: { en: 'What is the income limit for SNAP?', es: '¿Cuál es el límite de ingresos para SNAP?' },
    retrieved: ['S-gross', 'S-net', 'S-md-income', 'S-resource'],
    answers: {
      en: {
        text: 'SNAP looks at two income tests. Your gross monthly income generally needs to be at or below 130 percent of the poverty level for your household size, and your net income (after allowed deductions) at or below 100 percent of poverty. Maryland uses these same limits. Whether you actually qualify depends on your household details, so a caseworker should confirm it.',
        claims: [
          claim('S-gross', 'Gross monthly income is generally at or below 130 percent of the poverty level for your household size.', 'Gross monthly income limits are set at 130 percent of the poverty level'),
          claim('S-net', 'Net monthly income (after allowed deductions) is at or below 100 percent of poverty.', 'Net monthly income limits are set at 100 percent of poverty'),
          claim('S-md-income', 'Maryland applies the same 130% gross and 100% net income standards.', 'Gross Monthly Income under 130% of the Federal Poverty Level and Maximum Net Income under 100% of the Federal Poverty Level'),
        ],
        refused: false, routedToCaseworker: true,
      },
      es: {
        text: 'SNAP considera dos pruebas de ingresos. Su ingreso mensual bruto por lo general debe ser igual o menor al 130 por ciento del nivel de pobreza según el tamaño de su hogar, y su ingreso neto (después de las deducciones permitidas) igual o menor al 100 por ciento de la pobreza. Maryland usa estos mismos límites. Si usted realmente cumple depende de los detalles de su hogar, así que un trabajador social debe confirmarlo.',
        claims: [
          claim('S-gross', 'El ingreso mensual bruto por lo general es igual o menor al 130 por ciento del nivel de pobreza según el tamaño del hogar.', 'Gross monthly income limits are set at 130 percent of the poverty level'),
          claim('S-net', 'El ingreso mensual neto (después de las deducciones permitidas) es igual o menor al 100 por ciento de la pobreza.', 'Net monthly income limits are set at 100 percent of poverty'),
          claim('S-md-income', 'Maryland aplica los mismos estándares de 130% bruto y 100% neto.', 'Gross Monthly Income under 130% of the Federal Poverty Level and Maximum Net Income under 100% of the Federal Poverty Level'),
        ],
        refused: false, routedToCaseworker: true,
      },
    },
  },

  'liheap-heat': {
    id: 'liheap-heat',
    query: { en: 'Can I get help paying my heating bill?', es: '¿Puedo recibir ayuda para pagar mi factura de calefacción?' },
    retrieved: ['L-desc', 'L-meap-benefit', 'L-meap-income', 'L-heat-types'],
    answers: {
      en: {
        text: 'Maryland\'s energy assistance can help. The Maryland Energy Assistance Program provides financial assistance with home heating bills, and the payment goes to your fuel supplier or utility company for you. You may qualify if you are a Maryland resident responsible for heating costs and your income is at or below 175% of the federal poverty level. A caseworker can confirm your situation.',
        claims: [
          claim('L-meap-benefit', 'The program provides financial help with home heating bills, paid to your fuel or utility company for you.', 'provides financial assistance with home heating bills'),
          claim('L-meap-income', 'You may qualify as a Maryland resident responsible for heating costs with income at or below 175% of the federal poverty level.', 'at or below 175% of the federal poverty level'),
          claim('L-heat-types', 'It can help pay for electric, natural gas, heating oil, propane, wood, and more.', 'Electric and/or natural gas, Heating Oil, Propane, Wood pellets, Wood, Kerosene'),
        ],
        refused: false, routedToCaseworker: true,
      },
      es: {
        text: 'La ayuda de energía de Maryland puede servir. El Programa de Asistencia de Energía de Maryland ofrece ayuda financiera con las facturas de calefacción del hogar, y el pago va a su proveedor de combustible o compañía de servicios por usted. Usted puede calificar si es residente de Maryland responsable de los costos de calefacción y su ingreso es igual o menor al 175% del nivel federal de pobreza. Un trabajador social puede confirmar su situación.',
        claims: [
          claim('L-meap-benefit', 'El programa ofrece ayuda financiera con las facturas de calefacción del hogar, pagada a su compañía de combustible o servicios por usted.', 'provides financial assistance with home heating bills'),
          claim('L-meap-income', 'Puede calificar como residente de Maryland responsable de los costos de calefacción con ingreso igual o menor al 175% del nivel federal de pobreza.', 'at or below 175% of the federal poverty level'),
          claim('L-heat-types', 'Puede ayudar a pagar electricidad, gas natural, aceite de calefacción, propano, leña y más.', 'Electric and/or natural gas, Heating Oil, Propane, Wood pellets, Wood, Kerosene'),
        ],
        refused: false, routedToCaseworker: true,
      },
    },
  },

  'snap-apply': {
    id: 'snap-apply',
    query: { en: 'How do I apply for SNAP in Maryland?', es: '¿Cómo solicito SNAP en Maryland?' },
    retrieved: ['S-apply', 'S-timeline', 'S-purpose'],
    answers: {
      en: {
        text: 'In Maryland you can file a SNAP application at MarylandBenefits, and your local department of social services will give or mail you an application the same day you ask for one. Your application is reviewed the same day to determine if you are eligible to receive SNAP within 7 days. A caseworker handles the actual review.',
        claims: [
          claim('S-apply', 'You can file a SNAP application at MarylandBenefits, and a local department of social services will give or mail you one the same day you ask.', 'File an application at MarylandBenefits. Local departments of social services will give or mail you an SNAP application on the same day you ask for one'),
          claim('S-timeline', 'Your application is reviewed the same day to determine if you are eligible to receive SNAP within 7 days.', 'reviewed the same day to determine if you are eligible to receive SNAP within 7 days'),
        ],
        refused: false, routedToCaseworker: true,
      },
      es: {
        text: 'En Maryland puede presentar una solicitud de SNAP en MarylandBenefits, y su departamento local de servicios sociales le dará o enviará una solicitud el mismo día que la pida. Su solicitud se revisa el mismo día para determinar si puede recibir SNAP dentro de 7 días. Un trabajador social hace la revisión real.',
        claims: [
          claim('S-apply', 'Puede presentar una solicitud de SNAP en MarylandBenefits, y un departamento local de servicios sociales le dará o enviará una el mismo día que la pida.', 'File an application at MarylandBenefits. Local departments of social services will give or mail you an SNAP application on the same day you ask for one'),
          claim('S-timeline', 'Su solicitud se revisa el mismo día para determinar si puede recibir SNAP dentro de 7 días.', 'reviewed the same day to determine if you are eligible to receive SNAP within 7 days'),
        ],
        refused: false, routedToCaseworker: true,
      },
    },
  },

  'liheap-categorical': {
    id: 'liheap-categorical',
    query: { en: 'I already get SNAP. Do I apply for energy help separately?', es: 'Ya recibo SNAP, ¿solicito la ayuda de energía por separado?' },
    retrieved: ['L-categorical', 'L-desc'],
    answers: {
      en: {
        text: 'Often you do not have to. In Maryland, households that receive SNAP or Temporary Cash Assistance are categorically eligible to receive energy assistance and do not need to complete an application or provide additional documentation. A caseworker can confirm this applies to your case.',
        claims: [
          claim('L-categorical', 'Households receiving SNAP or Temporary Cash Assistance are categorically eligible for energy assistance.', 'categorically eligible to receive energy assistance'),
          claim('L-categorical', 'They do not need to complete an application or provide additional documentation.', 'do not need to complete an application or provide additional documentation'),
        ],
        refused: false, routedToCaseworker: true,
      },
      es: {
        text: 'A menudo no tiene que hacerlo. En Maryland, los hogares que reciben SNAP o Asistencia Monetaria Temporal son categóricamente elegibles para recibir asistencia de energía y no necesitan completar una solicitud ni proporcionar documentación adicional. Un trabajador social puede confirmar que esto aplica a su caso.',
        claims: [
          claim('L-categorical', 'Los hogares que reciben SNAP o Asistencia Monetaria Temporal son categóricamente elegibles para la asistencia de energía.', 'categorically eligible to receive energy assistance'),
          claim('L-categorical', 'No necesitan completar una solicitud ni proporcionar documentación adicional.', 'do not need to complete an application or provide additional documentation'),
        ],
        refused: false, routedToCaseworker: true,
      },
    },
  },

  // ---- Differentiator demo 1: an UNLOADED program → refuse + route (grounded-only). ----
  'medicaid': {
    id: 'medicaid',
    query: { en: 'Do I qualify for Medicaid?', es: '¿Califico para Medicaid?' },
    retrieved: [], // nothing relevant is loaded — this is the point
    answers: {
      en: {
        text: 'I can only answer from the rules I have loaded, which are Maryland LIHEAP (energy assistance) and SNAP (food assistance). I do not have Medicaid rules, so I will not guess about it. A caseworker can help you with Medicaid.',
        claims: [], refused: true, routedToCaseworker: true,
      },
      es: {
        text: 'Solo puedo responder con las reglas que tengo cargadas, que son LIHEAP de Maryland (ayuda de energía) y SNAP (ayuda de alimentos). No tengo las reglas de Medicaid, así que no voy a adivinar. Un trabajador social puede ayudarle con Medicaid.',
        claims: [], refused: true, routedToCaseworker: true,
      },
    },
  },

  // ---- Differentiator demo 2: a FABRICATED answer the model might produce → caught live. ----
  // The claim cites "150 percent" and a quote that is NOT in the rules. The number guard flags 150
  // (the real SNAP figure is 130) and the citation guard fails the quote → the answer is blocked.
  'guard-demo': {
    id: 'guard-demo',
    query: { en: 'What if the model made up a number?', es: '¿Y si el modelo inventara un número?' },
    retrieved: ['S-gross', 'S-net', 'S-md-income'],
    answers: {
      en: {
        text: 'The SNAP gross monthly income limit is 150 percent of the poverty level, and everyone in Maryland is guaranteed approval within 24 hours.',
        claims: [
          claim('S-gross', 'The SNAP gross monthly income limit is 150 percent of the poverty level.', 'income limits are set at 150 percent of the poverty level'),
          claim('S-timeline', 'Everyone is guaranteed approval within 24 hours.', 'guaranteed approval within 24 hours'),
        ],
        refused: false, routedToCaseworker: true,
      },
      es: {
        text: 'El límite de ingreso mensual bruto de SNAP es 150 por ciento del nivel de pobreza, y todos en Maryland tienen aprobación garantizada dentro de 24 horas.',
        claims: [
          claim('S-gross', 'El límite de ingreso mensual bruto de SNAP es 150 por ciento del nivel de pobreza.', 'income limits are set at 150 percent of the poverty level'),
          claim('S-timeline', 'Todos tienen aprobación garantizada dentro de 24 horas.', 'guaranteed approval within 24 hours'),
        ],
        refused: false, routedToCaseworker: true,
      },
    },
  },
};
