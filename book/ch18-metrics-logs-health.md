# Chapter 18. Metrics, Logs, Health Checks and Dashboards

> **In this chapter you will:**
>
> - record commands, refusals by error case, sessions and energy in kWh, with every tag value drawn from a list the code names;
> - count dead letters, actor lifecycles, recovery times and shard sizes, and explain why mailbox depth is left out;
> - assert on metrics with `MetricCollector<T>` and prove that an actor's log carries its trace id;
> - separate liveness from readiness, so a database outage takes a node out of rotation without restarting it;
> - run a Collector, Prometheus 3 and Grafana locally, and bind Petabridge.Cmd to loopback;
> - derive a "time to energy flow" SLO from journey events and alert on its error budget.

> **Starting point:** `ch17-s09`, the traced system with ADR 0012, from Chapter 17.
>
> ```bash
> git checkout ch17-s09
> ```

::: story

## The story: Tripled

The last Monday of March I have from the back of the west garage's move sheet, which Doug kept, and from Doug, who tells a thing once and in order. I was twenty minutes away, at my desk.

Doug had the depot office to himself. Rachel was out among the buses, every bus on the morning shift was plugged in, and the move sheet lay in front of him unsigned. The garage was to leave the old system the following week. The sheet was ours, one page for each site, with a line at the bottom for Doug's name. I had put the line there myself. I thought of it as a courtesy.

At 07:41 the depot's PostgreSQL failed over, and for ninety seconds the journal could not write. Doug knew none of that. What Doug got was a driver in the doorway.

"It won't start."

Doug looked up at the clock. "07:41," he said. "A minute late." Then he phoned Matt.

Nothing had paged Matt, so Matt had to go and look. He found three nodes, each answering `/health` with `Healthy`. Each was a member of the cluster, and that was all the check asked. So every "start charging" went on being sent to all three, and timed out there.

By 08:15 Doug had turned the sheet over and written three questions on the back, and he had Matt, Kevin and Janet on the speaker to hear them. How many drivers waited more than a minute for energy? Which refusals went up, and for what reason? Is any site at its power limit now?

Matt could show him any one driver's trace. He could not give him a count.

"Then I'm not signing," Doug said. "Answer me those three for the depot, and I'll sign for the garage."

Janet said the garage was in a plan.

"I've been in two plans. Neither of them asked me anything. This one asked, on a form, so I'm answering."

She asked what would get him answers soonest, and he said the charge point's id on every counter. Matt said no. Every id was one more thing stored for us and billed for, at three hundred sites, and he couldn't give her a figure. Janet had a cost with no figure on it and a garage to move. She gave Doug the ids.

I heard all this before ten, from Kevin and then from Janet, and I spent the rest of the morning composing things to say to Doug. Some of them were good. One had the word "courtesy" in it. Kevin's view, which I had not asked for, was that in two rewrites nobody had ever handed Doug anything he could refuse on, and that I ought to be pleased. I was not yet pleased. After lunch I got hold of the three questions and tried to answer them myself, for the depot, from my own desk, with everything we had built since September open in front of me. I began with the first because it looked the easiest. I could open one driver's trace and say how long that driver had waited. To say how many had waited more than a minute I would have had to open every trace from that morning and keep a tally, and I had actually found a pencil before I saw what I was doing. The other two were no better. I couldn't answer one.

So the garage stayed on the old system, and Matt put the ids on, and for four weeks I didn't look at the date on my own plan.

On the last Monday of April the trees along our street were in blossom, and somebody had propped the stairwell door open. From Matt's corner we heard two people coming down from the floor above, and one of them was in no hurry.

Janet came in first, with a printed invoice. Russ had initialed it at the top. I had never seen him on our floor before. He came no further into the corner than he needed to and stopped a pace behind Janet's shoulder, like a man who has come to watch something be read.

"The metrics bill," Janet said. "It's three times last month's."

She laid it on Matt's desk. I looked at the initials and thought about the drawer upstairs with the quote in it. A bill that triples is the kind of thing that gets a drawer opened.

Doug was there already. He had been in that corner most Mondays since he got his ids, reading whatever Matt would show him. He didn't wait to be asked.

"I can tell you how many commands `OHM-SLC-0042` took last Tuesday. It wasn't one of my questions."

"'Every counter' took in the sessions' counters," Matt said. "A session has a new id each time somebody charges."

"So it goes up when I install a charger."

"It goes up when a bus plugs in."

Doug held out his hand. Janet gave him the invoice, and he read it the way he reads anything, from the top to the bottom, and the bottom of an invoice is an address. Five of us stood and waited while Doug read the address.

I thought he would defend them. He had asked for those ids in front of Janet, over Matt's no, and he had lived with them for four weeks.

"Take them off," he said. "I asked for the wrong thing. You gave it to me, and I still can't say how many drivers waited." He held the page out past Janet, to Russ. "The garage stays where it is."

"Thank you," Russ said. He said it to Doug. Then he folded the invoice once, lengthwise, put it in his inside pocket and went back up the stairs.

I had been braced for him to turn to me. He remembers what I said the last time better than I do. He hadn't looked at me at all, and I minded that too.

Janet stayed where she was. "You told me no," she said to Matt.

Matt nodded. He made nothing of it. I would have found that difficult.

"So what do I count by?" Doug said.

Matt took a moment over it. "Something with a list that ends."

"The refusals end," Kevin said. "Every reason we can refuse a charge has a name in the code. `ReservedForAnotherToken`. `ConnectorUnavailable`."

Doug tried them over, slowly. "Reserved for another token. Connector unavailable." He sounded faintly put out. "I say those. With spaces."

"How many are there?" Matt asked.

Kevin could have guessed. I could have, and I would have. He picked up his pencil and went to count them.

:::

## 18.1 Domain metrics with a cardinality budget

### Questions about many charges

A **metric** is a number measured over time and stored as **time series**, one per distinct combination of tag values. A backend such as Prometheus indexes, stores and bills each separately. The number of series is the metric's **cardinality**: at most, the product of the tags' value counts.

Three aggregate types, twenty command types and fifteen refusal reasons give at most 900 series. Used as a tag, an id would add new series with every charger or session, so Ohmline keeps a **cardinality budget**: every tag value comes from a short list the code names, and ids go on spans and in logs.

### The domain already names the reasons

