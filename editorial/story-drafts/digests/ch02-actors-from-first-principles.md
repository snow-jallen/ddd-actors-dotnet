# Digest: Chapter 2, Actors from First Principles

## 1. Opening hook
"At 17:58 on a Friday, connector `OHM-SLC-0042/1` at `slc-depot` is free. A driver taps an RFID card on the charger. In the same instant a second driver, still crossing the car park, presses "Start charging" in the driver app for the same connector. Both requests reach Ohmline's prototype back end within a few milliseconds."
The prototype keeps each connector as an in-memory object; each request checks it is free, asks the token service (40 ms), records the session. "Both requests check, both wait, both record, and both drivers see "Charging started". Only one car is plugged in, and the support desk spends Monday morning working out which receipt to void."
Roles: two drivers, support desk. Cure named in Ch 1: one writer per aggregate, one message at a time (ADR 0001), actor as runtime. All code is in `learn/`; no product code until Part II. Start: `ch01-s07`.

## 2. Sections
- **2.1** Double-booking. `RacyConnector`, `DoubleBookingTests` with a two-party `Barrier` (1 s `MeetingTimeout`), `LockedConnector` (`System.Threading.Lock`), `learn/Directory.Build.props`, xUnit v3; `ch02-s01`. Argues against: two-threads-and-hope tests; the lock as final fix (held across I/O, must be remembered everywhere, lock order/deadlock across objects, one process only). Broken-on-purpose: the racy class.
- **2.2** One writer per connector. `Mailbox<TMessage>` (Channel, `SingleReader`, 49 lines), immutable record messages, `ConnectorActor`, `ConnectorActorTests`; `ch02-s02`. Caution: shallow immutability (`List<T>`), unbounded mailbox, no direct reply.
- **2.3** Depot office live board needs status. `ReplyTo<T>`, `ICanTell<T>`, `GetStatus`, `AskAsync` with mandatory timeout, `ReplyAndAskTests`; `ch02-s03`. Against: ask chains, asks without timeout.
- **2.4** Live board server down, subscriber throws on a rejection, actor dies silently. `Supervisor`, `ActorDirectory<TActor>` (`Lazy`), `SupervisionTests`; `ch02-s04`. Against: try/catch everywhere; supervisor is deliberately naive; restart forgets session A.
- **2.5** Same connector on Akka.NET: `AkkaConnectorActor` (no token check), TestKit, `NeverNewAnActor.cs` (AK1000, `DEMO_COMPILE_ERRORS`); `ch02-s05`. Against: `new`ing actors; infinite default ask timeout.
- **2.6** Charger reconnects and nothing is known until boot. `ChargerTwin` with `Become`/`Stash`; `ch02-s06`. Against: status field plus `if`s. Cautions: stash is memory, unhandled is silent.
- **2.7** Charger loses network, twin still says Available. `IWithTimers` watchdog, `Offline`, `ChargerTwinHeartbeatTests`; `ch02-s07`. Broken variant: `LeakyHeartbeatWatchdog.cs` (AK1004). Against: external timers touching fields; in-memory timers for durable deadlines.
- **2.8** Maintenance team wants latest firmware from a slow, flaky vendor catalog. `FirmwareLookupActor` (PipeTo + Loading + Stash), `BlockingFirmwareLookupActor` (`ReceiveAsync`, the contrast), `FirmwareSupervision` (Resume/Restart/Escalate, `BackoffSupervisor`), fake `FirmwareCatalogClient`; `ch02-s08`. Against: immediate restart; using `Sender` after completion.
- **2.9** Actors in ASP.NET Core; deployment must stop cleanly. `learn/Ch02.Hosted` (`ChargerApp.cs`, `ChargerEndpoints.cs`), `Ch02.Hosted.Tests`; `ch02-s09`.
- **2.10** No code. Actors give concurrency and failure handling, not a model.

No `wrong/` tags in this chapter.

