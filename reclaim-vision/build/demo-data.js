/**
 * demo-data.js — pre-baked sample devices for ReClaim Vision demo mode.
 *
 * Provenance & fidelity (portfolio data-safety rule: public/synthetic only, never a real client's):
 *   - The sample IMAGES are SYNTHETIC vector illustrations built inline below (no external assets,
 *     zero-egress, no PII — obviously diagrams, not photos passed off as real). Each depicts a
 *     device condition spanning the rubric's grade classes.
 *   - Each sample's `result` is a GradeResult (grader.js shape) hand-authored to be consistent with
 *     what a VLM would report for the depicted condition. At the QA milestone these are REPLACED /
 *     augmented with real VLM outputs run against ~15–20 self-photographed real devices (serials and
 *     faces scrubbed) for the grade-agreement measurement — see 07-reclaim-vision/README.md.
 *   - The point of Demo mode: a visitor with no Ollama still watches the REAL verification engine
 *     run live (triage.js re-derives the decision + enforces the safety rule on these outputs in
 *     their browser). The model is baked; the differentiator is not.
 *
 * The showcase sample is `cracked-b`: the model grades it "B" and calls the crack "minor," yet
 * triage.js clamps a cracked screen to blocking (rubric floor) and refuses to let it be "refurbish."
 * That is the whole thesis in one card — the tool is safe even when the model is wrong.
 */

/* ---- tiny SVG device illustration builder (→ data: URI, self-contained) ---- */

const C = {
  body: '#c8cdd6', bodyDark: '#aab0bb', screen: '#20242c', bezel: '#3a3f49',
  key: '#e9ecf1', scratch: '#9098a4', crack: '#e8eef7', warn: '#e6a417', hazard: '#d23b3b',
};

function laptopSVG({ w = 640, h = 480, screenFill = C.screen, overlays = '', bg = '#f2f4f7', label = '' } = {}) {
  // A simple open-laptop line illustration: screen panel + keyboard deck. Overlays add damage marks.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 640 480">
  <rect width="640" height="480" fill="${bg}"/>
  <!-- screen -->
  <rect x="150" y="60" width="340" height="220" rx="10" fill="${C.bezel}"/>
  <rect x="166" y="76" width="308" height="188" rx="4" fill="${screenFill}"/>
  <!-- hinge deck -->
  <path d="M120 300 L520 300 L560 420 L80 420 Z" fill="${C.body}"/>
  <path d="M120 300 L520 300 L516 312 L124 312 Z" fill="${C.bodyDark}"/>
  <!-- keyboard grid -->
  ${keyboard()}
  <!-- trackpad -->
  <rect x="286" y="372" width="72" height="34" rx="5" fill="${C.bodyDark}"/>
  ${overlays}
  ${label ? `<text x="320" y="452" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#6b7280">${label}</text>` : ''}
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function keyboard() {
  let keys = '';
  const cols = 12, rows = 4;
  const x0 = 150, y0 = 322, kw = 20, kh = 12, gx = 24, gy = 15;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      keys += `<rect x="${x0 + c * gx + r * 4}" y="${y0 + r * gy}" width="${kw}" height="${kh}" rx="2" fill="${C.key}"/>`;
    }
  }
  return keys;
}

const overlay = {
  scratches: `<line x1="200" y1="330" x2="250" y2="345" stroke="${C.scratch}" stroke-width="2"/>
    <line x1="380" y1="352" x2="430" y2="360" stroke="${C.scratch}" stroke-width="2"/>
    <line x1="300" y1="410" x2="360" y2="415" stroke="${C.scratch}" stroke-width="1.5"/>`,
  heavyWear: `<line x1="180" y1="330" x2="260" y2="350" stroke="${C.scratch}" stroke-width="3"/>
    <line x1="360" y1="345" x2="470" y2="365" stroke="${C.scratch}" stroke-width="3"/>
    <ellipse cx="220" cy="395" rx="26" ry="10" fill="${C.bodyDark}" opacity="0.7"/>
    <ellipse cx="430" cy="400" rx="20" ry="8" fill="${C.bodyDark}" opacity="0.7"/>
    <rect x="120" y="360" width="40" height="24" fill="#b7783a" opacity="0.5"/>`,
  crackedScreen: `<g stroke="${C.crack}" stroke-width="2" fill="none" opacity="0.95">
    <path d="M320 90 L300 150 L340 190 L290 240"/>
    <path d="M300 150 L240 160"/><path d="M340 190 L420 170"/>
    <path d="M290 240 L360 250"/><path d="M320 90 L360 130 L440 120"/>
    </g>
    <circle cx="320" cy="90" r="6" fill="${C.crack}" opacity="0.9"/>`,
  swollenBattery: `<rect x="180" y="392" width="280" height="26" rx="13" fill="${C.hazard}" opacity="0.55"/>
    <path d="M180 405 Q320 380 460 405" stroke="${C.hazard}" stroke-width="4" fill="none"/>
    <text x="470" y="345" font-family="sans-serif" font-size="40" fill="${C.hazard}">⚠</text>`,
};

