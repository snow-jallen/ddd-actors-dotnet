# Digest: Chapter 18, Metrics, Logs, Health Checks and Dashboards

## 1. Opening hook

- "At 07:41 on a Monday the depot's PostgreSQL fails over, and for ninety seconds the journal cannot write. Every bus on the morning shift is plugged in."
- "The load balancer keeps sending 'start charging' to all three nodes, because each answers `/health` with `Healthy`: it is a cluster member, and that is all the check asks. The commands time out one after another."
- "By 08:15 the operations lead has three questions. How many drivers waited more than a minute for energy? Which refusals went up, and for what reason? Is any site at its power limit now?"
- "Someone suggests adding the charge point's id to every counter 'so we can drill down', and a month later the metrics bill has tripled."
- Framing: Chapter 17's traces tell one charge in detail; these are rates and totals over thousands of charges.

Starting point: `ch17-s09` (traced system, ADR 0012).

## 2. Sections

- **18.1 Domain metrics, cardinality budget** (`ch18-s01`): which refusals rose and why, how full is the fullest site. `ChargingMetrics` (commands, rejected, sessions started, energy kWh); hook `DeciderActor.OnDecided`; `SiteEnergyMetrics` observable gauge (max utilization, site is never a tag). Argues against ids as tags: `wrong/ch18-s01-high-cardinality-tags`, test `Demonstrates_entity_ids_as_tags_make_a_series_per_charge_point`. Also rejects counting in `OnMessageHandled` (never sees the decision).
- **18.2 Actor and cluster metrics** (`ch18-s02`): slow recoveries, replies to timed-out Asks going nowhere. `ActorShellMetrics` (actor-system extension), `DeadLetterMetricsListener`, `LifecycleMetricsListener`, `ShardStatsPoller`. Deliberately omits mailbox depth.
- **18.3 Testing metrics** (`ch18-s03`): parallel tests hear each other. `MetricCollector<T>`, `tests/Ohmline.Telemetry.Tests/MetricTests.cs`, `NodeMetricTests` for wiring. Against plain `MeterListener`.
- **18.4 Logs that correlate** (`ch18-s04`): finding a support ticket's trace id in logs. `AddAkkaTraceCorrelation()`, `[LoggerMessage]` in `ChargingLog`/`GatewayLog`, `LogCorrelationTests`. Against `_log.Info("{0} ...")` and filtering by `Ohmline.Charging` category.
- **18.5 Health checks** (`ch18-s05`): the 07:41 failover. `/health/live`, `/health/ready`, `WithConnectivityCheck()`, `HealthTests`, `HealthTagsTests`. Against: journal actor's health check (stays `Healthy` with PostgreSQL down); journal in liveness (all nodes restart, all entities recover at once); `Akka.HealthCheck*` packages.
- **18.6 .NET 11 AddTracing** (`ch18-s06`): can a noisy span source be switched off by rules? ADR 0013, five `AddTracingTests`. Keeps static sources; `DisableTracing` does not reach the OpenTelemetry SDK; factory sources die with their container.
- **18.7 Local production-shaped telemetry** (`ch18-s07`): somewhere to query, alert, commit dashboards. OpenTelemetry Collector, Prometheus 3, Grafana, `compose.yaml`, `collector-config.yaml`, `ohmline-charging.json`. Against Prometheus scrape exporter package (beta); all-in-one LGTM never for production.
- **18.8 Petabridge.Cmd** (`ch18-s08`): asking the running cluster questions without letting anyone down it. Bound to 127.0.0.1; `OperatorCommandsTests`; `docs/runbooks/operator-commands.md`. Against default `0.0.0.0:9110` with no authentication.
- **18.9 SLOs** (`ch18-s09`): drivers waiting over a minute. Histogram `ohmline.charging.journey.time_to_energy_flow`, `ChargingJourneyActor.Measure`, `alerts/ohmline-slo.yaml`. Wrong first attempt: without `or vector(0)`, alerts stayed inactive through a total outage (found by a manual test).

## 3. Facts a scene may cite

