# Code notes: Interlude B (Telemetry from Day One)

Tag: `int-b` (not yet created; the instructor commits and tags). Everything below was run on the
working tree on 2026-12-04 with the system SDK 11.0.100 (`dotnet --version`), Linux x64.

## Files

`sample/learn/IntB.Telemetry/` (standalone; references nothing in `src/`; no new package versions,
so no local `Directory.Packages.props`; every package used is already pinned at the root):

- `IntB.slnx`: the four projects.
- `IntB.ServiceDefaults/`: `IntB.ServiceDefaults.csproj` (`IsAspireSharedProject`, ASP.NET Core
  framework reference, Http.Resilience, ServiceDiscovery, five OpenTelemetry 1.21.0 packages) and
  `ServiceDefaultsExtensions.cs`: the Aspire 17.0.1 template's shape with classic `this` extension
  methods, in namespace `Microsoft.Extensions.Hosting` (as the template does). Differences from the
  template, on purpose: `AddSource("Ohmline.*")` and `AddMeter("Ohmline.*")` (the template listens
  to `ApplicationName` only and to no custom meter); `/alive` and `/health` mapped in every
  environment (template: Development only). Constants `OhmlineTelemetry`, `LiveTag`, `AlivePath`,
  `HealthPath`, `OtlpEndpointKey`.
- `IntB.ChargerApi/` (Sdk.Web): `Program.cs` (ends with `public partial class Program;`),
  `ChargerBoard.cs` (enums `ConnectorStatus`, `StartMethod {Rfid, App}`, `StartOutcome`; records
  `ConnectorView`, `ChargerView`; an in-memory board with a `Lock`; `SlcDepot()` seeds
  OHM-SLC-0041/0042/0043 with two connectors each), `SessionStarter.cs` (span + scope + counter +
  logs), `ChargerEndpoints.cs` (`GET /chargers/{id}`, `POST /chargers/{id}/sessions` -> 201 /
  404 / 409 problem), `ChargerStatusDiagnostics.cs` (`Name = "Ohmline.ChargerStatus"`, static
  `ActivitySource`), `SessionMetrics.cs` (`Counter<long>` `ohmline.sessions.started`, unit
  `{session}`, tag `start.method` = `rfid` | `app`), `ChargerApiLog.cs` (`[LoggerMessage]` 1001
  SessionStarted Information, 1002 StartRefused Warning, 1003 UnknownConnector Information),
  `ChargerBoardHealthCheck.cs` (untagged, Unhealthy when the board is empty), `appsettings.json`.
  JSON: `JsonStringEnumConverter(CamelCase, allowIntegerValues: false)` and
  `RespectRequiredConstructorParameters = true`.
- `IntB.ChargerApi.Tests/`: `SessionTelemetryTests.cs` (5 tests: counter counts with tag `app`;
  refused start not counted; structured log 1001 with properties, `{OriginalFormat}` and the
  `ChargePointId` scope via `FakeLogCollector`; refusal is Warning 1002 with the rendered message;
  `"nfc"` -> 400 and an empty measurement snapshot) and `HealthEndpointTests.cs` (2 tests: both
  endpoints `Healthy`; empty board -> `/alive` 200, `/health` 503 `Unhealthy`). Uses
  `WebApplicationFactory<Program>`, `AddFakeLogging()`, `MetricCollector<long>` over the host's
  `IMeterFactory`.
- `IntB.AppHost/`: plain `Microsoft.NET.Sdk` with `Aspire.Hosting.AppHost` and
  `Aspire.Hosting.Dotnet` (17.0.1 from the root), `AspireUseCliBundle` true (as the sample's
  AppHost), `aspire.config.json`, `AppHost.cs`: `AddDotnetProject("charger-api", path,
  ExcludeLaunchProfile)`, `WithHttpEndpoint(port: 5280)`, `WithHttpHealthCheck("/health")`.
- `packages.lock.json` in each project (generated; `dotnet restore IntB.slnx --locked-mode`
  passes). `bin/`, `obj/` and `TestResults/` are ignored by `sample/.gitignore`. No secrets.

`book/intb-telemetry-from-day-one.md`.

## Commands run and real output

```text
$ cd sample/learn/IntB.Telemetry
$ dotnet build IntB.slnx
Build succeeded.
    0 Warning(s)
    0 Error(s)
$ dotnet test --solution IntB.slnx
Test run summary: Passed!
  total: 7
  failed: 0
  succeeded: 7
$ dotnet test --project IntB.ChargerApi.Tests -- --filter-method "*structured_log*"
  total: 1, failed: 0
$ dotnet test --project IntB.ChargerApi.Tests -- --filter-method "*counter*"
  total: 1, failed: 0
$ dotnet test --project IntB.ChargerApi.Tests -- --filter-class "*SessionTelemetryTests"
  total: 5, failed: 0
$ dotnet test --project IntB.ChargerApi.Tests -- --filter-class "*HealthEndpointTests"
  total: 2, failed: 0
$ dotnet restore IntB.slnx --locked-mode && dotnet build IntB.slnx --no-restore
Build succeeded. 0 Warning(s) 0 Error(s)
```

