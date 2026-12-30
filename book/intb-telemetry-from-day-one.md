# Interlude B. Telemetry from Day One

> **In this interlude you will:**
>
> - say which of logs, metrics and traces answers a given operations question, and why each one exists;
> - write log messages as templates with named properties, declare them once with the `[LoggerMessage]` source generator, and prove one is written with `FakeLogger`;
> - wire OpenTelemetry into a ServiceDefaults project, start the service from an Aspire 17 AppHost, and find its logs, a request trace and a counter in the Aspire dashboard;
> - create a `Counter<long>` on a meter from `IMeterFactory`, keep its tag values to a list the code names, and prove it counts with `MetricCollector<T>`;
> - explain the difference between `/alive` and `/health`, and show with a test that a service can be alive and still not ready.

> **Starting point:** the interlude's code is standalone in `learn/IntB.Telemetry/` at tag `int-b`. It references no project in `src/` and does not depend on the chapter tags around it.
>
> ```bash
> git checkout int-b
> cd learn/IntB.Telemetry
> ```

::: story

## The story: Starting session

On the last Tuesday of September Kevin came back from Janet's office at lunchtime, unwrapped the sandwich he ate every day and got through it at his screen without a word. I gave it until he had finished. Then I went down the floor to the support desk, where a stack of tickets had come to rest on the left-hand side, and asked Sam.

I had been in neither room, Monday's or Tuesday's, so what follows is Sam's. Sam tells a story the way you would read out a meter. I had come to hear how Kevin took it, and I got the readings.

On Monday morning Sam had gone to Matt's desk by the server cupboard with a fan of printed tickets. The driver app was saying "Could not start" on some connectors at `slc-depot`. Not all of them, and not every time. The first ticket was stamped 07:40, which is when the depot's buses start plugging in.

"07:40," Matt said. "It would be."

"What do I tell them?"

"To try again."

"They did. That's what the tickets are."

Matt finished what was in his mug, Sam said, and then opened a remote session on the mini PC in the depot's electrical room. That was where the charger status service ran, which everyone called the prototype. It had one console window, and the window was full of the same two words, over and over, from one line of its source: `Console.WriteLine("starting session")`.

"Which connector?" Sam asked.

"It doesn't say. Or whether it started."

Sam went back to the phones. At 08:25, knowing no more than that, Matt restarted the service. The errors stopped. The window of two words was the only thing the service had ever said about itself, and it went with the process.

"It's gone quiet," Sam came back to tell him. "What was it?"

"Ask me something I can look up."

"So what was it?" I said.

Sam laid a hand flat on the stack of tickets. They were still on the left.

On Tuesday Janet had the three of them upstairs: Matt, Sam with the tickets, and Kevin because the service was his.

"Is it fixed?"

"It's stopped," Matt said.

"Will it happen again?"

"I can't say what happened in between. So I can't say."

Janet made it forty-five minutes, first ticket to last. How much of that was the restart?

"Under one. The rest was Sam finding out it wasn't one driver's phone, and me reading that screen. I want a week on it."

"A week," Kevin said, "on a service we're replacing. The tape on its case says TEMPORARY. That's my handwriting."

Janet asked how long it had said that.

"Five months."

And when was it replaced?

That question was about my work, and it had gone to Kevin, who can't make up a date. I have watched him try, and it is like watching somebody try to sneeze. I would have had one out before she finished asking, and Janet would have kept it.

"Not this month," he said.

Matt had let all of this go past him. "It doesn't wake you."

Sam said Kevin thought about that for a while. "No. It doesn't."

"Take the week," Janet told Matt. "What do I get for it?"

"Next time, which connector and how many, while it's still going on. Nothing I add will tell you about yesterday."

I made Sam go back over the end of it, and got it again in the same words. Janet had picked Matt's week over Kevin's objection, with the tickets on the desk between them. I walked back to the Sessions room in a better mood than a team lead ought to be in about her own team, and said nothing to Kevin about any of it.

