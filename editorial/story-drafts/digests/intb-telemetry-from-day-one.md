# Digest: Interlude B. Telemetry from Day One

## 1. Opening hook

- Monday, **07:40**: "the depot's buses start plugging in, and the driver app begins to show 'Could not start' on some connectors at `slc-depot`. Not all of them, and not every time."
- "The on-call engineer opens the charger status service and finds what its first version writes: `Console.WriteLine("starting session")`. No connector, no outcome, no count of how many starts failed or since when."
- **08:25**: "someone restarts the service and the errors stop. The restart also wipes the only console output there was."
- Tuesday's review: the team knows from support tickets when trouble started and stopped. "They cannot say what happened in between, so they cannot say whether it will happen again."
- Defect: the service cannot be seen from outside. No root cause is ever given. B.1 counts 45 minutes, mostly lost in noticing and finding out. No actor or cluster is involved.

## 2. Sections

- **B.1 Why operations needs to see inside.** A charger refuses to start and it takes a morning to learn why. Ideas: feedback loops, MTTR (DORA "failed deployment recovery time"), noticing / finding out / fixing, monitoring vs observability. No artifact. Argues against "more dashboards" and against adding telemetry after the incident.
- **B.2 Three signals.** Which signal answers which operations question: logs, metrics, traces/spans, trace id, BCL APIs vs OpenTelemetry vs OTLP. No artifact; one table. Rule: "how many/since when" is a metric, "what happened to this one" a log or trace, "why slow" a trace.
- **B.3 Structured logging.** "Some starts fail" must become which connector and why. `ChargerApiLog` (`[LoggerMessage]`), a scope in `SessionStarter`, a `FakeLogger` test in `SessionTelemetryTests`. Wrong first attempt: interpolated string logging ("the mistake to unlearn first"), marked illustration only.
- **B.4 ServiceDefaults and dashboard.** See the depot service's logs and traces: `IntB.ServiceDefaults` (`ConfigureOpenTelemetry`), `IntB.AppHost/AppHost.cs`, mermaid diagram. Trap: the template listens to one source named after the application and none of your meters, so a new counter silently records nothing; fixed with `Ohmline.*`.
- **B.5 First meter and counter.** Count sessions started by RFID vs app: `SessionMetrics`, `ohmline.sessions.started`, `MetricCollector<long>` test. Argues against ids as tags and tag values from raw input.
- **B.6 Alive vs ready.** Restart or stop sending traffic: `AddServiceDefaults`, `MapDefaultEndpoints`, `/alive`, `/health`, `ChargerBoardHealthCheck`, `HealthEndpointTests`. Argues against tagging a dependency `live` (all replicas restart at once) and against the template's Development-only mapping.
- **B.7 What the defaults cannot see.** Three blind spots: mailbox drops the trace; domain meaning (409 has no why, no kWh counted); a health check can lie. Mermaid sequence diagram. Forward pointers only.

Tag: all code is `int-b`, standalone in `learn/IntB.Telemetry/`, references nothing in `src/`. No `wrong/` tags.

## 3. Facts a scene may cite

- Versions: Aspire 17.0.1 template, `net11.0`, OpenTelemetry 1.21.0, `aspire.cli` 17.0.1 (B.4).
- Projects: `IntB.ChargerApi`, `IntB.ChargerApi.Tests`, `IntB.ServiceDefaults`, `IntB.AppHost`; resource `charger-api`, port **5280** (B.4).
- Events: 1001 `SessionStarted` (Information, "Session {SessionId} started on {ConnectorId} by {StartMethod}"); 1002 `StartRefused` (Warning, "Start refused on {ConnectorId}: the connector is {Status}"); 1003 `UnknownConnector` (Information) (B.3).
- Names: `StartMethod.Rfid`/`App`, `StartOutcome.Started`/`Occupied`, `ConnectorStatus.Occupied`, `StartedSession`, scope `ChargePointId`, `Guid.CreateVersion7()` (B.3).
- Charger `OHM-SLC-0042`, connectors `/1`, `/2`; example "`OHM-SLC-0042/1` refuses every start because it already has a session" points at a session never ended (B.1, hypothetical).
- `POST /chargers/{id}/sessions`; duplicate start answers 409 Conflict; sample session id `01a243e7-9965-730f-8e1a-36b215fa83f2`; spans: request span plus `start session`, source `Ohmline.ChargerStatus`, attribute `ohmline.connector.id` (B.4).
- `OTEL_SERVICE_NAME=charger-api`, `OTEL_EXPORTER_OTLP_ENDPOINT=https://localhost:46165`, protocol `grpc`; dashboard `https://localhost:41835/login?t=...`; startup says `Hosting environment: Production` (B.4).
- Meter `Ohmline.ChargerStatus`; counter `ohmline.sessions.started`, unit `{session}`, tag `start.method` = `rfid`|`app`; `"nfc"` gets 400 and counts nothing; dashboard showed "2 sessions", filter `rfid`, after about a minute (export every 60 s) (B.5).
- Test counts: filter `*structured_log*` total 1 (`Given_a_started_session_then_a_structured_log_names_its_connector`); `SessionTelemetryTests` total 5 (B.3, B.5); `HealthEndpointTests` total 2 (B.6).
- Empty board: `/alive` 200 Healthy, `/health` 503 Unhealthy, "keep it running, send it nothing" (B.6).

