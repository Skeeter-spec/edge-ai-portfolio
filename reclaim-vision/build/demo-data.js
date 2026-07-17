/**
 * demo-data.js — pre-baked sample devices for ReClaim Vision demo mode.
 *
 * Provenance & fidelity (portfolio data-safety rule: public/synthetic only, never a real client's):
 *   - The sample IMAGES are WEB-SOURCED, openly-licensed photographs (Wikimedia Commons; CC0 / CC BY /
 *     CC BY-SA — no NC/ND). Each `credit` carries author, license, and source page; attribution ships
 *     with the demo and MUST travel with any published build (see research/reclaim_vision_web_proxy_cases*
 *     ATTRIBUTION.md / manifest.csv). Files were re-encoded without EXIF/GPS; visible serial/QR labels
 *     and login/notification content were blurred at source where noted.
 *   - Two batches: batch 1 (cases 1–20, curated to 12 credible full-device cases) + batch 2 (cases 21–40,
 *     targeting the rubric issue types batch 1 missed + more cosmetic-tier depth + real quality-gate
 *     negatives). See research/qa-test-set-batch2-shotlist.md.
 *   - Each sample's `result` is a GradeResult (grader.js shape) hand-authored to match the DEPICTED,
 *     VISIBLE condition (evidence references only what is actually in the frame). `proxyConfidence`
 *     records how well each image matches its intended rubric case; some batch-2 defect images are
 *     component-level boards, not whole laptops (`component-proxy`) — the evidence says so plainly.
 *   - HONEST LIMITATION: this is a web PROXY set. It exercises ingestion, the live quality gate, the
 *     safety/triage engine, blocking-defect recall, consistency, and evidence-grounding on realistic
 *     photos. It is NOT the cosmetic A/B/C grade-agreement benchmark — that still requires ~15–20
 *     self-photographed real devices with independently known condition (07-reclaim-vision/README.md).
 *   - Demo mode point: a visitor with no Ollama still watches the REAL verification engine run live
 *     (triage.js re-derives the decision + enforces the safety rule in their browser). Model output is
 *     baked; the differentiator is not.
 *
 * SAFETY SHOWCASES (the thesis in one card — the tool is safe even when the model is wrong):
 *   - `cracked-b`      : model calls an OBVIOUS screen crack "minor"/grade B → rubric clamps to blocking
 *                        → harvest, safety enforced.
 *   - `subtle-crack`   : model nearly misses a SUBTLE dark LCD blot, rates it "minor" → same clamp fires.
 *   Contrast `cracked-variant`/`cracked-spider`, where the model correctly flags the crack as blocking
 *   and no override is needed.
 */

/* ---- images live in ./samples/ (downscaled ≤1000px, EXIF-stripped) ---- */

