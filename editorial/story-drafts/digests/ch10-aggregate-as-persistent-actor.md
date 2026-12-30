# Digest: Chapter 10, The Aggregate as a Persistent Actor

## 1. Opening hook
No day is named in the prose (the golden file dates the event 2026-11-04). "At 07:40 a bus driver at the Salt Lake City depot reserves connector 1 of charge point `OHM-SLC-0042` for fifteen minutes." `ChargePoint.Decide` answers with one event, `ConnectorReserved`, valid until 07:55; every Chapter 9 test agrees. "Then nothing happens." The defect: the event is only a value in a test. A second driver a second later finds no decision to respect; a restart at 07:41 erases the reservation; the driver's app is never told yes. The decider has "no identity, no clock, no storage, no mailbox." This is framed as what is missing, not as a production incident.

Start: `ch09-s06`, three deciders, policies, domain tests.

## 2. Sections
- **10.1** Who holds the reservation, and in what process? Shell owns identity, concurrency, durability, time, messaging. New `src/Ohmline.Node` composition root, `AddChargingContext()`, `TimeProvider.System`, `/alive`. `ch10-s01`. Cost: one more project; node holds no domain logic.
- **10.2** The driver's app needs "yes at version 2" or "reserved until 07:55" without parsing sentences. `CommandReply`, `CommandAccepted(Version)`, `CommandRejected(Code, Message)`, `ErrorMapping`, `SendExtensions.Send`. `ch10-s02`. `wrong/ch10-s02-union-on-the-wire`: refusal arrives with `Value == null`, nothing throws.
- **10.3** Reservations must stay readable forever; choose the format while the journal is empty. `ManifestJsonSerializer`, `ChargingSerializer` (id 9101), golden files, `SerializationTests`, ADR 0007. `ch10-s03`. Argues against default Newtonsoft (`wrong/ch10-s03-default-serializer`): rename breaks replay, private constructors fail, unions arrive empty.
- **10.4** Driver hears yes only if the reservation survives a crash. `ChargePointActor` (`Decide`, `PersistAll`, `Evolve`, reply), `ChargePointDirectory`, in-memory journal, `ActorTestConfig`. `ch10-s04`. Argues against applying before writing (memory holds a fiction).
- **10.5** Second driver arrives while the write is in flight. Internal stash; `HeldWrite<TEvent>`, `InFlightWriteTests`. `ch10-s05`. Cost: stash unbounded; slow database backs up every mailbox; book makes no claim on how to bound it.
- **10.6** A meter can be fast, a reservation cannot. `Persist`/`PersistAll`/`PersistAsync`/`DeferAsync`; `learn/Ch10.PersistenceLab.Tests` (`StashingCounter`, `InterleavingCounter`, `MeterLog`, `OneByOneCounter`). `ch10-s06`. `wrong/ch10-s06-persist-async-decider`: two cars on one plug. Also `Persist` in a loop (AK1006): partial decision stored. Test journal is not atomic.
- **10.7** Restart must not forget. Akka.Persistence.Sql on SQLite, `ohmline.db`, `SqliteNode`, `NodeRestartTests`. `ch10-s07`. Rejects per-database plugins (legacy/stale).
- **10.8** An operator in an incident asks what happened to `OHM-SLC-0042` at 07:40. `JournalTourTests`, `JournalTourQueries`, `docs/journal-tour.md`. `ch10-s08`. Warns against hand-editing rows or app code reading tables.
- **10.9** No locks or expected-version check: why is that safe? Single writer plus unique index `journal_uq`. `TwoIncarnationsTests`. `ch10-s09`. Argues it is a safety net, not a concurrency strategy.
- **10.10** Sessions and site budget need shells too. `DeciderActor<TDecider,TState,TCommand,TEvent,TError>`, `ChargingSessionActor`, `SitePowerBudgetActor`, `SiteEnergySerializer` (9102). `ch10-s10`. Argues against anemic actors and rules in Receive (`wrong/ch10-s10-logic-in-receive`: lapsed reservation still turns drivers away; decider tests stay green).