AppHost (run twice; `DOCKER_HOST` was set to the rootless Podman socket in both runs):

```text
$ dotnet run --project IntB.AppHost
 Trusting certificates...
Connecting to AppHost...
Starting dashboard...
     AppHost:  IntB.AppHost.csproj
   Dashboard:  https://localhost:41835/login?t=1cf25f27d4aba0492175af45cf46f981
        Logs:  /home/jonathan/.aspire/logs/cli_20261205T015253_744f176e.log
               Press CTRL+C to stop the AppHost and exit.
```

`dotnet run` started `dotnet dnx --yes aspire.cli@17.0.1 -- run --project ... --no-build` (seen in
`pgrep`); the installed CLI at `~/.aspire/bin/aspire` (17.0.0) is not on the PATH.

```text
$ curl -s -i localhost:5280/chargers/OHM-SLC-0042           (first run)
HTTP/1.1 200 OK
{"chargePointId":"OHM-SLC-0042","connectors":[{"connectorId":"OHM-SLC-0042/1","status":"available"},{"connectorId":"OHM-SLC-0042/2","status":"available"}]}
$ curl -s -i -X POST localhost:5280/chargers/OHM-SLC-0042/sessions -H 'Content-Type: application/json' -d '{"connector":1,"startedBy":"rfid"}'
HTTP/1.1 201 Created
Location: /chargers/OHM-SLC-0042
{"sessionId":"01a243e7-2695-7003-b0ff-206121b29e0f","connectorId":"OHM-SLC-0042/1"}
$ curl ... '{"connector":1,"startedBy":"app"}'
{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.10","title":"Conflict","status":409,"detail":"The connector already has a session."}
$ curl -s localhost:5280/alive ; curl -s localhost:5280/health
Healthy
Healthy
```

Second run (the one quoted in B.4): connector 1 rfid -> `01a243e7-9965-730f-8e1a-36b215fa83f2`,
connector 2 rfid -> `01a243e7-9976-7321-ac81-cc8695f4fced`, connector 1 app -> 409, GET shows both
`occupied`, `GET /chargers/OHM-XXX-0001` -> 404.

Environment of the running API (from `/proc/<pid>/environ`): `OTEL_SERVICE_NAME=charger-api`,
`OTEL_EXPORTER_OTLP_ENDPOINT=https://localhost:46165`, `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`,
`OTEL_EXPORTER_OTLP_HEADERS=x-otlp-api-key=...`, `OTEL_RESOURCE_ATTRIBUTES=service.instance.id=...`,
`OTEL_DOTNET_EXPERIMENTAL_OTLP_RETRY=in_memory`, `ASPNETCORE_URLS=http://localhost:20515`. No
`ASPNETCORE_ENVIRONMENT` and no `OTEL_METRIC_EXPORT_INTERVAL`.

## Dashboard: what was actually seen (Playwright, logged in with the console's token)

- Structured logs: 7 entries for `charger-api`, including "Hosting environment: Production", two
  "Session ... started on OHM-SLC-0042/..." (Information, each with a Trace link) and "Start
  refused on OHM-SLC-0042/1: the connector is Occupied" (Warning). Detail of the first start
  (`SessionStarted`, category `IntB.ChargerApi.SessionStarter`): Level, Message, `StartMethod`
  Rfid, `ConnectorId` OHM-SLC-0042/1, `SessionId`, `ConnectionId`, `RequestId`, `RequestPath`
  /chargers/OHM-SLC-0042/sessions, `ChargePointId` OHM-SLC-0042.
- Traces: trace `bbfb2e2...` "charger-api: POST /chargers/{id}/sessions", 2 spans, depth 2:
  `POST /chargers/{id}/sessions` and child `start session` (Kind Internal, Source
  `Ohmline.ChargerStatus`, `ohmline.connector.id` OHM-SLC-0042/1, `ohmline.session.id`).
- Metrics: nothing at about 45 s after start ("No metrics for the selected resource"); at about
  85 s the `Ohmline.ChargerStatus` meter listed `ohmline.sessions.started`, "Charging sessions
  started", "2 sessions"; the instrument page offered a `start.method` filter with value `rfid`.
  Other meters listed: Microsoft.AspNetCore.* (4), System.Net.Http, System.Net.NameResolution,
  System.Runtime (33 instruments in all).
- Screenshots exist only in `~/faculty/.playwright-mcp/` (not part of the book; no images allowed).

## Other verification

- B.7's claim about a channel loop: checked in a scratch console app outside the sample (not
  committed). A `Channel` read loop started with `Task.Run` inside a span saw that span
  (`current=creator`) for a message written inside a different request span; a loop started outside
  any span saw `null`. The Akka.NET case is not tested here; the text points at 17.3's test.
