# Digest: Interlude E. The App Meets the Server

## 1. Opening hook

No day or clock time; only "This week". Company server: Ohmline's. Roles: "a team member", "a driver". Places: emulator, desk, "the depot's underground car park", "Upstairs" on "the depot's guest network". App: the driver prototype (Interludes A and C), whose *Find a charger* screen never failed because it used a fake.

- "On the emulator the first attempt fails with "Connection refused", because `localhost` inside the emulator is the emulator. Fixed, it works on the desk."
- "Then a team member takes a phone down to the depot's underground car park, where the screen spins for a minute and a half and the app dies with an unhandled `TaskCanceledException`."
- "Upstairs the phone shows full Wi-Fi bars on the depot's guest network, which wants a sign-in first. The app sends its request, gets back a page of HTML with status 200, and fails to parse it."
- "Twice, a driver asking for chargers would have got a crash, both times because of the network."

Theme: "A phone is a client that leaves the building." Two parts: Part 1 (week 10) E.1-E.3, after Chapter 12 and section 19.3; Part 2 (week 11) E.4-E.6, after section 19.6.

## 2. Sections

Single tag `int-e`, code in `learn/IntE.DriverConnected/` (`.Core` on `net11.0`; `.App` MAUI head; `.Core.Tests`). No `wrong/` tags.

- **E.1 HttpClient.** Problem: one place for the server's address, timeout, media type; address differs by where the app runs. Built: `DriverApiRegistration.AddDriverApi` (typed `DriverApiClient`), Debug/Release address in `MauiProgram.cs`, `network_security_config.xml`, `DriverApiRegistrationTests`. Argues against: 100 s default timeout; singletons capturing typed clients; `10.0.2.2` on a physical phone; a cleartext exception for a production address.
- **E.2 Errors at the edge.** Problem: car-park timeout and sign-in page crash; a timed-out start-charge may have started. Built: union `ApiResult<T>`, `DriverApiClient.SendAsync`/status switch/`ReadBodyAsync`, `ApiText.For`. Argues against: catching some failures and forgetting others; treating the caller's cancellation as unreachable; automatic retries (standard resilience handler retries `POST` unless `DisableForUnsafeHttpMethods`).
- **E.3 Offline.** Problem: full bars does not mean Ohmline reachable; driver needs to know which offline. Built: port `INetworkStatus`, `MauiNetworkStatus`, union `ConnectionState`, `FindChargerViewModel.OnNetworkChanged`, banner, `FindChargerViewModelTests`. Argues against: trusting connectivity as proof.
- **E.4 SQLite.** Problem: yesterday's charger list must survive restart; app updates meet old files; favourites exist only on the phone. Built: `ChargePointStore` with `PRAGMA user_version` migrations, `ChargePointStoreTests`. Argues against: CacheDirectory for this file; dropping owned data; guessing at a newer file; mistaking the cache for the server's read model.
- **E.5 Sensors and permissions.** Problem: location needs consent; "111 m north-east" is useless without knowing north. Built: manifest entries, `MauiLocationSource.RequestPermissionAsync`, `AllowLocationCommand` (*Use my location*), `MauiCompass`, `Direction.Relative`, `Pointer`. Argues against: MAUI geolocation prompting on page open; `Fastest` sensor speed.
- **E.6 Battery.** Problem: fixes cost radio and battery, requests cost server work. Built: `NearbyLocator`, foreground listening with `MinimumDistance` (new in MAUI 11), `ReloadThrottle`, emulator `geo fix`. Argues against: always asking for a fresh fix; every fix becoming a request; listening on an unseen screen.

## 3. Facts a scene may cite

