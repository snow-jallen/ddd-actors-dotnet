# Digest: Chapter 5. Bounded Contexts, Context Maps and Distillation

## 1. Opening hook

No day, clock date or location beyond "the Sessions team's room". No production defect; the trouble is a model argument at a whiteboard.

- "The whiteboard in the Sessions team's room holds a class called `Session`, and it keeps growing."
- Sessions team started it with "a connector, a tariff snapshot and a list of meter readings"; Finance IT added "a hold reference, a receipt number and a captured amount"; the partnerships manager, after "a call with the roaming hub", added "the hub's session id, a charge detail record and a status field with the hub's own values".
- "a car stops drawing power at 09:41 and stays plugged in until 10:05, so when did the session end?"
- "The hub says 09:41, because energy stopped. Charging says 10:05: the idle-fee grace period was running and the connector was still occupied. Billing does not care about either time; for Billing a session exists once it has a price."
- "All three answers are correct, and no single class can hold all three without every team breaking every other team's tests."

Hypothetical mini-scenario in 5.3: "It is late on a Friday, and the session decider needs power from the site budget." Shortcut: add `<PackageReference Include="Akka" />` to `Ohmline.Charging.Domain`, take an `IActorRef` and `Ask`; "the reviewer is skimming, and three months later no session rule can be tested without an `ActorSystem`."

## 2. Sections

- **5.1 Bounded contexts and Canvas.** One word "session", three meanings. Artifacts: `docs/canvases/bc-{charging,site-energy,tariffs,driver-accounts,billing,device-gateway}.md`, tag `ch05-s01`. Argues against a base class with three subclasses, a context per entity, canvases filled once for a slide deck.
- **5.2 Architecture styles and layout.** Actor, live-board projection and reservations endpoint need homes outside the model. Artifacts: Domain/Contracts/Actors/ReadModels/Api projects, `Ohmline.ActorShell`, Billing and DeviceGateway hosts, tag `ch05-s02`. Argues against classic layering (domain depends on infrastructure). "Actors are adapters, not domain."
- **5.3 Purity enforced.** The Friday shortcut. Artifacts: `build/DomainPurity.targets` (error OHM0001), `Directory.Build.targets`, `tests/Ohmline.ArchitectureTests`, tag `ch05-s03`. Argues: a diagram-only rule erodes; a check that never failed proves little (tests pass trivially on empty projects).
- **5.4 Teams and flows.** Who adapts when Sessions renames a field Billing reads. Artifact: `docs/context-map.md`, tag `ch05-s04`. Argues against "drawing the map you want"; a never-scheduled "customer" is really a Conformist.
- **5.5 Shared Kernel, OHS, Published Language.** Shared kilowatts, money, charge point ids; risk of a `Common` dumping ground. Artifacts: `src/Ohmline.SharedKernel/GOVERNANCE.md`, `.github/CODEOWNERS`, Charging Contracts `README.md`, `SharedKernelPurityTests`, tag `ch05-s05`.
- **5.6 ACL, Separate Ways, Big Ball of Mud.** Depot grid limits come only from AssetTrack's dirty export. Artifacts: `tools/legacy-assets/assettrack-export.csv`, `docs/acl/assettrack.md`, tag `ch05-s06`. Argues against a translator that guesses or fixes typos, and against "newer `LAST_EDIT` wins". Translator code itself is section 6.7.
- **5.7 Executable map and topology.** Six months on, `Charging.Actors` references `SiteEnergy.Domain` to reuse an allocation type. Artifacts: 14-row artifact table, `ContextBoundaryTests`, `docs/adr/0005-deployment-topology.md`, tag `ch05-s07`. Weighs cluster per context and one cluster for everything; rejects both for one cluster with roles plus Billing outside. Sidebar: distributed Big Ball of Mud.
- **5.8 Distillation.** Newcomer could spend a month without meeting the valuable code. Artifacts: `docs/vision.md` (final), `docs/highlighted-core.md`, tag `ch05-s08`.
- **5.9 Large-scale structure.** Temptation: a site supervisor that "restarts the session with less power", or parent-per-charge-point with child-per-connector. Artifact: `docs/adr/0006-responsibility-layers-and-supervision.md`, tag `ch05-s09`. Anti-pattern: god supervisor.

## 3. Facts a scene may cite

