# Digest: Chapter 17, Tracing Through the Mailbox

## 1. Opening hook

"At 07:52 a bus driver at the depot taps "Start charging" for connector `OHM-SLC-0042/1`. The app shows "Starting…", and two minutes later "Could not start". The driver moves to the next connector, which works, and the bus leaves late. By 09:00 support has a ticket: "start failed at 0042/1, no reason shown"."

No day or date. Roles: a bus driver, support, "the on-call engineer". The engineer turns on ASP.NET Core tracing and finds the start's trace: "It is one span long: `POST /journeys`, answered `202 Accepted` in 4 ms." Everything that decided the outcome happened in actors: the edge asked the charge point, a journey locked the token and asked Site Energy for power, placed a hold through a port, sent `RemoteStart` towards the charger, and "a timer finally gave up". Some ran on another node; all went through a mailbox. "The logs are there, thousands of lines from three processes, and nothing joins the ones about this start."

Defect: the trace stops at the first mailbox. The chapter never says why that start failed.

Starting point: `ch16-s10` (integrated system with contract tests).

## 2. Sections

- **17.1 Signals in .NET; observability as a port** (`ch17-s01`): where telemetry code may live (not domain; `Decide` stays pure). BCL `ActivitySource`/`Meter`/`ILogger`; one source and meter per context, e.g. `ChargingDiagnostics` (`Ohmline.Charging`), plus `Ohmline.ActorShell`; Billing and Device Gateway keep theirs in the host. Argues against one per actor class (every new actor is a config change) or one for all (switch useless). .NET 11 `AddTracing` not adopted.
- **17.2 Wiring OpenTelemetry into ServiceDefaults** (`ch17-s02`): one adapter for three hosts (`Ohmline.Node`, `Ohmline.DeviceGateway`, `Ohmline.Billing`); `ConfigureOpenTelemetry`, `AddSource("Ohmline.*")`, resource attributes, OTLP only if endpoint set, probe filter, Aspire dashboard. Warns: "a source that is not listened to records nothing, and nothing warns you"; the Aspire template's `AddSource(ApplicationName)` would never match.
- **17.3 Why traces stop at the mailbox** (`ch17-s03`): a journey's trace ends at 202. `Activity.Current` is `AsyncLocal`; `Tell` copies no execution context. `MailboxLosesTraceTests`. Argues this is not a missing registration and not a fault in Akka.NET.
- **17.4 A W3C trace envelope** (`ch17-s04`): trace becomes data: `TraceEnvelope`, `TellTraced`/`AskTraced`, extractor unwraps, `TraceEnvelopeSerializer`, golden file. Rejects a `TraceParent` property on every command, and a general serializer writing CLR type names (ADR 0007). Finding: request activities exist even unlistened, so tests got envelopes too.
- **17.5 Consumer spans in AroundReceive** (`ch17-s05`): the driver's command finally gets a span per actor: `TracedPersistentActor`, `TracedReceiveActor`, `ConsumerSpans`. First wrong result: two spans for one message (stashed during recovery). Async-handler caveat.
- **17.6 Stash, persist and the double count** (`ch17-s06`): three commands can make five passes; detect whether a handler ran (`_handlerInvoked`), rename to `stash ...`. Callbacks (including the edge reply) fell out of the trace: `PersistAllTraced`, `WriteSpans`, `persist`/`apply`/`persisted`.
- **17.7 Parents versus links** (`ch17-s07`): projections, journey timers and charger WebSocket must not be children. Rule: parent when the work answers someone in the same request, link when it runs on its own schedule. Conversation id = journey id. Two bugs: traced timer messages arrived inside `TimerScheduler+TimerMsg` and went unhandled (`LinkTests` caught it); enveloped events were never tagged, so invisible to every projection (`TraceEnvelopeTagger`, `TracedEventTagger`), after a first version using `FirstOrDefault` on the struct `Tagged` failed every untagged write with `ArgumentNullException`. `ProjectionSpans`, `FrameSpans`.
- **17.8 Testing traces** (`ch17-s08`): does a real node export one trace from HTTP request to journal row? `TracedNode`, `TraceShapeTests`, in-memory exporter, Testcontainers PostgreSQL. Argues against asserting durations or total span counts.
- **17.9 Buy versus build: Phobos** (`ch17-s09`): ADR 0012 keeps manual tracing, lists gaps, re-evaluation triggers, eight purchase questions.

No `wrong/` tags.

## 3. Facts a scene may cite

