# Digest: Chapter 1. Taming Complexity: Why Domain-Driven Design Meets the Actor Model

## 1. Opening hook

"At 07:40 on a weekday" (no day named), Ohmline's bus depot `slc-depot`. Five electric cars are charging. "The grid connection allows 200 kW, Ohmline keeps 10 kW in reserve, and the five sessions share the remaining 190 kW at 38 kW each." In the same second, Northgate Grid (grid operator) "asks the site to give back 40 kW for an hour", and "a sixth driver taps an RFID card at connector `OHM-SLC-0043/2`."

In the old system each request was handled correctly alone. The curtailment handler read the five allocations, scaled them to fit 150 kW and saved. The start handler read the same allocations (still 38 kW), shared the old 190 kW among six cars and "saved last, so its numbers won. For the next forty minutes the depot drew 190 kW against a curtailed limit of 160 kW, and the penalty arrived on Northgate Grid's next invoice." No amount given.

The defect: "No line of that code was wrong. The defect lived between two correct handlers, in a rule no single piece of code owned: the site never draws more than it is allowed."

## 2. Sections

- **Intro**: domain complexity, consistency and concurrency "are one" problem: decide the rules, which software owns each, and how the owner sees changes one at a time. Starting point: none.
- **1.1 Essential vs accidental** (no tag): Brooks. Essence: site power limit, fair sharing, tariff at session start, idle fee only if the car stopped. Accident: HTTP retries, JSON mapping, lock ordering. "Two requests in the same second" is essential; "last save wins" is accidental. Argues against microservices split by tables (sessions, chargers, payments: sync chains, shared DB, distributed transaction) and CRUD (`PUT /sessions/{id}`, `Status = 'Stopped'` loses why), anemic domain model (Fowler). CRUD is fine for Billing (16.3). Takeaway: write the violated rule as one sentence an expert accepts, ask which code owns it.
- **1.2 Meet Ohmline** (`ch01-s02`, first commit): sites, three promises, one charge end to end; `README.md`, `docs/ohmline-primer.md` (11-step table, five invariants). Why not e-commerce: quantitative invariants, time.
- **1.3 Language** (`ch01-s03`): three meanings of depot "capacity"; `docs/glossary.md`, `docs/adr/template.md`, `docs/adr/0000-record-architecture-decisions.md`. Five Evans ideas; event names are permanent.
- **1.4 No distributed transactions** (`ch01-s04`): two starts on one connector both see Available; `docs/adr/0001-single-writer-per-aggregate.md`. Argues against 2PC (in doubt, locks, availability, TallyPay never joins). Row lock/version column works only within one database.
- **1.5 Actors** (no tag): mailbox is the lock; location transparency; DDD-to-Akka.NET map. Argues against anemic actor (`UpdateStatus`, mutable `Status`), logic in Receive, one actor per database row, Ask chains. Takeaway: "ask which invariant that actor will own."
- **1.6 Functional core, actor shell** (`ch01-s06`): `docs/adr/0002-functional-core-actor-shell.md`, `docs/vision.md`. Wrong first attempt (prose only, no tag): a start handler that reads the clock, calls TallyPay, persists, mutates, replies; untestable and unsafe on replay.
- **1.7 Workbench** (`ch01-s07`): `global.json`, `Directory.Build.props`, `Directory.Packages.props`, `NuGet.config`, `.editorconfig`, empty `Ohmline.slnx`, `tools/verify-tags.sh`. No "wrong/" tags.

## 3. Facts a scene may cite