The cases of `Decide`'s error union (section 7.4), such as `ReservedForAnotherToken`, are a compiler-checked closed set, so they make cheap tags. Evans wants the ubiquitous language exercised ["relentlessly in all communication within the team and in the code"](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=11) (Evans, [*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), 2003, ch. 2 "Communication and the Use of Language", section "Ubiquitous Language"; the wording is from his *Domain-Driven Design Reference*, 2015, p. 4), dashboards included. The [core subdomain](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch01.html) (Khononov, *Learning Domain-Driven Design*, 2021, ch. 1 "Analyzing Business Domains", section "Types of Subdomains") gets panels in its own unit, kWh.

Tag `ch18-s01` adds `ChargingMetrics`, on the meter from the host's `IMeterFactory` (section 17.1):

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Diagnostics/ChargingMetrics.cs @ ch18-s01
public sealed class ChargingMetrics
{
    public const string Commands = "ohmline.charging.commands";
    public const string CommandsRejected = "ohmline.charging.commands.rejected";
    public const string SessionsStarted = "ohmline.charging.sessions.started";
    public const string EnergyDelivered = "ohmline.charging.energy.delivered";
    // ...
    private static readonly double[] EnergyBoundaries = [1, 2, 5, 10, 20, 30, 40, 60, 80, 120];
    // ...
    public ChargingMetrics(IMeterFactory meters)
        : this(ChargingDiagnostics.CreateMeter(meters))
    {
    }

