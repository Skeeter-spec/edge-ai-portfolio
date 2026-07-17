# ColdWatch — the fridge alarm that calls it early

A ~$21 edge sensor that flags a failing food-bank fridge or freezer while the food is still safe, before it spoils donated
food, **ignores door-opens** so the alarm stays trusted, and **alerts offline** — with **zero AI at
runtime.** The intelligence is ~150 lines of deterministic signal processing, readable top to bottom.

**[▶ Live demo](https://claude.ai/code/artifact/a76d847d-5f7d-4627-a2c5-2308348ac151)** · **[Full case study](case-study.md)**

## The problem

A walk-in fridge fails Friday night; by Monday, thousands of dollars of donated perishables are in the
dumpster. The failure wasn't sudden — a compressor fades over hours. A $5 thermometer fails three ways:
it alerts *after* the damage, it cries wolf on every door-open until staff mute it, and it assumes WiFi
that cold storage doesn't have.

## What's verifiable (the differentiator)

Three tests run on-device ([`build/anomaly.js`](build/anomaly.js)):

- **Predictive drift** — a rolling regression fires a *warning while the food is still safe* if the
  warming trend projects a breach within the horizon.
- **Door-open discrimination** — a spike that recovers within a grace window is a restock (silent);
  only a *sustained* excursion escalates. Same peak temperature, different duration → different verdict.
- **Threshold** — out of band past the grace window → critical, immediately.

Two things make the claims checkable: the decision logic ships **twice on purpose** — browser JS *and*
real ESP32 C firmware ([`build/firmware/coldwatch.ino`](build/firmware/coldwatch.ino)) — so a reviewer
can confirm neither fakes the other; and the "alerts offline" claim is **enforced by a source-level
test** that fails the build if the decision module contains any network primitive.

**One electrician's catch:** the node must not share the fridge's power circuit, or it dies in the exact
outage it exists to detect — hence battery/power-bank backup in the deployment guide.

## Run it locally

```bash
cd build
python3 -m http.server 8000        # open http://localhost:8000
node test.mjs                      # 11 assertions incl. the offline-by-construction check
```

Deterministic seeded scenarios (normal / door-open / failing compressor / freezer failure) replay in
the dashboard — every run identical, every screenshot in the case study reproducible from this code.

## Stack

Plain HTML/CSS/JS + a hand-rolled zero-dependency SVG time-series chart
([`build/timeseries-dashboard.js`](build/timeseries-dashboard.js) — no CDN, runs from a file, offline).
ESP32 + DS18B20 waterproof probe hardware. `coldwatch-demo.artifact.html` is the single-file bundle
behind the live demo.

**Status:** Shipped (physical wiring photo is the planned next addition). · Built by [Keaton Taliaferro](https://www.linkedin.com/in/keaton-taliaferro-59109a126/) · [GitHub](https://github.com/skeeter-spec)
