# ColdWatch: the fridge alarm that calls it early, and knows when you're just restocking

*Case study · Nonprofit AI portfolio · Project 3 of 7*

![ColdWatch: predictive warning fires while the temperature is still inside the safe band](assets/hero-predictive-warning.png)

---

## The overnight problem

A food bank's walk in fridge fails on a Friday night. Nobody's in the building. By Monday morning
the milk, the produce, the trays of donated prepared meals (everything a community donated and
volunteers sorted) goes in the dumpster, and the food bank files it under "shrink."

The cruel part is that the failure wasn't sudden. Compressors rarely die like a light switch; they
fade, losing efficiency over hours while the temperature creeps upward. The information needed to
save that food existed all weekend. Nothing was listening for it.

The obvious fix (a $5 fridge thermometer with an alarm) fails three ways:

1. **It alerts after the damage.** By the time temperature crosses the danger line, the clock on
   food safety has already been running.
2. **It cries wolf.** Every door opening spikes the sensor. After the third false alarm during a
   restock, staff mute the thing, and a muted alarm is no alarm.
3. **It assumes connectivity.** Cold storage is a WiFi dead zone wrapped in sheet metal, and food
   banks don't have budget for a SaaS monitoring subscription on top of it.

ColdWatch is a ~$15 sensor node that fixes all three. And unlike most of this portfolio, there is
**no AI model in it at all**, which is exactly the point.

## What it does

An ESP32 microcontroller with a waterproof temperature probe (rated to −55 °C, so it lives happily
in a freezer) samples the air every 30 seconds and runs three tests on device:

- **Predictive drift.** A rolling regression watches the *rate* of warming. If the trend projects
  the temperature will cross the safe line within the configured horizon, ColdWatch raises a
  **warning while the food is still safe**. That's the hero image above: 2.7 °C, comfortably
  inside the 1 to 4 °C band, and the node is already saying *"warming trend projects a breach."*
  In this compressed demo that lead time is minutes; a real compressor fades more slowly, so the warning comes earlier, and it always names the minutes it is projecting.
- **Door open discrimination.** A spike that recovers within a grace window is somebody
  restocking, and ColdWatch stays silent. Only a sustained excursion, one that *doesn't* recover,
  escalates to critical. Same peak temperature, different duration, different verdict. This is
  the logic that prevents crying wolf, and it's what keeps the alarm trusted enough to stay unmuted.
- **Threshold.** Out of the safe band past the grace window → critical, immediately.

![Door open transient: the temperature spikes well past the safe band and ColdWatch correctly stays silent](assets/door-open-silent.png)

*Above: the spike a $5 thermometer would scream about. ColdWatch watches it recover within the
grace window and correctly says nothing.*

![Freezer failure: sustained breach past the grace window fires a critical alert](assets/freezer-critical.png)

*Same logic, opposite outcome: this freezer excursion never recovers, so it's not a door. It's a
failure, and it fires.*

## The alarm that works when everything else is down

The alert path is deliberately primitive: a buzzer and an LED wired to the node itself. No WiFi,
no cloud, no phone required. When the network *is* up, readings and alerts publish to a dashboard
(and optionally a free push service like ntfy.sh), but transmission is strictly best effort and
buffered. The local alarm never waits on the network.

![Alert log with WiFi down: the reading was buffered but the local alarm still fired](assets/alert-log-offline.png)

This isn't just asserted. It's **enforced by construction and tested that way**. The anomaly
engine's automated test suite includes a check that greps the decision module's source code for
network calls and fails the build if any appear. The alarm path *structurally cannot* depend on
connectivity, because the code that decides "alert or not" contains no networking at all.

And one detail that only shows up when an electrician looks at the problem: **the node must not
share the fridge's power circuit.** A monitor plugged into the same outlet as the compressor dies
in the exact outage it exists to detect. ColdWatch's deployment guide specifies battery or power
bank backup on the node, a design catch that costs $10 and is the difference between a monitor and
a decoration.

## Why "no AI" is the feature

Six of the seven projects in this portfolio use a language or vision model somewhere. ColdWatch
uses none. The intelligence is ~150 lines of deterministic signal processing, readable top to
bottom by anyone who wants to check it. That's a deliberate demonstration:

**Knowing when *not* to use a model is an AI consulting skill.** A food bank does not need a
neural network to know its freezer is dying; it needs disciplined engineering around a $3 sensor.
A consultant who reaches for an LLM here is selling you overhead. The same judgment that scopes
the other six projects' models tightly is what scopes this one to zero.

The engineering is verifiable in a way a model never is:

- The decision logic ships **twice, on purpose**: once in JavaScript (the browser demo you can
  click) and once in C (the real ESP32 firmware). Same three tests, two independently readable
  implementations. A reviewer can confirm neither is faking the other.
- Every acceptance criterion is an automated test: the predictive warning must fire *before* any
  threshold breach; the door open spike must produce *zero* alerts; the same peak temperature must
  alert or not based purely on duration; the source must contain no network primitives.
- The demo replays deterministic, seeded scenarios. Every run is identical, and every screenshot
  in this document is reproducible from the public code.

## The honest math

The hardware: an ESP32 dev board (~$6), a waterproof DS18B20 probe (~$3), a buzzer, an LED, and a
resistor (~$2), plus a small USB power bank for outage backup (~$10). Call it **$21 per monitored
unit**, paid once, no subscription.

The loss side varies by org, so treat this as a worksheet rather than a claim: a single
commercial reach in cooler holds hundreds of dollars of product; a walk in cooler holds thousands.
Using Feeding America's convention that roughly $1 ≈ 1 meal's worth of donated food, a single
prevented walk in failure (even a modest few hundred pounds of perishables) pays for ColdWatch
nodes on every cold unit in the building, several times over. One incident. The second incident is
pure savings.

(Each deployment should plug in its own numbers: units monitored × typical contents value ×
historical failure rate. The point of the worksheet is that the break even point is almost
comically low: the node costs less than a single tray of donated chicken.)

## Honest limitations

- The demo dashboard replays recorded and simulated streams. The compressed timeline makes a
  "hands on" failure watchable in seconds. The firmware for a live deployment is written and
  included; a photographed physical build is the planned next addition to this case study.
- Predictive drift catches *gradual* failures (compressor fade, door left ajar, refrigerant
  leak). A catastrophic instant failure is caught by the threshold test, with less head start
  because physics offers none.
- ColdWatch senses and alerts; it does not control the compressor or call a repair tech. It buys
  lead time for a human to respond; humans still have to respond.

## Under the hood

| | |
|---|---|
| Sensor node | ESP32 + DS18B20 waterproof probe (−55 °C rated), ~$21/unit with power backup |
| Anomaly engine | Threshold + predictive drift + door open discrimination; pure deterministic signal processing; identical logic in browser JS and ESP32 C firmware |
| Local alert | Buzzer + LED on device; zero network dependency, enforced by a source level test |
| Transport | Best effort buffered publish over WiFi; optional free push via ntfy.sh; never blocks the alarm |
| Dashboard | Self contained SVG time series (no CDN, no external assets, runs from a file offline) with safe band, alert markers, and replayable scenarios |
| Runtime AI | **None.** That's the demonstration. |
| Cost to operate | $0/month. No account, no cloud, no subscription. |

*Part of a seven project portfolio of verifiable AI tools for nonprofits, where "verifiable"
sometimes means the most defensible model is no model at all.*
