# Interlude E. The App Meets the Server

The driver prototype from Interludes A and C has a *Find a charger* screen that never fails, because it never asks anyone: its nearby charge points come from a fake in the app's own code. This week it asks Ohmline's server. On the emulator the first attempt fails with "Connection refused", because `localhost` inside the emulator is the emulator. Fixed, it works on the desk. Then a team member takes a phone down to the depot's underground car park, where the screen spins for a minute and a half and the app dies with an unhandled `TaskCanceledException`.

Upstairs the phone shows full Wi-Fi bars on the depot's guest network, which wants a sign-in first. The app sends its request, gets back a page of HTML with status 200, and fails to parse it. Twice, a driver asking for chargers would have got a crash, both times because of the network.

A phone is a client that leaves the building. Its server may be slow, behind a captive portal or gone, and the phone brings a location, sensors that cost battery, storage the operating system manages, and a user who decides what the app may see. This interlude meets each of these, with the logic in the core library of section 19.4 and the MAUI head kept thin.

You read it in two parts. **Part 1 (week 10)** is sections E.1 to E.3, after Chapter 12 and section 19.3. **Part 2 (week 11)** is sections E.4 to E.6, after section 19.6.

> **In this interlude you will:**
>
> - register a typed `HttpClient` through `IHttpClientFactory`, with a base address per environment and a timeout a driver will wait for;
> - map every HTTP outcome to a case of a C# 15 union, and say which ones may be sent again;
> - treat the phone's connectivity as a hint, and tell "no network" from "no answer" on screen;
> - keep a cached list and the driver's favourites in SQLite, with a schema version and a migration;
> - ask for location permission in context, and use the compass without a permission;
> - choose between last known and fresh locations, listen only while a screen is visible, and throttle what reaches the server.

> **Starting point:** tag `int-e`. The code lives in `learn/IntE.DriverConnected/` and does not depend on the chapter tags around it.
>
> ```bash
> git checkout int-e
> ```
>
> `IntE.DriverConnected.Core` is a plain `net11.0` library and builds with any .NET 11 SDK. `IntE.DriverConnected.App` is its MAUI head and needs the `maui-android` workload.

## E.1 HttpClient in a MAUI app

### One server, one client definition