## 3. Facts a scene may cite
- 17:58 Friday; `OHM-SLC-0042/1`; `slc-depot`; token service 40 ms; ids `session-a`/`session-b`, `token-a`/`token-b` (2.1).
- Racy test: both start, `[true, true]`; locked: exactly one (2.1). s01: 3 tests; 8 files, 170 insertions.
- 50 threads: 1 start, 49 rejections; events `SessionStarted`, `SessionRejected`, reason `ConnectorOccupied` / `TokenNotAuthorized`; commands `StartSession`, `EndSession` (2.2). s02: 7 tests; 6 files, 235 insertions.
- Short ask 100 ms times out with `TimeoutException`; CS1061 version note (2.3). s03: 12 tests; 7 files, +135, -2.
- 100 parallel lookups create one actor; `ChildRestarted`; car still draws power on A while connector says free (2.4). s04: 17 tests; 4 files, 183.
- Akka.NET 1.5.76; Akka.Analyzers 0.3.3; 10 probes: 1 start, 9 rejected; `ExpectMsgAsync` 3 s; default ask timeout infinite; 200 ms then `AskTimeoutException`; `/` illegal in actor names (2.5). s05: 22 tests; 9 files, 170.
- Behaviours Booting, Available, Charging, Faulted (Offline added in 2.7); `BootNotification`, `StatusChanged`, `GetStatus`, `ChargerStatusReport`; vendor `Voltaro`, model `VX-22`, firmware `4.2.1` (2.6). s06: 29 tests; 5 files, 205.
- Heartbeat interval 1 minute default (200 ms in tests, heartbeats every 50 ms); 3 missed; key `"heartbeat-check"`; `CheckHeartbeat` (private), `Heartbeat`, `ChargerWentOffline` to parent; OCPP 1.6 (2.7). s07: 33 tests; 6 files, +163, -10.
- Firmware `4.3.0`; `CheckFirmware`, `FirmwareRelease`, `FirmwareUnavailable`, `LookupSucceeded`/`LookupFailed`, `Ping`/`Pong`, `FirmwareCatalogUnavailableException`; ping waits 300 ms under ReceiveAsync; jitter 20% (randomFactor 0.2), unlimited retries, reset after 500 ms in test; "The catalog is down." (2.8). s08: 42 tests; 9 files, 343.
- System name `learn`, actor `charger-twin`; ask timeout 2 s (safety net 5 s); phase `before-service-unbind`, task `drain-charger-twins`, log "Host is stopping: draining charger twins"; charge point `OHM-SLC-0042`; 503 before boot, 202 on `POST /chargers/{id}/boot-notification`, then 200; 404 other ids; one dead letter after first 503; port 5089; SIGTERM (2.9). s09: 46 tests; 10 files, 258.

## 4. Exercises
1. Reflect: behaviours versus an explicit state field in the twin.
2. Reflect: bounded mailbox, `Wait` versus `DropOldest` for 1 Hz meter readings.
3. Extend: restart limit on `Supervisor` (3 crashes per minute).
4. Extend: heartbeat endpoint, test, and what an unheartbeated twin reports later.
5. Break it: remove `var requester = Sender;` (AK1005).
6. Break it: remove the lock from `LockedConnector`.

## 5. Unnamed people
- Driver with RFID card; driver using the app (opening, 2.1-2.2).
- Support desk (opening).
- Depot office, watching the live board (2.3, 2.4).
- "Ohmline's maintenance team" (2.8).
- "Ohmline's operations team" (2.10).
- "People who know the business" (2.10).

## 6. Knowledge state
New here: deterministic race reproduction; lock limits; mailbox; return address; ask with timeout; supervision / let it crash; actor directory; Akka.NET (`Props`, `ActorOf`, `Sender`, TestKit, analyzers); `Become`/`Stash`; keyed timers; `PipeTo` vs `ReceiveAsync`; directives and backoff; Akka.Hosting, coordinated shutdown, dead letters.
Depends on Ch 1: single writer per aggregate (ADR 0001), the one-session invariant, the depot story, site power budget, workbench (1.7, `global.json`).
Not yet known (previewed only): event journaling (10/11), sharding/cluster (12), pure deciders and state unions (7), closed hierarchies (3.4), bounded contexts and EventStorming (4/5), durable timers/reminders (11.4, 15.3), Device Gateway (16).

## 7. Story openings
1. Monday after the double booking: support desk must void a receipt; someone says "just add a lock", another says it will not survive two instances. Precedes 2.1-2.2.
2. The depot office board goes down one evening and a connector silently stops responding, or "forgets" a charging car after restart. Precedes 2.3-2.4.
3. Build-or-adopt argument: hand-rolled 200 lines versus Akka.NET; then a charger that reconnects or vanishes while the board says Available. Precedes 2.5-2.7.
4. Maintenance wants firmware data, the vendor catalog is down, the service stalls; later a deployment deadline. Precedes 2.8-2.9.
5. Operations disputes a word ("occupied", "reserved", a car plugged in after charging) against a developer's invented statuses. Precedes 2.10.

## 8. Cuttable prose
A scene could carry: the opening two paragraphs and the roadmap paragraph; section lead-ins stating the problem (start of 2.2, 2.3 live board, 2.4 first paragraph, 2.6 first paragraph, 2.7 first paragraph, 2.8 first paragraph, start of 2.9); the recap and unasked questions in 2.10 (paragraphs 1-2); restatement in the Summary (but keep the list as reference).
Must stay: lock limits (2.1); xUnit/MTP setup and tip; mailbox behaviour and costs (2.2); immutability rule; `AskAsync` rules and fire-and-forget guidance (2.3); restart semantics and repository quotation (2.4); mapping table, AK1000, sender and timeout rules (2.5); `Become`/`Stash` definitions and cautions (2.6); timer limits, AK1004 (2.7); comparison table, directive definitions, backoff and warnings (2.8); hosting bullet list, dead letter and signal notes (2.9); Evans citation and the takeaway "write down the invariant" (2.10); all code, Try it boxes, version notes, exercises, further reading, citations.
