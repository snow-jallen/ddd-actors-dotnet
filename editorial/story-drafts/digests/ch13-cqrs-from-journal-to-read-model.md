# Digest: Chapter 13, CQRS I: From Journal to Read Model

## 1. Opening hook
No incident or bug has happened; the problem is a missing capability. No day or date is given.
- "At 07:40 the Salt Lake City depot's night shift brings forty buses back, and the duty operator at Ohmline wants one screen: every connector at `slc-depot`, what it is doing, and how much power the site lets it draw."
- "At the same moment a driver from the 06:10 route opens the driver app to find last month's sessions on her RFID card for an expense claim."
- "Neither question names an aggregate." `GET /charge-points/OHM-SLC-0042` answers for one charger only; sessions are spread over hundreds of `charging-session-…` persistence ids, and "the journal has no index by token."
- Goal: a read side that follows the journal, survives crashes without losing or double-counting, and runs in exactly one place in the cluster.
- Start tag: `ch12-s11` (three-node cluster on PostgreSQL).

## 2. Sections
**13.1 Why the write model cannot answer.** The depot board and the driver's history span many aggregates. Argued-against first attempt (prose only, no tag): the board endpoint `Ask`s forty entities with `GetChargePointStatus`; it waits for the slowest, times out after 5 s, wakes passivated chargers, and crowds out `ReserveConnector` (a recovery storm started by a dashboard). Artifacts: CQRS definition, pipeline diagram, rule "commands go to aggregates; lists, searches, counts, dashboards go to read models".

**13.2 Tagging events (`ch13-s02`).** Read side needs only the session events, not all events. `ChargingTagger : IWriteEventAdapter`, `SiteEnergyTagger`, `ChargingTags`, `TagMode.TagTable`, `tags` table, `ChargingTaggerTests`. Rejected: per-event-type tags, per-site tags, overlapping tags; reading the whole journal and discarding.

**13.3 Persistence Query (`ch13-s03`).** Reading events back in order, live. `SqlReadJournal` via `ReadJournalAccess`, `EventEnvelope`, exclusive global offset, `ReadJournalTourTests`. Warnings: querying tables by hand; offset differences are not event counts; disposing the shared materializer (up to 1.5.73).

**13.4 Resumable runner (`ch13-s04`).** A restart must not replay a year of meter values. `IProjectionHandler`, `ProjectionStream`, `ProjectionRunner` (RestartSource with backoff, KillSwitch), `read_models.projection_offsets`, `ProjectionRunnerTests`, `DeliveryLog`, `CrashingOffsetStore`. Broken variant: `wrong/ch13-s04-offset-before-handler` (mark it taken, then process), which loses the registration of `OHM-SLC-0043` silently.

**13.5 Idempotent read models (`ch13-s05`).** A duplicate would show the driver 14.7 kWh for 7.35 kWh. Offset and rows in one transaction; `last_sequence_nr` guard; `SessionHistoryRow.Apply` (pure, no `_` arm), `SessionHistoryProjection`, `SessionHistoryTable` guarded upsert, `read_models.session_history`. Argued against: adding each reading's increase to a running total.

**13.6 Exactly one projector (`ch13-s06`).** Three nodes must not all run the same projection for the depot. `ProjectionDaemon`, `WithShardedDaemonProcess`, `ChargingReadModelsExtensions`, `ProjectionDaemonTests`. Rejected: a runner on every node ("correctness by contention is not a design"); one cluster singleton for all projections. Trap: inserting mid-list in `Streams` during a rolling update.

**13.7 Failures (`ch13-s07`).** Driver history frozen by a poison event and nobody sees. `ProjectionFailurePolicy` union (`StopAfterRetries`, `RecordAndSkip`), `read_models.projection_failures`, `GET /projections/status`, `docs/runbooks/stuck-projection.md`, `ProjectionFailureTests`. Argued against: `RestartSettings.WithMaxRestarts`; aborting the kill switch without failing the element; stopping the daemon (keep-alive restarts it); moving a stored offset forward by hand.

**13.8 Read models people use (`ch13-s08`).** The operator needs occupancy (Charging) and allocated kW (Site Energy). `SiteLiveBoardProjection`, `ISiteAllocationEvent`, `ConnectorStatusChange.Of`, `SiteLiveBoardTable`, `read_models.site_live_board`, `GET /sites/{id}/live-board`, `GET /tokens/{uid}/sessions`, `QueryApiTests`. Argued against: referencing `Ohmline.SiteEnergy.Domain`; one aggregate holding both facts.

