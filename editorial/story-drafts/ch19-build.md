# Chapter 19. The Mobile Edge: An Offline-First .NET MAUI Driver App

> **In this chapter you will:**
>
> - place the driver app on Ohmline's context map as a downstream bounded context, and name five reasons why aggregates stay on the server;
> - extract a Published Language that the phone can reference, and test it with golden JSON;
> - make every app command safe to send twice, and write the server's side of that contract down;
> - build a plain `net11.0` core library with tests on any machine, and a thin .NET MAUI head for Android;
> - keep the driver's intent in a durable SQLite outbox, drained in order by a single-reader `Channel`;
> - show cached read models with a pending overlay that disappears only when the server's facts arrive, and follow one trace from the tap to the journal.

> **Starting point:** `ch18-s09`, the observed system with its SLO, from Chapter 18.
>
> ```bash
> git checkout ch18-s09
> ```

## 19.1 Where the domain lives: the driver app as its own bounded context

### The question behind the prototype

Could the `ChargePoint` aggregate decide offline on the phone? On the server, one `ChargePointActor` sees every command for its charge point (section 12.2), so it can hold a connector to one session. Two offline phones would both say yes.

### Five reasons the aggregates stay on the server

ADR 0014 (tag `ch19-s01`) keeps the aggregates on the server for five reasons:

1. **The client is untrusted.** The server must recheck every rule.
2. **Version skew.** Old builds live for months, so an aggregate there would tie the domain's releases to the slowest app store. A contract can grow additively; an aggregate's rules cannot.
3. **The phone sees projections, not event streams.** An aggregate there would be empty, or need other drivers' history.
4. **A different consistency model.** A server aggregate decides at once (ADR 0001); the phone's state is provisional until the server accepts.
5. **Trimming and packaging.** App code must survive trimming and ahead-of-time (AOT) compilation; Akka.NET 1.5 does not (section 19.10).

### The Driver App as a bounded context

