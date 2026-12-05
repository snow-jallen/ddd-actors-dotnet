# Code notes: Interlude E (The App Meets the Server)

Writer and coder handoff. Text: `book/inte-the-app-meets-the-server.md`. Code:
`sample/learn/IntE.DriverConnected/`, uncommitted, to be committed and tagged `int-e` by the instructor.
Nothing outside these two paths and this file was written. No git state was changed in either repo. No
`az`/`azd` command was run, and the interlude contains no Azure CLI commands.

Word count (`wc -w book/inte-the-app-meets-the-server.md`): **4346** (target 4000, range 3600 to 4400).
Code blocks 970 words, tables about 150, prose about 74%. Part 1 (week 10) is E.1 to E.3, Part 2
(week 11) is E.4 to E.6; the hook says so.

## What is in the folder

| Path | What it is |
|---|---|
| `IntE.slnx` | Core, Core.Tests, App |
| `Directory.Packages.props` | Imports the root file (the brief's `GetPathOfFileAbove` line) and adds **`Microsoft.Extensions.Http` 11.0.0** (current stable on nuget.org, 2026-12-04), which the root does not pin |
| `IntE.DriverConnected.Core/` | Plain `net11.0`, `IsAotCompatible`. `Api/` (`ApiResult<T>` union of `Ok<T>`, `Invalid`, `NotFound`, `Refused`, `Unreachable`; `DriverApiClient` typed client; `AddDriverApi` registration, 15 s timeout; `ApiText`; source-generated `DriverApiJsonContext`), `Connectivity/` (`INetworkStatus`, `ConnectionState` union, `ConnectionText`), `Location/` (`GeoPoint`, `ILocationSource` + `LocationAnswer` union, `NearbyLocator`, `ReloadThrottle`, `ICompass` + `Direction`), `Storage/ChargePointStore` (SQLite, `PRAGMA user_version` migrations 1 and 2, cache + favourites), `FindCharger/` (`FindChargerViewModel`, `NearbyCharger`) |
| `IntE.DriverConnected.Core.Tests/` | xUnit v3 + Shouldly via `learn/Directory.Build.props`, plus `Microsoft.Extensions.TimeProvider.Testing` (root-pinned). Fake `HttpMessageHandler` (`FakeServer`), temp-file SQLite (`TemporaryDatabase`, `Pooling=False`), fakes for network, location and compass |
| `IntE.DriverConnected.App/` | MAUI head, `net11.0-android` only, `ApplicationId` `example.ohmline.driverprototype`. Own `Directory.Build.props` as in `mobile/`. `MauiProgram` (Debug `http://10.0.2.2:5180/`, Release placeholder `https://chargers.example.com/`), `App`, `FindChargerPage` (XAML, compiled bindings), `Platform/` adapters (`MauiNetworkStatus`, `MauiLocationSource`, `MauiCompass`), `Platforms/Android/` (manifest with INTERNET, ACCESS_NETWORK_STATE, COARSE/FINE location, optional `uses-feature`s; `network_security_config.xml` allowing cleartext to `10.0.2.2` only, applied in Debug only through `[Application(NetworkSecurityConfig = ...)]`) |

All `.cs`, `.xaml` and `.csproj` lines are at most 100 characters, except the two mandated `Import` lines
(`Directory.Packages.props`, 117; `IntE.DriverConnected.App/Directory.Build.props`, 114), which the book
does not quote. No secrets, keystores or passwords. `git status --short --untracked-files=all
learn/IntE.DriverConnected` lists only sources, props, the slnx and three `packages.lock.json` files
(which belong in the commit); `bin/` and `obj/` are ignored.

## Commands run and real output

All from `sample/`. User-local SDK `~/.dotnet/dotnet` 11.0.100 with `maui-android`; the system `dotnet`
11.0.100 gives the same test results.

```text
$ dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests
  total: 39, failed: 0, succeeded: 39, skipped: 0

$ dotnet test --project ...Core.Tests -- --filter-class "*DriverApiClientTests"        total: 12
$ dotnet test --project ...Core.Tests -- --filter-class "*DriverApiRegistrationTests"  total: 1
$ dotnet test --project ...Core.Tests -- --filter-class "*FindChargerViewModelTests"   total: 8
$ dotnet test --project ...Core.Tests -- --filter-class "*ChargePointStoreTests"       total: 5
$ dotnet test --project ...Core.Tests -- --filter-class "*NearbyLocatorTests"          total: 4
$ dotnet test --project ...Core.Tests -- --filter-class "*.Location.*"                 total: 13
  (all failed: 0)

$ export ANDROID_HOME=$HOME/Android/Sdk
$ ~/.dotnet/dotnet build learn/IntE.DriverConnected/IntE.DriverConnected.App/IntE.DriverConnected.App.csproj \
    -f net11.0-android -p:AndroidSdkDirectory=$HOME/Android/Sdk -warnaserror
    0 Warning(s)
    0 Error(s)
  -> bin/Debug/net11.0-android/example.ohmline.driverprototype-Signed.apk

$ ~/.dotnet/dotnet build learn/IntE.DriverConnected/IntE.slnx -warnaserror -p:AndroidSdkDirectory=...
    0 Warning(s), 0 Error(s)
$ (same head build) -c Release                -> 0 Warning(s), 0 Error(s), Release -Signed.apk
```

Mutation checks behind the "Break it" exercises (each reverted from a backup, then 39/39 again):

- Removing the `when (!cancellationToken.IsCancellationRequested)` filter in `DriverApiClient.SendAsync`
  fails `Given_the_caller_cancels_then_the_call_is_cancelled_not_unreachable`.
- Starting the migration loop at `1` fails `Given_a_current_file_then_migrating_again_changes_nothing`
  (and others) with `SQLite Error 1: 'table nearby_charge_point already exists'`.
- `ReloadThrottle.MoveMetres = 50` fails the throttle test (also exercised, not used as an exercise).

Every `File:` block in the interlude (17) was compared to the working tree by script: all match, in
order, with `// ...` and `<!-- ... -->` elisions. Code lines are at most 100 characters; only four
`File:` header lines are longer, because of their paths (chapters already have ten such headers).

## Verified

- Everything in the core: HTTP mapping for 2xx, validation problem, 404, 409 with a code, no route,
  timeout, caller cancellation, 503/504/429, captive-portal HTML; same command id on resend; typed
  client registration (base address, 15 s, transient); SQLite store, migration from v1, idempotent
  re-migration, refusal of a newer file; locator, throttle, bearing/direction words; view model states,
  banners, offline/online refetch, permission flow, compass sentence, stop on disappear.
- The head compiles for Android (Debug and Release) with zero warnings.
- Docs claims in the text were checked on Microsoft Learn and developer.android.com on 2026-12-04;
  direct quotations (Connectivity limitation, SQLite async, last-known location) are verbatim.

## Not verified (needs an emulator or device)

- Any runtime behaviour of the head: page rendering, bindings, `ConnectivityChanged` delivery, the
  permission dialog and the "don't ask again" path, `GetLastKnownLocationAsync`/`GetLocationAsync`
  results, foreground listening with `MinimumDistance`, compass readings, the cleartext rule against a
  local server on `10.0.2.2:5180`, captive-portal behaviour on a real guest network.
- `adb emu geo fix -111.8910 40.7608` (longitude first) is from the Android emulator console page and
  was not run. The text hedges this explicitly.
- The magnetic declination figure ("roughly 10 degrees" near Salt Lake City) is general knowledge,
  not from a fetched source.

## Assumptions about other interludes

- **Interlude D's API serves this client (updated 2026-12-04).** `learn/IntD.Cloud` now answers all
  three routes the driver prototype calls, with E's JSON names: `GET /chargers?lat=&lon=&radiusKm=`
  (200 list of `ChargePointSummary`, nearest first; 400 validation problem; 503 without the feed key),
  `GET /chargers/{id}` (200 with the `ChargePointSummary` fields plus `status` and
  `feedKeyFingerprint`; 404; 503) and `POST /journeys` (202 `{commandId, version: 1}`; 400 with
  `errors.SpendCapAmount` etc.; 404 for an unknown connector; 409 problem with `code`
  `connector-busy` or `connector-reserved`; 503). A known command id gets its first answer again
  (in one pod's memory only). E's unmodified `DriverApiClient` was run against D on
  `http://localhost:5180/` and got the intended `ApiResult` case and `ApiText` sentence for every
  outcome; see `editorial/code-notes/intd.md`. E's own tests still use the fake handler.
- **HTTPS in Release.** D's Service is ClusterIP; exposing it via `type: LoadBalancer` (D's exercise 3)
  gives plain HTTP on a public IP, which a Release build of this head cannot reach. E.1 warns about
  this and says to put TLS in front rather than add a cleartext exception. Container Apps with
  `--ingress external` (D.3) gives HTTPS.
- Interludes A and C: the driver prototype's *Find a charger* data comes from a fake in code (C's
  `FakeChargingApi`); E is standalone and does not reuse their projects. Uses CommunityToolkit.Mvvm
  8.4.2 as C does.
- Debug server port `5180` is arbitrary; a reader's local server may use another port.

## Decisions for the instructor

1. **Interlude D alignment.** Resolved: D was extended to serve every route this client calls (see
   above). The Release URL is still a placeholder, `https://chargers.example.com/`; D's Service is
   ClusterIP on AKS, so a reader needs Container Apps (HTTPS) or TLS in front of AKS to use it.
2. **Shared files.** The IntE projects are not added to `Ohmline.slnx` or any shared file, on purpose
   (scope rule). Add them if CI should build them; the head needs the `maui-android` workload.
3. **Mandated long lines.** The two `Import` lines exceed 100 characters (117 and 114). They are not
   quoted; leave as is or wrap the MSBuild expression.
4. **Long `File:` headers.** Four headers exceed 100 characters because of path length (longest is
   `network_security_config.xml`, 134). The extraction check is unaffected.
