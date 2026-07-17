# BenefitsBridge: the benefits navigator that refuses to answer without a citation

Answers plain language questions about SNAP and energy assistance eligibility **only** from official
rule text it actually retrieved. Every statement cites the rule it came from, with a verbatim quote you
can check. Ask about a program it has not loaded and it **refuses and routes you to a caseworker**
instead of guessing.

**[▶ Live demo](https://claude.ai/code/artifact/a08b8a99-b11b-4a2f-9e81-411f874f2e89)** · **[Full case study](case-study.md)**

## The problem

Benefits rules are legal documents wearing a public face. People who qualify never apply because they
cannot tell whether they qualify. This is the domain where an agreeable model does the most damage: a
wrong "yes" wastes a trip someone could not afford to make, and a wrong "no" costs them food or heat.

## What's verifiable (the differentiator)

The refusal is the feature. Three guards run in plain JavaScript ([`build/citation.js`](build/citation.js)),
and none of them trust the model:

- **Citation grounding.** Every answer must cite retrieved official text, and each cited quote must be a
  real substring of the source rule. Nothing grounds it, nothing ships.
- **Number guard.** Income percentages and dollar limits must appear in the loaded rules. A planted
  150 percent figure that exists nowhere in the corpus is caught and flagged live, in your browser.
- **Determination guard.** The tool never asserts "you qualify" or "usted califica". Informational,
  hedged phrasing is allowed; a categorical determination is blocked in both languages.

Refusal is a first class safe outcome, not an error. Ask about Medicaid, which is not in the loaded
corpus, and it tells you so and routes you to a caseworker.

## Scope, stated honestly

Maryland LIHEAP and SNAP: 21 verbatim rule chunks from dhs.maryland.gov and USDA FNS. Benefits rules
vary by state, and pretending they are universal is the toy trap, so the jurisdiction is labeled and the
corpus is configurable. Informational only, never a determination.

English and Spanish. The prose is translated but the cited quote stays in its source language, because a
translated quote stops being a verifiable substring. A Spanish speaker sees the same official evidence an
English speaker does.

**Known limit:** in Demo mode a freely typed Spanish question will not match the preset keyword lists,
which are English only. It degrades honestly, asking you to pick a preset or switch to Live mode, rather
than faking a match. Live mode retrieval is language agnostic and does not have this gap.

## Run it locally

```bash
cd build
python3 -m http.server 8000        # open http://localhost:8000
node test.mjs                      # 27 assertions, zero model calls, <1s
```

Demo mode (default) runs entirely offline on pre computed real model outputs, while the citation check
still runs live in your browser. Switch to **Live mode** to point it at your own local
[Ollama](https://ollama.com) model.

## Stack

Plain HTML/CSS/JS, no build step. In browser embeddings via Transformers.js (live mode), in memory cosine
retrieval ([`build/rag-scaffold.js`](build/rag-scaffold.js)), local Ollama LLM, and the LLM free
verification core. `benefitsbridge-demo.artifact.html` is the single file bundle behind the live demo.

Every access statistic in the case study is backed by a verbatim quote in
[`access-stats-sources.md`](access-stats-sources.md), including the figures that **could not** be
verified and were therefore left out.

**Status:** Shipped. · Built by [Keaton Taliaferro](https://www.linkedin.com/in/keaton-taliaferro-59109a126/) · [GitHub](https://github.com/skeeter-spec)