- 5.1: eleven canvas fields, version 5. Canvas assumption: "zero connectors ever recorded with two sessions at once". Billing's canvas: "Never a \"transaction\"". Roaming is planned, no canvas.
- 5.2: solution 11 to 30 projects; 0 warnings, 0 errors; `total: 137`.
- 5.3: forbidden prefixes Akka, OpenTelemetry, Npgsql, Microsoft.AspNetCore. `error OHM0001: Ohmline.Charging.Domain references Akka, akka.hosting, Microsoft.AspNetCore.App.`; `Shouldly` passes. `total: 165` (28 new).
- 5.4: two-hour workshop, one person from each team, head of operations and a facilitator, four passes. Five teams: Sessions (Charging), Gateway, Energy (Site Energy), Pricing and Accounts (Tariffs, Driver Accounts), Finance IT (Billing; reports to finance director, plans its quarter around an audit). 14 nodes; 15-row table, first row Shared Kernel. Externals include Northgate Grid, AssetTrack, TallyPay, roaming hub, marketing CRM. Partnership Charging/Gateway; hold API owned by Finance IT (idempotency keys). Event `SessionCompleted`.
- 5.5: kernel version 1.0.0; `Energy` is kWh forever; types `Power`, `Current`, `Voltage`, `Money`, `Currency`, `RoundingPolicy`, `SiteId`, `ChargePointId`, `SessionId`, `Result<T, E>`. Manifests `charging.{kebab-type-name}.v{N}`; `ohmline.charging.session-completed.v1`; `GET /feeds/charging`; `EnergyKwh`; `SessionCompletedV2`; GitHub needs only one owner approval per path. `total: 166`, test `The_shared_kernel_references_only_the_runtime`.
- 5.6: 40 rows, one per connector. `SLC-DEPOT`, `slc depot`, `SLC_DEPOT`, `slc-west-garage`; `200 kW`, `200000W`, `200kw`, `0.4 MW`, `6000`, `"3,7 kW"`, `11`; TZ `America/Denvr`; priority `Pubic`, `Flet`, blank (= Public); serial `OHMSLC0043`; status `Decommisioned`; one exact duplicate. Eleven rules; no unit = watts; connector minimum 1 kW. **19 translated, 5 skipped, 16 rejected**; four site configurations.
- 5.7: cluster and `ActorSystem` `ohmline`; roles `charging` (`Ohmline.Node` x3) and `gateway`; two Postgres databases `ohmline`, `billing`. failure text `should be empty but had [...]`. `total: 184`.
- 5.8: six contexts, 31 projects, 14 nodes. Vision opens "Ohmline turns limited grid connections into reliable, fairly priced charging"; prices are "data, not a competitive edge"; "the core wins". `FairShareAllocator`, `SitePowerBudget`, `PowerAllocation`, `PriceCalculator`. Flagged elements: two reviewers and a test for every rule.
- 5.9: three layers operations/decision/analysis; metaphor "the grid"; entities have no children; domain errors are replies (ADR 0002). `total: 184`.

## 4. Exercises (do not solve)

1. Argue for moving Site Energy into its own cluster.
2. Should Billing have its own session reference type instead of `SessionId`?
3. Write `docs/canvases/bc-roaming.md`.
4. Add a boundary test failing when a `*.Domain` references another context's `Contracts` where not allowed.
5. Add Akka, then Shouldly, to Charging.Domain and watch the build.
6. Add a ProjectReference from Charging.Actors to SiteEnergy.Domain and watch the test fail.

## 5. Unnamed people

Partnerships manager and "somebody" asking when the session ended (intro); skimming reviewer (5.3); one person per team, head of operations, facilitator, finance director (5.4); "someone in a hurry" (5.6); "someone" adding the forbidden reference (5.7); newcomer (5.8); reviewer (5.9).

## 6. Knowledge state

New here: everything in the section 2 headings, including "messages are public versioned contracts" and "actors are adapters".
Depends on: Ch 1 (1.6 vision draft); Ch 3 (3.4 `closed`, 3.7 extension members, `Result`, `GuidV7`, kernel); Ch 4 (ubiquitous language, 4.5 durable vocabulary, 4.6 Charging projects, 4.7 subdomains, 4.8 ADR 0004). Not yet known: deciders (7), translator (6.7), serializers/manifests (10), sharding (12), feeds (16).

## 7. Story openings

1. The 09:41 vs 10:05 argument at the whiteboard, three teams each certain, a growing `Session` class and broken tests. Precedes 5.1, 5.2.
2. A late-Friday deadline where someone proposes (or commits) the Akka reference and `Ask`. Precedes 5.3 (needs the 5.2 layout first).
3. Sessions wants to rename a field Billing reads, during Finance IT's audit quarter, while Gateway wants a new status next week; someone draws the map they wish for. Precedes 5.4, 5.5 (kernel/contract ownership fight).
4. The bus depot's power limit cannot be computed: AssetTrack disagrees with itself, and someone wants to "just fix" `Flet` or take the newest row. Precedes 5.6; 5.7 can follow with the quiet cross-context reference and the deploy/topology argument (Billing's payment provider slowness).
5. Leadership or a newcomer asks what actually matters, as people polish supporting contexts; or someone proposes a supervisor that "retries with less power". Precedes 5.8, 5.9.

## 8. Cuttable prose

A scene could carry the chapter intro (first three paragraphs) and the opening paragraph of each of 5.1 to 5.9 (keep the Conway citation in 5.4).

Must stay: all definitions, citations, tables and diagrams; the inward rule; the two purity checks and their limits; pattern and team-relationship rules; kernel, versioning and ACL rules; ADR 0005 and 0006 trade-offs; anti-patterns; code, "Try it", Consequences and Summary.
