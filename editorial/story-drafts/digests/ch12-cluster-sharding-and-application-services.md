# Digest: ch12 Cluster Sharding and Application Services

Book title: "Chapter 12. Cluster Sharding: The Shard Region as Repository". Starting tag `ch11-s08`.

## Opening hook

- "At 07:40 on a Tuesday the Salt Lake City depot's night shift returns, and forty buses ask for connectors within ten minutes. Every request lands on one Ohmline node."
- "Last week an operating-system patch rebooted that node at 05:58, and for ninety seconds no charge point in the network had a home. Operations asks the obvious question: why not run three nodes?"
- Why not: start Chapter 10's node twice against one journal and each `ChargePointDirectory` starts its own actor for `OHM-SLC-0042`; two incarnations append to one persistence id; only the sequence-number conflict (10.9) stops "a connector reserved for two drivers".
- Second problem: "A driver in the depot's underground car park taps 'reserve'; the reservation is stored, and the response dies on its way to a phone with one bar of signal. The app tries again".
- Unnamed roles: Operations, a driver, the night shift. Defects: single point of failure; double writer if scaled naively; unsafe retry.

## Sections

- **12.1 One node to cluster** (`ch12-s01`): which of three servers owns a charger. `ClusterExtensions.WithOhmlineCluster`, role `charging`, self-join in Development only, explicit keep-majority SBR, `stable-after = 20s`. Argues against: production node forming its own cluster (throws; it is a second writer); relying on unwritten defaults. Guarantee can fail: two clusters on one journal, frozen process/paused VM, operator downing a running node.
- **12.2 Shard region as repository** (`ch12-s02`): any node can deliver a command to the one actor for a charger. `EntityMessageExtractor` (100 shards), `ChargingMessageExtractors`, `EntityShardOptions` (DData), regions `charge-point`, `charging-session`, `charge-point-listing`, `site-power-budget`; `ChargePointDirectory` deleted; ADR 0009. Objections: changing shard count/type names/serializer ids; `wrong/ch12-s02-actorref-as-identity` (session keeps the power budget's `IActorRef`; `ReleaseAllocation` becomes a dead letter).
- **12.3 Domain vs actor factory** (`ch12-s03`): adding a service should not rewire every region. `resolver.Props<ChargePointActor>(id)`; domain factory decides existence (`Unregistered` rules), actor factory only builds an incarnation; fake-clock test. Argues against scoped services in actors.
- **12.4 Passivation, remember-entities** (`ch12-s04`): thousands of ended sessions a week must leave memory without losing messages. `Stop` message, `Passivate()`, session passivates on `SessionEnded`; 2 min idle; `RememberEntities = false`; `PassivationTests`. Objections: default `PoisonPill`; `wrong/ch12-s04-context-stop` (`Context.Stop(Self)`: the `StopSession` is never answered though stored, stashed `SuspendCharging` dead-letters); remember-entities for aggregates (recovery storm).
- **12.5 Application services** (`ch12-s05`): driver app and operators reach the cluster. `ChargePointEndpoints.ReserveAsync`, `Edge.SendAsync`, `Ask` with timeout, exhaustive switch (no discard arm), 202/409/422/404/504, `ChargingApiOptions` validated on start, `DevScaffoldingEndpoints` pretend charger (Development only), `POST /sites`. Argues against business rules at the edge, 200 instead of 202, infinite ask timeout.
- **12.6 Idempotency** (`ch12-s06`): the car park retry; worse, driver cancels elsewhere and the retry reserves again. `RecentCommands` (256, LRU, stores version), checked in `DeciderActor.Handle`, rebuilt on replay, kept in snapshots; `Idempotency-Key` header becomes `CommandId`. Limits admitted: window size; same key with different body undetected (Ch 19).
- **12.7 Token uniqueness** (`ch12-s07`): a cloned card used at depot and downtown. `IdToken` aggregate, `IdTokenActor`, `id-token` region, `LockForSession`, `TokenLocked`/`TokenLockRefused`, Driver Accounts API. Objections: query a lagging projection; write two aggregates at once; alternatives sidebar (DB unique constraint, accept-and-compensate).
- **12.8 Tariff book singleton** (`ch12-s08`): a noon price change must not reach an 11:59 session. `TariffBook` decider, `TariffBookActor`, singleton plus proxy, `TariffBookCatalog` replaces the hard-coded stand-in, `POST /tariffs`. Alternative weighed: region keyed by tariff id.
- **12.9 Testing sharding** (`ch12-s09`): wiring mistakes only show by running the wiring. `tests/Ohmline.Node.Tests`, `ShardedNode`, `NodeClusterTests`, `RegionTests`. Tip: retry inside `AwaitAssertAsync` shorter than the loop; fifth test is flaky now and then.
- **12.10 Postgres, three nodes, Aspire** (`ch12-s10`): run the topology on a laptop. `Ohmline.AppHost`, static seed, `JournalExtensions`, `ServiceDefaults`, ADR 0010. Rejected: `WithReplicas(3)`, Akka.Aspire bootstrap; three nodes starting at once on empty DB (`23505` error).
- **12.11 Integration tests** (`ch12-s11`): a restart brings state back. Testcontainers `PostgresFixture`, `OhmlineNode : WebApplicationFactory<Program>`, `RestartSurvivalTests`; one collection to avoid the autoInitialize race.

## Facts a scene may cite

- Tue 07:40, 40 buses, 10 minutes; reboot 05:58, 90 s outage (opening).
- `stable-after` 20 s; failover about 45 s; keep-majority; even split: lowest address survives; port 4053 (12.1).
- `NumberOfShards` = 100; `OHM-SLC-0042` is shard 67; node path `.../sharding/charge-point/67/OHM-SLC-0042` (12.2).
- Persistence ids `charge-point-OHM-SLC-0042`, `charge-point-listing-OHM-SLC-0042`, `charging-session-{Guid}` (12.2), `id-token-04A2B3C4D5E6F7` (12.7), `tariff-book` (12.8).
- Passivate idle default 120 s; configured 2 min (12.4). Ask timeout 5 s default, range 0.1 s to 1 min; HTTP 5180 (12.5). `slc-depot` budget 190 kW (12.5).
- Window 256; reserve v2, cancel v3, retry answers v2; snapshot at event 100, command 50; example key `019a4f6e-1c00-7d2a-9b3e-5c0a00000042`; `retry-1` is a 422 (12.6).
- Token `04A2B3C4D5E6F7`: depot 07:41, downtown a minute later; drivers `drv-7f3a91c2`, `drv-0b5e44d1`; errors `locked-by-another-session`, `registered-to-another-driver`; serializer 9103, fifteen manifests (12.7).
- Tariff `slc-standard`, USD, America/Denver, 0.42 energy, 1.00 session fee, 0.40 idle fee after 10 min; bad zone "Mars/Olympus"; serializer 9104, nine manifests; charging 9101 (12.8, 12.10).
- Reservation expires Morning + 15 min by fake clock; fake-clock test reads `ReservedUntil` as Morning + 20 min (12.3, 12.9).
- Nodes 5180/5181/5182, remoting 4053 to 4055; PostgreSQL 19; Aspire 17.0.1; Akka 1.5.76 (12.10).
- Integration: five tests, about 14 s (12.11).
- Test totals by tag s01 to s11: 1170, 1235, 1236, 1242, 1279, 1293, 1408, 1469, 1476, 1476, 1481.

## Exercises

1. Compare tariff singleton, tariff region, Distributed Data replication.
2. Choose count window, time window or natural idempotency for hours-late retries.
3. Make `POST /sessions` return 504 when the tariff book does not answer.
4. Test that a rejected reservation retried after cancellation is accepted.
5. Set shards to 50 and watch `OHM-SLC-0042` move from 67 to 17.
6. Delete `_recent.Record` in `Replay` and see a forgotten command (`CommandAccepted(4)`); explain why the snapshot test passes.

## Unnamed people

Operations (opening); the night shift and buses (opening); a driver in the car park (opening, 12.6); operators who register chargers and edit tariffs (12.5, 12.8); the driver app/client developer (12.5, 12.6); a driver who cancels from another screen (12.6); the two presenters of a cloned card, a thief implied (12.7, sidebar "a theft in progress"); "an operator downing a node that is still running" (12.1); account holders (12.7).

## Knowledge state

- **New:** cluster, seed node, roles, unreachable vs down, split-brain resolver; sharding, region, shard, coordinator, extractor, rebalancing, hand-off; durable names; actor factory with DI; passivation via parent, remember-entities; application service at HTTP edge, status mapping; `Idempotency-Key` and recent-command window; reservation aggregate for uniqueness; cluster singleton and proxy; hosting test kit; Aspire AppHost; Testcontainers.
- **Depends on:** 2.3 tell/ask; 3.4 closed hierarchies; 5.x contexts and context map; 6.2 smart constructors; 7.4 charge point decider; 8.1 CommandId/causation; 8.2 tariffs, Knowledge Level; 9 decider tests, no mock repository; 10 `PersistAll`, stash, serializers, SQLite journal, sequence conflict; 11 recovery, timers, recovery storm, snapshots, failure, persistence test kit.
- **Forward only (characters should not know):** projections (13), journeys (15), gateway (16), telemetry (17), app-side idempotency (19), migrator and tolerant reader (20), lease, Kubernetes, rolling versions (21).

## Story openings

1. The 05:58 patch reboot and "just run three of them" from Operations, with someone about to copy the node and start it twice: before 12.1 to 12.4.
2. A developer's quick fix holds an actor reference or calls `Context.Stop`, and a site's power allocation never releases, or a session stop gets no answer: before 12.2's anti-pattern and 12.4.
3. Driver complaint from the underground car park: the app showed an error, the driver cancelled elsewhere, then a retry re-reserved the bay; an app developer argues the server should "just dedupe": before 12.5 to 12.6.
4. 07:41/07:42: a cloned card charging at the depot and downtown, billing disputes whose money it is, someone proposes "query all sessions": before 12.7 (and 12.8 if a tariff price change is in the same billing argument).
5. A demo or deploy deadline: "it works on my one node", then three nodes on a fresh database crash with `23505`, or someone asks whether reservations survive a restart: before 12.9 to 12.11.

## Cuttable prose

**A story scene can carry:** opening four paragraphs (keep the objective list); the bridging question lead-ins at the top of 12.1, 12.2, 12.3, 12.4, 12.5, 12.7 (first paragraph), 12.9, 12.10, 12.11; the car-park recap in 12.6; the "why not" setup of the cloned card in 12.7; "No client can tell..." motivation in 12.6 (keep citations).

**Must stay:** 12.1 membership/SBR definitions and failure assumptions; 12.2 repository/region/shard definitions, durable-names list, both anti-pattern boxes; 12.3 two-factories distinction and scope rule; 12.4 stop mechanics and remember-entities trade-off; 12.5 four-step definition, status table, 202/504 reasoning; 12.6 window semantics, why rejections are not remembered, two limits; 12.7 Vernon rule and the three-answers sidebar; 12.8 singleton trade-offs and copy-at-edge rule; 12.9 tip and version note; 12.10 static seed, autoInitialize and port-reuse reasons, version note; 12.11 collection rule and Podman note; summary, canon, exercises, further reading; all code, output and Try it blocks.
