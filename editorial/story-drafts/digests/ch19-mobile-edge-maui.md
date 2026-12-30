# Digest: Chapter 19, The Mobile Edge: An Offline-First .NET MAUI Driver App

## 1. Opening hook

No day given. Time: **06:52**. Place: **bay 12** of the underground car park beneath the depot, "two floors below the last bar of signal". Role: "a delivery driver" with her van. She scans connector label **`OHM-SLC-0042/1`**, leaves the spend cap at **40 USD**, taps *Start charging*. "The prototype app spins for thirty seconds and says 'Network error'. Upstairs, with one bar, she taps again, and the app says '409 Conflict'."

The defect: "Both taps did something." The first request left before the signal died: the server started a journey and **held 40 USD on her card**, and its 202 never came back. The second tap made a new command with new ids, and the charge point refused it because the connector was busy with her own first charge. "The prototype could not tell 'not done' from 'done, but the answer was lost', and it showed her a status code."

Then: "At the next planning meeting someone asks ... why not put the `ChargePoint` aggregate on the phone, let it decide offline, and sync later?" (app and server are both C# on .NET 11). Answer: the domain stays on the server; the app is its own bounded context.

Starting point: `ch18-s09` (2,206 tests).

## 2. Sections

- **19.1 Where the domain lives.** Why not decide on the phone: two drivers offline on connector 1 both get "yes". Five reasons: untrusted client; version skew; phone sees projections, not event streams; different consistency model; trimming/AOT. Artifacts (`ch19-s01`, docs only): ADR 0014, `docs/context-map.md` (Charging upstream, Driver App downstream, Customer/Supplier, OHS/PL; Mobile team is customer of the Sessions team), `docs/canvases/bc-driver-app.md` (role "not an enforcer"), glossary. Device owns intent (outbox), read cache, input validation, language.
- **19.2 Published Language.** What the phone may reference: not the Api project, not `Charging.Contracts` (Shared Kernel types). `ch19-s02`: `Ohmline.Charging.Client.Contracts` (no references, `IsAotCompatible`), `StartChargingRequest`, `CommandAcceptedDto`, `ProblemDto`, `RejectionCodes`, source-generated `ChargingClientJsonContext`, golden files, `ContractTests`, `DriverAppCommands`, `Edge.SendForAppAsync`, status table, five versioning rules. Objects to reflection-based JSON.
- **19.3 Commands you can send twice.** The lost 202. Aggregates already dedupe (last 256 ids, section 12.6); the journey process manager did not. `ch19-s03`: `StartedBy`, `JourneyAnswer(AcceptedNow, AcceptedAsBefore, Refused)`, `journey-exists`, `idempotency-key-mismatch`, `docs/idempotency-contract.md`, `JourneySentTwiceTests`, `RestartSurvivalTests`. Earlier flaw: a repeat returned the journey's *current* version. Argues against two ids for one request.
- **19.4 Core library and thin head.** MAUI builds need workload/SDK/JDK. `ch19-s04`: `Ohmline.Mobile.Core`, `ChargePointListingViewModel`, `ChargingApiClient`, `FakeServer`, ports `IConnectivity` ("a hint, never proof") and `IAppDispatcher`, head `mobile/Ohmline.Mobile` in its own `Ohmline.Mobile.slnx`, `MobileTests`. Rejected: head in `Ohmline.slnx`; second root solution (MSB1011); solution filter. NETSDK1208 without workload.
- **19.5 Value objects and unions.** Mistyped connector codes and caps must die at the charger, never as "409". `ch19-s05`: `ConnectorCode`, `SpendCap`, `ParseResult<T>`, `CommandStatus`, `ScreenState`, `StateView`, `RejectionText`, `ExhaustivenessDemo.cs` (deliberately broken, CS8509 via `DEMO_COMPILE_ERRORS`). Rejects boolean flags; duplicating server rules is not a Shared Kernel. View model still sends directly here.
- **19.6 Durable outbox.** Android kills the app while the driver has it pocketed. `ch19-s06`: `SqliteOutbox` (WAL, `INSERT OR IGNORE`), `OutboxDispatcher` (single-reader `Channel`, `Nudge`), `SendOutcome`, `HttpCommandSender`, window lifecycle in `App.xaml.cs`. Against: every trigger sending on its own (double or out-of-order sends); carrying on past a transient failure.
- **19.7 Device read models.** Card must show at once in the car park but never lie. `ch19-s07`: `SqliteReadModelCache`, `LiveUpdatesClient`, `FeedCatchUp`, `SessionCardView.Merge`, `SessionCardViewModel`. Against: trusting SignalR auto-reconnect; removing the pending mark at the 202; concurrent refreshes restoring a stale overlay.
- **19.8 One trace.** A start sent three hours later should still be one story. `ch19-s08`: `MobileDiagnostics`, `trace_parent` column, child span or link after restart, `TapToJournalTraceTests`, `MauiTracingTests`, tracer provider resolved by hand.
- **19.9 Server vs phone.** Comparison table; rule: "commands are intent, events are fact, and only the server writes facts." No tag.
- **19.10 Actors on the phone?** Akka.NET trimming/AOT table. Verdict: "actor thinking yes, actor framework no." Exception: local-first/CRDTs, e.g. a field technician logging "connector 2 cable damaged" in a basement; site controllers may host actors.

## 3. Facts a scene may cite

- 19.1: 4 files, 192 insertions; 2,206 tests.
- 19.2: status map 202 / 409 / 422 / 504 / 503; 400 also rejected (19.6); unknown connector is 422 `unknown-connector`; code `already-ended`; golden token `04A2B3C4D5E6F7`; 60 files, +1357/-166; 39 contract tests; 2,264 total.
- 19.3: 409/422/202 never resent; give up after **24 hours**; window 256 ids; busy two-connector point about 100 commands a day; `CommandAccepted(1)` three times, one `charging.journey-started.v1`; 12 and 2 tests; 2,283.
- 19.4: CommunityToolkit.Mvvm 8.4.2; emulator address `http://10.0.2.2:5180`; API 24; `example.ohmline.driver`; 30 files, +768; core 6 tests; 2,294. **The sample has not been run on an emulator or device; iOS not built** (scenes must not claim otherwise).
- 19.5: cap 1 to 500 USD, whole cents, German `40,50` = 40.50; text "This connector is reserved for another driver."; offline label "You are offline. Charging can start once the phone has a signal."; core 47; 2,335.
- 19.6: Microsoft.Data.Sqlite 11.0.0; file `ohmline-driver.db3`; retry 2 s doubling to 5 minutes, ±20% jitter; 22 files, +1163/-139; 11 dispatcher tests; core 73; 2,361.
- 19.7: reconnect tries at 0, 2, 10, 30 s; "Stopping..." stays until cached card reaches accepted version (example 3); core 88; 2,377.
- 19.8: 13 spans, one trace id; span ids `1ccd`, `5186`, `e940`, `ad71`, `d741`, `14e3`; release sampling 10%; 29 files, +576/-32; 2,384.
- 19.10: Akka.NET 1.5.73 fails full trimming/NativeAOT (`ConfigurationErrorsException`); 1.6.0-beta5 runs; sample pins 1.5.76; about 2.4 MB; scheduler ticks every 10 ms.

## 4. Exercises

1. Reflect: changing a running session's spend cap: dedup only vs `expectedVersion`/`stale`.
2. Reflect: per-aggregate ordering instead of stop-at-first-failure.
3. Extend: purge final outbox rows older than seven days.
4. Extend: reserve-connector screen through the outbox; double tap, one row.
5. Break it: `return` to `break` in the drain.
6. Break it: `Shows` returns `true`.

## 5. Unnamed people

Delivery driver (opening; 19.6); "someone" at the planning meeting (opening, 19.1); Mobile team and Sessions team (19.1); "a driver" held off a reserved connector (19.5); "two drivers in the same car park" (19.1); "another driver" (19.3, 19.10); field technician (19.10); fleet manager (Exercise 1).

## 6. Knowledge state

New here: Driver App context and its words (pending, syncing, failed to sync, offline); client-facing Published Language; journey idempotency; command id in the body; core/head split; client-side value objects; client outbox of intent; optimistic overlay tied to versions; tap-to-journal trace with links; Akka on mobile; local-first/CRDTs.

Depends on: 1-3 (unions), 2.2 (mailbox by hand), 5 (context map), 6.2, 7 (decider), 10, 12.6 (command-id window), 13.5, 14 (pending marks, hub, feed), 15 (journey), 16 (outbox, golden files), 17 (tracing), 18 (start point).

## 7. Story openings

1. The bay 12 driver gets a 40 USD hold and told "409 Conflict"; complaint lands, someone proposes "just put the aggregate on the phone". Precedes 19.1-19.2.
2. A review argument: "retry the request" vs "you'll double-charge her"; someone discovers the journey has no dedup window. Precedes 19.3 (and 19.4).
3. A tester types a bad code or gets "409" on screen; or a developer without the MAUI workload cannot build the root. Precedes 19.4-19.5.
4. The phone kills the app with a pocketed tap, or a driver believes charging started when it had not. Precedes 19.6-19.7.
5. Support cannot explain what happened to a tap made hours earlier; later someone champions "Akka on the phone". Precedes 19.8-19.10.

## 8. Cuttable prose

Story can carry: the opening two-tap narrative and planning-meeting question; the motivating openers of 19.1, 19.3, 19.4, 19.6 (pocketed phone), 19.7, 19.8 and 19.10; 19.5's "caught at the charger" line. The Summary only restates.

Must stay: five reasons and context relationships (19.1); status table, versioning and no-Shared-Kernel rationale (19.2); idempotency contract, 256/24-hour arithmetic, `expectedVersion` distinction (19.3); build mechanics, version notes (19.4-19.5); state diagram, transient vs rejected, stop-on-failure, backoff, outbox-file warning (19.6); overlay and reconnect rules (19.7); parent-vs-link, sampling (19.8); table and rule (19.9); measurements, verdict, local-first definition (19.10); code, Try it blocks, exercises, references.