## 3. Facts a scene may cite
- 07:40 reserve, expires 07:55, restart 07:41; `OHM-SLC-0042`; token `04A2B3C4D5E6F7`; persistence id `charge-point-OHM-SLC-0042` (intro, 10.1, 10.3).
- Actor system `ohmline`; port 5180; Akka 1.5.76; SQL plugin 1.5.73 (10.1, 10.7).
- Error codes: `not-registered`, `already-registered`, `unknown-connector`, `connector-unavailable`, `reserved-for-another-token`, `connector-faulted` (10.2).
- 24 Charging manifests, e.g. `charging.connector-reserved.v1`; serializer ids 9100 to 9104, 9105 to 9199 reserved; `OHMLINE_ACCEPT_GOLDEN=1` (10.3).
- Version counts events: 1 registered, 2 reserved, 4 after 16 minutes (`ReservationExpired` + `ConnectorReserved`) (10.4). Actor shrinks 75 to 38 lines (10.10).
- Quiet window 500 ms; reply order: `CommandAccepted(2)`, status, rejection (10.5).
- Wrong branch: two `OccupyConnector` accepted as versions 2 and 3 (10.6).
- Journal columns `ordering`, `persistence_id`, `sequence_number`, `created` (ticks, wall clock), `manifest`, `identifier`, `writer_uuid`, `message`; no row for a rejection, no commands stored (10.8). Run shows `created` 2026-11-05T08:30:27, events' time 14:40 UTC 2026-11-04.
- Two writers: `SQLite Error 19: 'UNIQUE constraint failed: journal.persistence_id, journal.sequence_number'`; second clock 16 minutes ahead; no row 4; actor stops; sender gets no reply; status query dead-letters (10.9).
- Site budget: `site-power-budget-slc-depot`, 120 kW curtailment, `BudgetCommandAccepted(5)` (`CurtailmentApplied`, `AllocationsRebalanced`); 14 manifests (10.10).
- Test totals by tag s01 to s10: 809, 822, 934, 944, 945, 952, 953, 955, 956, 1093 (s06 lab: 7 tests).

## 4. Exercises
1. Reflect: one shared reply type versus one per context.
2. Extend: add `GetSitePowerBudgetStatus` query (expects version 5).
3. Extend: journal tour with a no-op `ReleaseConnector` (expects `CommandAccepted(2)`, two rows).
4. Break it: rename `ConnectorReserved` manifest to `connector-held`.
5. Break it: reply with the raw error union, serialization on versus off.

## 5. Unnamed people
Bus driver at the SLC depot (intro); second driver / "someone else's card" (intro, 10.2, 10.5); the driver with the app (10.2, 10.4); operator during an incident (10.8); a person deciding from a stale screen (10.9); "we", who have not tested `onComplete` sender behavior (10.4).

## 6. Knowledge state
New here: composition root, Akka.Hosting, wire-safe reply records with codes, manifest serializer and golden files, persistent actor and persistence id, internal stash, the four persist calls, atomic write, SQLite journal schema, sequence number as version, `DeciderActor`.
Depends on: ch. 1 (actor shell 1.6, ADR 0001 single writer), ch. 3 (unions arriving empty 3.9, ADR 0003, extension members, default-union trap), ch. 7 (decider, `IDecider`, total `Evolve`), ch. 9 (three deciders and tests). Not yet known (forward references only): recovery detail, snapshots, failure policy (ch. 11), sharding, HTTP edge, split-brain (ch. 12), Persistence Query and tags (ch. 13), schema migrations and upcasting (ch. 20).

## 7. Story openings
1. The depot restarts or a developer demos the decider and two drivers both want connector 1; "where is the yes?" Precedes 10.1 and 10.2.
2. Someone wants to ship with the default serializer ("it works, pick a format later"); a colleague proposes renaming a class. Precedes 10.3.
3. Two drivers, a slow database, a demo deadline; someone suggests `PersistAsync` to make it faster. Precedes 10.4 to 10.6.
4. A restart wipes the reservations, or someone asks what happened at 07:40 and wants to fix a row by hand. Precedes 10.7 and 10.8.
5. A deployment accidentally runs the entities twice, or someone insists on locks; later a hurried fix lands in a `Command<ReserveConnector>` handler. Precedes 10.9 and 10.10.

## 8. Cuttable prose
Could move into scenes: the intro's three paragraphs (keep the bullet list and starting point); the motivating first paragraphs of 10.2, 10.3, 10.4, 10.5, 10.6, 10.8 and 10.10; the "why it matters" lines in 10.9's opening; "What is missing teaches as much" could be dialogue if the facts stay; the Summary's restatement should stay only as a reference.
Must stay: the responsibility table (10.1); ADR 0003 rule and version/code definitions (10.2); serializer rules, manifest scheme, ADR 0007 change rules (10.3); evolve-after-write and command path (10.4); three stash guarantees and overflow caveat (10.5); persist-call table, house rule, test-journal warning (10.6); column table and do-not-edit warning (10.8); single-writer definition, four consequences, warning (10.9); hook design and reply-hierarchy trade-off (10.10); all code, Try it blocks, DDD canon, further reading.
