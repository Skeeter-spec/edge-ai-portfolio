# BenefitsBridge: the benefits bot that refuses to guess

*Case study · Nonprofit AI portfolio · Project 5 of 7*

![A grounded answer about SNAP income limits, with every statement citing a verbatim quote from the official rule](assets/hero-grounded-citations.png)

---

## The eligibility maze

Eligibility rules for public benefits are legal documents wearing a public face, and the people
they exist to help often cannot use them. In the federal government's own 2023 assessment of adult
skills, 28 percent of American adults performed at the lowest level of literacy proficiency, up
from 19 percent just six years earlier. Millions more meet these documents in a second language:
the Census Bureau reports that among people who speak another language at home, only 62 percent
also speak English very well. Congress conceded the readability problem in 2010, passing a law
whose stated purpose is "promoting clear Government communication that the public can understand
and use." Benefits eligibility text remains what it has long been: dense, conditional, and mostly
in English.

Look at the rules BenefitsBridge loads and the problem is visible on the page. SNAP alone asks a
household to compare gross monthly income against 130 percent of the poverty level, then net income
against 100 percent, then countable resources against a dollar limit that changes if someone in the
household is over 60 or disabled. Maryland's energy assistance uses a different threshold, 175
percent of the federal poverty level, administered by a different office, with a categorical
shortcut if the household already receives SNAP. Every one of those figures is public. The
composite question a person actually has, do I qualify, is genuinely hard to answer from the
documents, and many people never get an answer at all. Community organizations fill that gap with
human navigators, and the humans are stretched thin.

An AI chatbot looks like the obvious relief valve, and here is where the trap opens. Benefits
eligibility is exactly the domain where a language model's failure mode does the most harm. A
confident wrong "yes" sends a family to a social services office to be turned away, having taken
time off work for it. A confident wrong "no" quietly closes a door that was open: the household
never applies for help it was owed. Both failures sound helpful in the moment. A benefits bot that
guesses is worse than no bot at all.

## What it does

BenefitsBridge is a chat tool that answers questions about two Maryland benefit programs, energy
assistance (LIHEAP, which Maryland runs through its Office of Home Energy Programs) and SNAP, in
plain language, in English or Spanish. Under the hood it is deliberately narrow:

*   It answers **only from the official rule text it has loaded**: verbatim passages from the
    Maryland Department of Human Services and USDA Food and Nutrition Service, each carrying its
    source URL. The model is never asked to remember benefits law, only to explain the passage in
    front of it.
*   **Every statement carries a citation**: a quote copied character for character from the
    official rule, displayed under the claim it supports, with a link to the source.
*   It **never issues a determination.** It says "you may qualify if" and never "you qualify."
    Every answer ends the same way: a caseworker makes the real decision, and here is the next step.

The scope is honest on purpose. Benefits rules vary by state, so the tool names its jurisdiction
(Maryland) instead of pretending eligibility is universal. The rule corpus carries effective dates,
because rules change. And the two loaded programs are labeled in the interface, which matters for
the feature that defines the tool: what it does when you ask about anything else.

## The refusal is the feature

Ask BenefitsBridge about Medicaid, a program it has no rules for, and it does the thing most
chatbots are built to never do:

![Asked about Medicaid, the tool declines to guess and routes to a caseworker](assets/refusal-routed.png)

It refuses, says exactly why, and hands off to a human. No generic filler about Medicaid from the
model's training data, which might be another state's rules or last decade's. The test suite treats
this refusal as a success state with the same weight as a correct answer, because in this domain it
is one. A navigator tool earns trust by what it will not say.

## The part that does not trust the model

This portfolio's thesis is that nonprofit AI has to be verifiable, not vibes. So the answer the
model produces is not what the user sees. It is what a separate verification layer inspects first,
in plain readable JavaScript that contains no AI and makes no network calls. Three guards, none of
which take the model's word for anything:

*   **Citation grounding.** Every claim must cite a quote that appears verbatim in the loaded
    official rules. A cited quote that is not actually there gets the claim downgraded and flagged,
    never shown as fact. This also catches contradictions, because a claim that inverts a rule
    cannot produce a real quote for itself.
*   **The number guard.** Every figure in an answer, income percentages, dollar limits, deadlines,
    must appear in the official rules. Benefits are numbers; a wrong threshold is the single most
    damaging thing a benefits bot can say. An invented figure structurally cannot pass, no matter
    how confidently the model cites.
*   **The determination guard.** The answer's prose is scanned, in English and Spanish, for
    categorical eligibility language. "You qualify," "you are eligible," "usted califica": blocked,
    even when every citation checks out. Hedged informational phrasing passes. A statute can be
    quoted; a determination belongs to a caseworker.

