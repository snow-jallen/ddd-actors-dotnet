# Digest: Chapter 11. Recovery, Snapshots, Durable State and Failure

## 1. Opening hook
"At 05:58 on a Monday the node that runs the Salt Lake City depot restarts after a patch. Two minutes later the night shift's buses start rolling in, and every one of them needs a connector." Charge point `OHM-SLC-0042` must "become again what it was at 05:57, and all it has to work with is the journal."

- "The charge point writes about 30 events a day and has been installed for two years."
- "A driver reserved connector 2 at 05:50 for fifteen minutes, and the timer that would have expired the reservation lived in the process that stopped."
- "one row near the end of the journal was written by Friday's release candidate before it was rolled back; it carries a manifest that today's serializer has never seen."

No named people. Defects: the Friday row (11.3) and lost timers (11.4). Start tag `ch10-s10`.

## 2. Sections
- **11.1 Recovery in depth.** Problem: the first `GetChargePointStatus` after restart meets an empty actor. Built: tag `ch11-s01`; `Recover<TEvent>(Replay)`, `Recovered()` INFO line in `DeciderActor.cs`; `RecoveryTests` (3 new); `JournalProbe`; `HeldWrite` on `Journal.OnRecovery`. Argues: replay through `Evolve` only, never `Decide`, reply or side effect. Trap: `SnapshotSequenceNr` returns `LastSequenceNr`.
- **11.2 Snapshots.** Problem: about 10,000 events a year per charger, replayed on every restart. Built: `ch11-s02`; `ChargePointSnapshot`, closed record `ConnectorSnapshot`, `ChargePointSnapshotMapping`, golden file, `SnapshotEvery` (default 100), keep one snapshot; also for `ChargingSession` and `SitePowerBudget`. Wrong first attempt: `SaveSnapshot(State)` ("wrong twice": union, and in-memory model frozen). Warning: keep `snapshot-is-optional` off.
- **11.3 Recovery at scale.** Problem: depot gateway reconnects every charger at once; storm; outage; poison row. Built: `ch11-s03`; `max-concurrent-recoveries = 50` in `Program.cs`; `OnRecoveryFailure` ERROR line; `UnknownManifestException`; `PoisonEventTests`, `RecoveryFailureTests`; `docs/runbooks/poison-event.md`. Anti-pattern: editing journal rows.
- **11.4 Reservation expiry timers.** Problem: connector stays "reserved" in every app after it lapses; no `ReservationExpired` fact. Built: `ch11-s04`; `IWithTimers`, `ReservationTimeUp`, `ExpireReservation`, `OnEventApplied`, `OnRecovered`, `FollowReservation`; `ReservationExpiryTests` (5) on `TestScheduler` + `FakeTimeProvider`. Argues: timers are derived from state, not persisted; "Time asks, the decider decides"; no short real intervals. Re-arming made `TwoIncarnationsTests` racy (errata).
- **11.5 Passivation and rehydration.** Problem: thousands of mostly idle chargers. Preview only (no tag). Anti-pattern: `Context.Stop(Self)` / `PoisonPill` on persistent or sharded actors; branch `wrong/ch12-s04-context-stop`.
- **11.6 Errors versus failures.** Problem: "reserved by another driver" vs. database lost. Built: `ch11-s06`; `_writeFor`, `AnswerWrite`, `OnPersistRejected`, `ShellRejectionCodes.PersistenceRejected`, `ChargePointDirectory` with `BackoffSupervisor` (`Backoff.OnStop`); ADR 0008; `PersistenceFailureTests` (4). Wrong first attempt: Chapter 10's shell replied only from the completion callback (caller hangs on 1.5.76; false `CommandAccepted` on 1.5.57-1.5.74). Note: `serialize-messages` hung early tests (`LocalExceptionJsonConverter`).
- **11.7 Durable State.** Problem: the charge point listing (display name, directions, opening hours) that nobody will ask history of. Built: `ch11-s07`; `ChargePointListing` decider, `ChargePointListingRevised`, `StateSourcedDeciderActor` (snapshot every event, delete after save confirmed), `OnSnapshotSaved`, `docs/persistence-choices.md`, `StateSourcingTourTests`. Argues: choose by "whether anyone will ever ask what happened", not convenience; Akka.NET has no Durable State; "deleted" is not erased.
- **11.8 Testing the shell.** Problem: need a journal that misbehaves on cue; plumbing duplicated across three test classes. Built: `ch11-s08`; `PersistenceShellSpec` (Given/When/Then, `ThenAsync`, `ThenStopsAsync`), `SnapshotFailureTests` (2). Anti-pattern: in-memory journal hides serialization bugs. Argues: business rules stay in decider tests.