## 4. Exercises

1. Pick the first signal for three operations questions (app vs RFID failures, a 4-second start, a connector refusing since 07:40).
2. Add counter `ohmline.sessions.refused` with `reason` = `occupied`/`unknown_connector`, plus test.
3. Break it: add connector id as a tag; six connectors give six series (`ChargerBoard.SlcDepot()`).
4. Break it: map health endpoints only in Development; `/health` returns 404 under the AppHost.
5. Should the driver's `TokenUid` be logged?

## 5. Unnamed people

- "The on-call engineer" (opening).
- "someone" who restarts the service (opening).
- "the team" at Tuesday's review (opening); "your team" (B.1).
- "a driver" / "drivers", who notice before an alert does (opening, B.1); "the driver" whose card id is a `TokenUid` (Exercise 5).
- "an operator" who reads log levels (B.3); "support" who might use the id (Exercise 5).

## 6. Knowledge state

New here: MTTR, monitoring vs observability, three signals, spans and trace id, OTLP, message templates, `[LoggerMessage]`, scopes, `FakeLogger`, ServiceDefaults, AppHost and Aspire dashboard, meters and instruments, tags and cardinality (first look), `MetricCollector<T>`, liveness vs readiness.

Depends on: Chapter 2 (actors, `Mailbox<TMessage>` in section 2.2, Akka.NET's logging adapter with `{0}` arguments); the glossary rule that a driver is never stored by name (Exercise 5).

Not yet known to characters (forward references): routing Akka logs (18.4), mailbox trace context (17.3 to 17.5), cardinality budget (18.1), strict `/health/live` and `/health/ready` and the lying journal check (18.5), Prometheus/Grafana (18.7), Azure and Kubernetes probes (Interlude D). The book has not yet proven the mailbox trace loss for Akka.NET here; B.7 reports only a quick check on a `Channel` loop.

## 7. Story openings

1. **The wiped console** (precedes B.1, B.2): 07:40 failures, the 08:25 restart destroys the evidence, and at Tuesday's review people disagree over whether it is "fixed". B.3 follows from "which connector, and why?"
2. **The counter that reads nothing** (precedes B.4, B.5): someone adds a counter under the template's defaults, the dashboard stays empty, nothing warns. A minute's export delay can feed the confusion. Then an argument over tagging by connector id.
3. **Restart or not** (precedes B.6): someone proposes making the health check depend on the database and tagging it live; another pictures every replica restarting at once.

B.7 can close on an uneasy note: the trace stops at the HTTP span.

## 8. Cuttable prose

Can move into a scene:
- The three opening paragraphs.
- B.1: feedback-loop paragraph, the Monday recap, "You cannot add telemetry to an incident that has already happened."
- B.3: the lead-in "the mistake to unlearn first"; the sentence that operations-critical logs deserve a test.
- B.6: the orchestrator's two questions as motivation (keep the definitions).
- B.7: lead-in and closing recap of habits (partly duplicates Summary).

Must stay:
- B.1 MTTR and monitoring/observability definitions.
- B.2 table, signal definitions, cost profiles, BCL/OpenTelemetry/OTLP distinction, selection rule.
- B.3 template properties, event ids, level meanings, scopes, assertion rationale.
- B.4 `Ohmline.*` trap, probe filtering, conditional OTLP export, `AspireUseCliBundle`, env vars.
- B.5 instrument table, `IMeterFactory` rationale, cardinality rule, 60 s export.
- B.6 liveness/readiness definitions, never-tag-a-dependency rule, exposure trade-off for mapping in all environments.
- B.7 the three blind spots; all code, commands and Try it blocks.