On Friday I saw what Matt had done with his week so far, because Kevin wheeled his chair over to Matt's corner and I went after him. Matt's whiteboard had a list on it, of everything he hadn't been able to answer on Monday: WHICH CONNECTOR. WHAT BECAME OF THE START. HOW MANY, AND SINCE WHEN. He had a copy of the service on his own machine by then, and Kevin wanted to see one start from the inside. Matt showed him a trace with two bars, the request and the start inside it. Then Kevin put the mailbox we had written by hand in `learn/` behind a request.

"We wrote that one ourselves," I told Matt. "There's nothing in it you can't read." I had sold it to Kevin with that sentence.

The start worked, and the trace had one bar.

"And inside the mailbox?" Kevin said.

"Nothing I can see."

Kevin kept his eyes on the one bar. Matt uncapped his pen and started a second list, of what his dashboard couldn't show him. He wrote one word at the top of it: MAILBOX.

:::

## B.1 Why operations needs to see inside

**Mean time to recovery (MTTR)** is the average time an incident hurts users; the closest current metric from DORA, a research program on software delivery, is "failed deployment recovery time". Recovery is noticing, finding out and fixing. Telemetry shortens the first two, if it exists before the incident.

**Monitoring** watches for problems you predicted: the process is down, the error rate is above 1%. **Observability** is a system's ability to answer questions you did not predict, from the outside, without shipping new code. It comes from structured, correlated telemetry, not more dashboards.

## B.2 Three signals: logs, metrics and traces

The book uses three OpenTelemetry signals:

| Signal | The question it answers | An Ohmline example | .NET API |
|---|---|---|---|
| Logs | What happened here, and with which values? | "Start refused on `OHM-SLC-0042/1`: the connector is Occupied" | `ILogger` |
| Metrics | How many, how fast, how full, over time? | Sessions started per minute, by start method | `Meter`, `Counter<T>` |
| Traces | Where did this one request go, and where did its time go? | `POST /chargers/{id}/sessions` and the work inside it | `ActivitySource`, `Activity` |

A **log** is a timestamped, detailed record of one event, ids included. Its cost grows with traffic.

A **metric** is a number aggregated over time: a count, sum or distribution. Each distinct combination of tag values is one **time series**, cheap to store however many events feed it. Alert on metrics; they show that failures rose, not which session failed.

A **trace** follows one operation through the system as a tree of **spans**, each a timed operation with a name, attributes and a parent (in .NET, an `Activity`). Its spans share a **trace id**, also stamped on every log written while a span is current, joining traces to logs.

You record with .NET's own APIs. **OpenTelemetry** is the vendor-neutral, open standard for collecting the signals; its .NET SDK listens to those APIs and sends over **OTLP**, the OpenTelemetry Protocol, to a backend your code never names. Here that is the dashboard of Aspire, .NET's toolkit for running an application's services together on your machine.

For "how many?" or "since when?", use a metric; for "what happened to this one?", a log or a trace; for "why was it slow?", a trace.

## B.3 Structured logging with ILogger

### Templates, not strings

Do not interpolate log strings:

```csharp
// Illustration (not in the sample)
logger.LogInformation($"Session {sessionId} started on {connectorId}");   // a string
logger.LogInformation("Session {SessionId} started on {ConnectorId}", sessionId, connectorId);
```

The first call gives the backend only text to search, and formats it even when the level is off. The second passes a **message template** and its values: the logger records each value as a named property beside the rendered message, and the template as `{OriginalFormat}`, so you can count by template.

### Messages declared once

With `[LoggerMessage]` you declare each message once, as a partial method whose body a source generator writes. The sample, Ohmline's charger status service, declares three:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi/ChargerApiLog.cs @ int-b
internal static partial class ChargerApiLog
{
    [LoggerMessage(1001, LogLevel.Information,
        "Session {SessionId} started on {ConnectorId} by {StartMethod}")]
    public static partial void SessionStarted(
        this ILogger log, string sessionId, string connectorId, StartMethod startMethod);