- 1.2: about 300 sites (car parks, workplaces, one bus depot). Three promises: stay within grid limit less curtailment; price from tariff at session start; payment as a hold later captured or released. Fictional: TallyPay, Northgate Grid, AssetTrack. Protocol: simplified subset in the style of OCPP 1.6J.
- 1.2 depot: limit 200 kW, margin 10 kW, effective 190 kW; charge points `OHM-SLC-0041`, `0042`, `0043`, two connectors each; 5 to 50 kW per connector; six cars would ask 300 kW.
- 1.2 the charge (female driver, unnamed): 07:52 plugs into `OHM-SLC-0042/1`; tariff snapshot USD 0.42/kWh, USD 1.00 session fee, idle fee USD 0.40/min after 15-minute grace; hold USD 40.00 (= spend cap); 38 kW (five sessions share 190); meter reading every minute, cumulative Wh, never backwards; 08:15 curtailment 40 kW for an hour, effective 150 kW, this connector 30 kW; 08:40 full, "suspended by the EV"; 09:05 unplugs, 27.6 kWh; USD 11.59 + 1.00 + 4.00 (ten idle minutes) = USD 16.59; captured, rest released, receipt. (Separate from the 07:40 incident.)
- 1.3: "capacity": electrician 200 kW, operations lead 160 kW, allocator's author 150 kW; old system had one `Capacity` column filled three ways. Glossary 13 terms, `Term | Context | Meaning`; rule: "change the glossary first and the code in the same commit." *Effective capacity* = "Grid connection limit minus active curtailment minus safety margin", owned by Site Energy. Permanent event name `ConnectorFaulted`. ADR files `NNNN-short-title.md`; accepted records not edited; status "Superseded by NNNN".
- 1.4: four participants at 99.9% give about 99.6%. "We will give every aggregate exactly one writer at a time." Aggregates: charge point, charging session, site power budget, id token. Card vs app race; reply "Rejected, connector 1 is not Available". Costs: boundaries, eventual rules, throughput ceiling, read models, split brain.
- 1.5: Hewitt, Bishop, Steiger 1973; send, create, become. `IActorRef`.
- 1.6: `Decide : State × Command → Events | Error`, `Evolve : State × Event → State`; `SessionStarted`; `Ohmline.SharedKernel`, `*.Domain`; reservation expiring 08:10. Vision opens "Ohmline turns limited grid connections into reliable, fairly priced charging".
- 1.7: SDK `11.0.100` (2026-11-10), `rollForward: latestFeature`, `AkkaVersion` 1.5.76, seven empty item groups, 100-char limit, Docker/rootless Podman, Aspire CLI 17, bash 4+. Errors: `Unable to find a project to restore!`; `The solution configuration '|' is invalid.`; `skipped (Ohmline.slnx has no projects yet)`; `0 passed, 5 skipped, 0 failed`.

## 4. Exercises (story must not solve)

1. Find a two-correct-writers defect in a system you know; state the rule; choose its owner.
2. Argue whether fair pricing is core domain, like power allocation.
3. Add "Spend cap" and "Idle fee" rows to the glossary.
4. Write a new ADR (e.g. "duplicate meter readings are ignored") with two or more costs.
5. Build the empty solution with and without `-warnaserror` and explain the difference.

## 5. Unnamed people

Sixth driver (intro); female driver (1.2); electrician, operations lead, allocator's author, domain experts (1.3); two drivers, one by card and one by app (1.4); "someone" who proposes "make it an actor" (1.5); site owners (1.6); Northgate Grid appears only as a company.

## 6. Knowledge state

No earlier chapters. All new here: essential/accidental complexity, anemic model, the Ohmline vocabulary as written language, ubiquitous language, ADRs, 2PC critique, entities/activities/idempotence, one writer per aggregate, actors/mailbox/location transparency, Decide/Evolve, functional core/actor shell, vision statement, pinned build and tag verification. No shared glossary before 1.3, no "single writer" before 1.4, no "actor" before 1.5.

## 7. Story openings

1. The penalty invoice lands and someone hunts for the guilty line in two handlers that both pass review; blame goes to the network or to a proposed microservice split. Precedes 1.1, 1.2.
2. A meeting where electrician, operations lead and allocator author each insist on a different "capacity" (200/160/150) and are all right. Precedes 1.3.
3. Someone proposes a fix (a lock, a version column, 2PC across services); another asks what happens when TallyPay is in it, or a double start on one connector shows up. Precedes 1.4.
4. An enthusiast says "just make everything an actor" and sketches `UpdateStatus` or a handler that calls TallyPay mid-logic; a sceptic asks which invariant it owns and how to test it without charging a card twice on replay. Precedes 1.5, 1.6.
5. "Works on my machine": a preview SDK or private feed breaks a build, under a deadline to show something repeatable. Precedes 1.7.

## 8. Cuttable prose

**A scene could carry:** the intro incident; 1.1's restatement of it and the microservices/CRUD motivation; 1.2's charge narrative (keep numbers and italicised terms) and "Why this domain"; 1.3's capacity anecdote; 1.4's two-drivers setup; 1.6's bad-handler paragraph; the "practical takeaway" lines, as dialogue.

**Must stay:** all definitions, rules, excerpts, diagrams and trade-offs; "Events are forever"; all of 1.7; Try it boxes and end matter.
