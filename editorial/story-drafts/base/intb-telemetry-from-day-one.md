# Interlude B. Telemetry from Day One

At 07:40 on a Monday the depot's buses start plugging in, and the driver app begins to show "Could not start" on some connectors at `slc-depot`. Not all of them, and not every time. The on-call engineer opens the charger status service and finds what its first version writes: `Console.WriteLine("starting session")`. No connector, no outcome, no count of how many starts failed or since when.

At 08:25 someone restarts the service and the errors stop. The restart also wipes the only console output there was. At Tuesday's review the team knows when the trouble started, from the support tickets, and when it stopped. They cannot say what happened in between, so they cannot say whether it will happen again.

Nothing in that story needed an actor or a cluster. It needed a service that could not be seen from the outside. This interlude builds a small one that can: Ohmline's charger status service, which writes structured logs, records a span for each start, counts sessions, and answers two health questions, all visible in the Aspire dashboard. Chapters 17 and 18 take the same ideas into the actor system, where the defaults stop working.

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

## B.1 Why operations needs to see inside

DevOps rests on feedback loops: make a change, see its effect, learn, change again. A team that deploys ten times a day but needs a morning to work out why a charger refuses to start has a fast loop in one direction and a slow one in the other.

The measure that captures the slow direction is **mean time to recovery (MTTR)**: how long, on average, from the moment users are hurt to the moment they are not. DORA's current research calls the closest of its key metrics "failed deployment recovery time". Either way, recovery has three parts: noticing that something is wrong, finding out what it is, and fixing it. The Monday morning above lost most of its 45 minutes in the first two.

Telemetry shortens noticing and finding out. A counter of sessions started that suddenly flattens is noticed by an alert rather than by a driver. A log line that names the connector and the reason for each refusal turns "some starts fail" into "`OHM-SLC-0042/1` refuses every start because it already has a session", which points straight at a session that was never ended.

**Monitoring** watches for problems you predicted: the process is down, the error rate is above 1%. **Observability** is the property of a system that lets you answer questions you did not predict, from the outside, without shipping new code. You get it from rich, structured, correlated telemetry, not from more dashboards.

You cannot add telemetry to an incident that has already happened. The service in this interlude starts with it, and so should the system your team builds.

## B.2 Three signals: logs, metrics and traces

Three of the signals of OpenTelemetry, the open standard this book uses, matter here. Each answers a different kind of question, and each has a cost profile that follows from the question.

| Signal | The question it answers | An Ohmline example | .NET API |
|---|---|---|---|
| Logs | What happened here, and with which values? | "Start refused on `OHM-SLC-0042/1`: the connector is Occupied" | `ILogger` |
| Metrics | How many, how fast, how full, over time? | Sessions started per minute, by start method | `Meter`, `Counter<T>` |
| Traces | Where did this one request go, and where did its time go? | `POST /chargers/{id}/sessions` and the work inside it | `ActivitySource`, `Activity` |

A **log** is a timestamped record of one event, written where it happened. Logs carry detail, including ids, and their cost grows with traffic.

A **metric** is a number aggregated over time: a count, a sum, a distribution. Each distinct combination of tag values becomes one **time series**, which the backend stores as a cheap sequence of numbers no matter how many events fed it. Metrics are what you alert on. They cannot tell you which session failed, only that failures went up.

A **trace** follows one operation through the system. It is a tree of **spans**, each a timed operation with a name, attributes and a parent; .NET calls a span an `Activity`. All spans in one trace share a **trace id**, and that id is also stamped on every log written while a span is current. That is what joins the signals: from a spike on a metric to the traces in that minute, and from a slow trace to the logs it wrote.

.NET itself defines how you record each signal, in the base class library: `ILogger`, `Meter` and `ActivitySource`. **OpenTelemetry** is the vendor-neutral standard for collecting them, and its .NET SDK is a listener that plugs into those APIs. **OTLP**, the OpenTelemetry Protocol, is how the SDK sends them to a backend: the Aspire dashboard on your laptop, Azure Monitor in Interlude D, and a Collector, Prometheus and Grafana in section 18.7. Your code records once and never names the backend.

Pick the signal by the question's shape: "how many?" or "since when?" is a metric, "what happened to this one?" is a log or a trace, and "why was it slow?" is a trace.

## B.3 Structured logging with ILogger

### Templates, not strings