    [LoggerMessage(1002, LogLevel.Warning,
        "Start refused on {ConnectorId}: the connector is {Status}")]
    public static partial void StartRefused(
        this ILogger log, string connectorId, ConnectorStatus status);

    [LoggerMessage(1003, LogLevel.Information, "No connector {ConnectorId} is known here")]
    public static partial void UnknownConnector(this ILogger log, string connectorId);
}
```

The generated method checks the level first and avoids boxing the arguments. Each message has a stable **event id** (1001) and event name (the method's), so queries survive rewording.

The **level** tells an operator how much to care: `Information` for normal events worth keeping; `Warning` for the unexpected but handled, such as a refusal; `Error` for a failed operation; `Critical` for a failing service; `Debug` and `Trace` for detail while investigating.

### Scopes

A **scope** attaches properties to every log written during one piece of work, here one start:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi/SessionStarter.cs @ int-b
// Every log written inside this block carries ChargePointId as a property.
using var scope = logger.BeginScope("Charge point {ChargePointId}", chargePointId);

var outcome = board.TryStart(chargePointId, connector);
switch (outcome)
{
    case StartOutcome.Started:
        var session = new StartedSession(Guid.CreateVersion7().ToString(), connectorId);
        span?.SetTag("ohmline.session.id", session.SessionId);
        metrics.SessionStarted(startedBy);
        logger.SessionStarted(session.SessionId, connectorId, startedBy);
        return (outcome, session);
    case StartOutcome.Occupied:
        logger.StartRefused(connectorId, ConnectorStatus.Occupied);
        return (outcome, null);
    // ...
```

Scopes nest; ASP.NET Core opens one per request, so lines also carry `RequestPath` and `RequestId`. Scope properties reach the exporter only with `IncludeScopes = true` (section B.4).

### Proving a log is written

`FakeLogger`, from `Microsoft.Extensions.Diagnostics.Testing`, records logs in memory. This test starts a session over HTTP through `WebApplicationFactory`:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi.Tests/SessionTelemetryTests.cs @ int-b
var record = _api.Services.GetFakeLogCollector().GetSnapshot()
    .Single(log => log.Id.Name == "SessionStarted");
record.Id.Id.ShouldBe(1001);
record.Level.ShouldBe(LogLevel.Information);
record.GetStructuredStateValue("ConnectorId").ShouldBe("OHM-SLC-0042/2");
record.GetStructuredStateValue("StartMethod").ShouldBe("Rfid");
record.GetStructuredStateValue("{OriginalFormat}")
    .ShouldBe("Session {SessionId} started on {ConnectorId} by {StartMethod}");
record.Scopes.OfType<IEnumerable<KeyValuePair<string, object?>>>()
    .SelectMany(scope => scope)
    .ShouldContain(new KeyValuePair<string, object?>("ChargePointId", "OHM-SLC-0042"));