- E.1: `AnswerTimeout` 15 s ("about as long as a driver at a charger will watch a spinner"); default 100 s; handlers replaced every 2 minutes; `10.0.2.2`; Debug `http://10.0.2.2:5180/`; Release placeholder `https://chargers.example.com/` (Interlude D service); cleartext off from Android 9 (API 28). Test run `total: 1, failed: 0`; APK `example.ohmline.driverprototype-Signed.apk`; `0 Warning(s)`, `0 Error(s)`; never run on an emulator.
- E.2: cases `Ok<T>`, `Invalid`, `NotFound`, `Refused`, `Unreachable` (five). 400/422 with errors → Invalid; 404 → "Ohmline no longer lists this charge point."; 409/other 4xx → Refused; timeout, no route, 408, 429, 5xx → Unreachable, "Ohmline cannot be reached...". Non-JSON 2xx → Unreachable. `POST /journeys`, `StartChargingRequest`, `commandId` made at the tap, 504 then resend. `total: 12, failed: 0`; `Given_a_captive_portal_page_then_unreachable_not_a_crash`; `Given_a_timeout_when_the_driver_tries_again_then_the_same_command_id_is_sent`.
- E.3: `NetworkAccess`: `Internet`, `ConstrainedInternet` (captive portal), `Local`, `None`, `Unknown`; `ConnectivityChanged`; `ACCESS_NETWORK_STATE`. States `Online`, `NoNetwork`, `ServerUnreachable`; only a request returns to `Online`. Banners "You are offline." / "Ohmline cannot be reached right now." then "Availability as of 13:05 may have changed." `total: 8, failed: 0`.
- E.4: file `driver-prototype.db3` in `AppDataDirectory`; `Microsoft.Data.Sqlite` 11.0.0; schema version 2; tables `nearby_charge_point` (gains `connectors`), `favourite`; Auto Backup from API 23. `total: 5, failed: 0`. Kinds: copy (drop), device-owned (migrate), undelivered intent (19.6 outbox: drain or migrate).
- E.5: approximate about 3 square kilometres; precise usually within about 50 m; a second *Deny* means "don't ask again"; `NoPermission`; compass needs no permission; magnetic vs true north differ about 10 degrees near Salt Lake City; 90-degree sector, four words; starts `OnAppearing`, stops `OnDisappearing`; nothing run on a device.
- E.6: recent ≤ 2 minutes, accurate within 250 m; fresh `Medium` (100-500 m), 10 s timeout; listen at most every 30 s and after 100 m; reload after 500 m or 5 minutes; test moves 100 m (no reload) then 1 km (reload); `adb emu geo fix -111.8910 40.7608` (longitude first; bus depot position). Location tests `total: 13`; whole project `total: 39, failed: 0`. Emulator commands checked against docs 2026-12-04, not run.

## 4. Exercises (do not solve)

1. Should 503 be its own case?
2. Do favourites belong on the server?
3. Third migration: `favourite.label`.
4. Carry `Retry-After` in `Unreachable`.
5. Break: remove the cancellation `when` filter.
6. Break: start the migration loop at `1`.

## 5. Unnamed people

"a team member" (car park, opening); "a driver" (opening, E.1-E.6); "a driver with two phones" (exercise 2); "Snow College students" (E.2 note).

## 6. Knowledge state

New here: typed `HttpClient`/factory and lifetimes; emulator loopback alias; Android cleartext rules; HTTP outcome-to-union mapping; captive portals; connectivity as hint; on-device SQLite with `user_version` migrations; copy vs owned data; runtime permissions; compass; last known vs fresh, listening, throttling.

Depends on: Interludes A and C (prototype, view models, MVVM); B (dashboard counting); D (deployed service); section 3.5 (errors as values, unions); Chapter 12; 19.3 (command ids, idempotent retry); 19.4 (core library, thin head). Forward references: 19.5 (`RejectionText`), 19.6 (retry loop, outbox, SQLite), 19.7 (read-model version guard), 19.9 (storage comparison). No character should know the outbox or retry loop yet.

## 7. Story openings

1. A demo that "works on my desk" fails: first Connection refused, then the car-park spin and crash in front of someone waiting. Precedes E.1-E.2.
2. A driver (or a teammate playing one) taps to start charging, sees a timeout, and argues whether to tap or auto-retry ("just add a resilience handler"). Precedes E.2, with E.3 (full bars on guest Wi-Fi). Invent no actual double charge.
3. Part 2 opens: in the car park the app shows nothing after restart, or an update threatens a driver's favourites when someone proposes "just delete the database". Precedes E.4.
4. The app asks for location the moment the page opens; a tester denies twice and is stuck. Or someone cannot tell which way "north-east" is among the bays. Precedes E.5.
5. A complaint about battery drain or request volume from a prototype tried while walking the depot. Precedes E.6. Keep it hypothetical.

Best two: 1 (before Part 1) and 3 (before Part 2). Caution: scenes must not claim device-verified behaviour beyond the opening.

## 8. Cuttable prose

Could move into story: opening paragraphs 1-3; E.1's lead sentences on one server and the car-park remark after the code; E.2's car-park framing; E.3's "two cheap jobs" motivation and "Availability changes by the minute"; E.4's "car park needs yesterday's list"; E.5's compass motivation ("cannot see north"); E.6's "Crossing the car park" sentence and part of the closing recap after the diagram.

Must stay: typed-client transient rule, 15 s rationale, address and cleartext rules (E.1); mapping table, cancellation distinction, retry safety and resilience-handler warning (E.2); connectivity limits, state diagram and transition rule (E.3); migration rules, copy/owned/intent table, read-model distinction (E.4); permission rules, magnetic-north caveat (E.5); thresholds, filter roles, verification disclaimers (E.5, E.6); objectives, starting point, part split, code, Try it blocks, end matter. Every Note in E.2 must stay verbatim in place; the story should not mention or echo them.