- 18.1: 3 aggregate types, 20 command types, 15 refusal reasons, at most 900 combinations. Reasons: `ReservedForAnotherToken`, `ConnectorUnavailable`, `NotRegistered`, `UnknownConnector`. Wrong branch: 20 charge points give 20 series (main: 1 series of 20). Energy buckets 1,2,5,10,20,30,40,60,80,120. 15 files, 624+/29-; 4 filtered tests; 2,180 tests; 556 on the branch. Site tag exercise: about 300 sites.
- 18.2: Akka.NET 1.5.76; shard poll every 30 s; `Dropped`, `SuppressedDeadLetter` not counted; 2,185 tests.
- 18.3: `Microsoft.Extensions.Diagnostics.Testing` 11.0.1; `WaitForMeasurementsAsync` without a TimeSpan hung the run; test command `ReserveConnector`, token `04A2B3C4D5E6F7`, reason `NotRegistered`; CS0121; 2,191 tests.
- 18.4: event ids 1001 (`RemoteStartLogged`), 1011 (`JourneyAbandoned`), gateway 2001-2009; category `Akka.Actor.ActorSystem`; test Ask timeouts 20 s; 2,195 tests.
- 18.5: ready goes 200 to 503, live stays 200; log names `Akka.Persistence.Sql.Journal.sql.Connectivity`; Billing has no `ready` check yet; 2,197 tests.
- 18.6: SDK 11.0.100, OpenTelemetry 1.21.0 (1.22.0-rc.1 changes Simple export); CS1061; 2,202 tests.
- 18.7: images `otel/opentelemetry-collector-contrib:0.142.0`, `grafana/otel-lgtm:0.39.0`; node port 5180; three reserves of connector 9 give count 3, `UnknownConnector`; Grafana admin/admin, port 3000; Prometheus 9090; 14 panels; series `ohmline_charging_commands_rejected_total`, `ohmline_site_energy_allocation_utilization_ratio`; "November 2026" (exporter still beta).
- 18.8: Petabridge.Cmd 1.5.2; ports 9110-9112 nodes, 9120 gateway; `pbm 127.0.0.1:9110 cluster show` reports `Count: 1 nodes`; `cluster leave`, `cluster down-unreachable`; `FATAL. petabridge.cmd host failed to bind`; 2,203 tests.
- 18.9: `POST /journeys` answers in 4 ms; `JourneyStarted` to `EnergyFlowStarted`; SLO 99% within 60 s over 28 days; token refused or hold declined counts neither way; charger never answering is bad; timeout 120 s `energy-flow-timed-out`; wait buckets 5,10,15,20,30,45,60,90,120,180; outcome is `energy-flowing` or one of six abandon reasons; burn 14.4 over 1h and 5m pages (`TimeToEnergyFlowBudgetBurningFast`, 2% of budget in an hour, gone in about two days); 6x over 6h opens a ticket; burn 10 means 10% failing, gone under three days; manual check: `no-reply` after 60.15 s, second failure fired both alerts; `promtool` 6 rules; 2,206 tests; recovered journey records 42 s. ADR 0009 makes instrument names durable: a rename "breaks no build" but empties a panel and disables an alert.

## 4. Exercises

1. Choose how to show utilization per site (site tag, site kind, or live board).
2. Give Billing a database readiness check and test.
3. Turn projection lag into a gauge with a five-minute stall alert.
4. Remove the `ready` tag from connectivity checks and watch the health test fail.
5. Delete `or vector(0)` and watch the alert stay quiet during total failure.

## 5. Unnamed people

- The operations lead: opening, 18.9, exercises 1.
- "Someone" who proposes charge-point id tags: opening.
- Drivers: opening, 18.9.
- "An operator" asking the cluster questions: 18.8.
- "People" who ask for mailbox depth: 18.2.
- "Ohmline's people" whose words are the refusal reasons: 18.1. Site Energy (team/context) wants the fullest-site number on the wall: 18.1.
- The support ticket (Chapter 17) is referenced in 18.4; no person named.

## 6. Knowledge state

New here: metric, time series, cardinality and budget; observable gauge; dead-letter, lifecycle and shard metrics; why mailbox depth misleads; `MetricCollector<T>`; log trace correlation with Akka's logger actor; `[LoggerMessage]`; liveness vs readiness; connectivity check vs journal-actor check; limits of `AddTracing`; Collector and PromQL naming; Petabridge.Cmd exposure; SLI, SLO, error budget, burn rate.

Depends on: 4.2 (pivotal events), 7.4 (error union), 10.1/10.5 (MEL logging, stash), 11.1/11.3 (recovery time, permits), 12.6 (duplicate commands), 13.8 (site live board), 14.3 (projection lag), 15.2/15.5 (abandon reasons, timeout), 17 (IMeterFactory, spans, Aspire, OnMessageHandled, support ticket). Kubernetes is forward (21).

## 7. Story openings

1. The Monday failover, green `/health` and the lead's 08:15 questions; an argument over "we were healthy". Precedes 18.5 or the whole chapter (18.1-18.2 first in book order).
2. The "drill down" request lands, or the tripled bill arrives; someone defends ids as tags. Precedes 18.1-18.3.
3. A support ticket or post-failover hunt where log lines have no trace id and filtering by namespace returns nothing. Precedes 18.4 (and 18.6 on noise).
4. Someone wants a look inside the cluster from their desk, and notices port 9110 is open to the network with `cluster down-unreachable` available. Precedes 18.7-18.8.
5. Operations wants to be paged for every slow charge (or nobody was paged in an outage); dispute over whose fault a declined card is. Precedes 18.9.

## 8. Cuttable prose

Could be carried by story: opening two paragraphs and the bridge sentence; 18.1 "Questions about many charges" examples (keep definitions); 18.2 "What the runtime was doing"; 18.4 the first sentence of "Written later"; 18.9 "The wait a driver feels" first paragraph; the anecdote of `or vector(0)` (keep the rule); summary restates.

Must stay: cardinality definition and budget rule (18.1); gauge limits after rebalance; mailbox-depth reasons, `max` not `sum`, cost of actor telemetry (18.2); the four test traps (18.3); logger-actor mechanism, processor order, category filtering (18.4); liveness/readiness definitions, journal-check trap, deprecation warning (18.5); ADR 0013 conditions and test findings (18.6); name translation and production caveats (18.7); security warning and bind-failure behaviour (18.8); SLI/SLO/budget/burn definitions, what counts as bad, alert thresholds (18.9); all Try it blocks and code.
