# GrantMatch — the grant assistant that refuses to lie to you

*Case study · Nonprofit AI portfolio · Project 1 of 7*

![GrantMatch — RFP compliance checker](assets/01-hero.png)

---

## The 40-hour heartbreak

Ask a small nonprofit what a grant application costs and they'll tell you: twenty to forty staff
hours, usually borrowed from evenings, usually from someone whose actual job is running programs.

Now ask what happens when it's rejected — not for weak ideas, not for weak writing, but because
page 3 of the RFP required an organizational chart and nobody caught it. The application is
disqualified before a human ever reads the mission statement. Forty hours, gone on a technicality.

That's the failure GrantMatch was built for. Not "write my grant for me" — the world has enough
of those. The expensive failure in grant writing isn't prose. **It's the mandatory requirement
nobody noticed.**

## What it does

Feed GrantMatch two things: the funder's RFP, and your draft application.

1. **It reads the RFP the way a compliance officer would** — extracting every stated requirement
   into a checklist: eligibility rules, deadlines, budget caps, required attachments, format rules.
   Each one is tagged mandatory or optional, and each one carries a **verbatim quote from the RFP**
   proving it's real. Tested against a real, public community-foundation RFP (Community Foundation
   for Brevard, 2026 cycle), it extracted all 14 requirements a human reviewer identified.

2. **It checks your draft against every single one** — and shows its work. Every "met" must cite
   an exact quote *from your draft*. Every gap gets a plain-English note about what's still needed.

![Compliance scorecard — 71% covered, not ready to submit](assets/02-scorecard.png)

The scorecard reads the way a grants director thinks: *10 of 14 mandatory requirements met.
4 missing. Not ready to submit.* And the missing four are exactly the quiet killers — a state
solicitation-registration statement, an outstanding-reports confirmation, an independent audit
attachment, the bylaws.

![Coverage table — every requirement, evidence quoted, gaps explained](assets/03-coverage-table.png)

## The part that matters: it can't be sweet-talked

Here's the problem with asking an AI "is my application compliant?" — AI models are agreeable.
They want to say yes. In a domain where a false "yes" costs a nonprofit its grant, agreeable is
dangerous.

So GrantMatch doesn't trust its own AI. Every claim the model makes is **independently re-checked
in plain, inspectable code**: if the model says a requirement is met, the evidence it cites must
exist — word for word — in your draft. Not paraphrased. Not "close enough." Verbatim, or it
doesn't count.

We can prove it, live. Delete the sentence about your organization's operating history and
re-check:

![The fabrication guard catching an unverifiable claim](assets/04-fabrication-catch.png)

The model still claimed the requirement was met — models do that. GrantMatch caught it: **"1
compliance claim cited evidence not found in the draft — the checker refused to count it as
met."** The row flips from green to flagged, the score drops from 71% to 64%, and the director
knows exactly what needs attention. The tool's honesty doesn't depend on the model's honesty.

![The downgraded row — claimed met, verified unverifiable](assets/05-fabrication-table-row.png)

That's the design thesis of this whole portfolio: **not AI wrappers — verifiable tools.** Every
green checkmark is backed by something a human can check in ten seconds.

## Built like a nonprofit has to run it: free

| Choice | Why it matters to a nonprofit |
|--------|------------------------------|
| Runs entirely in the browser | Nothing to install, nothing to subscribe to |
| Embeddings computed on your machine (Transformers.js) | Your prior grants never leave your computer |
| LLM runs locally via Ollama (free, open models) | $0/month, forever — no API bill, no vendor |
| Verification engine is plain JavaScript | Auditable by anyone; no AI required to check the AI |

Privacy falls out of the architecture instead of a policy page: in live mode, the only network
call is to your own machine.

## The honest numbers

- **14 of 14** requirements recovered from a real public RFP, each with a verified verbatim citation
- **4 of 4** deliberately omitted requirements correctly flagged missing — zero false "met"
- **48 of 48** automated acceptance tests pass, including the fabrication guard and determinism
  (same inputs → same verdicts, every run)
- **Known limit:** a small local model can miss subtly-worded requirements. That's why the design
  is conservative — flag when unsure, quote every source, keep the human in the loop. The
  checklist is a second set of eyes, not a substitute for the grants director.

## What this means beyond grants

"Extract every requirement, then prove coverage with quoted evidence" isn't a grants trick — it's
a pattern. Benefits eligibility. Contract compliance. Accreditation checklists. Anywhere an
organization has to satisfy a document full of rules, the same verifiable engine applies.

That's what I build: AI tools whose claims you can check.

---

*Demo: click-to-try, no setup — instant demo mode, or point it at your own free local model.
Sample data is public (a real community-foundation RFP) and synthetic (a fictional applicant);
no client data was used.*