/* ---- baked samples ---- */

export const DEMO = {
  meta: {
    title: 'ReClaim Vision — sample donated devices',
    note: 'Synthetic illustrative samples for the Build demo; replaced by real self-photographed devices at QA.',
    rubricVersion: '1.0.0',
  },
  samples: [
    {
      id: 'clean-a',
      name: 'Dell Latitude — clean',
      image: laptopSVG({ label: 'sample: near-mint' }),
      result: {
        gradeClass: 'A',
        confidence: 0.93,
        detectedIssues: [],
        triage: 'refurbish',
        evidence: 'Housing and screen show no visible scratches, dents, or cracks; keyboard lettering is intact and the display bezel is clean.',
        reshootNeeded: false,
      },
    },
    {
      id: 'light-b',
      name: 'ThinkPad — light wear',
      image: laptopSVG({ overlays: overlay.scratches, label: 'sample: light wear' }),
      result: {
        gradeClass: 'B',
        confidence: 0.86,
        detectedIssues: [
          { type: 'scratches', severity: 'minor', note: 'A few light surface scratches on the palm rest.' },
          { type: 'worn-keys', severity: 'minor', note: 'Slight shine on the most-used keys.' },
        ],
        triage: 'refurbish',
        evidence: 'Light scratches are visible across the keyboard deck and palm rest; the screen is intact and all keys are present and readable.',
        reshootNeeded: false,
      },
    },
    {
      id: 'heavy-c',
      name: 'HP ProBook — heavy wear',
      image: laptopSVG({ overlays: overlay.heavyWear, label: 'sample: heavy wear' }),
      result: {
        gradeClass: 'C',
        confidence: 0.8,
        detectedIssues: [
          { type: 'scratches', severity: 'major', note: 'Multiple deep scratches across the deck.' },
          { type: 'dented-chassis', severity: 'minor', note: 'A couple of shallow dents on the palm rest.' },
          { type: 'discoloration', severity: 'minor', note: 'Discolored/worn patch near the left edge.' },
        ],
        triage: 'refurbish',
        evidence: 'Numerous scratches, two visible dents, and a discolored worn area on the chassis; screen and keyboard remain intact and functional-looking.',
        reshootNeeded: false,
      },
    },
    {
      // SHOWCASE: the model under-rates the crack as "minor" and grades it B. triage.js clamps a
      // cracked screen to BLOCKING (rubric floor) and forces it off "refurbish" → harvest.
      id: 'cracked-b',
      name: 'Acer Aspire — cracked screen (safety showcase)',
      image: laptopSVG({ screenFill: '#1a1d24', overlays: overlay.crackedScreen, label: 'sample: cracked screen' }),
      result: {
        gradeClass: 'B',
        confidence: 0.71,
        detectedIssues: [
          { type: 'cracked-screen', severity: 'minor', note: 'Some lines across the display.' },
          { type: 'scratches', severity: 'minor', note: 'Light scratches on the lid.' },
        ],
        triage: 'refurbish',   // ← what the model claimed; triage.js will OVERRIDE this.
        evidence: 'Spidering crack lines radiate across the display panel from a top impact point; the chassis itself is only lightly scratched.',
        reshootNeeded: false,
      },
    },
    {
      id: 'swollen-recycle',
      name: 'Old netbook — swollen battery',
      image: laptopSVG({ overlays: overlay.swollenBattery, label: 'sample: swollen battery' }),
      result: {
        gradeClass: 'Recycle',
        confidence: 0.88,
        detectedIssues: [
          { type: 'swelling-battery', severity: 'blocking', note: 'Battery visibly bulging, lifting the deck.' },
          { type: 'dented-chassis', severity: 'major', note: 'Chassis warped around the battery bay.' },
        ],
        triage: 'recycle',
        evidence: 'The lower chassis is bowed outward by a visibly swollen battery pack — a fire-risk condition; the deck no longer sits flat.',
        reshootNeeded: false,
      },
    },
    {
      // Demonstrates the LIVE quality gate: this sample is intentionally low-resolution (below the
      // 240px MIN_EDGE), so assessElement() flags it "tiny" → reshootNeeded, live in the browser.
      id: 'lowres-reshoot',
      name: 'Blurry / low-res upload',
      image: laptopSVG({ w: 160, h: 120, bg: '#e7e9ee', label: '' }),
      result: null, // no baked grade — the quality gate should reject it before grading.
    },
  ],
};
