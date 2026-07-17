# ReClaim Vision: industrial grade inspection for the digital divide

*Case study · Nonprofit AI portfolio · Project 2 of 7*

![ReClaim Vision: device grading against a real refurbishment standard](assets/01-hero.png)

---

## The pallet problem

A refurbishing nonprofit (PCs for People, Human-I-T, a Goodwill tech program) receives donated
computers by the pallet. Before a single machine reaches a family on the wrong side of the digital
divide, somebody has to inspect it: is this a wipe and deploy, a parts donor, or electronic waste?

Today that somebody is a volunteer with a marker, and the answer depends on which volunteer.
One person's "light wear" is another's "too rough to ship." The same laptop gets a different fate
on a different afternoon. Inconsistent grading cuts both ways, and both ways hurt: good machines
get scrapped (a working computer that should have closed someone's homework gap becomes shredder
feed) and bad machines ship, teaching a first time computer owner that donated tech can't be
trusted.

The bottleneck isn't generosity. Donations arrive faster than volunteers can grade them.
**The bottleneck is consistent inspection, and consistent inspection is an engineering problem.**

## What it does

Point a camera (or upload a photo) at a donated device. ReClaim Vision returns a grade card:

- **A grade:** A, B, C, or Recycle, defined by a versioned rubric grounded in the published
  grading tiers real refurbishers use (Dell Refurbished's cosmetic grades, CompuCycle's
  cosmetic/functional scale, SERI R2v3's reuse first rules).
- **The evidence:** what the model actually saw, in words: *"Spidering crack lines radiate
  across the display panel from a top impact point."* Never a bare verdict.
- **A triage decision:** refurbish, harvest for parts, or recycle, derived deterministically
  from the rubric, not taken from the model's mouth.
- **A human override:** the volunteer stays in charge, with one exception you'll want to keep.

## The part that matters: the model observes, the rubric decides

Here's the failure mode of pointing an AI at inspection: vision models are agreeable and
inconsistent. Ask one "is this laptop OK?" and it might call a cracked screen "minor cosmetic
wear" today. Tomorrow, the same photo, a different answer. In a warehouse, an agreeable model
ships broken laptops to families.

So ReClaim doesn't let the model decide. The rubric assigns every defect type a **severity floor**
(a cracked screen is *always* at least "blocking," no matter how the model rates it) and a plain
JavaScript engine recomputes the decision from the rubric, enforcing one hard rule: **no device
with a blocking defect can ever be graded "refurbish."**

We can show it live. The demo's baked model output for this laptop actually calls the crack
"minor" and suggests grade B, refurbish, a real model being really wrong:

![The rubric clamp: model said "minor," the rubric raised it to blocking and refused "refurbish"](assets/02-safety-clamp.png)

The grade card shows the catch in the open: the issue chip reads **"rubric raised this from
'minor'"**, the safety banner explains that the model's decision was overridden, and the audit
line says it plainly: *model suggested "refurbish"; ReClaim's rubric derived decision is
"harvest." The rubric decides.* The model only has to *spot* the defect. It doesn't have to be
honest about how bad it is; the rubric's floor holds either way.

And the safety rule outranks people too, in exactly one direction. A volunteer can always be
*more* cautious than the tool: downgrade a decision, send a marginal device to parts. But
overriding a device with a blocking defect back up to "refurbish" is refused:

![Override blocked: the safety rule holds even against a human override](assets/03-override-blocked.png)

Overrides that run one way are how real safety rules work: human judgment can add caution, but
no one, human or model, can waive the floor.

## The discipline behind it: inspection as a quality process, not a guess

This isn't an AI trick. It's standard quality inspection discipline applied to electronic waste.
Any field that can't afford inconsistent judgment converges on the same structure: a **documented,
versioned spec** defines every defect class and its severity; the inspection step **captures
evidence** for every flag; disposition follows the spec, not the inspector's mood; and no single
reading gets to override the hard limits. You wouldn't let an inspection tool free associate about
whether a part "looks fine," and a warehouse grading donated laptops shouldn't either. (I'm fluent
in this from a background in high precision manufacturing inspection; the principles below are
industry standard, not anyone's secret sauce.)

ReClaim Vision is that structure, in software:

| Inspection principle | In ReClaim Vision |
|----------------------|-------------------|
| A versioned spec of defect classes + severity thresholds | `rubric.js`: versioned grade classes + severity floors, grounded in published refurb standards |
| Capture evidence for every flag | The vision model's structured output + its evidence sentence |
| Disposition follows the spec, not the tool | `triage.js`: deterministic decision engine, plain JavaScript, zero AI |
| Hard limits nobody can waive | "No blocking defect ships as refurbish," enforced against model *and* human |
| Reject and recapture on a bad reading | The photo quality gate |

That last row matters more than it looks. In any rigorous inspection process, a reading from a bad
capture isn't a measurement; it's noise. ReClaim applies the same rule at the front door: a
blurry, dark, glared, or too small photo is rejected *before* the model sees it, with a reshoot
prompt instead of a confidently wrong grade:

![The quality gate: a low resolution photo is refused, not graded](assets/04-quality-gate.png)

And because the rubric is data, not code, the severity floors encode real world hazards a
cosmetic only grader would miss: a swollen battery isn't just "blocking," it's flagged hazardous
and routed to recycling, never to a parts bench where someone would open the case:

![Hazard routing: swollen battery graded Recycle with the hazard flagged](assets/05-hazard-recycle.png)

## Built like a nonprofit has to run it: free

| Choice | Why it matters to a nonprofit |
|--------|------------------------------|
| Runs in the browser, no install | A donation intake table can use a webcam and a bookmark |
| Vision model runs locally via Ollama (free, open VLMs) | $0/month, forever: no API bill, no vendor |
| Photos never leave the machine | The only network call in live mode is to your own computer |
| Rubric + safety engine are plain JavaScript | Auditable by anyone; no AI required to check the AI |
| Swapping standards is a config edit | Adopt R2v3 language or a house grading scale without a rebuild |

## The honest numbers

- **26 of 26** automated acceptance tests pass: the safety rule, the severity floors, the one way
  override guard, grading consistency, and the quality gate, all verified in under a second with
  zero model calls. The safety engine is provably correct *independent of any AI*.
- **The demo catches a real failure:** the baked model output genuinely underrates a cracked
  screen, and the rubric clamp catches it live in your browser, not a canned animation.
- **Known limit:** a vision model can miss damage entirely (a hairline crack at a bad angle), and
  the demo grades a curated set of openly licensed real device photos; grade agreement against a
  self labeled set of self photographed devices is the QA gate (target: ≥70% agreement on coarse grades,
  ≥90% recall on blocking defects). That's why the design is conservative: evidence shown for
  every call, a human in the loop, and grades kept coarse on purpose.

## What this means beyond electronic waste

"A versioned rubric with severity floors, a model that only observes, a deterministic engine that
decides, and evidence for every call" isn't an electronic waste trick. It's how you make any visual
inspection trustworthy. Donated medical equipment. Tool library intake. Housing repair triage
photos. Anywhere a nonprofit needs consistent eyes on physical goods, the same verifiable
inspection pipeline applies.

That's what I build: AI tools whose claims you can check.

---

*Demo: click to try, no setup. Instant demo mode with baked model outputs (the verification
engine runs live either way), or point it at your own free local vision model. Sample images are
openly licensed public photos (CC0 / CC BY / CC BY-SA), credited per image; the rubric's grade
language paraphrases published public standards (see `research/refurb-grading-standards.md` for
sources). No client data was used.*