- 07:52, 09:00, two minutes, connector `OHM-SLC-0042/1`, `202 Accepted` in 4 ms, three processes (intro).
- 17.1: seven sources. `ch17-s01`: 14 files, 382 insertions, 2,121 tests.
- 17.2: five OpenTelemetry 1.21.0 packages; `/health`, `/alive` filtered; `ServiceDefaultsTelemetryTests`; services `node`, `gateway`, `billing`; 2,126 tests. Dashboard not inspected.
- 17.3: `Given_a_span_when_a_message_is_told_then_the_actor_sees_no_current_activity`; `SpanRecorder`; 2,129 tests.
- 17.4: serializer 9100, manifest `ohmline.trace-envelope.v1`; contexts 9101 to 9104; `charging.get-charge-point-status.v1`; extractor `NumberOfShards = 100`; 27 files; 2,148 tests. Ship reader before writer (section 20.2).
- 17.5: span names `process ChargePointActor`, kind CONSUMER, `messaging.system.name` = `akka`; 2,156 tests.
- 17.6: up to five passes for three commands; `StashAndPersistTests` waits for at least two `stash Meter` spans, expects three handled and three `process Meter`; 2,159 tests.
- 17.7: `SessionEnded` read a second after the write or days later in a rebuild; `JourneyTimerElapsed`; `journey-session-relay-v1`; `POST /holds/{id}/capture`; `receive ocpp`; `TokenLocked` reply runs in no span; 22 files, 803 insertions; 2,169 tests.
- 17.8: ask timeout 20 s vs production 5 s; journal row identifier 9100; `process IdTokenActor`; 2,172 tests.
- 17.9: Phobos release notes read 2026-11-04; 2.12.1 (2026-08-27), Akka.NET 1.5.71; needs a licence, private Sdkbin feed; not compiled; `ch17-s09` 3 files, 107 insertions, docs only.

## 4. Exercises (do not solve in the story)

1. Whether to trace replies (the gap after `TokenLocked`).
2. Why the timer link test warms up `Alarm` and waits for `Rang`, and uses `SingleAsync` by trace id.
3. Carry the trace through `PipeTo` in `ChargingJourneyActor.Pipe`, with a test.
4. Change `AddSource` to application name and see which test fails.
5. Remove `AddTraceEnvelopeTagger<TracedEventTagger>()` and observe the projection-link test fail.

## 5. Unnamed people

- "a bus driver at the depot" (intro); "the driver's phone" (17.7).
- "support" (intro).
- "The on-call engineer" (intro).
- "an operator" (17.1, 17.8).

## 6. Knowledge state

New here (unknown to a character beforehand): span/trace/`Activity`; `ActivitySource`/`Meter`; OpenTelemetry SDK, OTLP, resource; `Activity.Current` as `AsyncLocal` not crossing mailboxes; W3C `traceparent`; Envelope Wrapper; CONSUMER spans and `AroundReceive`; stash double pass visible in telemetry; retroactive persist spans; span links vs parents; Correlation Identifier/conversation id; whole-trace tests; Phobos.

Depends on: Ch 2 (`PipeTo`, 2.8), 5 (bounded contexts, package-free domain), 10 (actor shell, decider, `PersistAll` stash, serializer manifests, ADR 0007), 12 (ServiceDefaults, AppHost, sharding extractor, `WebApplicationFactory`), 14 (projections), 15 (journey, timers, session id = journey id), 16 (gateway, Billing, feed). Forward references: 18 (metrics, logs, 18.7 stack), 19.8 (phone), 20.2 (rollout order), 21 (MinVer).

## 7. Story openings

1. The 09:00 ticket: support wants a reason, the on-call engineer has a one-span trace; someone insists "just add the SDK". Precedes 17.1 to 17.2.
2. SDK wired, demo still shows `POST /journeys` with nothing under it; argument over blaming Akka or missing registration. Precedes 17.3 to 17.4. A variant: someone proposes adding `TraceParent` to `StartCharging`.
3. A dashboard or count disagrees: more `process` spans than commands, and replies missing from traces. Precedes 17.5 to 17.6.
4. After traced events ship, a read screen stops updating (untagged events) or a traced timer silently does nothing, or a trace stretched over days. Precedes 17.7.
5. Deadline/budget: a manager asks why not buy Phobos, or whether it can be proved on a real node before release. Precedes 17.8 to 17.9.

## 8. Cuttable prose

Can be carried by a scene:
- Intro incident and "this chapter makes them visible" paragraph.
- 17.1 opening motivation for domain purity; closing restatement.
- 17.2 "The sources exist, and nothing listens to them".
- 17.3 "The trace that ends at 202" narration and "What this means" (partly).
- 17.4 and 17.5 first motivating sentences.
- 17.7 the three-places paragraph's motivation; the bug stories (timer, `Tagged`) could be dramatized, keeping the technical explanation and Warning.
- 17.9 opening "a few hundred lines and four surprises".

Must stay:
- 17.1 port/adapter definition, signal table, span/trace definitions, naming rationale, version note.
- 17.2 pipeline explanation, wildcard rule, exporter and sampler behaviour, notes.
- 17.3 the `AsyncLocal`/execution-context explanation.
- 17.4 Envelope Wrapper trade-off, `Wrap` rules, extractor and serializer rules, ship-reader-first warning.
- 17.5 messaging conventions, low-cardinality rule, async note.
- 17.6 two-pass and callback mechanics.
- 17.7 parent/link rule, tagger composite, struct warning.
- 17.8 "What to assert".
- 17.9 gaps list, triggers, criteria table, unconfirmed-claims caveats.
- All code, diagrams, Try it blocks, Summary, Exercises