A bounded context is the boundary inside which a model and its language apply ([Evans 2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 14 "Maintaining Model Integrity", section "Bounded Context"). On the phone, a command is **pending** until the server answers (an actor's persist cycle uses the word differently), and has **failed to sync** if it could not be sent within a day. The app is **syncing** while it sends or catches up, and **offline** when it believes the network unusable: a hint, never proof. `docs/context-map.md` gains:

```mermaid
flowchart LR
    DA["Driver Accounts"]
    TA["Tariffs"]
    CH["Charging"]
    BI["Billing"]
    APP["Driver App (phone)"]
    DA -->|"Customer/Supplier"| CH
    TA -->|"Customer/Supplier"| CH
    CH -->|"Customer/Supplier, OHS/PL"| BI
    CH -->|"Customer/Supplier, OHS/PL"| APP
```

Charging is upstream. Its `/app/v1` endpoints and `/hubs/charging` SignalR hub form an **Open Host Service** (OHS), one protocol for every client, in a **Published Language** (PL) that knows nothing of aggregates. The relationship is **Customer/Supplier**: the Mobile team's needs enter the Sessions team's backlog ([Evans 2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 14, sections "Open Host Service", "Published Language" and "Customer/Supplier Development Teams"; [Vernon 2013](https://www.informit.com/store/implementing-domain-driven-design-9780321834577), ch. 3 "Context Maps", p. 92). The app's **Anticorruption Layer** (ACL) turns DTOs into view state and rejection codes into sentences.

### What the device owns

The phone owns a durable outbox of the driver's **intent**, a disposable **read-model cache**, **input validation** for fast feedback, and its **language**. Its [Bounded Context Canvas](https://github.com/ddd-crew/bounded-context-canvas) (ddd-crew, V5) calls it "not an enforcer".

> **Try it**
>
> ```bash
> git checkout ch19-s01
> git diff ch18-s09 ch19-s01 --stat
> git show ch19-s01:docs/adr/0014-the-domain-stays-on-the-server.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 192 insertions(+)`, all under `docs/`. Nothing in the code changes, so the full run still reports 2,206 tests passing, as at `ch18-s09`.

## 19.2 A Published Language for client apps

### What the phone may reference

A phone cannot reference `Ohmline.Charging.Api`, which pulls in ASP.NET Core, Akka.NET and the domain. Nor should it reference `Ohmline.Charging.Contracts`, whose Shared Kernel types (section 5.5), such as `Money`, it has no say in: a changed type would break every installed app.

So `Ohmline.Charging.Client.Contracts` (tag `ch19-s02`) has no `ProjectReference` or `PackageReference`, and sets `IsAotCompatible` to `true`, which runs the trimming and AOT analyzers. Every field is a primitive:

```csharp
// File: src/Charging/Ohmline.Charging.Client.Contracts/Requests/StartChargingRequest.cs @ ch19-s02
public sealed record StartChargingRequest(
    Guid CommandId,
    Guid JourneyId,
    string ConnectorId,
    string TokenUid,
    decimal SpendCapAmount,
    string Currency);
```

The app makes both ids at the tap. The reply, `CommandAcceptedDto(Guid CommandId, long Version)`, carries the resulting aggregate version.

### Serialization without reflection

The trimmer cannot see what reflection reads, so a source generator writes the JSON code:

```csharp
// File: src/Charging/Ohmline.Charging.Client.Contracts/ChargingClientJsonContext.cs @ ch19-s02
[JsonSourceGenerationOptions(JsonSerializerDefaults.Web)]
[JsonSerializable(typeof(StartChargingRequest))]
[JsonSerializable(typeof(StopChargingRequest))]
[JsonSerializable(typeof(ReserveConnectorRequest))]
[JsonSerializable(typeof(CommandAcceptedDto))]
[JsonSerializable(typeof(ProblemDto))]
[JsonSerializable(typeof(DriverSessionCard))]
[JsonSerializable(typeof(DriverSessionCards))]
[JsonSerializable(typeof(DriverFeedEntry))]
[JsonSerializable(typeof(DriverFeedPage))]
[JsonSerializable(typeof(ChargePointListingDto))]
[JsonSerializable(typeof(SessionSummaryChanged))]
[JsonSerializable(typeof(DriverCardChanged))]
public sealed partial class ChargingClientJsonContext : JsonSerializerContext;
```

The server uses it too. `tests/Ohmline.ContractTests` pins each DTO with a golden file (section 16.10):

*File: tests/golden/client/start-charging-request.json @ ch19-s02*

```json
{
  "commandId": "019a4f6e-1c40-7c11-9a2b-3c4d00000c01",
  "journeyId": "019a4f6e-1c40-7d22-8b3c-4d5e00000d01",
  "connectorId": "OHM-SLC-0042/1",
  "tokenUid": "04A2B3C4D5E6F7",
  "spendCapAmount": 40,
  "currency": "USD"
}
```

### The edge translates

The `/app/v1` endpoints in `DriverAppCommands` check fields through the server's value objects and report all invalid ones at once. The spend cap becomes the journey's hold. `Edge.SendForAppAsync` maps the reply:

| Answer | Status | What the app does |
|---|---|---|
| Accepted | 202 with `CommandAcceptedDto` | Done; wait for a read at that version |
| Refused by the aggregate | 409, problem with `code` | Final; show the code's sentence |
| Invalid or unknown | 422, problem with `code` | Final |
| No answer in time | 504 | Transient; send again, same id |
| Unavailable | 503 | Transient |

An unknown connector is 422, not 404, so every refusal carries a code.

To version the contract, add fields, never rename or remove one. The server tolerates missing fields, the app unknown fields and codes. `RejectionCodes`, the stable code strings, is append-only. A breaking change is `/app/v2` beside `/app/v1`.

> **Try it**
>
> ```bash
> git checkout ch19-s02
> git diff ch19-s01 ch19-s02 --stat
> git diff ch19-s01 ch19-s02 -- src/Charging/Ohmline.Charging.Api/Edge.cs
> dotnet test --project tests/Ohmline.ContractTests -- --filter-class "*ClientContractsTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `60 files changed, 1357 insertions(+), 166 deletions(-)`. The filtered run reports `total: 39, failed: 0`, and the full run 2,264 tests passing.

## 19.3 Commands you can send twice

### Not done, or done and unheard

A phone cannot tell a lost 202 from a request that never arrived, and after a 504 the journey may still act. The one safe move is to resend **the same command**, and the receiver must make a repeat harmless (Helland, ["Idempotence Is Not a Medical Condition"](https://queue.acm.org/detail.cfm?id=2187821), *ACM Queue* 10(4), 2012).

```mermaid
sequenceDiagram
    participant App as Driver app
    participant Edge as DriverAppCommands
    participant Journey as ChargingJourneyActor
    App->>Edge: POST /app/v1/journeys (commandId c, journeyId j)
    Edge->>Journey: StartCharging(c, j), via the region
    Journey->>Journey: persist JourneyStarted (command c), version 1
    Journey-->>Edge: CommandAccepted(1)
    Edge--xApp: 202, lost in the car park
    App->>Edge: POST /app/v1/journeys (commandId c, journeyId j)
    Edge->>Journey: StartCharging(c, j)
    Journey-->>Edge: CommandAccepted(1), nothing persisted
    Edge-->>App: 202 {commandId c, version 1}
```

### The aggregates already remember

Every `DeciderActor` keeps the last 256 command ids (section 12.6), rebuilt from its events on recovery. A retry during the first persist waits in the mailbox, then finds its id. This is the Idempotent Receiver pattern ([Vernon 2015](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836), ch. 9 "Message Endpoints", section "Idempotent Receiver", p. 382).

The journey, a process manager (Chapter 15), had no window, so tag `ch19-s03` uses the app's journey id:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/ChargingJourney.cs @ ch19-s03
public static JourneyStep Next(
    JourneyState state, JourneyInput input, DecisionContext context)
{
    if (input.Value is StartCharging start && state.Terms is { } terms)
    {
        return StartedAlready(state, start, terms);
    }
// ...
private static JourneyStep StartedAlready(
    JourneyState state, StartCharging start, JourneyTerms terms) =>
    new(state, [], [])
    {
        Answer = start.CommandId == terms.StartedBy
            ? new AcceptedAsBefore()
            : new Refused(
                JourneyRefusals.JourneyExists,
                $"Journey {terms.JourneyId} was started by another command."),
    };
```

`StartedBy` is stored in `JourneyStarted`, so the journey recognizes repeats all its life. Another command with the same journey id is an app bug, refused with `journey-exists`. The shell replies:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/ChargingJourneyActor.cs @ ch19-s03
private CommandReply AnswerTo(JourneyStep step) => step.Answer switch
{
    AcceptedNow => new CommandAccepted(LastSequenceNr),
    AcceptedAsBefore => new CommandAccepted(_startedVersion),
    Refused refused => new CommandRejected(refused.Code, refused.Message),
    null => throw new InvalidOperationException("The answer is default: it holds no case."),
};
```

`_startedVersion` is the version at `JourneyStarted`; the *current* one would mislead a phone waiting for a read model.

### One id, in the body

The command id is in the body, not section 12.6's `Idempotency-Key` header, so it is part of the Published Language and is stored with the request. A header naming another command is refused with 400 `idempotency-key-mismatch`: two ids would become two commands on a resend. The server does not compare bodies; the app must resend the stored bytes.

### The contract, written down

By `docs/idempotency-contract.md`, the app stores the command before the first send, resends it after a network error, 503 or 504, never after 202, 409 or 422, and gives up after 24 hours. The server repeats its first answer, and remembers ids **for longer than the app sends them**.

A busy two-connector charge point accepts about a hundred commands a day; an aggregate that accepted 256 within a day would decide a late duplicate again. A session accepts nothing after its stop, so the stop's id is never pushed out.

Deduplication is enough when a command means the same whatever the phone showed, as Ohmline's three commands do. One that depends on what the driver *saw*, such as changing a running session's spend cap, also needs an `expectedVersion` and may be refused as `stale` (section 10.9).

`JourneySentTwiceTests` sends a start three times, once after recovery, and finds one event and three equal replies.

> **Try it**
>
> ```bash
> git checkout ch19-s03
> git diff ch19-s02 ch19-s03 -- src/Charging/Ohmline.Charging.Domain/Journeys
> dotnet test --project tests/Ohmline.Charging.Domain.Tests -- --filter-class "*SendTwiceTests"
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*JourneySentTwiceTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The two filtered runs report `total: 12` and `total: 2`, all passing. The full run reports 2,283 tests passing.

## 19.4 A plain core library and a thin MAUI head

### Most of an app is not its pages

MAUI needs its workload, an Android SDK and a JDK, and emulator tests are slow and fragile. So, in section 5.2's hexagonal shape, a plain library holds the logic and declares ports; a thin **head**, the platform project, holds pages, dependency injection and adapters.

Tag `ch19-s04` adds the library, `src/Mobile/Ohmline.Mobile.Core`, which references only the client contracts and CommunityToolkit.Mvvm 8.4.2:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Listings/ChargePointListingViewModel.cs @ ch19-s04
public sealed partial class ChargePointListingViewModel(ChargingApiClient api) : ObservableObject
{
    /// <summary>The charge point to show, as printed on it: <c>OHM-SLC-0042</c>.</summary>
    [ObservableProperty]
    public partial string ChargePointId { get; set; } = "";
    // ...
    [RelayCommand]
    private async Task LoadAsync(CancellationToken cancellationToken)
    {
        IsLoading = true;
        Message = null;
        try
        {
            Listing = await api.GetListingAsync(ChargePointId.Trim(), cancellationToken);
            Message = Listing is null ? $"{ChargePointId} is not listed yet." : null;
        }
        catch (HttpRequestException)
        {
            Message = "Ohmline cannot be reached. Check your connection and try again.";
        }
        finally
        {
            IsLoading = false;
        }
    }
}
```

`[ObservableProperty]` generates the property's body and change notification; `[RelayCommand]` turns `LoadAsync` into a bindable `LoadCommand`. The ports are `IConnectivity`, only a hint because captive Wi-Fi reports internet it does not have, and `IAppDispatcher`, which posts to the UI thread.

### The head, in a solution of its own

The head has its own `mobile/Ohmline.Mobile.slnx`. In `Ohmline.slnx` it would make every root build need the MAUI workload, and a second root solution fails a bare `dotnet build` with MSB1011. `mobile/Directory.Build.props` imports the root's settings but clears `TargetFramework`, so the head lists its own:

```xml
<!-- File: mobile/Ohmline.Mobile/Ohmline.Mobile.csproj @ ch19-s04 -->
<PropertyGroup>
  <TargetFrameworks>net11.0-android</TargetFrameworks>
  <!-- ... -->
  <UseMaui>true</UseMaui>
  <SingleProject>true</SingleProject>
  <ApplicationTitle>Ohmline</ApplicationTitle>
  <ApplicationId>example.ohmline.driver</ApplicationId>
<!-- ... -->
</PropertyGroup>

<PropertyGroup Condition="$([MSBuild]::IsOSPlatform('osx'))">
  <TargetFrameworks>$(TargetFrameworks);net11.0-ios;net11.0-maccatalyst</TargetFrameworks>
</PropertyGroup>

<PropertyGroup Condition="$([MSBuild]::IsOSPlatform('windows'))">
  <TargetFrameworks>$(TargetFrameworks);net11.0-windows10.0.19041.0</TargetFrameworks>
</PropertyGroup>
<!-- ... -->
<PropertyGroup Condition="'$(TfmPlatform)' == 'android'">
  <SupportedOSPlatformVersion>24.0</SupportedOSPlatformVersion>
</PropertyGroup>
```

API 24 is the oldest Android that .NET 11 supports. The emulator reaches the development machine at `10.0.2.2`; only Debug builds may use plain HTTP to it. Pages declare `x:DataType`, so the build checks bindings.

### Building on Linux, and without MAUI

On Linux, run `dotnet workload install maui-android`; `mobile/README.md` covers the SDK and JDK. Without them, only the mobile solution fails:

```text
$ MSBuildEnableWorkloadResolver=false dotnet build mobile/Ohmline.Mobile.slnx
...
error NETSDK1208: The target platform identifier android was not recognized. ...
```

`MobileTests` enforce ADR 0014: the core references no Ohmline assembly but the client contracts, nor MAUI or ASP.NET Core's server, and no mobile project references Akka.NET.

> **Version note:** the head builds with MAUI 11.0.0, the `$(MauiVersion)` of the .NET 11 SDK's workload set 11.0.100.1 (.NET for Android 37.2.31). MAUI 11.0.10 has since shipped as a NuGet-only update; the sample follows the workload. The build proves only that the head compiles and packages an APK. The sample has not been run on an emulator or a device, and iOS and Mac Catalyst were not built.

> **Try it**
>
> ```bash
> git checkout ch19-s04
> git diff ch19-s03 ch19-s04 --stat -- . ':!mobile/Ohmline.Mobile/Resources' ':!mobile/Ohmline.Mobile/Platforms'
> dotnet test --project tests/Ohmline.Mobile.Core.Tests
> dotnet build mobile/Ohmline.Mobile.slnx -warnaserror
> ```
>
> Without the template's resources and platform files the diff is `30 files changed, 768 insertions(+)`. The core's tests report `total: 6, failed: 0`, and a full solution run reports 2,294. With the Android toolchain, the mobile build ends with `0 Warning(s)` and `0 Error(s)` and writes `example.ohmline.driver-Signed.apk`.

## 19.5 The ubiquitous language on the phone: value objects and unions

### Value objects that run before a command exists

Evans asks for the ubiquitous language "relentlessly in all communication within the team and in the code" ([Evans 2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 2 "Communication and the Use of Language"; [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=11), "Ubiquitous Language", p. 4). That includes screens: "This connector is reserved for another driver.", never "409".

A mistyped code never becomes a command, even offline: the app's value objects have smart constructors (section 6.2) that return `union ParseResult<T>(Parsed<T>, Invalid)`, where `Invalid` carries a sentence:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Charging/ConnectorCode.cs @ ch19-s05
public static ParseResult<ConnectorCode> TryParse(string? text)
{
    if (string.IsNullOrWhiteSpace(text))
    {
        return new Invalid("Scan or type the code on the connector's label.");
    }

    var match = Printed().Match(text.Trim().ToUpperInvariant());
    return match.Success
        ? new Parsed<ConnectorCode>(
            new ConnectorCode(match.Groups[1].Value, int.Parse(match.Groups[2].Value)))
        : new Invalid(
            $"'{text.Trim()}' is not a connector code. It looks like OHM-SLC-0042/1.");
}
```

The rules duplicate the server's `ConnectorId` on purpose. That is not a Shared Kernel: the phone's copy is for feedback, the server's is authoritative and settles any disagreement. `SpendCap` accepts 1 to 500 USD in whole cents, parsed in the phone's culture (`40,50` on a German phone).

`StartChargingViewModel` shows each field's own error and builds a request only when both parse:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Charging/StartChargingViewModel.cs @ ch19-s05
if ((connector.Value, spendCap.Value) is not
    (Parsed<ConnectorCode> code, Parsed<SpendCap> cap))
{
    return null;
}

var now = clock.GetUtcNow();
return new StartChargingRequest(
    CommandId: Guid.CreateVersion7(now),
    JourneyId: Guid.CreateVersion7(now),
    ConnectorId: code.Value.ToString(),
    TokenUid: token.Uid,
    SpendCapAmount: cap.Value.Amount,
    Currency: SpendCap.Currency);
```

Version 7 Guids sort by time.

### Unions for what a screen can be

Booleans such as `IsLoading` and `HasError` allow meaningless combinations; C# 15 unions make them unrepresentable ([Wlaschin 2018](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/), ch. 6 "Integrity and Consistency in the Domain", and ch. 7 "Modeling Workflows as Pipelines", section "Modeling an Order as a Set of States"):

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Charging/CommandStatus.cs @ ch19-s05
public union CommandStatus(Queued, Sending, Accepted, Rejected, FailedToSync);

/// <summary>Kept on the phone, waiting to be sent; tried this many times so far.</summary>
public sealed record Queued(int Attempts);

/// <summary>Being sent now: this attempt.</summary>
public sealed record Sending(int Attempt);

/// <summary>The server accepted it; the aggregate is at this version.</summary>
public sealed record Accepted(long Version);
// ...
public sealed record Rejected(string Code, string Text);

/// <summary>Not sent within its maximum age; never sent again.</summary>
public sealed record FailedToSync;
```

`ScreenState` is `union ScreenState(Loading, Ready, Offline, Failed)`. Neither union crosses the wire (ADR 0003). The head's `StateView` calls this method to find the current case's template:

```csharp
// File: mobile/Ohmline.Mobile/Views/ScreenStateTemplates.cs @ ch19-s05
public (DataTemplate Template, object Case) Select(object state) => (ScreenState)state switch
{
    Loading loading => (Loading, loading),
    Ready ready => (Ready, ready),
    Offline offline => (Offline, offline),
    Failed failed => (Failed, failed),
    null => throw new InvalidOperationException("The screen state is default."),
};
```

CS8509 is an error here too, so a new case stops the build; the `null` arm covers `default(ScreenState)` (section 3.3). The page gives one template per case:

```xaml
<!-- File: mobile/Ohmline.Mobile/Pages/StartChargingPage.xaml @ ch19-s05 -->
  <views:ScreenStateTemplates.Offline>
    <DataTemplate x:DataType="charging:Offline">
      <Label Text="You are offline. Charging can start once the phone has a signal." />
    </DataTemplate>
  </views:ScreenStateTemplates.Offline>
<!-- ... -->
<views:StateView State="{Binding Screen}" Templates="{StaticResource ScreenTemplates}" />
<views:StateView State="{Binding Status}" Templates="{StaticResource StatusTemplates}" />
```

MAUI 11's XAML source generator rejects `required` and `init` properties (MAUIX2005), so the template properties are plain settable ones.

`ExhaustivenessDemo.cs` leaves out the `Offline` arm:

```text
$ dotnet build tests/Ohmline.Mobile.Core.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
...
.../ExhaustivenessDemo.cs(13,63): error CS8509: The switch expression does not handle all ...
... For example, the pattern 'Ohmline.Mobile.Core.Charging.Offline' is not covered.
```

### Codes become sentences

In the ACL, `RejectionText.For` maps each code to a sentence, such as `already-ended` to "This charge has already ended.", with a discard arm for codes a newer server may send.

> **Version note:** `mobile/Directory.Build.props` sets `EnableMauiIncrementalHotReload` to `false`. Before the release, MAUI 11's XAML incremental hot reload generator failed with `error CS0200: Property or indexer 'ShellItem.Items' cannot be assigned to` in `AppShell.xaml.uc.xsg.cs` when the compiler server had already built a different `AppShell.xaml` at the same path, which is what checking out another tag does. On the released MAUI 11.0.0 the head built with the setting turned on across six tag checkouts and the error did not return, but no release note says it is fixed, so the setting stays as a precaution. Classic XAML hot reload still works.

> **Try it**
>
> ```bash
> git checkout ch19-s05
> git diff ch19-s04 ch19-s05 -- src/Mobile/Ohmline.Mobile.Core/Charging
> dotnet test --project tests/Ohmline.Mobile.Core.Tests
> dotnet build tests/Ohmline.Mobile.Core.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
> ```
>
> The core's tests report `total: 47, failed: 0`, and a full solution run reports 2,335. The build with the demo symbol fails with the CS8509 above.

## 19.6 Offline first: a durable outbox drained by a mailbox

### Intent that survives a dead network and a killed app

After `Window.Stopped` the operating system may terminate the app ([The MAUI documentation](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/app-lifecycle#cross-platform-lifecycle-events), "App lifecycle", section "Cross-platform lifecycle events"). So **the app's outbox** makes the driver's *intent* durable before any network call, as Billing's outbox (section 16.3) does for facts. `SqliteOutbox` (tag `ch19-s06`, `Microsoft.Data.Sqlite` 11.0.0) has one table, keyed by command id, in WAL mode so screens can read while the sending loop writes:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Outbox/SqliteOutbox.cs @ ch19-s06
public async Task<bool> EnqueueAsync(
    OutboxCommand command, DateTimeOffset now, CancellationToken cancellationToken)
{
    await using var connection = await OpenAsync(cancellationToken);
    await using var insert = connection.CreateCommand();
    insert.CommandText = """
        INSERT OR IGNORE INTO outbox
            (command_id, kind, aggregate_key, payload, created_utc, attempts, status)
        VALUES ($id, $kind, $key, $payload, $created, 0, 'queued')
        """;
    insert.Parameters.AddWithValue("$id", command.CommandId.ToString());
    insert.Parameters.AddWithValue("$kind", command.Kind);
    insert.Parameters.AddWithValue("$key", command.AggregateKey);
    insert.Parameters.AddWithValue("$payload", command.Payload);
    insert.Parameters.AddWithValue("$created", Stamp(now));
    return await insert.ExecuteNonQueryAsync(cancellationToken) == 1;
}
```

The payload is the serialized request, the bytes every retry sends; `INSERT OR IGNORE` makes a second enqueue a no-op. `StartChargingViewModel` now enqueues instead of sending, and keeps the first tap's request until the driver edits a field or the server refuses it, so a double tap is one row. "Sending" is never stored: a command in flight when the app dies is still queued. Only a transient failure loops back:

```mermaid
stateDiagram-v2
    [*] --> Queued: tap, written before any send
    Queued --> Sending: dispatcher picks it up
    Sending --> Accepted: 202, version kept
    Sending --> Rejected: 400, 409 or 422
    Sending --> Queued: network error, 503, 504
    Queued --> FailedToSync: older than 24 hours
    Accepted --> [*]
    Rejected --> [*]
    FailedToSync --> [*]
```

### One reader, the actor's shape

Taps, connectivity changes, returns to the foreground and a retry timer all trigger sends; handled independently, they could send rows twice or out of order. So `OutboxDispatcher` has section 2.2's shape, a single-reader `Channel` whose one loop alone acts. Triggers only leave a message; `FlushRequested` lets its sender wait for the drain:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Outbox/OutboxDispatcher.cs @ ch19-s06
private readonly Channel<Signal> _mailbox =
    Channel.CreateUnbounded<Signal>(new UnboundedChannelOptions { SingleReader = true });
// ...
public void Nudge() => _mailbox.Writer.TryWrite(new Nudged());
// ...
private async Task ReceiveAsync(CancellationToken stopping)
{
    await foreach (var signal in _mailbox.Reader.ReadAllAsync(stopping))
    {
        await DrainAsync(stopping);
        if (signal.Value is FlushRequested flush)
        {
            flush.Done.TrySetResult();
        }
    }
}
```

### Draining in order

The drain expires old commands, then sends oldest first:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Outbox/OutboxDispatcher.cs @ ch19-s06
private async Task DrainAsync(CancellationToken stopping)
{
    foreach (var expired in await outbox.ExpireAsync(clock.GetUtcNow() - MaxAge, stopping))
    {
        Publish(expired, new FailedToSync());
    }

    if (!connectivity.IsOnline)
    {
        return;
    }

    foreach (var row in await outbox.ReadQueuedAsync(stopping))
    {
        var attempt = row.Attempts + 1;
        await outbox.MarkAttemptAsync(row.CommandId, stopping);
        Publish(row.CommandId, new Sending(attempt));
```

An attempt is counted before it is made, so one the app dies in still counts. The answer is a union, `SendOutcome`:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Outbox/OutboxDispatcher.cs @ ch19-s06
        switch (await sender.SendAsync(row, stopping))
        {
            case SendAccepted accepted:
                await outbox.MarkAcceptedAsync(row.CommandId, accepted.Version, stopping);
                Publish(row.CommandId, new Accepted(accepted.Version));
                break;
            case SendRejected rejected:
                await outbox.MarkRejectedAsync(
                    row.CommandId, rejected.Code, rejected.Reason, stopping);
                Publish(
                    row.CommandId,
                    new Rejected(rejected.Code, RejectionText.For(rejected.Code)));
                break;
            case SendTransientFailure:
                Publish(row.CommandId, new Queued(attempt));
                _timer!.Period = Backoff(++_failures, Random.Shared.NextDouble());
                return; // Keep the order: nothing after it goes first.
            case null:
                throw new InvalidOperationException("The outcome is default.");
        }
    }

    _failures = 0;
    _timer!.Period = Idle;
}
```

A rejected row does not hold up the next. A transient failure **stops the drain**: that command's fate is unknown, so the next could overtake it. The timer retries after 2 s, doubling to at most 5 minutes, with ±20% jitter so phones do not return together.

`HttpCommandSender` treats 202 as accepted, 400, 409 and 422 as rejected, and all else (408, 429, every 5xx, a timeout, no network) as transient, because the command may have been carried out.

### The window drives the dispatcher

The window's lifecycle events drive the dispatcher, which also nudges itself on `IConnectivity.ConnectivityChanged`:

```csharp
// File: mobile/Ohmline.Mobile/App.xaml.cs @ ch19-s06
protected override Window CreateWindow(IActivationState? activationState)
{
    var window = new Window(new AppShell());
    window.Created += (_, _) => Resume();
    window.Resumed += (_, _) => Resume();
    window.Stopped += async (_, _) => await _dispatcher.StopAsync();
    return window;
}

private void Resume()
{
    _dispatcher.Start();
    _dispatcher.Nudge();
}
```

> **Warning:** The outbox is the phone's only durable record of the driver's intent. An app update that drops or recreates the file loses commands the driver believes were given. Treat its file and tables as durable names, as ADR 0009 does from tag `ch19-s08`: drain or migrate them across app versions, never delete them.

> **Try it**
>
> ```bash
> git checkout ch19-s06
> git diff ch19-s05 ch19-s06 --stat
> dotnet test --project tests/Ohmline.Mobile.Core.Tests -- --filter-class "*OutboxDispatcherTests"
> dotnet test --project tests/Ohmline.Mobile.Core.Tests
> ```
>
> The diff ends `22 files changed, 1163 insertions(+), 139 deletions(-)`. The dispatcher's tests report `total: 11, failed: 0`, among them `Given_a_transient_failure_then_the_commands_after_it_wait_their_turn` and `Given_a_command_older_than_24_hours_then_it_fails_to_sync_unsent`. The core reports `total: 73`, and a full solution run reports 2,361.

## 19.7 Read models on the device: a cache, live updates and optimistic UI

### A card that shows at once, and is never ahead of the facts

Tag `ch19-s07` caches section 14.6's read model in the outbox's file, so the session card shows offline. The upsert is version-guarded (section 13.5):

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/ReadModels/SqliteReadModelCache.cs @ ch19-s07
upsert.CommandText = """
    INSERT INTO session_card (token_uid, session_id, version, json)
    VALUES ($token, $session, $version, $json)
    ON CONFLICT (token_uid, session_id) DO UPDATE
        SET version = excluded.version, json = excluded.json
        WHERE session_card.version < excluded.version
    """;
```

A push that arrives twice, late or out of order changes nothing. In the same transaction a `feed_position` row per token, the last feed entry read, moves only forward. The server's feed can refill both tables.

### Pushes, and the pull that covers their gaps

`LiveUpdatesClient` applies pushes from section 14.5's hub to the cache. SignalR keeps nothing for an absent client, and a reconnect is a new connection in no group (["Manage users and groups in SignalR"](https://learn.microsoft.com/en-us/aspnet/core/signalr/groups#add-or-remove-connections-from-a-group)). `WithAutomaticReconnect` tries four times, after 0, 2, 10 and 30 s, then closes, and never retries the first start (["ASP.NET Core SignalR .NET client"](https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client#automatically-reconnect), section "Automatically reconnect"). So the client has its own loop, and after every connect it rejoins the token's group and pulls what it missed from `GET /app/v1/tokens/{uid}/feed?after=`:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/ReadModels/LiveUpdatesClient.cs @ ch19-s07
private async Task ConnectAsync(CancellationToken stopping)
{
    while (_hub.State == HubConnectionState.Disconnected)
    {
        try
        {
            await _hub.StartAsync(stopping);
        }
        catch (Exception failed) when (failed is not OperationCanceledException)
        {
            await Task.Delay(RetryEvery, _clock, stopping);
            continue;
        }

        await JoinAndCatchUpAsync(stopping);
    }
}

private async Task JoinAndCatchUpAsync(CancellationToken stopping)
{
    await _hub.InvokeAsync("JoinToken", _token.Uid, stopping);
    try
    {
        if (await _catchUp.CatchUpAsync(_token.Uid, stopping) > 0)
        {
            _ui.Post(() => CardsChanged?.Invoke());
        }
    }
    catch (HttpRequestException)
    {
        // The pushes still come; the next reconnect or resume catches up again.
    }
}
```

`Reconnected` calls `JoinAndCatchUpAsync`, and `Closed` returns to `ConnectAsync`. The client stops on `Stopped`: phones keep no socket open in the background, and reaching a closed app needs the platforms' push services.

```mermaid
sequenceDiagram
    participant Hub as ChargingHub
    participant Live as LiveUpdatesClient
    participant Feed as FeedCatchUp
    participant Cache as SqliteReadModelCache
    Hub-xLive: driverCardChanged v2, missed in a tunnel
    Live->>Hub: reconnect, then JoinToken
    Live->>Feed: CatchUpAsync
    Feed->>Cache: ApplyAsync(card v2, position 5)
    Hub->>Live: driverCardChanged v2 (late duplicate)
    Live->>Cache: ApplyAsync: not newer, ignored
```

### Optimistic, without lying

An optimistic value is a guess, and must look like one until the facts arrive (Helland, ["Memories, Guesses, and Apologies"](https://web.archive.org/web/20090331110649/http://blogs.msdn.com/pathelland/archive/2007/05/15/memories-guesses-and-apologies.aspx), blog post, 15 May 2007): it needs a visible pending mark, removed by the read model, not by the 202 (section 14.2). `SessionCardView.Merge` folds the last 24 hours' outbox rows, oldest first, over the cached cards as pending overlays:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/ReadModels/SessionCardView.cs @ ch19-s07
bySession.TryGetValue(Guid.Parse(command.AggregateKey), out var card);
(pending, problem) = command.ToStatus() switch
{
    Queued or Sending => (overlay, null),
    Accepted accepted when !Shows(card, command.Kind, accepted.Version) =>
        (overlay, null),
    Accepted => (pending, null),
    Rejected rejected => (pending, rejected.Text),
    FailedToSync => (pending, NotSent),
    null => throw new InvalidOperationException("The status is default."),
};
```

A stop accepted at version 3 keeps its "Stopping..." overlay until the cached card has version 3: a 202 means the aggregate decided, not that the read model shows it. A start's overlay goes when its session, found by journey id, has a card.

`SessionCardViewModel` runs one refresh at a time, or a slow one could restore a stale overlay.

> **Try it**
>
> ```bash
> git checkout ch19-s07
> git diff ch19-s06 ch19-s07 -- src/Mobile/Ohmline.Mobile.Core/ReadModels
> dotnet test --project tests/Ohmline.Mobile.Core.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The core reports `total: 88, failed: 0`, including `Given_a_stop_when_the_pushed_card_catches_up_then_the_overlay_goes` and `Given_a_rejected_stop_then_the_card_says_why_in_the_drivers_words`. The full run, with `DriverAppLiveTests` against PostgreSQL, reports 2,377.

## 19.8 One trace from tap to journal

### A trace that starts in the driver's hand

Tag `ch19-s08` gives the core one `ActivitySource`, `Ohmline.Mobile`, using BCL types only (section 17.1). The outbox stores the tap span's `traceparent`, and each send attempt starts its own span:

```csharp
// File: src/Mobile/Ohmline.Mobile.Core/Diagnostics/MobileDiagnostics.cs @ ch19-s08
public static Activity? StartSend(
    string kind, Guid commandId, int attempt, string? tap, bool sameProcess)
{
    var tapped = ActivityContext.TryParse(tap, null, out var context) ? context : default;
    var span = sameProcess || tapped == default
        ? ActivitySource.StartActivity($"send {kind}", ActivityKind.Internal, tapped)
        : ActivitySource.StartActivity(
            $"send {kind}",
            ActivityKind.Internal,
            parentContext: default,
            links: [new ActivityLink(tapped)]);
    return span?.SetTag(CommandIdTag, commandId.ToString())
        .SetTag(CommandKindTag, kind)
        .SetTag(AttemptTag, attempt);
}
```

In the same process the attempt is the tap's child. After a restart the tap's span has died with its process, so the attempt starts its own trace with a **link**, which marks work caused by, but not part of, the tap (section 17.7).

`HttpClient` injects `traceparent` (not yet observed on a device), ASP.NET Core extracts it, and section 17.4's trace envelope carries it into the journey. One run of `TapToJournalTraceTests` against an in-memory node, ids shortened:

| Source | Span | Id | Parent |
|---|---|---|---|
| `Ohmline.Mobile` | `tap start-charging` | `1ccd` | none |
| `Ohmline.Mobile` | `send start-charging` | `5186` | `1ccd` |
| `Microsoft.AspNetCore` | `POST /app/v1/journeys` (server) | `e940` | `5186` |
| `Ohmline.ActorShell` | `stash ChargingJourneyActor` | `ad71` | `e940` |
| `Ohmline.ActorShell` | `process ChargingJourneyActor` | `d741` | `e940` |
| `Ohmline.ActorShell` | `persist JourneyStarted` | `14e3` | `d741` |

All thirteen spans (six shown) share one trace id; `stash` marks a start that arrived during recovery (section 17.6). The in-memory server injects no `traceparent`, so the test adds a handler that does.

Pushes do not parent client work; the app links its `apply driverCardChanged` span to the push's optional `TraceParent`.

### The SDK lives in the head, and must be started by hand

The OpenTelemetry SDK is a host concern, so `MobileTests` forbid it in the core. MAUI never starts hosted services, so the head must build the tracer provider itself:

```csharp
// File: mobile/Ohmline.Mobile/MauiProgram.cs @ ch19-s08
        var app = builder.Build();
        // MAUI never starts hosted services, so the SDK's own hosted service never builds the
        // tracer provider. Resolving it does, and from then on it listens (MauiTracingTests).
        _ = app.Services.GetRequiredService<TracerProvider>();
        return app;
    // ...
    private static void AddTracing(MauiAppBuilder builder, AppSettings settings) =>
        builder.Services.AddOpenTelemetry()
            .ConfigureResource(resource => resource.AddService("mobile"))
            .WithTracing(tracing =>
            {
                tracing
                    .AddSource(MobileDiagnostics.Name, "Microsoft.AspNetCore.SignalR.Client")
                    .AddHttpClientInstrumentation();
#if !DEBUG
                tracing.SetSampler(new ParentBasedSampler(new TraceIdRatioBasedSampler(0.1)));
#endif
                if (settings.OtlpEndpoint is { } endpoint)
                {
                    tracing.AddOtlpExporter(otlp =>
                    {
                        otlp.Endpoint = endpoint;
                        otlp.Protocol = OtlpExportProtocol.HttpProtobuf;
                    });
                }
            });
```

Until the provider is resolved, a started span is `null` (`MauiTracingTests`). Release builds keep one trace in ten, and no span carries what the driver typed. Production phones export to a public, authenticated Collector, never to a dashboard. `Aspire.Hosting.Maui` is a preview and was not verified, so the AppHost is unchanged.

> **Try it**
>
> ```bash
> git checkout ch19-s08
> git diff ch19-s07 ch19-s08 --stat
> dotnet test --project tests/Ohmline.Telemetry.Tests -- --filter-class "*MauiTracingTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `29 files changed, 576 insertions(+), 32 deletions(-)`. The filtered run reports `total: 1, failed: 0`. The full run reports 2,384 tests passing; among them, `TapToJournalTraceTests` asserts the chain from the tap to `persist JourneyStarted`, and the link after a simulated restart.

## 19.9 Persistence and CQRS: the server versus the phone

Both sides store data and separate writing from reading:

| Concern | Server (Charging) | Phone (Driver App) |
|---|---|---|
| Source of truth | The journal | Nothing on the phone |
| What is stored | Events and snapshots | Commands (`outbox`); cached cards |
| Who decides | Aggregates, in `Decide` | Nobody; the app validates input |
| Read models | Projections from the journal | A disposable cache fed by the feed and pushes |
| Single writer | A sharded persistent actor | `OutboxDispatcher`'s single-reader channel |
| Consistency | Authoritative, immediate | Provisional until accepted |
| Identity | Sequence numbers (`Version`) | Command ids from the tap; server versions |
| Schema evolution | Events are kept for ever (Chapter 20) | Drop the cache; drain or migrate the outbox |
| Failure | Supervision and recovery | Process death at the OS's whim |

The cached cards can be deleted and refilled from the feed; the outbox cannot, because until the server answers, its rows are the only record that the driver asked. They are commands, not events: `start-charging` may be refused. The phone learns versions only from the server; the overlay rule compares `outbox.version`, where a command was accepted, with `session_card.version`, which the card shows.

On both sides **commands are intent, events are fact, and only the server writes facts**, except in section 19.10's local-first case.

## 19.10 Should the phone run actors? Local-first as the exception

### The evidence

A minimal program that asks one `ReceiveActor` was published on linux-x64, standing in for a phone's toolchain:

| Akka.NET | Publish mode | Runs |
|---|---|---|
| 1.5.73 | Partial trimming (MAUI's default) | Yes |
| 1.5.73 | Full trimming | No: `ConfigurationErrorsException` |
| 1.5.73 | NativeAOT | No: the same exception |
| 1.6.0-beta5 | Full trimming | Yes |
| 1.6.0-beta5 | NativeAOT | Yes |

1.5.73 fails inside `ActorSystem.Create` when System.Configuration cannot initialize; issue [akkadotnet/akka.net#5153](https://github.com/akkadotnet/akka.net/issues/5153) has reported the same error under Xamarin since 2021. So apps that opt into full trimming or NativeAOT (an option on Apple platforms, experimental on Android in .NET 11) cannot use it. None of this was run on a device or on iOS's own runtime. The sample now pins 1.5.76, which was not measured; its [release notes](https://github.com/akkadotnet/akka.net/releases/tag/1.5.76) state that "AOT is not supported on Akka.NET 1.5".

MAUI never starts the hosted services Akka.Hosting relies on ([dotnet/maui#2244](https://github.com/dotnet/maui/issues/2244)), so `AddAkka` is unavailable; MAUI support for 1.6 is a draft pull request, [akkadotnet/akka.net#8790](https://github.com/akkadotnet/akka.net/pull/8790). Akka.NET 1.5.73 also adds about 2.4 MB of assemblies and a scheduler that ticks every 10 ms. A backgrounded process may be killed at any time, so actor state would be rebuilt on every resume.

> **Version note:** 1.6.0-beta5 trims a trivial actor with no warnings and runs it under NativeAOT with three warnings left (measured on linux-x64); the full AOT work is tracked in [akkadotnet/akka.net#7246](https://github.com/akkadotnet/akka.net/issues/7246). Re-test when 1.6 is stable and MAUI hosting support has shipped.

### The verdict

On phones, use the actor's shape without the framework: a single-reader `Channel`. A depot site controller, with mains power, a trusted LAN and a long-lived process, can reasonably host a local actor system, especially once 1.6 is stable.

### When the device must decide

Some devices' offline decisions must stand: a technician logging "connector 2 cable damaged" in a basement records a fact. This is **local-first software** ([Kleppmann et al. 2019](https://www.inkandswitch.com/essay/local-first/), Onward! 2019), whose authors propose conflict-free replicated data types (CRDTs) as its foundation. The device owns its aggregate and event log; changes merge later through CRDTs or a server-side reconciliation that can accept every device's facts.

Ohmline's driver commands are not that case: "one session per connector" and "the site stays within its power budget" are invariants over shared state that no single phone can see.

## Summary

- The domain stays on the server, where one writer sees every command. The phone is the Driver App, a downstream bounded context with its own words, reached through Charging's Open Host Service.
- A Published Language that references nothing, with a source-generated JSON context and golden files, is all the phone shares with the server. It only grows: fields are added, codes are appended, and a break is `/app/v2`.
- A phone cannot tell "not done" from "unheard", so every command carries an id made at the tap and is sent again unchanged; the aggregates answer a known id with their first answer, and they remember ids longer than the app retries.
- Value objects turn bad input into sentences before a command exists, and unions with CS8509 force every screen state to be rendered.
- Writing the command to SQLite before any network call makes intent survive a dead network and a killed process; one single-reader `Channel` drains it in order, stopping at the first transient failure.
- The phone's read models are a disposable cache kept newest by aggregate version; pushes are pulled again after every reconnect, and a pending overlay stays until the cached card reaches the accepted version.
- A trace can start at the tap: store its `traceparent` with the command, and parent or link every send to it.
- Akka.NET 1.5 does not survive full trimming or NativeAOT and cannot be hosted in MAUI; on phones, keep the actor's shape and leave the framework on the server, unless the device must make decisions of its own that stand.

## DDD canon covered

Bounded Context; Ubiquitous Language; Context Map; Customer/Supplier; ACL; OHS; Published Language; Shared Kernel; Bounded Context Canvas V5; Value Objects (smart constructors, unions); Invariants; Application Services; Layered / Hexagonal / Clean; CQRS; Outbox (journal-as-outbox, Akka.Delivery); Eventual consistency and UX; Idempotency and delivery semantics.

## Exercises

1. **Reflect.** A fleet manager wants drivers to change the spend cap of a running session. Decide between deduplication alone and an `expectedVersion` with a `stale` rejection, weighing what the driver saw, how long the command may wait in the outbox, and what the driver sees when it is refused.
2. **Reflect.** The outbox stops at the first transient failure to keep per-device order. Consider ordering per aggregate key instead, weighing how often commands for different aggregates depend on each other and how much harder the dispatcher becomes to test.
3. **Extend.** Starting from `ch19-s07`, delete accepted, rejected and failed-to-sync outbox rows older than seven days at the start of each drain. Write a test in `SqliteOutboxTests` that enqueues rows at different times on a `FakeTimeProvider` and checks that only old final rows go and that a queued row of any age stays.
4. **Extend.** Starting from `ch19-s06`, add a reserve-connector screen that goes through the outbox (`OutboxKinds.ReserveConnector` and `HttpCommandSender.RouteOf` already know the route). Prove it with a view-model test in the style of `StartChargingViewModelTests` that a double tap enqueues one row with the aggregate key `OHM-SLC-0042/1`.
5. **Break it.** At `ch19-s06`, change the `SendTransientFailure` case in `OutboxDispatcher.DrainAsync` from `return` to `break`, so the drain carries on after a failure. Expect `Given_a_transient_failure_then_the_commands_after_it_wait_their_turn` to fail: the second command is sent while the first is still unanswered.
6. **Break it.** At `ch19-s07`, replace `card.Version >= accepted` in `SessionCardView.Shows` with `true`. Expect `Given_a_stop_when_the_pushed_card_catches_up_then_the_overlay_goes` to fail, because "Stopping..." disappears at the 202 while the card still says charging.

## Further reading

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Chapter 14, "Maintaining Model Integrity", defines Bounded Context, Customer/Supplier, Open Host Service, Published Language and Anticorruption Layer.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 3, "Context Maps", and chapter 13, "Integrating Bounded Contexts", on integrating them through a Published Language.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015). The Idempotent Receiver (ch. 9 "Message Endpoints", p. 382) and Guaranteed Delivery (ch. 5 "Messaging Channels", p. 175) patterns behind the outbox and the command-id window.
- Pat Helland, ["Idempotence Is Not a Medical Condition"](https://queue.acm.org/detail.cfm?id=2187821), *ACM Queue* 10(4) (2012). Why retried messages force idempotent receivers.
- Pat Helland, ["Life Beyond Distributed Transactions: An Apostate's Opinion"](https://queue.acm.org/detail.cfm?id=3025012), *ACM Queue* 14(5) (2016), section "Remembering Messages as State". Entities that remember the messages they have seen, the server's half of this chapter.
- Martin Kleppmann, Adam Wiggins, Peter van Hardenberg and Mark McGranaghan, ["Local-first software: You own your data, in spite of the cloud"](https://www.inkandswitch.com/essay/local-first/) (Onward! 2019). The case where the device owns its data and merges with CRDTs.
- Microsoft, [*App lifecycle*](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/app-lifecycle#cross-platform-lifecycle-events) (.NET MAUI, 2026), section "Cross-platform lifecycle events". What `Stopped` and `Resumed` promise, and what they do not.
- Microsoft, [*ASP.NET Core SignalR .NET client*](https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client#automatically-reconnect) (2026), section "Automatically reconnect". Automatic reconnect, its delays, and why the first start needs its own retry loop.
