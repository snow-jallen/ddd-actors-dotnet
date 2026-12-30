# Interlude E. The App Meets the Server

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

::: story

## The story: Works on my desk

The car park I know only from Nicole. I have the message she sent me from the bus that morning, and the rest she told me much later.

For eighteen weeks "Find a charger" had never failed. It had no way to. Its list came from a fake inside the driver prototype's own code, chargers Nicole had made up herself, and a made-up list is always at home. In the last week of January it was to ask Ohmline's server instead, and for that she needed an address from me.

I sent her one. I had typed two more lines under it and then taken them out, because each of them ended in a promise. So after a call that had stopped in the middle of her sentence, what Nicole got from me was an address and nothing else. She copied it inside the cover of her notebook, under the column of my yeses.

She tried it at her desk first, on the emulator, against a copy of the server running on her own laptop. "Connection refused", the screen said. The server was up. She could see that it was up. It took her longer than she liked to see the rest: inside the emulator, `localhost` is the emulator, and it had spent the afternoon knocking on its own door. She gave it the laptop's proper address, the list came up, and she went home in a good mood.

Next morning she took a phone down into the car park under the depot, with her laptop on the other end of its cable and the delivery firm's dispatcher walking beside her. He had come to see what his drivers would be getting in ten weeks. It is cold down there in January, and it smells of wet concrete. At the top of the ramp the phone had one bar. On the lower level it had none. She tapped "Find a charger" anyway, because he was watching, and a circle began to turn.

"How long does it wait?" he asked.

She hadn't timed it. So the two of them stood between the parked vans and timed it. At about a minute and a half the app was gone, with no message, only the phone's home screen where it had been. On the laptop was an unhandled `TaskCanceledException`. She tilted the lid a little toward herself.

"It works on my desk," she said.

"On my desk every van is on time."

Upstairs, by the yard door, a laminated card gives the name of the depot's guest network. She joined it, the phone showed full bars, and the app closed before she had lifted her thumb. The guest network wants a sign-in first, on a page with a box to tick. That page was what the app had been handed: status 200, and a screenful of HTML where it had expected chargers.

So that was twice, in front of the one customer she had.

He was decent about it. He asked whether it couldn't try again by itself, since his drivers mostly have a parcel in the other hand.

"For a list, yes," Nicole said. "It can ask all morning. But say it's 'Start charging' that waits and gives up. What has it already done?"

"Nothing. It gave up."

"The phone gave up. The request may have arrived, and only the answer been lost. Then trying again is asking twice, and I'd want to know first what the second one does."

He held the yard door for her. "Ten weeks. And today it fell over twice."

"Today it found out it could."

I would like to have said that.

She wrote to me from the bus back. It was the first thing she had sent me since the call that wasn't a ticket, and there was no hello on it. Had anything from her phone reached the server that morning? The phone couldn't tell her.

I was at my desk when it came. The mountains were back in the window that week, and I turned my chair away from them and looked. I looked for an hour. I went through that morning a line at a time, and at the end of the hour I could not have told her yes and I could not have told her no.

I typed that I would find out and let her know. I read it back and heard what it was. I typed that I would know by Friday, which was the same answer with a day on it, and I had no reason to believe the day. I took that out as well.

The third one said "I don't know."

There was room under it for something about January. I thought about that for longer than I had spent on the three answers together. Anything I put there would have been a way of asking her for something, and she had asked me a question. I kept my hands off the keys until I was sure of them, and sent it as it was.

A minute later the word under it changed, to say that she had read it.

Nothing came back.

:::

## E.1 HttpClient in a MAUI app

Read this interlude in two parts. **Part 1 (week 10)** is E.1 to E.3, after Chapter 12 and section 19.3. **Part 2 (week 11)** is E.4 to E.6, after section 19.6.

### One server, one client definition