    private ChargingMetrics(Meter meter)
    {
        _commands = meter.CreateCounter<long>(
            Commands, "{command}", "Commands decided by Charging's aggregates");
        _rejected = meter.CreateCounter<long>(
            CommandsRejected, "{command}", "Commands refused by a rule, by reason");
        _sessionsStarted = meter.CreateCounter<long>(
            SessionsStarted, "{session}", "Charging sessions started");
        _energyDelivered = meter.CreateHistogram(
            EnergyDelivered,
            "kWh",
            "Energy delivered per charging session",
            tags: null,
            new InstrumentAdvice<double> { HistogramBucketBoundaries = EnergyBoundaries });
    }
```

The bucket boundaries advise the exporter, whose defaults, made for milliseconds, are too coarse for useful percentiles. `Decided` enforces the budget:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Diagnostics/ChargingMetrics.cs @ ch18-s01
public void Decided<TEvent, TError>(
    string aggregateType, object command, Result<ImmutableArray<TEvent>, TError> decision)
{
    var tags = new TagList
    {
        { AggregateTag, aggregateType },
        { CommandTag, MessageNames.Of(command) },
    };
    _commands.Add(1, tags);
    if (decision is Err<TError> { Error: { } error })
    {
        tags.Add(ReasonTag, MessageNames.Of(error));
        _rejected.Add(1, tags);
    }
}
```

`MessageNames.Of` (section 17.5) unwraps a union to its case name.

### Recorded by the shell

`DeciderActor`, not the decider, calls a new hook, `OnDecided`, once per decided command:

```diff
# git diff ch17-s09 ch18-s01 -- src/Ohmline.ActorShell/Deciders/DeciderActor.cs
@@ -242,7 +253,9 @@ public abstract class DeciderActor<TDecider, TState, TCommand, TEvent, TError>
             return;
         }
 
-        switch (TDecider.Decide(State, command, DecisionContext.From(_clock)))
+        var decision = TDecider.Decide(State, command, DecisionContext.From(_clock));
+        OnDecided(command, decision);
+        switch (decision)
         {
             case Ok<ImmutableArray<TEvent>> { Value.IsEmpty: true }:
                 replyTo.Tell(Accepted(command, LastSequenceNr));
```

It is skipped on recovery and for duplicate commands (section 12.6). Each Charging actor overrides it with `_metrics.Decided(TypeName, command, decision)`. Sessions are counted in `OnEventApplied`, which runs only for new events, so a recovered session is not counted twice:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Sessions/ChargingSessionActor.cs @ ch18-s01
protected override void OnEventApplied(SessionEvent @event)
{
    switch (@event)
    {
        case SessionStarted:
            _metrics.SessionStarted();
            break;
        case SessionEnded ended:
            _metrics.SessionEnded(ended.EnergyDelivered);
            Passivate();
            break;
    }
}
```

### A gauge with no site in it

Site Energy reports its fullest site's utilization with an **observable gauge**, read through a callback when the exporter collects:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Actors/Diagnostics/SiteEnergyMetrics.cs @ ch18-s01
public void Budgeted(SiteId site, SitePowerBudgetState state)
{
    if (state.Value is Configured configured)
    {
        var capacity = configured.EffectiveCapacity.Kilowatts;
        _utilization[site] = capacity > 0
            ? (double)(configured.Allocated.Kilowatts / capacity)
            : 1.0;
    }
}

private IEnumerable<Measurement<double>> ObserveUtilization() =>
    _utilization.IsEmpty ? [] : [new(_utilization.Values.Max())];
```

The site is never a tag. Each node reports its own maximum, so queries take `max` across nodes. A passivated budget's figure stays and is still true, but after a shard rebalance the site's old node reports a stale figure until it restarts.

> **Anti-pattern: high-cardinality metric tags.** Branch `wrong/ch18-s01-high-cardinality-tags` adds the persistence id as `aggregate.id` to the command counters. Its test `Demonstrates_entity_ids_as_tags_make_a_series_per_charge_point` registers twenty charge points and asserts twenty series of one measurement each, where `main` has one series of twenty. In production, every charge point, session and listing becomes a series that the backend keeps until its retention period expires.

> **Try it**
>
> ```bash
> git checkout ch18-s01
> git diff ch17-s09 ch18-s01 --stat
> git diff ch17-s09 ch18-s01 -- src/Charging/Ohmline.Charging.Actors/Diagnostics
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*ChargingMetricsTests"
> git checkout wrong/ch18-s01-high-cardinality-tags
> dotnet test --project tests/Ohmline.Charging.Actors.Tests
> ```
>
> The diff shows `15 files changed, 624 insertions(+), 29 deletions(-)`. The filtered run reports `total: 4, failed: 0`, and a full solution run at the tag reports 2,180 tests passing. On the branch, all 556 tests in the project pass, including `Demonstrates_entity_ids_as_tags_make_a_series_per_charge_point`, which asserts the twenty series.

## 18.2 Actor and cluster metrics

### What the runtime was doing

Akka.NET 1.5.76 has no built-in meter. Tag `ch18-s02` builds instruments from the actor system's event stream and sharding statistics, tagged only by actor, message or shard type.

### Mailbox depth, left out

Ohmline does not record mailbox depth. Reading it means casting the actor's context to `ActorCell`, an Akka.NET implementation detail, and tracking thousands of entities is costly. It also misses commands waiting in a persistent actor's internal stash while a write is in flight; the `stash` spans (section 17.6) measure those.

### One set of instruments per actor system

An **Akka.NET extension** is an object created once per actor system that any actor can look up, so no actor constructor needs an `IMeterFactory`. `ActorShellMetrics` finds the factory in the container Akka.Hosting supplies; an actor system without a container, as in a TestKit test, gets its own meter:

```csharp
// File: src/Ohmline.ActorShell/Telemetry/ActorShellMetrics.cs @ ch18-s02
/// <summary>The actor system's shell metrics, made the first time it is asked for.</summary>
public static ActorShellMetrics For(ActorSystem system) =>
    system.WithExtension<ActorShellMetrics, Provider>();
// ...
private sealed class Provider : ExtensionIdProvider<ActorShellMetrics>
{
    public override ActorShellMetrics CreateExtension(ExtendedActorSystem system) =>
        system.Settings.Setup.Get<DependencyResolverSetup>() is { HasValue: true } setup
        && setup.Value.DependencyResolver.GetService<IMeterFactory>() is { } meters
            ? new ActorShellMetrics(meters)
            : new ActorShellMetrics(new Meter(ActorShellDiagnostics.MeterName));
}
```

`DeciderActor` records its recovery time from its start, including any wait for a recovery permit (section 11.3).

### Dead letters, lifecycles and shards

A **dead letter** is a message that reached no actor, such as a reply to an asker that gave up. Akka.NET logs only the first few; the event stream publishes all:

```csharp
// File: src/Ohmline.ActorShell/Telemetry/DeadLetterMetricsListener.cs @ ch18-s02
public sealed class DeadLetterMetricsListener : ReceiveActor
{
    public DeadLetterMetricsListener(ActorShellMetrics metrics) =>
        Receive<DeadLetter>(letter => metrics.DeadLetter(letter.Message));

    protected override void PreStart() =>
        Context.System.EventStream.Subscribe<DeadLetter>(Self);

    protected override void PostStop() => Context.System.EventStream.Unsubscribe(Self);
}
```

`SuppressedDeadLetter` and `Dropped` are expected losses, so they are not counted. `Subscribe<T>` needs `using Akka.Event;`, or the compiler reports CS0308. `LifecycleMetricsListener` counts `ActorStarted`, `ActorStopped` and `ActorRestarted`, which Akka.NET publishes when `akka.actor.telemetry.enabled` is on, for Ohmline's types only. A type whose starts keep exceeding its stops is leaking actors; one that restarts is failing.

`ShardStatsPoller` asks each shard region for cluster-wide statistics every 30 s:

```csharp
// File: src/Ohmline.ActorShell/Telemetry/ShardStatsPoller.cs @ ch18-s02
private void PollRegions()
{
    var sharding = ClusterSharding.Get(Context.System);
    var timeout = _interval / 2;
    foreach (var typeName in sharding.ShardTypeNames)
    {
        sharding.ShardRegion(typeName)
            .Ask<ClusterShardingStats>(new GetClusterShardingStats(timeout), _interval)
            .PipeTo(Self, success: stats => new Polled(typeName, stats));
    }
}
```

Every node reports the same totals, so queries take `max`, not `sum`. A region appears in the figures only after one of its shards is allocated. Actor telemetry costs one event-stream message per actor start and stop, so measure first on nodes with many short-lived entities.

> **Try it**
>
> ```bash
> git checkout ch18-s02
> git diff ch18-s01 ch18-s02 --stat
> git diff ch18-s01 ch18-s02 -- src/Ohmline.ActorShell/Telemetry
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `12 files changed, 565 insertions(+), 2 deletions(-)`. The run reports 2,185 tests and no failures, among them `Given_an_actor_that_starts_fails_and_stops_then_each_is_counted_by_type` and `Given_charge_points_in_their_region_then_the_gauges_count_them_by_type`.

## 18.3 Testing metrics

### Parallel tests, one process

xUnit runs test classes in parallel in one process, and a plain `MeterListener` hears all their meters. Meters made by an `IMeterFactory` carry the factory as their `Scope`. Tag `ch18-s03` uses that: `MetricCollector<T>` from `Microsoft.Extensions.Diagnostics.Testing` 11.0.1 listens to one instrument of one factory's meters.

Each test builds its own container:

```csharp
// File: tests/Ohmline.Telemetry.Tests/MetricTests.cs @ ch18-s03
private static ServiceProvider Host() =>
    new ServiceCollection()
        .AddMetrics()
        .AddSingleton<ChargingMetrics>()
        .AddSingleton<SiteEnergyMetrics>()
        .BuildServiceProvider();
```

The collector listens to that container's factory:

```csharp
// File: tests/Ohmline.Telemetry.Tests/MetricTests.cs @ ch18-s03
[Fact]
public async Task Given_a_refused_command_then_the_collector_has_it_with_its_reason()
{
    using var refused = new MetricCollector<long>(
        Meters, ChargingDiagnostics.MeterName, ChargingMetrics.CommandsRejected);
    var chargePoint = Sys.ActorOf(ChargePointActor.Props(
        Charger, _clock, _host.GetRequiredService<ChargingMetrics>()));

    await chargePoint.Ask<CommandRejected>(
        new ReserveConnector(CommandId.New(_clock), Charger, 1, new("04A2B3C4D5E6F7")),
        Patience,
        Ct);

    var measurement = refused.LastMeasurement.ShouldNotBeNull();
    measurement.Value.ShouldBe(1);
    measurement.MatchesTags(
            Tag(ChargingMetrics.AggregateTag, ChargePointActor.TypeName),
            Tag(ChargingMetrics.CommandTag, nameof(ReserveConnector)),
            Tag(ChargingMetrics.ReasonTag, "NotRegistered"))
        .ShouldBeTrue();
}
```

`EvaluateAsCounter()` adds up a counter's measurements, `Instrument` exposes a histogram's unit and bucket advice, and `RecordObservableInstruments()` reads a gauge. Avoid four traps:

- `WaitForMeasurementsAsync(count, CancellationToken)` waits forever if nothing arrives. Use the `TimeSpan` overload.
- `MatchesTags(new(...), ...)` with target-typed `new` is ambiguous (CS0121). Use a `Tag(key, value)` helper.
- `ActorRefs.Nobody.Tell(...)` produces no dead letter. Tell a stopped actor instead.
- The constructor's first parameter is `object meterScope`: pass the factory.

Unit tests do not prove the wiring; `NodeMetricTests` does, by posting a charge point to the real node over HTTP.

> **Try it**
>
> ```bash
> git checkout ch18-s03
> git diff ch18-s02 ch18-s03 --stat
> git diff ch18-s02 ch18-s03 -- tests/Ohmline.Telemetry.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 259 insertions(+), 1 deletion(-)`. The run reports 2,191 tests and no failures, among them `Given_two_hosts_in_one_process_then_each_collector_sees_only_its_own`.

## 18.4 Logs that correlate

### Written later, on another thread

Akka.NET's `ILoggingAdapter` publishes a log event to a **logger actor**, which writes it later on another thread, when the `process` span (section 17.6) is no longer `Activity.Current`. Akka.Hosting routes these logs into `Microsoft.Extensions.Logging` (MEL), capturing the `ActivityContext` at the log call. `AddAkkaTraceCorrelation()`, added to the node and gateway at tag `ch18-s04`, registers a processor that stamps it onto the exported record:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch18-s04
// Akka.NET logs from a logger actor, later and on another thread, so each log keeps the trace
// that was current when it was written, and this stamps it on the record (section 18.4). Ahead
// of the service defaults, so it runs before every exporter they add.
builder.Logging.AddOpenTelemetry(logging => logging.AddAkkaTraceCorrelation());
builder.AddServiceDefaults();
builder.Services.AddOhmlineReadModels(builder.Configuration);
builder.Services.AddJourneyPorts(); // Billing, and the Device Gateway's charge points.
builder.Services.AddGridOperator(builder.Configuration); // Northgate's signals, if enabled.

builder.Services.AddAkka("ohmline", akka => akka
    .ConfigureLoggers(loggers =>
    {
        loggers.ClearLoggers();
        // Akka.NET logs through Microsoft.Extensions.Logging, every one under the category
        // Akka.Actor.ActorSystem, whatever actor wrote it (section 18.4).
        loggers.AddLoggerFactory();
    })
```

Processors run in registration order, so this one is added before any exporter. The diagram follows one log line:

```mermaid
sequenceDiagram
    participant H as ChargePointActor (process span)
    participant A as ILoggingAdapter
    participant L as Akka logger actor
    participant M as ILogger (Akka.Actor.ActorSystem)
    participant P as AkkaTraceContextProcessor
    participant E as OTLP exporter
    H->>A: Info(...)
    Note over A: captures the current ActivityContext
    A-)L: log event with trace and span id
    L->>M: Log(...), later, no current span
    M->>P: LogRecord
    Note over P: stamps TraceId and SpanId
    P->>E: correlated LogRecord
```

Every Akka.NET log has the MEL category `Akka.Actor.ActorSystem`, so set levels for the `Akka` category and filter on the `LogSource` attribute, not on `Ohmline.Charging`. Messages must also pass Akka.NET's own `LogLevel`.

### Messages declared once

A call such as `_log.Info("{0} abandoned ({1}): {2}", ...)` cannot be queried by name and formats its arguments even when the level is off. With the `[LoggerMessage]` source generator you declare each message once; its generated method checks the level first, boxes nothing, and records searchable named properties under a stable event id:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Diagnostics/ChargingLog.cs @ ch18-s04
internal static partial class ChargingLog
{
    [LoggerMessage(1001, LogLevel.Information,
        "RemoteStart {Key} on {Connector} for {Token}, session {Session}, at most {Limit}")]
    public static partial void RemoteStartLogged(
        this ILogger log,
        IdempotencyKey key,
        ConnectorId connector,
        TokenUid token,
        SessionId session,
        Power limit);
    // ...
    [LoggerMessage(1011, LogLevel.Information,
        "Journey {JourneyId} abandoned ({Reason}): {Detail}")]
    public static partial void JourneyAbandoned(
        this ILogger log, JourneyId journeyId, string reason, string detail);
```

A call site reads `_log.JourneyAbandoned(_journeyId, abandoned.Reason, abandoned.Detail)`, an [intention-revealing interface](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Evans, *Domain-Driven Design*, 2003, ch. 10 "Supple Design", section "Intention-Revealing Interfaces"; *Domain-Driven Design Reference*, p. 20). Actors using the generator take an `ILogger<T>` from the container, which writes synchronously while the actor's span is current and needs no correlation processor.

`LogCorrelationTests` has an actor log through the adapter while handling a traced `Ask`, and expects the request's trace id and the `process` span's id on the record:

```csharp
// File: tests/Ohmline.Telemetry.Tests/LogCorrelationTests.cs @ ch18-s04
[Fact]
public async Task Given_trace_correlation_then_an_actors_log_carries_the_trace_it_was_made_in()
{
    using var spans = new SpanRecorder(ActorShellDiagnostics.Name);
    await using var node = await LoggingNode.StartAsync(correlate: true);
    using var request = new Activity("request").Start();

    var record = await node.SpeakAsync(request.TraceId);

    record.TraceId.ShouldBe(request.TraceId);
    var process = await spans.SingleAsync(request.TraceId, ActorShellDiagnostics.Name);
    record.SpanId.ShouldBe(process.SpanId);
}
```

> **Note:** the `ch18-s04` commit also rewords the comments of three SQLite journal test helpers. Their `Ask` timeouts are 20 s, scaled by the test time factor, at every tag since the helpers arrived in Chapters 10 and 11, because a node that creates its tables and forms its cluster takes seconds while the whole solution runs.

> **Try it**
>
> ```bash
> git checkout ch18-s04
> git diff ch18-s03 ch18-s04 --stat
> git diff ch18-s03 ch18-s04 -- src/Ohmline.Node/Program.cs src/Charging/Ohmline.Charging.Actors
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `15 files changed, 397 insertions(+), 76 deletions(-)`. The run reports 2,195 tests and no failures, among them `Given_trace_correlation_then_an_actors_log_carries_the_trace_it_was_made_in` and `Given_an_actors_log_then_its_category_is_the_actor_systems_not_the_actors`.

## 18.5 Health checks that tell the truth

### Two questions

**Liveness** asks whether a process can work at all; if not, the orchestrator, such as Kubernetes (Chapter 21), restarts it. **Readiness** asks whether it should receive work now; if not, traffic goes elsewhere. A database outage is a readiness problem: a journal check in liveness would restart every node at once, then recover every entity at once when PostgreSQL returned.

Readiness must reach the database itself. A cluster membership check does not, nor does Akka.Persistence's journal check: the journal *actor* reports `Healthy` while PostgreSQL is down. Tag `ch18-s05` uses Akka.Persistence.Sql's `WithConnectivityCheck()`, which opens a connection, and tags every check explicitly, because packages' defaults differ:

```csharp
// File: src/Ohmline.ActorShell/Clustering/ClusterExtensions.cs @ ch18-s05
.WithActorSystemLivenessCheck(tags: [HealthTags.Live, "akka"])
.WithAkkaClusterReadinessCheck(tags: [HealthTags.Ready, "akka", "akka.cluster"])
```

```csharp
// File: src/Ohmline.Node/JournalExtensions.cs @ ch18-s05
journalBuilder: journal => journal
    .AddChargingTagger()
    .AddSiteEnergyTagger()
    .AddTraceEnvelopeTagger<TracedEventTagger>()
    .WithConnectivityCheck(tags: [HealthTags.Ready, "akka", "persistence"]),
snapshotBuilder: snapshots => snapshots
    .WithConnectivityCheck(tags: [HealthTags.Ready, "akka", "persistence"]));
```

`MapDefaultEndpoints()` maps `/health/live` and `/health/ready` in every environment, each filtered by tag, so an untagged check runs at neither:

```mermaid
flowchart LR
    self["self"] -->|live| L["/health/live"]
    sys["akka.actorsystem"] -->|live| L
    join["akka.cluster.join"] -->|ready| R["/health/ready"]
    db["journal and snapshot connectivity"] -->|ready| R
    L --> LP["liveness probe: restart"]
    R --> RP["readiness probe: stop routing"]
```

> **Warning:** do not install the `Akka.HealthCheck*` packages. They are deprecated, they conflict with the checks built into Akka.Hosting, and they can crash the host at startup (Aaron Stannard, ["You Don't Need to Use Akka.HealthChecks Anymore"](https://petabridge.com/blog/you-dont-need-akka-healthchecks-anymore/), Petabridge, 2025, section "Why We Deprecated Akka.HealthChecks").

`HealthTests` stops PostgreSQL and expects ready to go from 200 to 503 while live stays 200:

```csharp
// File: tests/Ohmline.IntegrationTests/HealthTests.cs @ ch18-s05
[Fact]
public async Task Given_the_journals_database_stops_then_the_node_is_live_but_not_ready()
{
    await using var node = new Node(_postgres.GetConnectionString());
    var http = node.CreateClient();
    await StatusAsync(http, ServiceDefaultsExtensions.ReadyPath, HttpStatusCode.OK);

    await _postgres.StopAsync(Ct);

    await StatusAsync(
        http, ServiceDefaultsExtensions.ReadyPath, HttpStatusCode.ServiceUnavailable);
    (await http.GetAsync(ServiceDefaultsExtensions.LivePath, Ct))
        .StatusCode.ShouldBe(HttpStatusCode.OK);
}
```

Billing has no `ready` check yet, so its `/health/ready` always answers `Healthy` (exercise 2).

> **Try it**
>
> ```bash
> git checkout ch18-s05
> git diff ch18-s04 ch18-s05 --stat
> git diff ch18-s04 ch18-s05 -- src/Ohmline.ServiceDefaults src/Ohmline.Node/JournalExtensions.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 164 insertions(+), 16 deletions(-)`. The run reports 2,197 tests and no failures, among them `Given_the_journals_database_stops_then_the_node_is_live_but_not_ready`.

## 18.6 .NET 11 AddTracing and ActivitySourceFactory

Ohmline's spans come from static sources. In .NET 11, `services.AddTracing()` registers an `ActivitySourceFactory` that scopes sources to a container, and `ITracingBuilder` rules enable or disable sources. Tag `ch18-s06` tests this with the OpenTelemetry SDK.

[The documentation's sample](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/libraries#activity-tracing-configuration) leaves out a `using`: `AddTracing` is in `Microsoft.Extensions.DependencyInjection`, but the rule methods are extensions in `Microsoft.Extensions.Diagnostics.Tracing`. Without it the build fails with CS1061.

The SDK exports a factory-made source, because `AddSource` matches by name. Two tests show problems. First, a rule that disables a source does not reach the SDK:

```csharp
// File: tests/Ohmline.Telemetry.Tests/AddTracingTests.cs @ ch18-s06
[Fact]
public void Given_a_rule_that_disables_a_source_then_the_SDK_still_exports_its_spans()
{
    var exported = new List<Activity>();
    using var host = Services(
        exported, tracing => tracing.DisableTracing("Ohmline.Spike.Disabled"));
    var source = Factory(host).Create(new ActivitySourceOptions("Ohmline.Spike.Disabled"));

    using (source.StartActivity("probe"))
    {
    }

    exported.ShouldHaveSingleItem(); // The rules govern the factory's listeners, not the SDK's.
}
```

The SDK registers its own `ActivityListener`, which `DisableTracing` does not govern. OpenTelemetry 1.21.0 closed half of that gap: [its release notes](https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/RELEASENOTES.md) say the SDK now processes activities from sources enabled from configuration through these APIs, which the sample does not test. So the rules can add a source to what is exported but cannot take one away. Second, a factory's source dies with its container: after disposal, `StartActivity` returns `null`, and Ohmline starts spans in code the container does not create, such as the shell's base classes.

ADR 0013 keeps the static sources until three conditions hold: .NET 11 is released (true now), the SDK honours the rules (half true), and a test-isolation problem appears that trace ids cannot solve (not yet). Until then, turn a noisy source off by leaving it out of `AddSource` or by filtering in the Collector (section 18.7), not with `DisableTracing`.

> **Version note:** all five `AddTracingTests` pass unchanged on SDK 11.0.100 with OpenTelemetry 1.21.0. Re-run them on newer OpenTelemetry releases; the test that disables a source is the one that will change once the SDK honours the rules in full. OpenTelemetry 1.22.0-rc.1 also changes `ExportProcessorType.Simple` to export on a thread of the processor, so a test that reads an in-memory exporter right after a span ends would have to call `ForceFlush()` first; the sample stays on 1.21.0.

> **Try it**
>
> ```bash
> git checkout ch18-s06
> git diff ch18-s05 ch18-s06 --stat
> git show ch18-s06:docs/adr/0013-dotnet11-addtracing.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `2 files changed, 170 insertions(+)`. The run reports 2,202 tests and no failures, among them `Given_a_rule_that_disables_a_source_then_the_SDK_still_exports_its_spans`.

::: story

## The story: Who gets woken

There was still a ticket on the left of Sam's desk from the Monday of the failover. Under the driver's words Sam had written the answer she was given, "system healthy at the time", and she had phoned again. By May the nodes answered two questions where they had answered one. And I had given Sam a sentence to read to her: for a minute and a half we went on sending her start to machines that could not record it.

That left Doug's three. For the first of them I booked an hour, in the first week of May, in the only room that was free. It has a wall of glass onto the corridor and no whiteboard, so I wrote on the glass. The six of us could read it. Anybody going past in the corridor got it in mirror writing, and for the whole hour people slowed down out there and tilted their heads.

Nobody had asked me to run it. I had sent the invitation, so when they were all in and looking at me, I stood up.

I put Doug's first question across the top: how many drivers waited more than a minute for energy. The marker squeaked, and my handwriting, which is poor on a whiteboard, turned out to be worse on a window. The sun was on the corridor side at that hour, and it laid a faint copy of the question across the table. Doug stood beneath his own words.

"I want a page for that. Each time one does, Matt's pager goes."

"Then by Thursday I'll have stopped reading them," Matt said.

They both turned to me to settle it. I drew a line down the glass instead. "Before anybody gets woken. What counts? Say the charger never answers."

"Bad," Doug said. "That's ours."

"Say her card is declined when we ask for the hold."

"That is not a failure." Paula had brought her numbered list, although nothing on the glass was on it. "Her bank said no and we stopped, as we should. Wake Matt for that and you have woken him because the system worked."

"A refused token's the same," Kevin said.

So the glass got three columns. Good was energy inside sixty seconds. Bad was later, or never, for a reason that was ours. A declined hold or a refused token went in the third column and counted on neither side.

"Out of a hundred that should have worked," I said, "how many are allowed to be slow?"

"None," Doug said.

"Has there ever been a morning with none?"

He started to answer, and stopped. Out in the corridor a man from Finance had stopped to read the columns backward. "I don't know. That's my first question."

Matt had been doing a sum. "One. Ninety-nine in a hundred inside sixty seconds, over twenty-eight days. If that allowance is going fast, the pager goes. If it's going slowly, it's a ticket when I get in."

"And the driver who waits ninety seconds on a quiet morning?"

"Is counted. And I sleep."

Doug studied the glass. "The last time I asked for every one of something," he said, "it arrived with an invoice. Fine. Not every one."

"I can page Matt on that number," Kevin said.

"I can say it to the board," Janet said.

They looked at each other with some surprise. Since September I had not once heard the two of them want the same number.

The hour ran out there. I stayed behind to clean the glass. Marker comes off a window slowly, and in streaks, and I was halfway down the stairs before it came to me that I had run a room of six for an hour and not once wondered what Linda would have asked.

On Thursday Matt broke staging on purpose, so that no charge there could reach energy, and laid his pager face up on the desk in his corner. Kevin ate his sandwich and watched it. I watched Kevin, since the pager wasn't doing anything. Matt gave it as long as the alert should have needed, and then as long again, and none of us spoke in the second half. The pager lay there like something with a clear conscience. He picked it up, checked that it was switched on, and went to find out why.

"If some of them were failing, it would have fetched me," he told Kevin when he came back. "All of them are failing, and it has nothing to say."

"There are 2,206 tests in that build, and not one of them was going to find this." Kevin sounded close to pleased about it. "You found it with a pager and a chair."

By Friday the rule had changed by one clause. Matt broke staging again, and the pager went before he had sat down. Then Doug asked his three questions, about the depot, for that Friday morning. He asked them from memory and in order. How many drivers had waited more than a minute. Which refusals had gone up. Whether any site was at its limit now. Matt answered each of them from one screen, and didn't have to go and look. Doug read the screen to the bottom anyway.

Then he took the move sheet out of his shirt pocket. It had been folded in four since March and it opened reluctantly. He looked at the back first, at his own three questions, and I stood there not breathing much. Nobody had told me he was bringing it. He turned it face up on Matt's desk, crossed out the date, wrote "Monday the tenth" above it, and signed on my line.

"Five weeks," Janet said.

"And three answers." Doug capped his pen. "Break it again before the garage moves, Matt. I'd like to hear it go twice."

"Break it some other way," Kevin said. "That was the one way we tried."

Matt booked the room with the glass wall.

:::

## 18.7 Production-shaped telemetry locally

The Aspire dashboard keeps telemetry in memory, with no query language, alert rules or dashboards you can commit. In production, services export OTLP to an **OpenTelemetry Collector**, which routes signals to backends: Prometheus for metrics, Tempo for traces, Loki for logs, all behind Grafana. Sampling, scrubbing attributes or adding a backend changes only the Collector's configuration. Prometheus 3 accepts OTLP itself when started with `--web.enable-otlp-receiver` ([Prometheus, "Using Prometheus as your OpenTelemetry backend"](https://prometheus.io/docs/guides/opentelemetry/#enable-the-otlp-receiver)), so services need no scrape endpoint and no `OpenTelemetry.Exporter.Prometheus.AspNetCore`, still a beta in November 2026.

Tag `ch18-s07` runs this in two containers: the Collector, and `grafana/otel-lgtm`, which holds the backends and Grafana and is meant for a laptop, never production:

```mermaid
flowchart LR
    svc["Node, Gateway, Billing"] -->|OTLP| col["Collector 0.142.0"]
    subgraph lgtm["grafana/otel-lgtm 0.39.0"]
        prom["Prometheus 3"]
        tl["Tempo, Loki"]
        graf["Grafana"]
    end
    col -->|"metrics, /api/v1/otlp"| prom
    col -->|"traces, logs"| tl
    prom --> graf
    tl --> graf
```

The Collector's configuration routes each signal, and `filter/probes` drops the spans of health probes:

```yaml
# File: deploy/observability/collector-config.yaml @ ch18-s07
processors:
  # ...
  filter/probes:
    error_mode: ignore
    traces:
      span:
        - 'attributes["url.path"] != nil and IsMatch(attributes["url.path"], "^/health")'
# ...
exporters:
  # ...
  otlphttp/prometheus:
    endpoint: http://lgtm:9090/api/v1/otlp
    tls:
      insecure: true
# ...
service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp/prometheus]
    traces:
      receivers: [otlp]
      processors: [memory_limiter, filter/probes, batch]
      exporters: [otlp/lgtm]
```

`memory_limiter` refuses data before the Collector runs out of memory.

### From instrument names to PromQL

Prometheus translates OTLP names: dots become underscores, the unit becomes a suffix, braces such as `{command}` are dropped, and counters gain `_total`. Tags become labels likewise; `service.name` becomes `service_name` and `job`:

| Instrument | Unit | Prometheus series |
|---|---|---|
| `ohmline.charging.commands.rejected` | `{command}` | `ohmline_charging_commands_rejected_total` |
| `ohmline.charging.energy.delivered` | `kWh` | `ohmline_charging_energy_delivered_kWh_bucket` |
| `ohmline.site_energy.allocation.utilization` | `1` | `ohmline_site_energy_allocation_utilization_ratio` |
| `ohmline.akka.recovery.duration` | `s` | `ohmline_akka_recovery_duration_seconds_bucket` |

Prometheus does not know `kWh`, so it stays as written; the dimensionless `1` becomes `_ratio`. Query the names Prometheus shows you, as the dashboard *Ohmline: Charging* does:

*File: docs/observability.md @ ch18-s07*

```text
sum by (reason) (rate(ohmline_charging_commands_rejected_total[5m]))
histogram_quantile(0.95, sum by (le) (rate(ohmline_charging_energy_delivered_kWh_bucket[1h])))
max(ohmline_site_energy_allocation_utilization_ratio)
max by (sharding_type) (ohmline_akka_sharding_entities)
```

> **Try it**
>
> ```bash
> git checkout ch18-s07
> git diff ch18-s06 ch18-s07 --stat
> podman compose -f deploy/observability/compose.yaml up -d
> OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317 OTEL_SERVICE_NAME=node \
>   OTEL_METRIC_EXPORT_INTERVAL=5000 dotnet run --project src/Ohmline.Node
> ```
>
> The diff shows `5 files changed, 638 insertions(+)`, deployment files and docs only. The Collector logs `Everything is ready`, and the node listens on its launch profile's port, 5180. After you register a charge point and try three times to reserve its connector 9, which does not exist, Prometheus at `http://localhost:9090` holds `ohmline_charging_commands_rejected_total{aggregate_type="charge-point", command_type="ReserveConnector", reason="UnknownConnector", ...} 3`, and Grafana at `http://localhost:3000` (admin/admin) lists the dashboard. Stop the stack with `podman compose -f deploy/observability/compose.yaml down`.

## 18.8 Petabridge.Cmd, bound safely

Petabridge.Cmd lets an operator query the running cluster: it runs a small host inside the actor system, and the `pbm` client connects over TCP. Command **palettes** add groups of commands, and some, such as `cluster leave` and `cluster down-unreachable`, remove members. The host has no authentication and by default binds to `0.0.0.0:9110`, every network interface, so anyone who can reach that port can down your cluster.

Tag `ch18-s08` binds the host to loopback in the node and the gateway:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch18-s08
.AddPetabridgeCmd(
    new PetabridgeCmdOptions
    {
        Host = "127.0.0.1",
        Port = builder.Configuration.GetValue("PetabridgeCmd:Port", 9110),
    },
    commands =>
    {
        commands.RegisterCommandPalette(ClusterCommands.Instance);
        commands.RegisterCommandPalette(ClusterShardingCommands.Instance);
    })
```

In Kubernetes you would first run `kubectl port-forward pod/<node-pod> 9110:9110`, which puts the cluster API's authentication and role-based access control in front of the host. A Development node answers:

```text
$ pbm 127.0.0.1:9110 cluster show
akka.tcp://ohmline@localhost:38967 | [charging] | up |  | 1.0.0
Count: 1 nodes
```

The AppHost gives the nodes ports 9110 to 9112 and the gateway 9120. If the port is taken, the host logs `FATAL. petabridge.cmd host failed to bind` and only the command actor stops; the node keeps running, so check the log after each deployment.

> **Try it**
>
> ```bash
> git checkout ch18-s08
> git diff ch18-s07 ch18-s08 --stat
> git diff ch18-s07 ch18-s08 -- src/Ohmline.Node/Program.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 192 insertions(+)`. The run reports 2,203 tests and no failures, among them `Given_a_running_node_then_pbm_is_reachable_on_loopback_and_nowhere_else`. A node started with `dotnet run --project src/Ohmline.Node` logs `petabridge.cmd host bound to [127.0.0.1:9110]`.

## 18.9 SLOs from the domain

### The wait a driver feels

The driver's wait runs from `JourneyStarted` to `EnergyFlowStarted`, the journey's view of "Session started", a pivotal event in section 4.2 (Brandolini's essay "Discovering Bounded Contexts with EventStorming", ch. 6 of [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming), as summarised in the DDD Crew's [EventStorming glossary](https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet#big-picture-eventstorming)).

The vocabulary is Google's (Beyer et al., [*Site Reliability Engineering*](https://sre.google/sre-book/service-level-objectives/#service-level-terminology-2ksJcd), 2016, ch. 4 "Service Level Objectives", section "Service Level Terminology"). A **service level indicator** (SLI) is the ratio of good events to all events that [the Workbook recommends](https://sre.google/workbook/implementing-slos/#what-to-measure-using-slis) (Beyer et al. 2018, ch. 2 "Implementing SLOs", section "What to Measure: Using SLIs"): journeys whose energy flowed within 60 s. A **service level objective** (SLO) is its target over a window: 99% over 28 days. The remaining 1% is the **error budget**. A journey abandoned because the charger never answered is bad; a refused token or declined hold is not Ohmline's failure and counts neither way.

### Measured by the journey, from its events

Tag `ch18-s09` adds `ohmline.charging.journey.time_to_energy_flow`, a histogram in seconds tagged with `outcome`: `energy-flowing` or one of six abandon reasons. Its boundaries include 60, because a histogram counts exactly only at a boundary:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Diagnostics/ChargingMetrics.cs @ ch18-s09
private static readonly double[] WaitBoundaries = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];
// ...
public void EnergyWaitEnded(TimeSpan waited, string outcome) =>
    _timeToEnergyFlow.Record(
        waited.TotalSeconds, new KeyValuePair<string, object?>(OutcomeTag, outcome));
```

`ChargingJourneyActor` measures each event as it is stored, never on recovery:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/ChargingJourneyActor.cs @ ch18-s09
private void Measure(JourneyState before, JourneyEvent @event)
{
    if (_startedAt is not { } startedAt)
    {
        return;
    }

    switch (@event, before.Value)
    {
        case (EnergyFlowStarted flowing, _):
            _metrics.EnergyWaitEnded(
                flowing.OccurredAt - startedAt, ChargingMetrics.EnergyFlowing);
            break;
        case (JourneyAbandoned abandoned,
            AwaitingTokenLock or AwaitingHold or AwaitingAllocation or AwaitingEnergyFlow):
            _metrics.EnergyWaitEnded(abandoned.OccurredAt - startedAt, abandoned.Reason);
            break;
    }
}
```

`Measure` uses the events' `OccurredAt`, not a clock, and matches on the state before each, so an abandonment after energy flowed is not counted twice. Recovery restores the start time, so the wait survives a move to another node. Every way out of the waiting states records one measurement:

```mermaid
stateDiagram-v2
    [*] --> AwaitingTokenLock: JourneyStarted (starts)
    AwaitingTokenLock --> AwaitingHold
    AwaitingHold --> AwaitingAllocation
    AwaitingAllocation --> AwaitingEnergyFlow
    AwaitingEnergyFlow --> Charging: EnergyFlowStarted (energy-flowing)
    AwaitingTokenLock --> Abandoned: JourneyAbandoned (reason)
    AwaitingHold --> Abandoned
    AwaitingAllocation --> Abandoned
    AwaitingEnergyFlow --> Abandoned
```

The 120 s timeout (section 15.5), recorded as `energy-flow-timed-out`, means no journey waits forever uncounted.

### Alerting on the budget

[The SRE Workbook](https://sre.google/workbook/alerting-on-slos/#6-multiwindow-multi-burn-rate-alerts) (Beyer et al. 2018, ch. 5 "Alerting on SLOs", section "6: Multiwindow, Multi-Burn-Rate Alerts") recommends alerting on the **burn rate**, how fast the budget is spent, over a long window and a short one together; the short one stops the alert soon after its cause ends. A rate of 1 spends exactly the budget in 28 days; at 10, 10% of journeys fail and it is gone in under three. The sample's rules record the error ratio over four windows and define two alerts. Here are the 5-minute ratio and the faster alert:

```yaml
# File: deploy/observability/alerts/ohmline-slo.yaml @ ch18-s09
- record: ohmline:time_to_energy_flow:error_ratio5m
  expr: |
    1 - (
      (sum(rate(ohmline_charging_journey_time_to_energy_flow_seconds_bucket{
        outcome="energy-flowing", le="60"}[5m])) or vector(0))
      /
      sum(rate(ohmline_charging_journey_time_to_energy_flow_seconds_count{
        outcome!~"token-refused|hold-declined"}[5m]))
    )
# ...
# 14.4 times the budget's rate spends 2% of 28 days' budget in one hour.
- alert: TimeToEnergyFlowBudgetBurningFast
  expr: |
    ohmline:time_to_energy_flow:error_ratio1h > (14.4 * 0.01)
    and
    ohmline:time_to_energy_flow:error_ratio5m > (14.4 * 0.01)
  labels:
    severity: page
```

A rate of 14.4 would exhaust the budget in about two days, so it pages. The other alert, a rate of 6 over 6 hours, opens a ticket here; the Workbook pages for it too.

Without `or vector(0)`, a total outage raises no alert: when no journey reaches energy, the good-events series is missing and the division has no value. With it, the ratio is 1. If no journey starts, the alerts rightly stay quiet.

ADR 0009 lists the chapter's instrument names, units, tag names and the `energy-flowing` value as durable: renaming an instrument breaks no build but silently empties a panel and disables an alert.

> **Try it**
>
> ```bash
> git checkout ch18-s09
> git diff ch18-s08 ch18-s09 --stat
> dotnet test --solution Ohmline.slnx
> podman run --rm --entrypoint /otel-lgtm/prometheus/promtool \
>   -v ./deploy/observability/alerts:/a:ro,Z docker.io/grafana/otel-lgtm:0.39.0 \
>   check rules /a/ohmline-slo.yaml
> ```
>
> The diff shows `11 files changed, 559 insertions(+), 9 deletions(-)`. The run reports 2,206 tests and no failures, among them `Given_a_journey_that_recovered_when_its_session_starts_then_the_wait_counts`, which records 42 s with `energy-flowing`. `promtool` reports `SUCCESS: 6 rules found`.

## Summary

- A metric costs one series per combination of tag values, so tag values come from lists the code names: aggregate types, command types, error cases. Ids belong on spans and in logs.
- The shell counts domain facts: decisions in `OnDecided`, sessions and energy as events are stored, never as they are replayed. The decider stays free of telemetry.
- The runtime is observed through its event stream and sharding queries. Mailbox depth misses commands held in a persistent actor's internal stash.
- `MetricCollector<T>` hears only one factory's meters, which keeps parallel tests apart; a test against the real node proves the wiring.
- Akka.NET writes logs later, so correlation captures the trace at the call; every Akka.NET log arrives under `Akka.Actor.ActorSystem`, and `[LoggerMessage]` gives messages names, ids and queryable properties.
- Liveness never depends on another system. Readiness must reach the database itself, which the journal actor's check does not.
- A Collector decides where signals go, Prometheus 3 takes OTLP directly, operator tools listen on loopback only, and .NET 11's factory rules do not reach the OpenTelemetry SDK.
- An SLO from journey events measures the wait the driver feels; alert on the burn rate, and make sure the ratio has a value when nothing succeeds.

## DDD canon covered

Ubiquitous Language; Subdomains: core / supporting / generic; Domain Events; Supple design: Intention-Revealing Interfaces; EventStorming (Big Picture / Process / Design Level); Layered / Hexagonal / Clean; Functional core / actor shell; Process manager actor with timers; Anti-pattern catalog.

## Exercises

1. **Reflect.** The operations lead wants utilization per site. Choose between a `site` tag (about 300 values, growing), a coarser tag such as the kind of site (depot, workplace, car park), and the site live board of section 13.8. Weigh the number of series and how it grows, whether Prometheus must alert on it, how stale a figure may be after a shard rebalance, and who maintains the list of values.
2. **Extend.** Starting from `ch18-s05`, give Billing a readiness check tagged `ready` that opens a connection to its database. Write a test in the style of `HealthTests` that stops Billing's PostgreSQL container and expects 503 from `/health/ready` and 200 from `/health/live`.
3. **Extend.** Starting from `ch18-s09`, turn the projection lag of section 14.3 into an observable gauge in seconds, tagged by projection name, and add a rule that alerts when the session history has not moved for five minutes. Test the gauge with `MetricCollector<double>` and `RecordObservableInstruments()`, and check the rule with `promtool`.
4. **Break it.** At `ch18-s05`, remove `HealthTags.Ready` from both `WithConnectivityCheck` calls and run the integration tests. Expect `Given_the_journals_database_stops_then_the_node_is_live_but_not_ready` to fail after 60 s with `GET /health/ready` still `OK`: a check without the `ready` tag runs at neither endpoint, and the cluster readiness check alone stays healthy.
5. **Break it.** At `ch18-s09`, delete `or vector(0)` from the 5-minute and 1-hour rules, start the stack and a Development node without Billing, and start two journeys. Expect both to be abandoned with `no-reply` while `TimeToEnergyFlowBudgetBurningFast` stays inactive at `http://localhost:9090/alerts`.