## 3. Facts a scene may cite
- 13.1: 40 buses; 07:40; 06:10 route; 5 s timeout; three nodes; example board refresh every 2 s on ten screens; database `ohmline`, schema `read_models`.
- 13.2: tags `charging`, `charging-session`, `site-energy`; `tariffs`, `accounts` reserved; ADR 0009; 1545 tests.
- 13.3: poll every 1 s; `max-tries` 10; latency 500 to 1,200 ms; example offset jump 1,204 to 1,377; 1549 tests.
- 13.4: backoff 1 s doubling to 30 s, 20% randomness; deliveries `[1, 2, 2, 3]` (right), `[1, 3]` (wrong branch); `IOException("Crashed before storing offset 2.")`; PostgreSQL 19 container; 1552 tests.
- 13.5: 07:40 plug-in at 1,200,000 Wh; 08:40 reading 1,207,350 Wh; 7.35 kWh (doubled: 14.7); runner test 1,211,000 Wh = 11 kWh, version 3; events `SessionStarted`, `MeterValueRecorded`, `ChargingSuspendedByEv`, `ChargingSuspendedByCharger`, `ChargingResumed`, `SessionEnded`, `MeterAnomalyDetected`, `SpendCapReached`; CS8509; 1564 tests.
- 13.6: keep-alive 10 s; schema retry 5 s; ids `session-history-v1`, `site-live-board-v1`; role Charging; 1567 tests.
- 13.7: hypothetical "At 03:00 PostgreSQL restarts for a patch" (writes fail 20 s); "At 09:15 a release ships" a row change that throws on old sessions. Both policies use `MaxRetries: 5`: history stops, board skips. `ProjectionStoppedException`; `eventsBehind`; 1573 tests.
- 13.8: history returns newest 50; 32 kW grant test; 22 kW in API test; allocation events `AllocationGranted`, `AllocationQueued`, `AllocationsRebalanced`, `AllocationReleased`; token `04A2B3C4D5E6F7`; connectors `OHM-SLC-0042/1` and `/2`; curl output dated 2026-11-05 (UTC), 7.35 kWh, version 4 (an early reading became `MeterAnomalyDetected`); offset 3 vs journal 8 yet 0 behind; `allocatedKw` null until Chapter 15; fast loop 25 tests; 1594 tests.

## 4. Exercises
1. Choose a failure policy for Finance's daily energy-per-site report.
2. Compare ways to scale the `charging-session` stream at ten times the traffic.
3. CsCheck property: applying an event twice equals once.
4. Count projection failures per stream (add `tag`).
5. Break it: remove the SQL guard, then the early return.
6. Break it: abort the kill switch without failing the element.

## 5. Unnamed people
- Duty operator (opening, 13.8).
- Driver from the 06:10 route, "her" (opening, 13.1); a driver plugging in / stopping a session (13.1, 13.5).
- "Someone" who fixes a stopped projection (13.7); "an operator" watching offsets (Exercise 2).
- Finance (Exercise 1 only).

## 6. Knowledge state
**New here:** CQRS as practised, projections, read models, tags and write event adapters, Persistence Query, offsets, at-most/at-least-once, idempotent receiver in projections, offset-plus-rows transaction, sequence guard, sharded daemon process, projection poison events and failure policies, lag/status endpoint, cross-context view interface.
**Depends on:** Ch 4 (EventStorming read models); 5 (context boundaries, `ContextBoundaryTests`); 7 (fair-share allocator, idempotent `StopSession`); 10 (journal, manifests, `CommandAccepted` version, `TagMode.TagTable`); 11 (recovery storm, poison events); 12 (sharding, passivation, singleton, split-brain resolver, integration tests).
**Deferred:** Ch 14 (lag tuning, consistency per screen, push, rebuilds), Ch 15 (charging journey), Ch 20 (schema migrator).

## 7. Story openings
1. The 07:40 board: the operator wants it now and someone proposes polling all forty chargers. Precedes 13.1 to 13.3.
2. Someone "tidies" the runner to mark events taken before processing; a registered charger never appears and no log says why. Precedes 13.4 (rows-first, the branch).
3. The driver's expense claim shows double energy (14.7 vs 7.35 kWh), disputed against the invoice. Precedes 13.5. Frame as a prototype or what-if: the chapter's step never adds increments.
4. A 09:15 release freezes every driver's history; a disagreement over stop versus skip, and someone wants to bump the offset by hand. Precedes 13.7 (13.6 can follow a "which of three nodes runs this?" question).
5. The operator sees occupancy without kilowatts; a shortcut reference into Site Energy's domain fails the boundary test. Precedes 13.8.

## 8. Cuttable prose
**Story can carry:** opening paragraphs; 13.1 "Asking every aggregate" narrative and the "list is the problem" restatement; lead-in sentences of 13.2 and 13.3; 13.4 first paragraph; 13.5 first paragraph; 13.6 first paragraph; 13.7 opening 03:00/09:15 paragraph; 13.8 first paragraph. Parts of the Summary restate but it should stay as the chapter's reference.
**Must stay:** CQRS definitions, quotations and citations, the three lag points, fresh-versus-lagging rule (13.1); tag design rules and durability (13.2); query table, finite/live, exclusive offset, polling and gap handling (13.3); at-most/at-least-once ordering (13.4); both defences and their reasons (13.5); singleton versus daemon, append-only stream list, failure behaviour (13.6); transient/permanent, two policies, both-abort-and-fail rule, never hand-edit offsets (13.7); two guards per row, contract-view rule (13.8); all code listings (verbatim, including comments), diagrams, logs, version notes, Try it blocks, exercises.