- Aspire 17.0.1 template contents (Development-only mapping, `AddSource(ApplicationName)`, no
  `AddMeter`) read from the `Aspire.ProjectTemplates` 17.0.1 nupkg on nuget.org.
- aspire.dev "Health checks" page states the endpoints are disabled outside Development by default
  and recommends host filtering and/or authorization; DORA's page names "Failed deployment recovery
  time". All Further-reading URLs returned 200 on 2026-12-04.

## Not verified

- An AppHost run without any container runtime configured (both runs had `DOCKER_HOST` set; the
  AppHost starts no containers). The text says "Run the AppHost" without requiring Podman.
- Exercise 4's outcome beyond the logic (Development-only mapping + `Production` environment ->
  404); the dashboard's reaction to a failing `WithHttpHealthCheck` was not observed, and the
  exercise only asks the reader to watch it.
- Exercises 2 and 3 were not implemented.
- No Azure command appears in this interlude.

## Word count

`wc -w book/intb-telemetry-from-day-one.md`: 4,377 (target 4,000, upper bound 4,400). Code blocks
are about 750 words; prose is about 83%.

## Gaps for weeks 7 and 9 (18.1 and 18.5 read before Chapter 17)

Covered here for them: what a meter, instrument, counter, histogram and observable gauge are; tags,
time series and cardinality (preview); `IMeterFactory` and why a meter comes from it; the
`ActivitySource` naming convention and `StartActivity` returning null; the OpenTelemetry SDK,
`AddMeter`/`AddSource` and OTLP; `MetricCollector<T>`; liveness versus readiness, tagged checks and
the endpoint predicate; Kubernetes probes (with Interlude D).

Remaining gaps the instructor should bridge:

1. **18.1 depends on the actor shell, not on Chapter 17.** "Recorded by the shell" quotes
   `DeciderActor`'s `OnDecided`, `ChargingSessionActor.OnEventApplied`, `Passivate`, recovery,
   duplicate commands (12.6), shard rebalance and persistence ids: Chapters 10-12 (weeks 8-10). In
   week 7 readers have the decider (Ch. 7) but not the persistent actor. Suggest reading 18.1's
   first two subsections and its anti-pattern box in week 7, and the rest after Chapter 12.
2. **18.1 names 17.1's `ChargingDiagnostics.CreateMeter` and 17.5's `MessageNames.Of`.** The
   first is explained here in spirit (meter name shared with the source, made by the factory);
   `MessageNames.Of` ("unwraps a union to its case name") needs one sentence in class.
3. **`TagList` and `InstrumentAdvice<double>`** appear in 18.1 and not here (this interlude uses a
   single `KeyValuePair` tag). 18.1 explains bucket advice itself; `TagList` is self-evident.
4. **18.5 depends on Akka.Cluster and Akka.Persistence.Sql** (`WithAkkaClusterReadinessCheck`,
   `WithConnectivityCheck`, cluster membership, the journal and snapshot store) and on 12.10's
   AppHost and 12.11's Testcontainers integration tests. Week 9 readers have Chapter 10 (journal)
   but not Chapter 12 (cluster, Postgres, AppHost). The liveness/readiness reasoning reads fine
   after B.6; the code needs "a cluster member" and "Testcontainers" glossed.
5. **18.5's `/health/live` and `/health/ready`** differ from B's `/alive` and `/health`. B.6 says
   18.5 renames them; Interlude D's probes use B's paths (`learn/IntD.Cloud` has the same
   constants).

## Assumptions about other interludes

- Interlude D deploys its own copy of a charger status service whose `/alive` and `/health` match
  B's (confirmed in `learn/IntD.Cloud/IntD.Api/ServiceDefaults.cs`) and moves the same signals to
  Azure Monitor; B.2, B.4 and B.6 point there.
- Interlude A is week 1; nothing in B depends on it.

## Decisions for the instructor

- `StartMethod` (`rfid` | `app`) is a new term in a learn project only; it is not added to
  `docs/glossary.md`. The primer says drivers start "with an RFID card or with the driver app".
- `POST /chargers/{id}/sessions` returns `201 Created` with `Location: /chargers/{id}` (the session
  has no resource of its own in this interlude); a comment in `ChargerEndpoints.cs` says so.
- The instrument name `ohmline.sessions.started` deliberately differs from Charging's
  `ohmline.charging.sessions.started` (18.1), since this is a different service.
- The AppHost runs the API in `Production` (no launch profile, no `ASPNETCORE_ENVIRONMENT`). The
  text uses this to show why the endpoints are mapped in every environment.
- The B.4 output block shows a real one-time dashboard token from a run on this machine (the
  dashboard has since stopped); the `Logs:` line with the local home path is trimmed from the book.