## 3. Facts a scene may cite
- 05:58 restart; buses 06:00; state as of 05:57; reservation 05:50, 15 min, connector 2 (opening). 07:40 reserve, 07:55 lapse (11.4).
- ~30 events/day, two years (opening); ~10,000 events/year (11.2).
- Recovery: permits 50; `recovery-event-timeout` 30 s; `replay-batch-size` 1,000 (11.1, 11.3).
- 11.1 test: 21 events, then `CommandAccepted(22)`; quiet 500 ms. INFO: "{id} recovered to sequence number {n} in {ms} ms: {k} events replayed".
- 11.2: N=100 is about every three days; 105 events, `snapshot at 100, 5 events replayed`; 200 commands leave one row, sequence 200, created 2026-11-05T09:02:13Z; manifest `charging.charge-point-snapshot.v1`, serializer id 9101.
- 11.3 storm: 1,000 charge points x 20,000 events = 20 million; with snapshots 1,000 loads and under 100,000 events (200x less). Breaker: journal 10 failures / 10 s / 30 s; snapshot store 5 / 20 s / 60 s. Poison test row: sequence 2, manifest `charging.connector-teleported.v1`; log says "after sequence number 0" (whole batch fails; lower bound).
- 11.4: timer key `reservation-{n}`; lapsed test advances 20 min; version 2 becomes 3 with `ReservationExpired`.
- 11.5: idle default 120 s; hand-off stop message default `PoisonPill`.
- 11.6: `reserved-for-another-token`, `persistence-rejected`; rejected event uses a sequence number (next accept is version 3); backoff 1 s, 2, 4 up to 30 s, jitter 0.2, no retry limit. Rejection defect fixed in Akka.NET 1.5.75.
- 11.7: `Level -2, bays 14-19`; id `charge-point-listing-OHM-SLC-0042`; 3 revisions leave rows 1-2 gone, row 3 `deleted = True`, one snapshot; `snapshot at 3, 0 events replayed`; next is version 4. Akka.NET checked 2026-11-04/05 and 2026-12-03.
- Test totals by tag: s01 1096, s02 1116, s03 1119, s04 1124, s06 1128, s07 1166, s08 1170; all `failed: 0`.
- Persistence id `charge-point-OHM-SLC-0042`; depot `slc-depot`; allocator shares 120 kW (11.8).

## 4. Exercises (do not solve in story)
1. Choose `SnapshotEvery` for `SitePowerBudget`.
2. Auditor asks who changed depot access instructions on 2026-10-14: move listing to event sourcing or not.
3. Listing scenario: same text revised again gives `CommandAccepted(1)`, nothing persisted.
4. `SnapshotEvery` = 10 for `SitePowerBudgetActor` plus recovery test.
5. Delete `OnRecovered` override and see two restart tests fail.
6. Revert to replying from completion callback and explain the timeout.

## 5. Unnamed people
- "A driver" who reserved connector 2 (opening, 11.4); "another driver" / "someone else" (11.4, 11.6).
- "night shift's buses" (opening; drivers implied).
- "an operator" who reads the ERROR line (11.3).
- "Operators" who write and correct the listing; "Drivers arriving at the depot" (11.7).
- "An auditor" (exercise 2). "every caller" (11.6).

## 6. Knowledge state
New here: recovery as fold/reconstitution and recovery order with stash; snapshots as cache with own DTO and manifest; recovery permits, storms, circuit breaker, poison event; timers derived from state; passivation/rehydration (preview); persist failure vs rejection vs domain error; backoff supervision; non-contiguous versions; state sourcing / Durable State; shell Given-When-Then with scriptable journal.
Depends on: ch4 (EventStorming clock sticky), ch7 (canvas, total/deterministic `Evolve`, 7.4 lapsed reservation), ch9 (`Fold`, `DeciderSpec`), ch10 (`DeciderActor`, stash, `HeldWrite`, sequence numbers, one writer, serializer/manifests, golden files, `serialize-messages`). Forward refs: ch12 sharding/passivation, 12.6 idempotency, ch13 projections, ch15, ch16.3, ch20 upcasters and privacy.

## 7. Story openings
1. Monday 05:58 patch restart, buses arriving, nobody sure what the charger remembers: before 11.1-11.2.
2. A charger that never answers while neighbours are fine, after Friday's rolled-back release candidate; someone wants to delete or edit the row "in five minutes" and is stopped: before 11.3.
3. A driver or dispatcher finds a connector still shown "reserved" long after it lapsed (or lost across restart): before 11.4-11.5.
4. A driver app or operator waits on a reply that never comes, or is told "accepted" for something never stored; argument over retry and blame: before 11.6 and 11.8.
5. Someone wants full history for the listing "just in case" against someone tired of upcasters; an auditor threat in the background (do not resolve exercise 2): before 11.7.

## 8. Cuttable prose
Can move into story: opening three paragraphs; 11.1 lead paragraph; 11.2 first paragraph; 11.3 lead and "Now replay Friday's mistake" paragraph; 11.4 first paragraph; 11.5 first paragraph; 11.6 lead and "Nobody is told anything" restatement; 11.7 first paragraph; 11.8 lead. The goals list and Summary only restate.
Must stay: 11.1 fold rules (total, deterministic, silent), recovery order, the three properties and settings; 11.2 cost model, DTO/manifest rule, `snapshot-is-optional` warning; 11.3 storm estimate, permits, breaker, failure behaviour, sequence-number lower bound, runbook order, anti-pattern; 11.4 "timers derived from state" rule and two-clock testing; 11.5 lifecycle and anti-pattern; 11.6 table, failure/rejection asymmetry, version behaviour; 11.7 comparison table, ordering safety argument, consequences of deletion; 11.8 what to test where; all code, diagrams, Try it blocks.
