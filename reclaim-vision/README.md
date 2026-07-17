# ReClaim Vision — industrial-grade inspection for donated electronics

Grades a donated computer for refurbishment **consistently**, against a real refurbisher standard, and
shows what it saw. The vision model only *observes*; a versioned rubric with severity floors *decides* —
and **no device with a blocking defect can ever be graded "refurbish,"** enforced against the model and
a human override alike.

**Local demo (QA in progress)** · **[Full case study](case-study.md)** · **[The grading rubric's sources](grading-standards.md)**

## The problem

A refurbishing nonprofit receives donated PCs by the pallet. Before a machine reaches a family, someone
grades it: deploy, parts, or e-waste? Today that's a volunteer with a marker, and the answer depends on
which volunteer — good machines get scrapped, bad machines ship. The bottleneck is *consistent*
inspection, and consistent inspection is an engineering problem.

## What's verifiable (the differentiator)

This is standard quality-inspection discipline applied to e-waste — a documented spec defines every
defect class and its severity, evidence is captured for every flag, and no single reading can waive the
hard limits:

- **The rubric decides, not the model.** Every defect type has a **severity floor**
  ([`build/rubric.js`](build/rubric.js)); a cracked screen is *always* at least blocking, however the
  model rates it. A plain-JS engine ([`build/triage.js`](build/triage.js)) re-derives the disposition
  from the rubric. The model only has to *spot* the defect — it doesn't have to be honest about severity.
- **One-way human override.** A volunteer can always be *more* cautious, but overriding a blocking-defect
  device back up to "refurbish" is refused. No one — human or model — waives the floor.
- **A quality gate** rejects a blurry/dark/glared/too-small photo *before* the model sees it — a bad
  capture is noise wearing a lab coat, not a measurement.
- **Evidence for every call** — the model states what it saw in words, never a bare verdict.

## Run it locally

```bash
cd build
python3 -m http.server 8000        # open http://localhost:8000
node test.mjs                      # 23 assertions: safety rule, floors, override guard, quality gate
```

Demo mode's baked model output genuinely under-rates a cracked screen — a real model being really wrong
— and the rubric clamp catches it live in your browser. Point it at your own local
[Ollama](https://ollama.com) vision model for the full pipeline.

## Status

**Demo ready; QA in progress.** The safety/triage engine is provably correct independent of any model
(23/23 tests). The remaining QA gate is grade-agreement measurement against a set of real photographed
devices (target ≥70% agreement on coarse grades, ≥90% recall on blocking defects) — which is why there's
no public live-demo link yet. This is my signature project: where a background in disciplined,
high-precision inspection maps directly onto a nonprofit problem.

Built by [Keaton Taliaferro](https://www.linkedin.com/in/keaton-taliaferro-59109a126/) · [GitHub](https://github.com/skeeter-spec)