```

Renaming a property breaks this test, as it would a dashboard query. Akka.NET's logging adapter takes positional `{0}` arguments (section 18.4).

> **Try it**
>
> ```bash
> git checkout int-b
> cd learn/IntB.Telemetry
> dotnet test --project IntB.ChargerApi.Tests -- --filter-method "*structured_log*"
> ```
>
> The run reports `total: 1, failed: 0`: `Given_a_started_session_then_a_structured_log_names_its_connector`.

## B.4 ServiceDefaults and the Aspire dashboard

### One project for what every service does

**ServiceDefaults** is Aspire's one library for what every service needs: telemetry, health endpoints, service discovery and resilient HTTP calls. `IntB.ServiceDefaults` follows the Aspire 17.0.1 template, on `net11.0` and OpenTelemetry 1.21.0, and is the only project here that references the OpenTelemetry SDK. Each host calls `builder.AddServiceDefaults()` first and `app.MapDefaultEndpoints()` after building. The first calls this method, which wires up the telemetry:

```csharp
// File: learn/IntB.Telemetry/IntB.ServiceDefaults/ServiceDefaultsExtensions.cs @ int-b
public static TBuilder ConfigureOpenTelemetry<TBuilder>(this TBuilder builder)
    where TBuilder : IHostApplicationBuilder
{
    builder.Logging.AddOpenTelemetry(logging =>
    {
        logging.IncludeFormattedMessage = true;
        logging.IncludeScopes = true;
    });

    var telemetry = builder.Services.AddOpenTelemetry()
        .WithTracing(tracing => tracing
            .AddSource(OhmlineTelemetry)
            .AddAspNetCoreInstrumentation(aspNetCore =>
                aspNetCore.Filter = context => !IsProbe(context.Request.Path))
            .AddHttpClientInstrumentation())
        .WithMetrics(metrics => metrics
            .AddMeter(OhmlineTelemetry)
            .AddAspNetCoreInstrumentation()
            .AddHttpClientInstrumentation()
            .AddRuntimeInstrumentation());

    if (!string.IsNullOrWhiteSpace(builder.Configuration[OtlpEndpointKey]))
    {
        // Logs, metrics and traces, all three, to OTEL_EXPORTER_OTLP_ENDPOINT.
        telemetry.UseOtlpExporter();
    }

    return builder;
}
```

`OhmlineTelemetry`, `"Ohmline.*"`, matches source and meter names. The template listens only to a source named after the application and to none of your meters: a counter you add would record nothing, with no warning (section 17.2). Tracing skips health probes. Export happens only when `OTEL_EXPORTER_OTLP_ENDPOINT` is set, so tests export nothing.

### The AppHost

An Aspire **AppHost** declares an application's resources and starts them with a dashboard. Since Aspire 17 it is a plain `Microsoft.NET.Sdk` project with the hosting packages:

```xml
<!-- File: learn/IntB.Telemetry/IntB.AppHost/IntB.AppHost.csproj @ int-b -->
<PropertyGroup>
  <OutputType>Exe</OutputType>
  <UserSecretsId>ohmline-intb-apphost</UserSecretsId>
  <AspireUseCliBundle>true</AspireUseCliBundle>
</PropertyGroup>

<ItemGroup>
  <PackageReference Include="Aspire.Hosting.AppHost" />
  <PackageReference Include="Aspire.Hosting.Dotnet" />
</ItemGroup>
```

With `AspireUseCliBundle`, `dotnet run` hands over to the Aspire CLI, which starts the dashboard; with no CLI on the path, it runs `aspire.cli` 17.0.1 through `dotnet dnx`. This AppHost declares one resource, the API:

```csharp
// File: learn/IntB.Telemetry/IntB.AppHost/AppHost.cs @ int-b
var builder = DistributedApplication.CreateBuilder(args);

builder.AddDotnetProject(
        "charger-api", "../IntB.ChargerApi/IntB.ChargerApi.csproj",
        o => o.ExcludeLaunchProfile = true)
    .WithHttpEndpoint(port: 5280, name: "http")
    .WithHttpHealthCheck("/health");

builder.Build().Run();
```

`WithHttpHealthCheck` makes Aspire judge health by polling `/health`. Aspire also sets the standard `OTEL_*` variables on each project, pointing `OTEL_EXPORTER_OTLP_ENDPOINT` at the dashboard:

```mermaid
flowchart LR
    apphost["IntB.AppHost"] -->|starts, sets OTEL_* variables| api["charger-api"]
    apphost -->|starts| dash["Aspire dashboard"]
    curl["curl"] -->|HTTP :5280| api
    api -->|OTLP: logs, metrics, traces| dash
    dash -->|polls /health| api
```

### What the dashboard shows

The console prints the dashboard's address and one-time token:

```text
$ dotnet run --project IntB.AppHost
...
     AppHost:  IntB.AppHost.csproj
   Dashboard:  https://localhost:41835/login?t=...
               Press CTRL+C to stop the AppHost and exit.