Most first log lines are built with string interpolation, and that is the mistake to unlearn first:

```csharp
// Illustration (not in the sample)
logger.LogInformation($"Session {sessionId} started on {connectorId}");   // a string
logger.LogInformation("Session {SessionId} started on {ConnectorId}", sessionId, connectorId);
```

The first line builds a string before `ILogger` sees it, so the backend receives only text, and finding every start on one connector becomes a text search. The second passes a **message template** and the values separately. The logger records `SessionId` and `ConnectorId` as named properties beside the rendered message, and keeps the template under the key `{OriginalFormat}`, so all starts share one template you can count. The interpolated form also formats its string when the level is switched off.

### Messages declared once

The `[LoggerMessage]` source generator goes one step further. You declare each message once, as a partial method, and the compiler writes the body:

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

The generated method checks whether the level is enabled before doing any work, avoids boxing the arguments, and records each placeholder as a property. Each message gets a stable **event id** (1001) and an event name (the method's name, `SessionStarted`), so a query does not depend on the wording. Call sites read like the domain: `logger.SessionStarted(...)`.

The **level** says how much an operator should care: `Information` for normal events worth keeping, such as a start; `Warning` for something unexpected that the service handled, such as a refusal; `Error` for an operation that failed; `Critical` for the service failing; `Debug` and `Trace` for detail you switch on while investigating.

### Scopes

Some properties belong to everything written during one piece of work. A **scope** attaches them once:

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

Scopes nest, and ASP.NET Core opens its own for each request, so a start's log line also carries `RequestPath` and `RequestId`. The ServiceDefaults in section B.4 set `IncludeScopes = true` so that scope properties reach the exporter.

### Proving a log is written

A log that operations depend on deserves a test. `FakeLogger`, from `Microsoft.Extensions.Diagnostics.Testing`, records logs in memory. The test runs the service with `WebApplicationFactory` and fake logging, starts a session over HTTP and reads the record back:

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

The assertions are on properties, not the rendered sentence, so renaming a property breaks the test, as it would break a dashboard query. Akka.NET's logging adapter, which Chapter 2's actors use, takes positional `{0}` arguments; section 18.4 routes it into `ILogger`.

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

Every service needs the same plumbing: telemetry, health endpoints, service discovery, resilient HTTP calls. Aspire puts it in one library, **ServiceDefaults**, which each host calls once while it builds and once after. `IntB.ServiceDefaults` follows the Aspire 17.0.1 template, on `net11.0` and OpenTelemetry 1.21.0. It is the only project here that references the OpenTelemetry SDK; the API records through the BCL types alone.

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

Tracing listens to ASP.NET Core, `HttpClient`, and every `ActivitySource` whose name matches `OhmlineTelemetry`, the constant `"Ohmline.*"`. Metrics listen to the same pattern plus the framework and runtime meters. Health probes are filtered out of tracing, because a probe every few seconds says nothing about a charge.

That pattern is the one deliberate change from the template, which listens to a single source named after the application and to none of your meters: a counter you add would record nothing, and nothing would warn you (section 17.2 returns to this trap). `UseOtlpExporter()` sends all three signals over OTLP to `OTEL_EXPORTER_OTLP_ENDPOINT`, only when that is set, so a test without a receiver runs the same code and exports nothing. The API's `Program.cs` calls `builder.AddServiceDefaults()` first and `app.MapDefaultEndpoints()` after building.

### The AppHost

An Aspire **AppHost** is a program that declares an application's resources and starts them behind a dashboard. Since Aspire 17 it is a plain `Microsoft.NET.Sdk` project that references the hosting packages, as the sample's `Directory.Packages.props` notes:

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

With `AspireUseCliBundle`, `dotnet run` hands over to the Aspire CLI, which starts the dashboard; without the CLI on the path, it ran `aspire.cli` 17.0.1 through `dotnet dnx`. The AppHost declares one resource:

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

`AddDotnetProject` names the project by path, so no project reference is needed. `WithHttpEndpoint` fixes port 5280 for `curl`, and `WithHttpHealthCheck` makes Aspire poll `/health` to decide whether the resource is healthy. For each project, Aspire sets the standard OpenTelemetry environment variables. The running API had, among others, `OTEL_SERVICE_NAME=charger-api`, `OTEL_EXPORTER_OTLP_ENDPOINT=https://localhost:46165` and `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`, pointing at the dashboard's own OTLP receiver:

```mermaid
flowchart LR
    apphost["IntB.AppHost"] -->|starts, sets OTEL_* variables| api["charger-api"]
    apphost -->|starts| dash["Aspire dashboard"]
    curl["curl"] -->|HTTP :5280| api
    api -->|OTLP: logs, metrics, traces| dash
    dash -->|polls /health| api
```

The API never names the dashboard; with different variables, the same build exports elsewhere, as Interlude D shows.

### What the dashboard shows

Run the AppHost. The console prints the dashboard's address with a one-time login token:

```text
$ dotnet run --project IntB.AppHost
...
     AppHost:  IntB.AppHost.csproj
   Dashboard:  https://localhost:41835/login?t=...
               Press CTRL+C to stop the AppHost and exit.
```

Then start two sessions and try one connector twice:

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

On the dashboard's **Structured logs** page, each start is a row with a link in its Trace column, and the refusal is marked as a warning. The first start's entry lists its properties: `StartMethod` `Rfid`, `ConnectorId` `OHM-SLC-0042/1` and `SessionId` from the template, `ChargePointId` `OHM-SLC-0042` from the scope, and `ConnectionId`, `RequestId` and `RequestPath` from ASP.NET Core's scopes. Its trace has two spans: `POST /chargers/{id}/sessions` and, inside it, the service's own `start session` span, from source `Ohmline.ChargerStatus`, with `ohmline.connector.id` among its attributes. The startup log reads `Hosting environment: Production`, which matters in section B.6.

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

A **meter** is a named group of instruments, and an **instrument** records measurements. Chapter 18 uses the counter, the histogram and the gauge:

| Instrument | Records | Example |
|---|---|---|
| `Counter<T>` | a total that only goes up | sessions started |
| `UpDownCounter<T>` | a total that goes up and down | sessions in progress |
| `Histogram<T>` | a distribution of values | energy per session in kWh |
| `ObservableGauge<T>` | a value read when collected | how full the fullest site is |

The service makes its meter through the host's `IMeterFactory`, which caches it by name, disposes it with the host, and lets a test watch one host's instruments without seeing another's:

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

The meter shares its name, `ChargerStatusDiagnostics.Name` (`Ohmline.ChargerStatus`), with the service's one `ActivitySource`. That source is static, as the BCL's own are, and `StartActivity` returns `null` until a listener asks for its name, which is why `SessionStarter` writes `span?.SetTag(...)`. The instrument name follows OpenTelemetry's dotted lower-case convention, and the unit `{session}` says what is counted. `SessionStarter` calls `SessionStarted` once a start has succeeded.

### Tags, and a first look at cardinality

A **tag** splits a metric: `start.method` lets the dashboard show RFID starts and app starts apart. Every distinct combination of tag values is its own time series, and the number of combinations is the metric's **cardinality**. Two start methods make two series. A connector id as a tag would make one series per connector Ohmline ever installs, and a session id one per charge, forever.

So the tag values come from a list the code names, the `switch` above, never from raw input. The API's JSON options accept only `rfid` or `app`, and a test proves that `"nfc"` gets a 400 and counts nothing. Ids go where they are cheap: on the span, as `ohmline.connector.id`, and in the log. Section 18.1 turns this into a budget for all of Ohmline's metrics.

### Proving the counter counts

`MetricCollector<T>`, from the same testing package as `FakeLogger`, listens to one instrument of one factory's meters:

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

`EvaluateAsCounter()` adds up the measurements, and a second test checks that a refused start is not counted. In the dashboard, the **Metrics** page showed `ohmline.sessions.started` under the `Ohmline.ChargerStatus` meter at "2 sessions" after section B.4's two starts, with a `start.method` filter offering `rfid`. It appeared only after about a minute, because the exporter sends metrics on a timer, by default every 60 s.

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

An orchestrator asks a running process two different questions. **Liveness** asks whether the process can work at all; if the answer is no, restart it. **Readiness** asks whether it should receive work now; if not, send traffic elsewhere until it can. Kubernetes asks them with a liveness probe and a readiness probe, and Interlude D points both at these endpoints. A restart fixes a deadlocked process, not a database that is down.

ASP.NET Core's health checks answer both from one registry. Each check has a name and optional tags, and each endpoint runs the checks its predicate selects:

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

`/alive` runs only the checks tagged `live`, here `self`, which is healthy whenever the process can answer at all. `/health` runs every check. The API adds one with no tag, so `/health` runs it and `/alive` does not:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi/Program.cs @ int-b
// No tag, so /health runs it and /alive does not.
builder.Services.AddHealthChecks().AddCheck<ChargerBoardHealthCheck>("charger-board");
```

`ChargerBoardHealthCheck` is ready only when the service has charge points to report on, a stand-in for "my database answers". Never tag a dependency `live`: when the database goes down, every replica would restart at once. `HealthEndpointTests` replaces the board with an empty one and asks both questions:

```csharp
// File: learn/IntB.Telemetry/IntB.ChargerApi.Tests/HealthEndpointTests.cs @ int-b
var alive = await http.GetAsync("/alive", Ct);
var health = await http.GetAsync("/health", Ct);

alive.StatusCode.ShouldBe(HttpStatusCode.OK);
health.StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
(await health.Content.ReadAsStringAsync(Ct)).ShouldBe("Unhealthy");
```

Alive with `200 Healthy`, not ready with `503 Unhealthy`: keep it running, send it nothing.

### Every environment, and nothing more than a word

The Aspire template maps these endpoints only in Development, and the Aspire documentation recommends protecting them, for example with host filtering or authorization, before enabling them elsewhere. `IntB.ServiceDefaults` maps them in every environment, as the sample's own ServiceDefaults do, because a cluster probes them in production; in exchange they answer with a status word and nothing more. Under the AppHost the service ran in `Production`, where the template's mapping would leave `/health` answering 404.

Section 18.5 renames the endpoints `/health/live` and `/health/ready`, selects each strictly by tag, and shows the trap of a readiness check that reports `Healthy` while the database is down.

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

The defaults see so much of this service because it is ordinary ASP.NET Core. Three blind spots open up as the book's system grows.

**The mailbox drops the trace.** `Activity.Current` lives in .NET's execution context, which flows across `await` and `Task.Run`. A message put into a mailbox carries no execution context. Its handler runs later, on whatever context the mailbox's loop has. A quick check outside the sample, with a `Channel` loop shaped like section 2.2's `Mailbox<TMessage>`, showed the handler seeing the span that was current when the loop was started, or `null` if there was none, never the sender's span:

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

The trace of a start through Ohmline's actors would therefore end at the HTTP span. Section 17.3 proves this for Akka.NET with a test, and sections 17.4 and 17.5 carry the W3C trace context inside the message and open a span when the actor processes it.

**The meaning is not in the defaults.** ASP.NET Core's instrumentation counts requests by status code. A 409 does not say why a start was refused, and nothing counts energy in kWh. Section 18.1 records such numbers with tag values drawn from the domain's own error cases, within a cardinality budget.

**A health check can lie.** `ChargerBoardHealthCheck` checks something that cannot fail on its own. A real readiness check must reach its dependency; section 18.5 shows a journal check that answers `Healthy` while PostgreSQL is down, and the connectivity check that replaces it.

Until then, the habits from this interlude carry over unchanged: templates and event ids for logs, one source and one meter per context, ids on spans and in logs but never on metrics, and liveness kept free of dependencies.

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

## Further reading

- Microsoft, *Compile-time logging source generation* (2026), https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/source-generation. The rules for `[LoggerMessage]`, including event ids, templates and dynamic levels.
- Microsoft, *Creating Metrics* (2026), https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-instrumentation. `IMeterFactory`, the instrument kinds, tags, and testing with `MetricCollector<T>`.
- Aspire, *Health checks* (2026), https://aspire.dev/fundamentals/health-checks/. The `/alive` and `/health` endpoints, and the advice for non-development environments.
- Aspire, *OpenTelemetry and distributed tracing in Aspire* (2026), https://aspire.dev/fundamentals/telemetry/. The OpenTelemetry environment variables the AppHost sets and how the dashboard receives OTLP.
- OpenTelemetry, *Signals* (2026), https://opentelemetry.io/docs/concepts/signals/. The standard's own definitions of traces, metrics and logs.
- Kubernetes, *Configure Liveness, Readiness and Startup Probes* (2026), https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/. What each probe does when it fails, which Interlude D relies on.
- DORA, *DORA's software delivery performance metrics* (2026), https://dora.dev/guides/dora-metrics/. The delivery metrics, including failed deployment recovery time, and the research behind them.