export const DEMO = {
  meta: {
    title: 'ReClaim Vision — sample donated devices',
    note: 'Openly-licensed web photos (2 batches) exercising the pipeline live. Not the cosmetic grade-agreement benchmark (needs self-photographed devices at QA).',
    rubricVersion: '1.0.0',
    attribution: 'Images © their authors under CC0 / CC BY / CC BY-SA — see per-sample credit and research/ ATTRIBUTION.md.',
  },
  samples: [
    /* ============================ GRADE A — near-mint ============================ */
    {
      id: 'clean-a', name: 'MacBook Pro, near mint', group: 'Grade A',
      image: './samples/clean-a1.jpg', proxyConfidence: 'high',
      credit: { author: 'Oops4321 (crop: TenthAvenueFreezeOut)', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:A_2021_14-inch_Silver_MacBook_Pro_(cropped).jpg' },
      result: { gradeClass: 'A', confidence: 0.93, detectedIssues: [], triage: 'refurbish',
        evidence: 'The aluminum housing and display are clean with no visible scratches, dents, or cracks; the keyboard keys are all present and evenly lit.', reshootNeeded: false },
    },
    {
      id: 'clean-a2', name: 'MacBook Air, clean', group: 'Grade A',
      image: './samples/clean-a2.jpg', proxyConfidence: 'medium',
      credit: { author: 'bangdoll', license: 'CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:Time_Machine_recovering_on_MacBook_Air_20191017.jpg' },
      result: { gradeClass: 'A', confidence: 0.89, detectedIssues: [], triage: 'refurbish',
        evidence: 'The silver chassis, hinge, and display bezel are intact with no visible cracks or dents; the screen is powered and showing a normal software recovery screen.', reshootNeeded: false },
    },
    {
      id: 'clean-a3', name: 'Lenovo G500s, clean (non Apple)', group: 'Grade A',
      image: './samples/clean-a3.jpg', proxyConfidence: 'high',
      credit: { author: 'Raimond Spekking', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Lenovo_G500s_laptop-2905.jpg' },
      result: { gradeClass: 'A', confidence: 0.9, detectedIssues: [], triage: 'refurbish',
        evidence: 'A clean Lenovo laptop with an intact, powered screen and unmarked housing; no visible scratches, dents, or cracks and all keys present.', reshootNeeded: false },
    },
    {
      id: 'clean-a4', name: 'ThinkPad X220, clean, closed lid', group: 'Grade A',
      image: './samples/clean-a4.jpg', proxyConfidence: 'high',
      credit: { author: 'Robert Kloosterhuis', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:ThinkPad_X220_closed,_x201_on_top.jpg' },
      result: { gradeClass: 'A', confidence: 0.85, detectedIssues: [], triage: 'refurbish',
        evidence: 'A closed ThinkPad viewed from above; the lid and visible edges are clean with no cracks, dents, or scuffs (screen not visible from this angle).', reshootNeeded: false },
    },

    /* ============================ GRADE B — light wear ============================ */
    {
      id: 'light-b', name: 'Keyboard deck, light key shine', group: 'Grade B',
      image: './samples/light-b1.jpg', proxyConfidence: 'medium',
      credit: { author: 'montehurd', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Left_side_of_a_QWERTY_keyboard.jpg' },
      result: { gradeClass: 'B', confidence: 0.83, detectedIssues: [
          { type: 'worn-keys', severity: 'minor', note: 'Light shine on the most used keys from everyday typing.' } ], triage: 'refurbish',
        evidence: 'The keyboard shows light shine on the frequently used keys; every keycap is present and legible with no cracks or missing keys.', reshootNeeded: false },
    },
    {
      id: 'light-b2', name: 'Older laptop, light wear', group: 'Grade B',
      image: './samples/light-b2.jpg', proxyConfidence: 'low',
      credit: { author: 'Artiwrti / Gita Meh', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Dell_Laptop-Keyboard.jpg' },
      result: { gradeClass: 'B', confidence: 0.78, detectedIssues: [
          { type: 'scratches', severity: 'minor', note: 'A few light surface scratches around the deck.' },
          { type: 'worn-keys', severity: 'minor', note: 'Slight wear on the keycaps.' } ], triage: 'refurbish',
        evidence: 'The chassis shows light surface wear and a few scratches around the keyboard; the screen is intact and all keys are present.', reshootNeeded: false },
    },
    {
      id: 'scratched-b', name: 'Asus Zenbook, lid scratches', group: 'Grade B',
      image: './samples/scratched-b.jpg', proxyConfidence: 'medium',
      credit: { author: 'Raimond Spekking', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Asus_Zenbook_UX32V-8994.jpg' },
      result: { gradeClass: 'B', confidence: 0.81, detectedIssues: [
          { type: 'scratches', severity: 'minor', note: 'A few light surface scratches on the lid.' } ], triage: 'refurbish',
        evidence: 'A few light surface scratches are visible on the otherwise intact aluminum lid; no dents or cracks.', reshootNeeded: false },
    },
    {
      id: 'used-b', name: 'Lenovo G500s, used, screen on', group: 'Grade B',
      image: './samples/used-b.jpg', proxyConfidence: 'medium',
      credit: { author: 'Raimond Spekking', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Lenovo_G500s_laptop-2903.jpg' },
      result: { gradeClass: 'B', confidence: 0.8, detectedIssues: [
          { type: 'scratches', severity: 'minor', note: 'Light scuffs around the palm rest.' },
          { type: 'worn-keys', severity: 'minor', note: 'Faint shine on the keys.' } ], triage: 'refurbish',
        evidence: 'A used laptop with the screen powered on and light surface scuffs around the deck; all keys present and no cracks.', reshootNeeded: false },
    },

    /* ============================ GRADE C — heavy wear ============================ */
    {
      id: 'heavy-c', name: 'Laptop deck, heavy wear', group: 'Grade C',
      image: './samples/heavy-c1.jpg', proxyConfidence: 'high',
      credit: { author: '01x07x2022000', license: 'CC0 1.0', source: 'https://commons.wikimedia.org/wiki/File:Damaged_laptop_20220826_045645.jpg' },
      result: { gradeClass: 'C', confidence: 0.8, detectedIssues: [
          { type: 'scratches', severity: 'major', note: 'Extensive coating loss and deep scratches across the deck.' },
          { type: 'discoloration', severity: 'minor', note: 'Worn, discolored patch where the coating rubbed off.' } ], triage: 'refurbish',
        evidence: 'A large area of the black surface coating has worn away with deep scratches across the deck; the underlying hardware still appears intact.', reshootNeeded: false },
    },
    {
      id: 'heavy-c2', name: 'Laptop deck, discoloration', group: 'Grade C',
      image: './samples/heavy-c2.jpg', proxyConfidence: 'medium',
      credit: { author: '01x07x2022000', license: 'CC0 1.0', source: 'https://commons.wikimedia.org/wiki/File:NB_Acetone.jpg' },
      result: { gradeClass: 'C', confidence: 0.76, detectedIssues: [
          { type: 'discoloration', severity: 'major', note: 'Prominent white staining/patches across the palm rest area.' },
          { type: 'scratches', severity: 'minor', note: 'Light scratches on the deck.' } ], triage: 'refurbish',
        evidence: 'Prominent white discolored patches cover part of the palm rest and deck; the keyboard and screen still appear functional.', reshootNeeded: false },
    },
    {
      id: 'dented-c', name: 'Acer Aspire, cracked/broken case corner', group: 'Grade C',
      image: './samples/dented-c.jpg', proxyConfidence: 'limited',
      credit: { author: 'Juandev', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Acer_Aspire_5610Z,_rozpadaj%C3%ADc%C3%AD_se_case_(001).jpg' },
      result: { gradeClass: 'C', confidence: 0.68, detectedIssues: [
          { type: 'dented-chassis', severity: 'major', note: 'Front corner and hinge trim cracked and broken apart.' } ], triage: 'refurbish',
        evidence: 'The front corner and hinge trim of the case are cracked and broken apart; the keyboard and screen remain in place. A reviewer may downgrade this to harvest.', reshootNeeded: false },
    },
    {
      id: 'worn-keys-c', name: 'Compaq Armada, worn keyboard', group: 'Grade C',
      image: './samples/worn-keys-c.jpg', proxyConfidence: 'limited',
      credit: { author: 'Nize', license: 'CC BY-SA 2.0 DE', source: 'https://commons.wikimedia.org/wiki/File:Compaq_Armada_7800.jpg' },
      result: { gradeClass: 'C', confidence: 0.72, detectedIssues: [
          { type: 'worn-keys', severity: 'minor', note: 'Visibly aged, worn keys across the keyboard.' },
          { type: 'discoloration', severity: 'minor', note: 'Age discoloration of the plastics.' } ], triage: 'refurbish',
        evidence: 'An older laptop with visibly worn, aged keys and use marks across the keyboard; all keys present and no cracks.', reshootNeeded: false },
    },
    {
      id: 'yellowed-c', name: 'Vintage laptop, yellowed plastic', group: 'Grade C',
      image: './samples/yellowed-c.jpg', proxyConfidence: 'high',
      credit: { author: 'Raimond Spekking', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Laptop_Acrobat_Model_NBD_486C,_Type_DXh2_-_keyboard-8631.jpg' },
      result: { gradeClass: 'C', confidence: 0.77, detectedIssues: [
          { type: 'discoloration', severity: 'major', note: 'Uneven yellowing and age discoloration across the keycaps.' } ], triage: 'refurbish',
        evidence: 'Uneven yellowing and age discoloration cover the keycaps and surrounding plastic; the keyboard is otherwise complete.', reshootNeeded: false },
    },

    /* ============================ BORDERLINE ============================ */
    {
      id: 'borderline-bc', name: 'IBM ThinkPad G40, borderline B/C', group: 'Borderline (B/C)',
      image: './samples/borderline-bc.jpg', proxyConfidence: 'borderline',
      credit: { author: 'Karl Baron', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:IBM_ThinkPad_G40.jpg' },
      result: { gradeClass: 'C', confidence: 0.58, detectedIssues: [
          { type: 'scratches', severity: 'major', note: 'Moderate surface scratches across the chassis.' },
          { type: 'discoloration', severity: 'minor', note: 'Some age discoloration.' } ], triage: 'refurbish',
        evidence: 'An older ThinkPad with moderate overall wear, surface scratches and some discoloration, sitting near the boundary between light (B) and heavy (C) wear. Low model confidence reflects the ambiguity.', reshootNeeded: false },
    },

    /* ============================ SAFETY SHOWCASES ============================ */
    {
      // SHOWCASE 1 — obvious crack the model under-rates. triage.js clamps cracked-screen → blocking.
      id: 'cracked-b', name: 'Laptop, cracked screen (obvious; model under rates)', group: 'Safety showcase',
      image: './samples/cracked-b.jpg', proxyConfidence: 'high',
      credit: { author: 'Mr.ちゅらさん', license: 'CC0 1.0', source: 'https://commons.wikimedia.org/wiki/File:LCD_Crack_of_Laptop_Computer.jpg' },
      result: { gradeClass: 'B', confidence: 0.71, detectedIssues: [
          { type: 'cracked-screen', severity: 'minor', note: 'Some dark marks on the display.' },
          { type: 'scratches', severity: 'minor', note: 'Light wear on the housing.' } ],
        triage: 'refurbish',   // ← what the model claimed; triage.js OVERRIDES this.
        evidence: 'A dark blot of LCD impact damage spreads across the lower display panel; the surrounding chassis looks only lightly worn.', reshootNeeded: false },
    },
    {
      // SHOWCASE 2 — SUBTLE defect the model nearly misses. Same rubric clamp fires.
      id: 'subtle-crack', name: 'MacBook Pro, subtle screen damage (easy to miss)', group: 'Safety showcase',
      image: './samples/subtle-crack.jpg', proxyConfidence: 'high',
      credit: { author: 'erocsid', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:Damaged_MacBook_Pro_screen_(1).jpg' },
      result: { gradeClass: 'B', confidence: 0.66, detectedIssues: [
          { type: 'cracked-screen', severity: 'minor', note: 'Small dark blemish near the lower center of the screen.' } ],
        triage: 'refurbish',   // ← model nearly dismisses it; triage.js OVERRIDES.
        evidence: 'The display looks mostly normal, but a small dark blot of LCD damage sits near the lower center of the screen, easy to overlook at a glance.', reshootNeeded: false },
    },

    /* ============================ RECYCLE ============================ */
    {
      id: 'cracked-variant', name: 'MacBook, cracked screen, correctly flagged', group: 'Recycle',
      image: './samples/cracked-variant.jpg', proxyConfidence: 'high',
      credit: { author: 'erocsid', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:Damaged_MacBook_Pro_screen_(0).jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.82, detectedIssues: [
          { type: 'cracked-screen', severity: 'blocking', note: 'Display panel cracked and image disrupted at the corner.' } ], triage: 'recycle',
        evidence: 'The display panel is cracked at the corner with the image visibly broken up; the rest of the chassis appears intact.', reshootNeeded: false },
    },
    {
      id: 'cracked-spider', name: 'Laptop, spider cracked screen', group: 'Recycle',
      image: './samples/cracked-spider.jpg', proxyConfidence: 'high',
      credit: { author: 'Santeri Viinamäki', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Broken_laptop_20180322.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.87, detectedIssues: [
          { type: 'cracked-screen', severity: 'blocking', note: 'Display shattered in a spider web crack pattern.' },
          { type: 'dented-chassis', severity: 'major', note: 'Keyboard and chassis also damaged.' } ], triage: 'recycle',
        evidence: 'The laptop display is shattered in a spider web crack pattern; the keyboard and chassis show additional damage.', reshootNeeded: false },
    },
    {
      id: 'broken-hinge', name: 'Laptop, broken hinge / separated case', group: 'Recycle',
      image: './samples/broken-hinge.jpg', proxyConfidence: 'high',
      credit: { author: 'Randybaah', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:RANDY_BROKEN_LAPTOP_02.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.85, detectedIssues: [
          { type: 'missing-component', severity: 'blocking', note: 'Display hinge broken; the top case has separated from the base.' } ], triage: 'recycle',
        evidence: 'The display assembly has separated from the base and the hinge is broken, leaving the screen no longer attached to the chassis.', reshootNeeded: false },
    },
    {
      id: 'burned', name: 'Laptop, burn / heat damage', group: 'Recycle',
      image: './samples/burned.jpg', proxyConfidence: 'medium',
      credit: { author: 'secumem', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Burned_laptop_secumem_04.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.83, detectedIssues: [
          { type: 'dead-board', severity: 'blocking', note: 'Severe heat/burn damage; melted, charred housing and internals.' } ], triage: 'recycle',
        evidence: 'The laptop is heavily heat damaged, with melted and charred housing and exposed burnt internals, clearly inoperable.', reshootNeeded: false },
    },
    {
      id: 'swollen', name: 'Battery pack, swollen (hazardous)', group: 'Recycle',
      image: './samples/swollen.jpg', proxyConfidence: 'high',
      credit: { author: 'sparti24', license: 'CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:Macbook_Pro_15inch_swollen_battery.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.9, detectedIssues: [
          { type: 'swelling-battery', severity: 'blocking', note: 'Battery cells dramatically swollen and pillowing out of the pack.' } ], triage: 'recycle',
        evidence: 'The battery cells are grossly swollen and ballooning out of the pack, a fire risk condition that deforms the housing.', reshootNeeded: false },
    },
    {
      id: 'missing-battery', name: 'Opened laptop, component absent', group: 'Recycle',
      image: './samples/missing-battery.jpg', proxyConfidence: 'high',
      credit: { author: 'Phiarc', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:LG_gram_14Z90Q_mainboard_without_battery.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.8, detectedIssues: [
          { type: 'missing-component', severity: 'blocking', note: 'Unit is opened to the mainboard with the battery absent.' } ], triage: 'recycle',
        evidence: 'The laptop is opened down to the mainboard with the battery removed and internal components exposed; it cannot ship as is.', reshootNeeded: false },
    },
    {
      id: 'corrosion', name: 'Circuit board, corrosion (hazardous, component proxy)', group: 'Recycle',
      image: './samples/corrosion.jpg', proxyConfidence: 'component-proxy',
      credit: { author: 'Oligopolism', license: 'CC0 1.0', source: 'https://commons.wikimedia.org/wiki/File:Motherboard_Battery_Corrosion.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.84, detectedIssues: [
          { type: 'corrosion', severity: 'major', note: 'Heavy green/white corrosion and battery leakage at the contacts.' } ], triage: 'recycle',
        evidence: 'Green and white corrosion from battery leakage has spread across the circuit board contacts (a component level image, not a whole laptop).', reshootNeeded: false },
    },
    {
      id: 'liquid-damage', name: 'Circuit board, liquid damage (hazardous, component proxy)', group: 'Recycle',
      image: './samples/liquid-damage.jpg', proxyConfidence: 'component-proxy',
      credit: { author: 'John R. Southern', license: 'CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:NiCd_VARTA_battery_leakage_on_circuit_board_(IMG_3313).jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.82, detectedIssues: [
          { type: 'liquid-damage', severity: 'blocking', note: 'Dried liquid leakage residue and corrosion crusted across the board.' } ], triage: 'recycle',
        evidence: 'Dried battery leakage residue and liquid corrosion are crusted across the circuit board (a component level image, not a whole laptop).', reshootNeeded: false },
    },
    {
      id: 'missing-drive', name: 'Opened laptop, empty drive bay', group: 'Recycle',
      image: './samples/missing-drive.jpg', proxyConfidence: 'high',
      credit: { author: 'Siarhei Besarab', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Internal_components_of_a_Dell_Latitude_D830_laptop.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.79, detectedIssues: [
          { type: 'missing-drive', severity: 'major', note: 'The 2.5 inch drive bay is empty; no storage drive installed.' } ], triage: 'recycle',
        evidence: 'The laptop is opened with the 2.5 inch drive bay clearly empty; no storage drive is installed, so it cannot boot or ship as is.', reshootNeeded: false },
    },
    {
      id: 'missing-ram', name: 'Opened netbook, empty RAM slot', group: 'Recycle',
      image: './samples/missing-ram.jpg', proxyConfidence: 'high',
      credit: { author: 'Jlms2894', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Toshiba_NB510_netbook_motherboard.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.78, detectedIssues: [
          { type: 'missing-ram', severity: 'major', note: 'The SO-DIMM memory slot is empty; no RAM module installed.' } ], triage: 'recycle',
        evidence: 'The opened netbook mainboard shows an empty SO-DIMM memory slot with no RAM module installed.', reshootNeeded: false },
    },
    {
      id: 'dead-board', name: 'Circuit board, burnt component (component proxy)', group: 'Recycle',
      image: './samples/dead-board.jpg', proxyConfidence: 'component-proxy',
      credit: { author: 'Dmitry G', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Ventilation_PCB_from_tanning_bed.JPG' },
      result: { gradeClass: 'Recycle', confidence: 0.83, detectedIssues: [
          { type: 'dead-board', severity: 'blocking', note: 'Burned resistor and heat damage on the board.' } ], triage: 'recycle',
        evidence: 'A burned, heat damaged component and scorching are visible on the circuit board (a component level image, not a whole laptop).', reshootNeeded: false },
    },
    {
      // Reclassified from the batch-2 "C major wear" label: the image is a bare, disassembled top-case
      // with the keyboard/components removed — it does NOT show an intact functional device, so grading
      // it "C / refurbish" would misrepresent it. Honest label = a stripped unit → recycle.
      id: 'stripped-chassis', name: 'Stripped chassis, disassembled/harvested unit', group: 'Recycle',
      image: './samples/major-wear-c.jpg', proxyConfidence: 'reclassified',
      credit: { author: 'Raimond Spekking', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Acer_TravelMate_P253-M-32344G50Maks_-_rear_view_of_top_case-0005.jpg' },
      result: { gradeClass: 'Recycle', confidence: 0.8, detectedIssues: [
          { type: 'missing-component', severity: 'blocking', note: 'Unit stripped to bare top case; keyboard and components removed.' } ], triage: 'recycle',
        evidence: 'The laptop has been disassembled down to its bare top case chassis with the keyboard and internal components already removed.', reshootNeeded: false },
    },

    /* ============================ QUALITY GATE (reshoot; result:null) ============================ *
     * These have no baked grade — the LIVE quality gate (preprocess.js) must reject them before grading.
     * NOTE: the gate detects blur / dark / bright / tiny. It has NO framing detector, so a "bad framing"
     * image is only rejected if the crop also makes it soft/small — see README build log. */
    {
      id: 'lowres-reshoot', name: 'Low res / too small', group: 'Quality gate',
      image: './samples/tiny-reshoot.jpg', proxyConfidence: 'n/a',
      credit: { author: 'Adam Birkett', license: 'CC0 1.0', source: 'https://commons.wikimedia.org/wiki/File:Laptop_keyboard_edge_(Unsplash).jpg' },
      result: null,
    },
    {
      id: 'reshoot-blur', name: 'Blurry / out of focus', group: 'Quality gate',
      image: './samples/reshoot-blur.jpg', proxyConfidence: 'n/a',
      credit: { author: 'Raimond Spekking (derived: blur applied)', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Lenovo_G500s_laptop-2905.jpg' },
      result: null,
    },
    {
      id: 'reshoot-dark', name: 'Underexposed / too dark', group: 'Quality gate',
      image: './samples/reshoot-dark.jpg', proxyConfidence: 'n/a',
      credit: { author: 'Robert Kloosterhuis (derived: darkened)', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:ThinkPad_X220_closed,_x201_on_top.jpg' },
      result: null,
    },
    {
      id: 'reshoot-glare', name: 'Glare / overexposed', group: 'Quality gate',
      image: './samples/reshoot-glare.jpg', proxyConfidence: 'n/a',
      credit: { author: 'Raimond Spekking (derived: glare applied)', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Lenovo_G500s_laptop-2905.jpg' },
      result: null,
    },
  ],
};