```

Start two sessions, then retry one connector:

```text
$ curl -s -X POST localhost:5280/chargers/OHM-SLC-0042/sessions \
    -H 'Content-Type: application/json' -d '{"connector":1,"startedBy":"rfid"}'
{"sessionId":"01a243e7-9965-730f-8e1a-36b215fa83f2","connectorId":"OHM-SLC-0042/1"}
...
$ curl -s -X POST localhost:5280/chargers/OHM-SLC-0042/sessions \
    -H 'Content-Type: application/json' -d '{"connector":1,"startedBy":"app"}'
{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.10","title":"Conflict","status":409,...
$ curl -s localhost:5280/chargers/OHM-SLC-0042
{"chargePointId":"OHM-SLC-0042","connectors":[{"connectorId":"OHM-SLC-0042/1","status":"occupied"...
```

On the **Structured logs** page, each start is a row with the properties from its template and scope and a link to its trace; the refusal is a warning. A start's trace has two spans: `POST /chargers/{id}/sessions` and, inside it, the service's own `start session`, with an `ohmline.connector.id` attribute.

> **Try it**
>
> ```bash
> git checkout int-b
> cd learn/IntB.Telemetry
> dotnet run --project IntB.AppHost
> # in a second terminal:
> curl -s -X POST localhost:5280/chargers/OHM-SLC-0042/sessions \
>   -H 'Content-Type: application/json' -d '{"connector":1,"startedBy":"rfid"}'
> curl -s localhost:5280/chargers/OHM-SLC-0042
> ```
>
> The first `curl` answers with a `sessionId` and `"connectorId":"OHM-SLC-0042/1"`, and the second shows that connector `"occupied"`. In the dashboard, find the `SessionStarted` log and its trace.

## B.5 A first meter and counter

### A meter from the host

A **meter** is a named group of instruments, and an **instrument** records measurements:

| Instrument | Records | Example |
|---|---|---|
| `Counter<T>` | a total that only goes up | sessions started |
| `UpDownCounter<T>` | a total that goes up and down | sessions in progress |
| `Histogram<T>` | a distribution of values | energy per session in kWh |
| `ObservableGauge<T>` | a value read when collected | how full the fullest site is |

Create the meter through the host's `IMeterFactory`, which caches it by name, disposes it with the host, and lets a test watch one host's instruments alone:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi/SessionMetrics.cs @ int-b
public sealed class SessionMetrics
{
    public const string SessionsStarted = "ohmline.sessions.started";

    /// <summary>A tag with two values the code names, never an id.</summary>
    public const string StartMethodTag = "start.method";

    private readonly Counter<long> _sessionsStarted;

    public SessionMetrics(IMeterFactory meters)
    {
        var meter = meters.Create(ChargerStatusDiagnostics.Name);
        _sessionsStarted = meter.CreateCounter<long>(
            SessionsStarted, unit: "{session}", description: "Charging sessions started");
    }

    public void SessionStarted(StartMethod startedBy) =>
        _sessionsStarted.Add(1, new KeyValuePair<string, object?>(
            StartMethodTag, TagValue(startedBy)));

    private static string TagValue(StartMethod startedBy) => startedBy switch
    {
        StartMethod.Rfid => "rfid",
        StartMethod.App => "app",
        _ => throw new ArgumentOutOfRangeException(nameof(startedBy), startedBy, null),
    };
}
```

`ChargerStatusDiagnostics.Name` is `Ohmline.ChargerStatus`, also the static `ActivitySource`'s name: keep one source and one meter per context. `StartActivity` returns `null` when nothing listens to the source, hence `span?.SetTag(...)`. Name instruments in OpenTelemetry's dotted lower case.

### Tags, and a first look at cardinality

A **tag** splits a metric: `start.method` separates RFID starts from app starts. A metric's **cardinality** is its number of distinct tag-value combinations, and so of time series: two for start methods, but one per connector ever installed for a connector id, and one per charge, forever, for a session id.

Take tag values from a list the code names, like the `switch` above, never from raw input: a request with `startedBy` `"nfc"` gets a 400 and counts nothing. Put ids on spans and in logs, where they are cheap (section 18.1).

### Proving the counter counts

`MetricCollector<T>`, from `FakeLogger`'s package, listens to one instrument of one factory's meters, and `EvaluateAsCounter()` adds up what it recorded:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi.Tests/SessionTelemetryTests.cs @ int-b
using var started = new MetricCollector<long>(
    _api.Services.GetRequiredService<IMeterFactory>(),
    ChargerStatusDiagnostics.Name,
    SessionMetrics.SessionsStarted);
var http = _api.CreateClient();

var response = await http.PostAsJsonAsync(
    "/chargers/OHM-SLC-0042/sessions", new { connector = 1, startedBy = "app" }, Ct);

response.StatusCode.ShouldBe(HttpStatusCode.Created);
started.GetMeasurementSnapshot().EvaluateAsCounter().ShouldBe(1);
started.LastMeasurement.ShouldNotBeNull()
    .Tags[SessionMetrics.StartMethodTag].ShouldBe("app");
```

The exporter sends metrics every 60 s by default, so a count can take about a minute to reach the dashboard's **Metrics** page.

> **Try it**
>
> ```bash
> git checkout int-b
> cd learn/IntB.Telemetry
> dotnet test --project IntB.ChargerApi.Tests -- --filter-class "*SessionTelemetryTests"
> ```
>
> The run reports `total: 5, failed: 0`, among them `Given_a_free_connector_when_a_session_starts_then_the_counter_counts_it` and `Given_a_start_method_the_code_does_not_name_then_400_and_nothing_counted`.

## B.6 Health endpoints: alive versus ready

### Two questions

**Liveness** asks whether the process can work at all; if not, restart it. **Readiness** asks whether it should receive work now; if not, send traffic elsewhere. A restart fixes a deadlocked process, not a database outage. Kubernetes has a probe for each (Interlude D).

An ASP.NET Core health check has a name and optional tags; an endpoint runs the checks its predicate selects:

```csharp
// File: learn/IntB.Telemetry/IntB.ServiceDefaults/ServiceDefaultsExtensions.cs @ int-b
public static TBuilder AddServiceDefaults<TBuilder>(this TBuilder builder)
    where TBuilder : IHostApplicationBuilder
{
    builder.ConfigureOpenTelemetry();
    builder.Services.AddHealthChecks()
        .AddCheck("self", () => HealthCheckResult.Healthy(), [LiveTag]);
    // ...
}
// ...
public static WebApplication MapDefaultEndpoints(this WebApplication app)
{
    app.MapHealthChecks(HealthPath);
    app.MapHealthChecks(AlivePath, new HealthCheckOptions
    {
        Predicate = check => check.Tags.Contains(LiveTag),
    });
    return app;
}
```

`/alive` answers liveness: it runs only checks tagged `live`, here `self`, healthy whenever the process can answer. `/health` answers readiness: it runs every check, including the API's own:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi/Program.cs @ int-b
// No tag, so /health runs it and /alive does not.
builder.Services.AddHealthChecks().AddCheck<ChargerBoardHealthCheck>("charger-board");
```

`ChargerBoardHealthCheck` passes only when the service has charge points to report, a stand-in for "my database answers". Never tag a dependency `live`: a database outage would restart every replica at once. This test gives the service an empty board:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi.Tests/HealthEndpointTests.cs @ int-b
var alive = await http.GetAsync("/alive", Ct);
var health = await http.GetAsync("/health", Ct);

alive.StatusCode.ShouldBe(HttpStatusCode.OK);
health.StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
(await health.Content.ReadAsStringAsync(Ct)).ShouldBe("Unhealthy");
```

The service is alive but not ready: keep it running, send it nothing.

### Every environment, and nothing more than a word

The Aspire template maps these endpoints only in Development; Aspire's documentation recommends protecting them elsewhere, for example with host filtering or authorization. `IntB.ServiceDefaults` maps them everywhere, because clusters probe them in production, but they answer only a status word. The AppHost uses `Production`, where the template's `/health` would be a 404.

> **Try it**
>
> ```bash
> git checkout int-b
> cd learn/IntB.Telemetry
> dotnet test --project IntB.ChargerApi.Tests -- --filter-class "*HealthEndpointTests"
> # with the AppHost from section B.4 running:
> curl -s localhost:5280/alive; echo; curl -s localhost:5280/health
> ```
>
> The run reports `total: 2, failed: 0`, and both `curl` calls print `Healthy`.

## B.7 What the defaults cannot see

**The mailbox drops the trace.** `Activity.Current` lives in .NET's execution context, which flows across `await` and `Task.Run`. A mailbox message carries none, and its handler runs later, on the loop's context. In a quick check outside the sample, with a `Channel` loop like section 2.2's `Mailbox<TMessage>`, the handler saw the span current when the loop started, or `null`, never the sender's:

```mermaid
sequenceDiagram
    participant R as POST /chargers/{id}/sessions
    participant M as Mailbox (channel)
    participant H as Handler loop
    Note over R: Activity.Current = request span
    R->>M: Tell(StartSession)
    Note over M: the message carries no context
    M->>H: next message
    Note over H: Activity.Current = the loop's own, or null
```

So the trace of a start through an actor would end at the HTTP span (sections 17.3 to 17.5).

**The meaning is not in the defaults.** ASP.NET Core counts requests by status code. A 409 does not say why a start was refused; nothing counts kWh (section 18.1).

**A health check can lie.** A readiness check must reach its dependency; section 18.5 shows a journal check answering `Healthy` while PostgreSQL is down.

## Summary

- Telemetry shortens recovery by shortening detection and diagnosis, and it must exist before the incident.
- Logs say what happened in one place, metrics say how many and how fast over time, and traces follow one operation across the system. The trace id joins them.
- A message template keeps each value as a named property and the template as `{OriginalFormat}`. `[LoggerMessage]` declares each message once with a stable event id, and `FakeLogger` proves it is written.
- ServiceDefaults wires OpenTelemetry for all three signals in one place. A source or meter that the SDK does not listen to records nothing, which is why it listens to `Ohmline.*`.
- An Aspire 17 AppHost is a plain SDK project. It sets the `OTEL_*` variables for each project, and its dashboard receives logs, traces and metrics over OTLP.
- A meter from `IMeterFactory` belongs to its host, and `MetricCollector<T>` reads one instrument in a test. Every tag value comes from a short list the code names. Ids go on spans and in logs.
- `/alive` asks whether to restart and must not depend on anything external. `/health` asks whether to send work, and a service can be alive and not ready.

## Exercises

1. **Reflect.** Name the signal you would reach for first, and what must already be recorded, for: "Are app starts failing more than RFID starts since this morning's release?", "Why did one session take four seconds to start?", "Which connector has refused every start since 07:40?". Ask the same of your own system's most important operation, and note what you could not answer today.
2. **Extend.** From `int-b`, add a counter `ohmline.sessions.refused` with a `reason` tag whose values are `occupied` and `unknown_connector`, recorded in `SessionStarter`. Write a `MetricCollector<long>` test that starts one connector twice and expects one measurement with `reason` `occupied`.
3. **Break it.** Add the connector id as a second tag on `ohmline.sessions.started`, then write a test that starts a session on all six connectors of `ChargerBoard.SlcDepot()`. Expect six measurements with six different tag sets, where at `int-b` six RFID starts share one. Each tag set is a series a backend would keep.
4. **Break it.** Wrap the two `MapHealthChecks` calls in `if (app.Environment.IsDevelopment())`, as the template does, and run the AppHost. Expect `curl -i localhost:5280/health` to answer `404 Not Found`, because the AppHost runs the service in `Production`, and watch what the dashboard reports about the resource's health.
5. **Reflect.** The driver's RFID card id is a `TokenUid`. Should `SessionStarted` log it? Weigh its use to support against the glossary's rule that a driver is never stored by name, how long logs are kept, and who reads them. Write down which ids your own system may log.