`AddHttpClient<T>` registers a **typed client**, a class whose constructor takes a configured `HttpClient`. `IHttpClientFactory` pools handlers, replacing them every two minutes by default, so the app sees DNS changes without exhausting sockets ([Microsoft Learn, "Use the IHttpClientFactory"](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory#httpclient-lifetime-management)).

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

The default timeout is 100 seconds; fifteen is a product decision, about as long as a driver will wait.

Typed clients are **transient**, and so must be the classes that hold them: a singleton would keep one handler for ever.

### The address depends on where the app runs

The Android emulator reaches the development machine at `10.0.2.2`, not `localhost` ([Microsoft Learn, "Connect to local web services"](https://learn.microsoft.com/en-us/dotnet/maui/data-cloud/local-web-services#android)); a physical phone cannot use that address. The head picks the server by build configuration:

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

Replace the placeholder with your service's address, ending in `/`. Do not start the client's request paths with `/`, or a path prefix in the address is lost.

### Cleartext is off by default

From Android 9 (API 28), an app must opt in to plain HTTP ([Android Developers, "Network security configuration"](https://developer.android.com/privacy-and-security/security-config#CleartextTrafficPermitted)). The prototype opts in for one address:

```xml
<!-- File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platforms/Android/Resources/xml/network_security_config.xml @ int-e -->
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
```

`MainApplication.cs` names this file in `[Application(NetworkSecurityConfig = ...)]` inside `#if DEBUG`, so a Release build has no exception. Never add one for a production address; put TLS in front of the service.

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

`HttpClient` reports trouble as a status code, an `HttpRequestException` or, on timeout, a `TaskCanceledException`. The client returns a union, so the compiler checks that every case is handled (section 3.5):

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

`Invalid` carries the `errors` of ASP.NET Core's validation problem details (RFC 9457); `Refused` carries Ohmline's own `code`.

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

The `when` filter lets a real cancellation, such as the driver leaving the page, travel on. The status codes map in one switch:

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

A 2xx body that is not `application/json`, such as a guest Wi-Fi's sign-in page, becomes `Unreachable`.

> **Note:** for Snow College students who read past the code: the word *pantograph* is worth 2 points of extra credit to the first three of you who submit it to the Hidden Messages assignment in Canvas.

### What the driver sees, and what may be sent again

| Outcome | Case | The driver reads | Send again? |
|---|---|---|---|
| 2xx | `Ok<T>` | the list | no need |
| 400, 422 with `errors` | `Invalid` | the first field message | no, fix the input |
| 404 | `NotFound` | "Ohmline no longer lists this charge point." | no |
| 409 and other 4xx | `Refused` | a sentence for the code | no |
| timeout, no route, 408, 429, 5xx | `Unreachable` | "Ohmline cannot be reached..." | yes, the same request |

Repeat a `GET` freely. A timed-out `POST /journeys` may have started a charge; resend it only with the command id made at the tap, so the server repeats its first answer (section 19.3).

The standard resilience handler of `Microsoft.Extensions.Http.Resilience` retries every method by default, even `POST`; `DisableForUnsafeHttpMethods` prevents that ([Microsoft Learn, "Build resilient HTTP apps"](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience#disable-retries-for-a-given-list-of-http-methods)). The prototype never retries on its own; section 19.6 builds the app's retry loop.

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

`Connectivity.Current` reports `NetworkAccess` as `Internet`, `ConstrainedInternet` (a captive portal), `Local`, `None` or `Unknown`, and raises `ConnectivityChanged`. Android requires the permission `ACCESS_NETWORK_STATE`. `Internet` may be reported while the router has no internet ([Microsoft Learn, "Connectivity"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/communication/networking#limitations)): the phone knows it is **connected**; only a request shows the server is **reachable**.

So use connectivity only to skip hopeless requests and time the next try. The core sees the network through its own port, and the head implements it, raising the event on the UI thread:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiNetworkStatus.cs @ int-e
    public MauiNetworkStatus() =>
        _connectivity.ConnectivityChanged += (_, _) =>
            MainThread.BeginInvokeOnMainThread(() => Changed?.Invoke(this, EventArgs.Empty));

    // A captive portal reports ConstrainedInternet. Worth a request: only a request can tell.
    public bool HasInternet => _connectivity.NetworkAccess
        is NetworkAccess.Internet or NetworkAccess.ConstrainedInternet;
```

### Two kinds of offline

The driver can act on a missing network but not on a silent server, so a union names three states:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Connectivity/ConnectionState.cs @ int-e
public union ConnectionState(Online, NoNetwork, ServerUnreachable);
```

Only an answered request returns to `Online`:

```mermaid
stateDiagram-v2
    [*] --> Online
    Online --> NoNetwork: Changed, no internet
    Online --> ServerUnreachable: request got Unreachable
    NoNetwork --> Online: Changed, then request answered
    NoNetwork --> ServerUnreachable: Changed, then Unreachable
    ServerUnreachable --> Online: refresh answered
```

When the network returns, the view model asks the server:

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

Offline, the list stays under a banner: "You are offline." or "Ohmline cannot be reached right now.", plus "Availability as of 13:05 may have changed."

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

The car park needs yesterday's list, so the list must outlive the process. One SQLite file holds the cached list, so that it survives a restart, and the favourites. It goes in `FileSystem.AppDataDirectory`, private to the app and copied by Android's Auto Backup from API 23 ([Microsoft Learn, "File system helpers"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/storage/file-system-helpers#platform-differences)); `FileSystem.CacheDirectory` will not do, because the system may clear it:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/MauiProgram.cs @ int-e
        // The phone's own file, in the app's private data folder (section E.4). SQLite has no
        // asynchronous I/O, so this migration runs synchronously either way.
        var file = Path.Combine(FileSystem.AppDataDirectory, "driver-prototype.db3");
        var store = new ChargePointStore($"Data Source={file}");
        store.MigrateAsync(CancellationToken.None).GetAwaiter().GetResult();
```

`Microsoft.Data.Sqlite` 11.0.0 runs async methods synchronously ([Microsoft Learn, "Async limitations"](https://learn.microsoft.com/en-us/dotnet/standard/data/sqlite/async)).

### A schema version and a migration

SQLite's `PRAGMA user_version` stores the file's schema version; the current version is the length of the store's array of migrations. This is the second:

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

`MigrateAsync` runs each missing step in its own transaction, which also sets `user_version`, so an interrupted update resumes after the last completed step. It refuses a file written by a newer version of the app.

### Not the server's read model

Unlike a read model (section 19.7), the cached list has no versions to tell newer from older, so the screen shows its age. It is a **copy** the server can refill; favourites are **owned**, held by no server:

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

**Normal** permissions, such as `INTERNET`, are granted at install; **dangerous** ones, such as location, must be in the manifest and granted by the user at run time ([Android Developers, "Request runtime permissions"](https://developer.android.com/training/permissions/requesting)):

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

Declaring both location permissions lets the driver choose approximate (about 3 square kilometres) or precise (usually within about 50 m); apps should keep working with approximate only ([Android Developers, "Request location permissions"](https://developer.android.com/develop/sensors-and-location/location/permissions#accuracy)).

### Asking in context

Ask when the user starts the feature that needs it, and only after the first page has appeared; after a second *Deny*, Android stops asking. `CheckStatusAsync<T>` never prompts, and on Android returns `Denied` until the user has been asked. `RequestAsync<T>` prompts if still allowed ([Microsoft Learn, "Permissions"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/appmodel/permissions#requesting-permissions)).

MAUI's geolocation calls prompt on their own, before the driver has asked for anything, so `MauiLocationSource` checks first and returns `NoPermission`; the screen then shows the saved list and a *Use my location* button, the only path to the dialog:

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

### One sensor that fits: the compass

In a car park full of bays, "111 m north-east" does not help someone who cannot see north; the compass turns it into "to your right". It needs no permission. On Android, MAUI computes the heading from accelerometer and magnetometer ([Microsoft Learn, "Accessing device sensors"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/device/sensors#compass)):

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiCompass.cs @ int-e
            // UI speed is plenty for an arrow; Fastest would cost battery for nothing.
            _compass.Start(MauiSensors.SensorSpeed.UI, applyLowPassFilter: true);
```

On Android 12 and later, `Fastest` also needs `HIGH_SAMPLING_RATE_SENSORS`. `Direction.Relative` picks one of four words; its 90-degree sectors absorb the gap between magnetic and true north, roughly 10 degrees near Salt Lake City. The compass runs only while the page is visible. None of this has run on a device, only against a fake.

## E.6 Location without draining the battery

### Last known before fresh

A fresh fix wakes radios and can take seconds, so `NearbyLocator` first tries `GetLastKnownLocationAsync`, which returns what the platform holds, or `null`: often faster, but possibly less accurate ([Microsoft Learn, "Geolocation"](https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/device/geolocation#get-the-last-known-location)):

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

Good enough is at most 2 minutes old and accurate to 250 m. A fresh request times out after 10 seconds and uses `Medium` accuracy (100 to 500 m on Android); sorting chargers does not need `High` or `Best` (0 to 100 m).

### One-shot or listening

A one-shot fix answers "where am I now". To follow a moving driver, `StartListeningForegroundAsync` raises `LocationChanged` in the foreground until `ListeningFailed` is raised or the app calls `StopListeningForeground`:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.App/Platform/MauiLocationSource.cs @ int-e
        var request = new GeolocationListeningRequest(GeolocationAccuracy.Medium, minimumTime)
        {
            MinimumDistance = minimumMetres, // New in .NET MAUI 11.
        };
        return await _geolocation.StartListeningForegroundAsync(request);
```

The view model asks for a fix at most every 30 s and only after 100 m.

### Throttling what reaches the server

Requests cost radio time and server work, so the list reloads only after 500 m or 5 minutes:

```csharp
// File: learn/IntE.DriverConnected/IntE.DriverConnected.Core/Location/ReloadThrottle.cs @ int-e
    public bool ShouldReload(GeoPoint here) =>
        _lastReload is not { } last
        || here.MetresTo(last.Where) >= MoveMetres
        || clock.GetUtcNow() - last.When >= MaxAge;
```

The platform filters fixes, the throttle filters requests, and both stop when the page is hidden:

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

### Testing with a location on the emulator

Set the emulator's location in its extended controls or with `geo fix`, **longitude first** ([Android Developers, "Send emulator console commands"](https://developer.android.com/studio/run/emulator-console#geo)):

```bash
adb emu geo fix -111.8910 40.7608
```

The command was checked against the documentation on 2026-12-04; no emulator run backs it or any claim here about Android runtime behaviour.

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
