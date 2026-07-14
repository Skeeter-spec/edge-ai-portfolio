# GrantMatch — the grant assistant that refuses to lie to you

Turns a funder's RFP into a checklist of **every** requirement — each with a verbatim quote proving
it's real — then checks your draft against all of them and **refuses to mark anything "met" unless it
can quote your own draft back, word for word.**

**[▶ Live demo](https://claude.ai/code/artifact/a8141275-06af-443b-a983-7c2a9f381744)** · **[Full case study](case-study.md)**

## The problem

A small nonprofit spends 20–40 staff hours on a grant application and gets auto-rejected — not for a
weak mission, but because page 3 of the RFP required an org chart nobody caught. The expensive failure
in grant writing isn't prose. It's the mandatory requirement nobody noticed.

## What's verifiable (the differentiator)

Asking an AI "is my application compliant?" is dangerous — models are agreeable and want to say yes.
GrantMatch never trusts its own model. Every claim is independently re-checked in plain JavaScript
([`build/compliance.js`](build/compliance.js)):

- Every extracted requirement carries a **verbatim substring of the RFP** — a citation you can check.
- Every "met" must cite a **verbatim substring of your draft**. Paraphrase, "close enough," or invented
  evidence is downgraded to *unverified* and **never counted as covered**.

Delete a sentence from the draft and re-check: the model still claims coverage, and GrantMatch catches
it live — the score drops and the row flips from green to flagged. The tool's honesty doesn't depend on
the model's honesty.

## Run it locally

```bash
cd build
python3 -m http.server 8000        # open http://localhost:8000
node test.mjs                      # 48 assertions, zero model calls, <1s
```

Demo mode (default) runs entirely offline with pre-computed real model outputs; the verification engine
still runs live in your browser. Switch to **Live mode** to point it at your own local
[Ollama](https://ollama.com) model.

## Stack

Plain HTML/CSS/JS, no build step. In-browser embeddings via Transformers.js (live mode), in-memory
cosine retrieval ([`build/rag-scaffold.js`](build/rag-scaffold.js)), local Ollama LLM, and the
LLM-free verification core. `grantmatch-demo.artifact.html` is the single-file bundle behind the live demo.

**Status:** Shipped. · Built by [Keaton Taliaferro](https://www.linkedin.com/in/keaton-taliaferro-59109a126/) · [GitHub](https://github.com/skeeter-spec)