The prototype talks to one server, so one place should know its address, its timeout and the media type to accept. `AddHttpClient<T>` from `IHttpClientFactory` registers a **typed client**, a class whose constructor takes an `HttpClient` configured at registration. The factory pools the handlers underneath and replaces them every two minutes by default, so a long-running app sees DNS changes without exhausting sockets ([Microsoft Learn, "Use the IHttpClientFactory"](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory#httpclient-lifetime-management)).

The registration lives in the core, so a test can check it without MAUI:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Api/DriverApiRegistration.cs @ int-e
    public static readonly TimeSpan AnswerTimeout = TimeSpan.FromSeconds(15);

    public static IHttpClientBuilder AddDriverApi(this IServiceCollection services, Uri server) =>
        services.AddHttpClient<DriverApiClient>(http =>
        {
            http.BaseAddress = server;
            http.Timeout = AnswerTimeout;
            http.DefaultRequestHeaders.Accept.ParseAdd("application/json");
        });
```

`HttpClient.Timeout` defaults to 100 seconds: the minute and a half in the car park. Fifteen seconds is a product decision, about as long as a driver at a charger will watch a spinner.

The same documentation warns that typed clients are **transient** and should not be captured by singletons, or the client keeps its handler for ever. The prototype registers `FindChargerViewModel` and its page as transient for that reason; `DriverApiRegistrationTests` resolves the client twice and gets two instances.

### The address depends on where the app runs

Each Android emulator sits behind a virtual router, and `10.0.2.2` is its alias for the development machine's loopback interface ([Microsoft Learn, "Connect to local web services"](https://learn.microsoft.com/en-us/dotnet/maui/data-cloud/local-web-services#android)). A physical phone cannot use that address at all. The head picks the server by build configuration:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/MauiProgram.cs @ int-e
        // Debug: the server on the development machine, which the emulator reaches as 10.0.2.2.
        // Release: the service you deployed in Interlude D, over HTTPS only (section E.1).
#if DEBUG
        var server = new Uri("http://10.0.2.2:5180/");
#else
        var server = new Uri("https://chargers.example.com/");
#endif
        builder.Services.AddDriverApi(server);
```

Replace the placeholder with your Interlude D service's address. Both addresses end in `/` and the client's paths do not start with one, so a base address with a path prefix keeps it.

### Cleartext is off by default

From Android 9 (API 28), an app may not use plain HTTP unless it opts in ([Android Developers, "Network security configuration"](https://developer.android.com/privacy-and-security/security-config#CleartextTrafficPermitted)). The prototype opts in for exactly one address, and only in Debug builds:

```xml
<!-- File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platforms/Android/Resources/xml/network_security_config.xml @ int-e -->
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
```

`MainApplication.cs` names this file in `[Application(NetworkSecurityConfig = ...)]` inside `#if DEBUG`, so a Release build carries no exception at all. If your Interlude D service answers only plain HTTP on a public IP address, a Release build cannot reach it: put TLS in front of it rather than adding a cleartext exception for a production address.

> **Try it**
>
> ```bash
> git checkout int-e
> dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests \
>   -- --filter-class "*DriverApiRegistrationTests"
> dotnet build learn/IntE.DriverConnected/IntE.DriverConnected.App/IntE.DriverConnected.App.csproj \
>   -f net11.0-android -warnaserror
> ```
>
> The test run reports `total: 1, failed: 0`. With the Android toolchain, the build ends with `0 Warning(s)` and `0 Error(s)` and writes `example.ohmline.driverprototype-Signed.apk`. The build proves only that the head compiles; it has not been run on an emulator.

## E.2 Errors at the edge

### Outcomes, not exceptions

`HttpClient` reports trouble in three ways: a status code, an `HttpRequestException`, or a `TaskCanceledException` when the timeout runs out. A view model that catches some of these and forgets others crashes in a car park. Section 3.5 made errors values, so the compiler can check that every caller handles every case. The client returns a union of five cases:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Api/ApiResult.cs @ int-e
public union ApiResult<T>(Ok<T>, Invalid, NotFound, Refused, Unreachable);

/// <summary>2xx: the server answered with this.</summary>
public sealed record Ok<T>(T Value);

/// <summary>400 or 422 with errors per field: sending the same request again cannot help.</summary>
public sealed record Invalid(IReadOnlyDictionary<string, string[]> Errors);
// ...
/// <summary>Another 4xx: the server understood the request and said no, with its code.</summary>
public sealed record Refused(int Status, string Code, string? Detail);
```

`Invalid` carries the `errors` of ASP.NET Core's validation problem details (RFC 9457), read into a plain `Problem` record because the app references no ASP.NET Core assembly. `Refused` carries Ohmline's `code`, which `ApiText` turns into a sentence, as section 19.5's `RejectionText` does.

### The mapping

One private method sends every request and catches what the network throws:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Api/DriverApiClient.cs @ int-e
        catch (HttpRequestException failed)
        {
            return new Unreachable($"no connection ({failed.HttpRequestError})");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // HttpClient.Timeout ran out. The caller did not cancel, so this is an answer.
            return new Unreachable("timeout");
        }
```

The `when` filter separates two cancellations that look alike. A timeout is an outcome to show. A driver leaving the page cancels the caller's token, and that exception should travel on, not become "Ohmline cannot be reached". The status codes map in one switch:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Api/DriverApiClient.cs @ int-e
        return status switch
        {
            >= 200 and < 300 => await ReadBodyAsync(response, body, cancellationToken),
            404 => new NotFound(),
            408 or 429 or >= 500 => new Unreachable($"the server answered {status}"),
            _ => await ReadProblemAsync<T>(response, status, cancellationToken),
        };
```

`ReadBodyAsync` also refuses a 2xx body that is not `application/json`, which is how the guest Wi-Fi's sign-in page becomes `Unreachable` instead of a `JsonException`.

> **Note:** for Snow College students who read past the code: the word *pantograph* is worth 2 points of extra credit to the first three of you who submit it to the Hidden Messages assignment in Canvas.

### What the driver sees, and what may be sent again

Each case has one sentence, from `ApiText.For`, and one rule for retrying:

| Outcome | Case | The driver reads | Send again? |
|---|---|---|---|
| 2xx | `Ok<T>` | the list | no need |
| 400, 422 with `errors` | `Invalid` | the first field message | no, fix the input |
| 404 | `NotFound` | "Ohmline no longer lists this charge point." | no |
| 409 and other 4xx | `Refused` | a sentence for the code | no |
| timeout, no route, 408, 429, 5xx | `Unreachable` | "Ohmline cannot be reached..." | yes, the same request |

The last row is where section 19.3 matters. A `GET` of nearby chargers may be repeated freely, because reading changes nothing. A `POST /journeys` that timed out may have started a charge: the phone cannot tell "not done" from "done, but unheard". Sending it again is safe only because the request carries a command id made at the tap, and the server answers a known id with its first answer. `DriverApiClientTests` sends the same `StartChargingRequest` after a 504 and checks that both bodies carry the same `commandId`.

Automatic retries hide this question: the standard resilience handler of `Microsoft.Extensions.Http.Resilience` retries every method by default, `POST` included, unless you call `DisableForUnsafeHttpMethods` ([Microsoft Learn, "Build resilient HTTP apps"](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience#disable-retries-for-a-given-list-of-http-methods)). The prototype retries nothing on its own; section 19.6 builds the app's retry loop.

> **Try it**
>
> ```bash
> git checkout int-e
> dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests \
>   -- --filter-class "*DriverApiClientTests"
> ```
>
> The run reports `total: 12, failed: 0`, including `Given_a_captive_portal_page_then_unreachable_not_a_crash` and `Given_a_timeout_when_the_driver_tries_again_then_the_same_command_id_is_sent`.

## E.3 Knowing when you are offline

### A hint, never proof

`Connectivity.Current` reports the phone's view of its network as `NetworkAccess`: `Internet`, `ConstrainedInternet` (a captive portal), `Local`, `None` or `Unknown`, and raises `ConnectivityChanged` when it changes. On Android it needs the `ACCESS_NETWORK_STATE` permission. The documentation is candid about its limits: `Internet` may be reported while "the router is disconnected from the internet" ([Microsoft Learn, "Connectivity"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/communication/networking#limitations)). The phone knows it is **connected**; only a request shows the server is **reachable**.

So connectivity does two cheap jobs: it skips requests that cannot work, saving a 15-second wait, and it says when trying again might work. The core sees it through its own port, `INetworkStatus`, and the head adapts MAUI's:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiNetworkStatus.cs @ int-e
    public MauiNetworkStatus() =>
        _connectivity.ConnectivityChanged += (_, _) =>
            MainThread.BeginInvokeOnMainThread(() => Changed?.Invoke(this, EventArgs.Empty));

    // A captive portal reports ConstrainedInternet. Worth a request: only a request can tell.
    public bool HasInternet => _connectivity.NetworkAccess
        is NetworkAccess.Internet or NetworkAccess.ConstrainedInternet;
```

The event is moved to the UI thread here, so view models in the core never touch MAUI's `MainThread`.

### Two kinds of offline

The screen needs to say which kind of trouble it is in, because the driver can act on one and not the other. A union names the three states:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Connectivity/ConnectionState.cs @ int-e
public union ConnectionState(Online, NoNetwork, ServerUnreachable);
```

The view model moves between them on two kinds of evidence, the phone's report and the server's answer:

```mermaid
stateDiagram-v2
    [*] --> Online
    Online --> NoNetwork: Changed, no internet
    Online --> ServerUnreachable: request got Unreachable
    NoNetwork --> Online: Changed, then request answered
    NoNetwork --> ServerUnreachable: Changed, then Unreachable
    ServerUnreachable --> Online: refresh answered
```

Only a request leaves `NoNetwork` or `ServerUnreachable` for `Online`; the phone's report alone never does. When the network returns, the view model asks the server:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/FindCharger/FindChargerViewModel.cs @ int-e
    private void OnNetworkChanged(object? sender, EventArgs e)
    {
        if (!_network.HasInternet)
        {
            Connection = new NoNetwork();
            Banner = ConnectionText.For(Connection, _shownAsOf);
        }
        else if (Connection.Value is not Online && RefreshCommand.CanExecute(null))
        {
            // A network came back: the only way to learn whether Ohmline is reachable is to ask.
            RefreshCommand.Execute(null);
        }
    }
```

In both offline states the list stays on screen with a banner: "You are offline." or "Ohmline cannot be reached right now.", followed by "Availability as of 13:05 may have changed." Availability changes by the minute, so the age matters more than the data. Section E.4 makes that list survive a restart.

> **Try it**
>
> ```bash
> git checkout int-e
> dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests \
>   -- --filter-class "*FindChargerViewModelTests"
> ```
>
> The run reports `total: 8, failed: 0`. `Given_offline_when_the_network_returns_then_the_list_is_fetched_again` raises the fake network's event and sees one request and no banner.

## E.4 SQLite on the device

### Where the file lives

The car park needs yesterday's list, so the list must outlive the process. `FileSystem.CacheDirectory` holds data the operating system may clear; `FileSystem.AppDataDirectory` is the app's private data folder, Android's `FilesDir`, which Auto Backup copies from API 23 ([Microsoft Learn, "File system helpers"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/storage/file-system-helpers#platform-differences)). The file goes there because it also holds favourites, which deserve a backup:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/MauiProgram.cs @ int-e
        // The phone's own file, in the app's private data folder (section E.4). SQLite has no
        // asynchronous I/O, so this migration runs synchronously either way.
        var file = Path.Combine(FileSystem.AppDataDirectory, "driver-prototype.db3");
        var store = new ChargePointStore($"Data Source={file}");
        store.MigrateAsync(CancellationToken.None).GetAwaiter().GetResult();
```

`ChargePointStore` is in the core and uses `Microsoft.Data.Sqlite` 11.0.0, the version section 19.6 adds, so its tests run against a temporary file on any machine. The comment is not a guess: "Async ADO.NET methods will execute synchronously in Microsoft.Data.Sqlite" ([Microsoft Learn, "Async limitations"](https://learn.microsoft.com/en-us/dotnet/standard/data/sqlite/async)).

### A schema version and a migration

An app update meets files written by every earlier version still installed. SQLite stores one integer in the file header for this purpose, `PRAGMA user_version`, and the store keeps its migrations as an array whose length is the current version:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Storage/ChargePointStore.cs @ int-e
        // 2: the cache gains each charge point's connector count. A cache is a copy, so it is
        // dropped and fetched again. Favourites are the driver's: later versions must ALTER
        // this table and keep its rows, never drop it.
        """
        DROP TABLE nearby_charge_point;
        CREATE TABLE nearby_charge_point (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, latitude REAL NOT NULL,
            longitude REAL NOT NULL, available INTEGER NOT NULL, connectors INTEGER NOT NULL,
            fetched_utc TEXT NOT NULL);
        CREATE TABLE favourite (charge_point_id TEXT PRIMARY KEY, added_utc TEXT NOT NULL);
        """,
```

`MigrateAsync` reads `user_version` and runs each missing step in its own database transaction, ending with `PRAGMA user_version = n`, so a phone that dies mid-update resumes at the last completed step. A file from a newer app version, as after a restore, is refused rather than guessed at.

The two tables get opposite treatment. The cached list is a **copy**: any migration may drop it, because the next answer from the server refills it. The favourites are **owned**: no server holds them, so every future migration must keep their rows. `ChargePointStoreTests` builds a version 1 file with a cached row and checks that migrating empties the cache, adds `favourite`, and leaves the file at version 2.

### Not the server's read model

The cached list is not the server's read model. It has no versions, so it cannot tell a newer answer from an older one, and it is shown with its age because it may be wrong. Section 19.7 caches the server's read models behind a version guard, and section 19.9 compares storage on the phone and the server. The phone holds three kinds of data, each with its own rule:

| Kind | Example | On an app update |
|---|---|---|
| A copy of server data | the nearby list | drop it and fetch again |
| Data the device owns | favourites | migrate, never drop |
| Intent not yet delivered | section 19.6's outbox | drain or migrate, never drop |

> **Try it**
>
> ```bash
> git checkout int-e
> dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests \
>   -- --filter-class "*ChargePointStoreTests"
> ```
>
> The run reports `total: 5, failed: 0`, among them `Given_a_version_1_file_then_migrating_drops_the_cache_and_adds_favourites` and `Given_a_file_from_a_newer_app_then_migrating_refuses_to_touch_it`.

## E.5 Sensors and permissions

### The Android model

Android sorts permissions by risk. **Normal** permissions, such as `INTERNET` and `ACCESS_NETWORK_STATE`, are granted at install. **Dangerous** permissions, such as location, must be declared in the manifest and also granted by the user at run time ([Android Developers, "Request runtime permissions"](https://developer.android.com/training/permissions/requesting)). The prototype declares both kinds, and marks the hardware it can live without as optional:

```xml
<!-- File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platforms/Android/AndroidManifest.xml @ int-e -->
  <!-- Dangerous permissions: declared here, and asked for at run time (section E.5). -->
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
  <!-- The app works without these, so stores do not hide it from phones that lack them. -->
  <uses-feature android:name="android.hardware.location" android:required="false" />
<!-- ... -->
  <uses-feature android:name="android.hardware.sensor.compass" android:required="false" />
```

Declaring both location permissions lets the driver choose. Android's documentation describes approximate location as accurate to about 3 square kilometres and precise location as usually within about 50 m, and asks apps to keep working with approximate only ([Android Developers, "Request location permissions"](https://developer.android.com/develop/sensors-and-location/location/permissions#accuracy)). The prototype does: it sorts a coarser list.

### Asking in context

The same page sets the rules for asking. Ask when the user starts the feature that needs the permission, and ask carefully: after a second *Deny*, Android treats the answer as "don't ask again". MAUI's `CheckStatusAsync<T>` reads the status without a prompt, and `RequestAsync<T>` shows one if the platform still allows it. On Android the status is `Denied` until the user has been asked, and MAUI advises requesting only after the first page has appeared ([Microsoft Learn, "Permissions"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/appmodel/permissions#requesting-permissions)).

MAUI's geolocation calls ask for a missing permission on their own, at the wrong moment: the page has only opened, and the driver has asked for nothing. So every method of `MauiLocationSource` checks first and returns `NoPermission`, and only a button asks:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiLocationSource.cs @ int-e
    public async Task<bool> RequestPermissionAsync()
    {
        var status = await Permissions.CheckStatusAsync<Permissions.LocationWhenInUse>();
        if (status != PermissionStatus.Granted)
        {
            // Shows Android's dialog, unless the driver refused before and Android no longer
            // asks; then the answer is Denied at once, and only Settings can change it.
            status = await Permissions.RequestAsync<Permissions.LocationWhenInUse>();
        }

        return status == PermissionStatus.Granted;
    }
```

Without permission the screen still works: it shows the saved list and a *Use my location* button bound to `AllowLocationCommand`. That command is the only path to the dialog.

### One sensor that fits: the compass

In a car park full of bays, "111 m north-east" does not help someone who cannot see north; the compass turns it into "to your right". That is why it fits the *Find a charger* screen. It needs no permission. On Android MAUI computes the heading from the accelerometer and magnetometer and can smooth it with a low-pass filter ([Microsoft Learn, "Accessing device sensors"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/device/sensors#compass)):

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiCompass.cs @ int-e
            // UI speed is plenty for an arrow; Fastest would cost battery for nothing.
            _compass.Start(MauiSensors.SensorSpeed.UI, applyLowPassFilter: true);
```

The sensor documentation says the `Fastest` speed needs `HIGH_SAMPLING_RATE_SENSORS` on Android 12 and later; `UI` does not. The core's `Direction.Relative` turns bearing and heading into one of four words, and `Pointer` changes only when the sentence does. The heading is from magnetic north and the bearing from true north; near Salt Lake City they differ by roughly 10 degrees, which a 90-degree sector absorbs. The page starts the compass in `OnAppearing` and stops it in `OnDisappearing`.

None of this has run on a device; the tests drive `ICompass` with a fake.

## E.6 Location without draining the battery

### Last known before fresh

A fresh fix wakes radios, sometimes GPS, and can take seconds. `GetLastKnownLocationAsync` returns what the platform already holds, or `null`, and is "often faster than doing a full location query, but can be less accurate" ([Microsoft Learn, "Geolocation"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/device/geolocation#get-the-last-known-location)). `NearbyLocator` in the core uses the last known fix when it is recent and accurate enough, and asks for a fresh one only otherwise:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Location/NearbyLocator.cs @ int-e
    public async Task<LocationAnswer> LocateAsync(CancellationToken cancellationToken)
    {
        var last = await source.LastKnownAsync(cancellationToken);
        if (last.Value is NoPermission || last.Value is LocationFix known && GoodEnough(known))
        {
            return last;
        }

        var fresh = await source.FreshAsync(FreshTimeout, cancellationToken);
        // An old fix still sorts chargers better than none.
        return fresh.Value is NoFix && last.Value is LocationFix ? last : fresh;
    }
```

Recent means at most 2 minutes old, and accurate means within 250 m. The fresh request uses `GeolocationAccuracy.Medium` with a 10-second timeout. The documentation gives Android's ranges as 100 to 500 m for `Medium` and 0 to 100 m for `High` and `Best`; sorting chargers needs no more than `Medium`.

### One-shot or listening

A one-shot fix answers "where am I now". Listening follows a driver who moves while the screen is open: `StartListeningForegroundAsync` raises `LocationChanged` in the foreground, a `ListeningFailed` event ends it, and `StopListeningForeground` stops it. .NET MAUI 11 adds `MinimumDistance` to `GeolocationListeningRequest`, beside `MinimumTime`:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiLocationSource.cs @ int-e
        var request = new GeolocationListeningRequest(GeolocationAccuracy.Medium, minimumTime)
        {
            MinimumDistance = minimumMetres, // New in .NET MAUI 11.
        };
        return await _geolocation.StartListeningForegroundAsync(request);
```

The view model asks for a fix at most every 30 s and only after 100 m, starts listening when the page appears and stops when it disappears. A screen nobody sees costs nothing.

### Throttling what reaches the server

Fixes are not requests. Crossing the car park produces fixes that change no answer, and each request costs radio time and server work. `ReloadThrottle` adds the app's own filter:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Location/ReloadThrottle.cs @ int-e
    public bool ShouldReload(GeoPoint here) =>
        _lastReload is not { } last
        || here.MetresTo(last.Where) >= MoveMetres
        || clock.GetUtcNow() - last.When >= MaxAge;
```

The list reloads after 500 m or 5 minutes, whichever comes first. The flow from tap to request, with each filter in place, looks like this:

```mermaid
sequenceDiagram
    participant Page as FindChargerPage
    participant VM as FindChargerViewModel
    participant Loc as MauiLocationSource
    participant Api as DriverApiClient
    Page->>VM: AppearingAsync
    VM->>Loc: StartListeningAsync(30 s, 100 m)
    VM->>Loc: LastKnownAsync (fresh only if stale)
    VM->>Api: GetNearbyAsync
    Loc-->>VM: Moved (100 m on)
    Note over VM: ShouldReload is false, no request
    Loc-->>VM: Moved (1 km on)
    VM->>Api: GetNearbyAsync
    Page->>VM: Disappearing, StopListening
```

The platform filters fixes, the throttle filters requests, and the page's lifetime bounds both. `Given_listening_then_a_fix_100_m_away_does_not_reload_but_1_km_does` checks the middle of this diagram.

### Testing with a location on the emulator

The emulator reports whatever location you give it, from its extended controls or from the console command `geo fix`, which takes **longitude first** and which `adb emu` forwards ([Android Developers, "Send emulator console commands"](https://developer.android.com/studio/run/emulator-console#geo)):

```bash
adb emu geo fix -111.8910 40.7608
```

That is the bus depot position this interlude's tests use. These commands were checked against the documentation on 2026-12-04, not run for this interlude: no emulator run backs any claim here about runtime behaviour on Android.

> **Try it**
>
> ```bash
> git checkout int-e
> dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests \
>   -- --filter-class "*.Location.*"
> dotnet test --project learn/IntE.DriverConnected/IntE.DriverConnected.Core.Tests
> ```
>
> The location tests report `total: 13, failed: 0`, and the whole project `total: 39, failed: 0`.

## Summary

- A typed client from `AddHttpClient<T>` keeps a server's address, timeout and media type in one place; it is transient, and so is whatever holds it.
- The emulator reaches the development machine at `10.0.2.2`; Android blocks plain HTTP from API 28, so allow it in Debug builds for that one address only.
- Mapping every status, exception and timeout to a union lets the compiler check that each screen handles each case, and keeps a captive portal from causing a crash.
- A request whose outcome is unknown may be sent again only unchanged, with the same command id; reads may always be repeated.
- Connectivity says whether the phone is connected, never whether the server is reachable; only a request tells, and the screen should name the kind of offline.
- On the device, a copy of server data may be dropped at any migration, data the device owns must be migrated, and the schema version lives in the file.
- Ask for a dangerous permission when the user starts the feature that needs it, and keep the app usable without it.
- Prefer a recent last known fix, listen only while a screen is visible, and let a throttle decide which fixes become requests.

## Exercises

1. **Reflect.** `Unreachable` covers a timeout, no route and a 503 alike. Decide whether a 503 deserves its own case, weighing what the driver could do differently and what you would count on a dashboard (Interlude B). Answer it for your own system's client too.
2. **Reflect.** The prototype keeps favourites on the phone. Decide whether they belong on the server instead, weighing a driver with two phones, Android's Auto Backup, privacy, and section 19.1's argument about what the device owns.
3. **Extend.** Starting from `int-e`, add a third migration that gives `favourite` a `label TEXT` column with `ALTER TABLE`, keeping its rows. Test it with a version 2 file holding one favourite: after migrating, the file is at version 3 and the favourite remains.
4. **Extend.** Starting from `int-e`, read the `Retry-After` header of a 429 or 503 and carry it in `Unreachable`. Prove it with a `DriverApiClientTests` case whose fake server answers 503 with `Retry-After: 30`. Then do the same in your own app's client.
5. **Break it.** In `DriverApiClient.SendAsync`, remove the `when (!cancellationToken.IsCancellationRequested)` filter. Expect `Given_the_caller_cancels_then_the_call_is_cancelled_not_unreachable` to fail: a driver who leaves the page would be told Ohmline cannot be reached.
6. **Break it.** In `ChargePointStore.MigrateAsync`, start the loop at `1` instead of `version + 1`. Expect `Given_a_current_file_then_migrating_again_changes_nothing` to fail with `SQLite Error 1: 'table nearby_charge_point already exists'`.

## Further reading

- Microsoft, *Use the IHttpClientFactory* (2026), https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory. Typed clients, handler lifetimes, and the singleton trap.
- Microsoft, *Connect to local web services from Android emulators and iOS simulators* (2025), https://learn.microsoft.com/en-us/dotnet/maui/data-cloud/local-web-services. The `10.0.2.2` alias and cleartext for local servers.
- Android Developers, *Network security configuration* (n.d.), https://developer.android.com/privacy-and-security/security-config. Cleartext and trust defaults by API level.
- Microsoft, *Connectivity* (2023), https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/communication/networking. `NetworkAccess` values and why connectivity is a hint.
- Microsoft, *Async limitations: Microsoft.Data.Sqlite* (2023), https://learn.microsoft.com/en-us/dotnet/standard/data/sqlite/async. Why async runs synchronously, and write-ahead logging instead.
- Android Developers, *Request runtime permissions* (n.d.), https://developer.android.com/training/permissions/requesting. Asking in context and handling denial.
- Microsoft, *Permissions* (2026), https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/appmodel/permissions. Checking, requesting, and platform defaults.
- Microsoft, *Geolocation* (2026), https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/device/geolocation. Last known and fresh fixes, accuracy per platform, and listening.