The demo ships its own failure case, one click away, so nobody has to take this on faith:

![A deliberately fabricated answer blocked: the invented 150 percent figure and an unverifiable quote are both flagged](assets/fabrication-blocked.png)

*Above: a planted bad answer of exactly the kind small models produce. The real SNAP gross income
limit is 130 percent of the poverty level; this answer claims 150. The number guard flags 150 as
appearing nowhere in the rules, the citation guard fails the fabricated quote, and the answer is
blocked with the reasons shown. The check runs live in your browser.*

## Same evidence in every language

Benefits access is a language access problem, so BenefitsBridge answers in Spanish. The design
decision worth noticing is what does not get translated:

![The same SNAP answer in Spanish: translated prose, identical verbatim English quotes from the official rules](assets/spanish-parity.png)

The Spanish answer carries the same verbatim English quotes from the same official sources as the
English answer. The prose translates; the evidence does not change, because a translated quote
would no longer be checkable against the source document. A Spanish speaking applicant gets the
identical audit trail, not a summary of one. The determination guard runs in both languages, and
the test suite asserts that English and Spanish answers cite identical sources, so language parity
is a verified property rather than a promise.

## The honest math

The whole stack is free software. The verification layer is plain JavaScript running in the
browser. The demo answers are served instantly with the verification running live on them, and a
technical reviewer can flip the same page to Live mode and point it at a small open model running
locally through Ollama, at zero cost, on hardware a nonprofit already owns. There is no API bill,
no subscription, and no user account. The tool stores nothing about the people who ask it
questions: no names, no incomes, no transcripts.

## Honest limitations

*   **Rules change.** Every loaded rule carries its source URL and effective date, and the tool
    presents itself as informational, never authoritative. Keeping the corpus current is an
    operational task the deploying organization owns.
*   **One state, two programs.** Maryland LIHEAP and SNAP, labeled as such. Scaling to more states
    is a data task by design, but the tool never pretends coverage it does not have.
*   **A small model is a small model.** The grounded task, explain the passage in front of you, is
    chosen because small open models do it reliably. The guards exist because they still
    occasionally err inside their lane. Spanish fluency varies by model and is exactly the kind of
    thing the citation parity check keeps honest.
*   **The demo answers are pre baked.** The click to try page ships real model outputs generated
    in advance so it works instantly with no server. The verification running on them is live and
    real, and Live mode connects the same page to a real local model.
*   **It informs; it does not enroll.** BenefitsBridge does not fill out applications, store
    personal information, or track cases. It gets a person to the right door with the right
    passage of the rules in hand, and hands them to a human.

## Under the hood

| | |
|---|---|
| Programs | Maryland LIHEAP (OHEP) and SNAP, real official rule text with source URLs and effective dates |
| Retrieval | In browser embeddings (Transformers.js) over the rule corpus in Live mode; shared `rag-scaffold` component |
| Model | Small open model (Llama 3.2 / Qwen 2.5 class) via local Ollama in Live mode; pre generated real outputs in the instant demo |
| Verification | Citation, number, and determination guards in plain JavaScript (`citation.js`); no AI, no network calls, source level test proves it |
| Languages | English and Spanish, with citation parity asserted by the test suite |
| Refusal path | Unloaded program → decline + route to a caseworker; treated as a success state in tests |
| Privacy | No user data stored, no account, no transcript retention |
| Cost to operate | $0 per month. Free software, local model, static page |

*Part of a seven project portfolio of verifiable AI tools for nonprofits. The through line: every
claim is backed by something a human can check. Here, the check is the quote under every sentence,
and the refusal when there is none.*

---

**Sources for the access claims** (verified quotes on file in `access-stats-sources.md`):
adult literacy, NCES, PIAAC 2023 national results (28 percent of adults at Level 1 or below, up
from 19 percent in 2017), nces.ed.gov; English proficiency, U.S. Census Bureau, ACS language use
tables 2017 to 2021 (62 percent of people who speak another language at home also speak English
very well), census.gov; Plain Writing Act of 2010, Public Law 111-274, congress.gov. Program rule
figures (130 and 100 percent SNAP income tests, 175 percent Maryland energy assistance threshold,
categorical eligibility) are quoted from the same official rule corpus the tool itself loads, with
source URLs in `build/demo-data.js`. Benefit take up rates are deliberately not cited: the
federal reports stating them could not be retrieved for verbatim verification at the time of
writing, and this case study does not state figures it could not check.
