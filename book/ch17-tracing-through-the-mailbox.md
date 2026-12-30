# Chapter 17. Tracing Through the Mailbox

> **In this chapter you will:**
>
> - give each bounded context one `ActivitySource` and one meter, using BCL types only, and wire the OpenTelemetry SDK in one place, `Ohmline.ServiceDefaults`;
> - show with a test that `Activity.Current` is null inside an actor after a plain `Tell`, and carry the W3C `traceparent` across mailboxes, nodes and the journal in a `TraceEnvelope` with its own durable serializer;
> - process each traced message in a CONSUMER span opened by the actor shell, count a stashed command once, and keep persist callbacks inside the trace;
> - decide, hop by hop, whether a span is the child of the one before or a new trace linked to it, and tie a journey's traces together with a conversation id;
> - assert the shape of whole traces with OpenTelemetry's in-memory exporter against a real node and PostgreSQL;
> - write down when buying Phobos would beat maintaining your own tracing.

> **Starting point:** `ch16-s10`, the integrated system with its contract tests, from Chapter 16.
>
> ```bash
> git checkout ch16-s10
> ```

::: story

## The story: No reason shown

On the Sunday after the notice my father phoned at six. He had left me with a question the week before, and I answered it first: when it rains she does what she does when it doesn't, slower, with a bag on the clipboard. "She would," he said. Then I told him what I had been saving for him all weekend: it had come on Thursday evening, and nobody had touched a charger. He asked who went out. Nobody went out, I said. The evening duty officer had been in the depot office through the whole of it, with both hands in her jacket pockets. "So somebody was there," he said, and asked when the car had last had its oil changed.

I had expected to be pleased for longer than that. The record of that Thursday was the first one anybody had typed, and Irene's whole reply to it was "Received. Thank you." Janet read it out to us twice. Then, in the first week of March, a letter came. It set the renewal of the depot's agreement for the week after next Thanksgiving, and it said Northgate would decide on the year's record: every notice from then until the renewal, and every record we sent back.

Russ didn't withdraw his quote. He put it in a drawer, Janet told me, and she seemed to know which drawer. He had also done a sum, which she repeated to me on the stairs as if she wished it had been hers. Eleven more of our sites had the depot's problem. That was eleven quotes like the one in his drawer, or it was one agreement. She wanted the eleven added on the day of the renewal.

On the second Monday of March the rest of the depot moved onto the new system. That Wednesday a wind got up before it was light and was still leaning on the building at nine, when Sam asked me to come along to the support desk. I had been waiting for that since Monday. For two days every start at the depot had been ours, and each time my phone lit up I read the name on it before I read anything else.

The ticket was already on the left, where the ones with no answer go. At 07:52 a bus driver at the depot had tapped "Start charging" for connector `OHM-SLC-0042/1`. The app said "Starting…", and two minutes later it said "Could not start". The driver moved to the next connector, which worked, and the bus left late. Along the top Sam had written, in pen: start failed at 0042/1, no reason shown.

A bus had left late in September as well, and that one was my doing. This one was nobody's that we could find, and I caught myself feeling better about that than I had any right to.

Matt was on call. He came over with his laptop and the last inch of a coffee, drank the coffee, turned on request tracing and found the start. Then he looked at it for so long that Sam asked him to read it out.

"Post journeys. Accepted. Four milliseconds."

Sam waited, pen up. Somewhere behind us a window shifted in its frame.

"It took two minutes to fail," Sam said, "and you have four milliseconds of it."

"I have the part where we said we'd try."

Sam wrote that on the ticket and put quotation marks round it.

By half past nine we were in Matt's corner with the server cupboard humming at our backs. Kevin had wheeled his own chair over. Janet stayed on her feet. The trace was up on Matt's screen. One span, `POST /journeys`, `202 Accepted`, 4 ms. Everything that decided whether that bus got its power had happened after that line, in actors, and some of those were on another node. We had logs. We had thousands of lines from three processes, and nothing in any of them to say which lines belonged to this start.

"Go by the clock," I said. "It's two minutes on one connector."

Kevin went on scrolling. "It's two minutes at eight minutes to eight. Every bus on the morning shift is in there. I can find you plenty of starts. I can't find you this one."

"You could if you read them."

"Until when?"

"Lunch."

"And the next one?" He swung his chair round to face me, and I saw that he was enjoying himself. "If you want a job reading logs till lunch, take it. I'd like the thing to tell me."

I would have gone another round. We hadn't argued in front of Janet since before Christmas, and I had missed it.

"Which part took the two minutes?" Janet said.

Kevin turned back to her. "I can recite what should have happened." He did, in one breath and without looking at anything: the token locked, the money held, power asked of the site, the charger told to go. "I can't show you what did."

When my father asked who went out, I had thought he was missing the point. Now I stood behind Kevin's chair with one line to look at, and what I wanted was somebody who had been there.

Janet kept her voice down. She nearly always does, and it is no comfort. "Three days. The whole depot has been on it for three days, and nobody in this corner can tell me why a bus left late. If that had been a notice, there's a record due at Northgate tomorrow, and I sign it." She looked at the screen. "I'd rather not spend thirty-eight weeks hoping they don't ask."

Nobody had anything for that. Down in the street something metal went over in the wind.

"All of it ends in a rule deciding something," Matt said at last. "Put a span inside `Decide`. Then the reason's in the trace."

"And what would a test of one rule have to start?" I said.

He began to tell me, and stopped at the third thing. "All right. Where, then?"

"Around the rules," Kevin said.

"Which file is that?"

"It's a direction. It isn't a file yet."

"Wherever it goes." Janet was already leaving. "The next one of these gets read to me by somebody who has more than one line."

Sam had followed us over and stood through all of it holding the ticket. "What do I tell the driver?"

There were two people left in that corner better placed to say, and both of them looked at me.

"That we don't know."

"Don't know yet," Sam said, writing.

"Don't know."

Sam crossed out a word.

:::

## 17.1 Signals in .NET and observability as a port

### Where telemetry code may live

Telemetry describes how the model runs, not what it means, so it stays out of the domain projects and the pure `Decide`.

In [Cockburn's ports and adapters](https://alistair.cockburn.us/hexagonal-architecture/) ("Hexagonal Architecture", 2005), an application reaches the outside through a **port**; a technology-specific **adapter**, plugged in at the composition root, converts. Here the BCL's recording APIs are the port, and OpenTelemetry's .NET SDK plugs in as a listener:

| Signal | BCL API you record with | What the SDK adds |
|---|---|---|
| Traces | `ActivitySource`, `Activity` (one span) | sampling, processors, exporters |
| Metrics | `Meter`, `Counter<T>`, `Histogram<T>` | aggregation, readers, exporters |
| Logs | `ILogger` | a logging provider that exports records |

A **span** (.NET's `Activity`) is one timed operation with a name, kind, attributes and parent. A **trace** is the tree of spans sharing a trace id.

### One source and one meter per context

Tag `ch17-s01` adds a diagnostics class like Charging's per context, plus one for `Ohmline.ActorShell`:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Diagnostics/ChargingDiagnostics.cs @ ch17-s01
public static class ChargingDiagnostics
{
    /// <summary>Durable: dashboards, alerts and the hosts find it by this name.</summary>
    public const string Name = "Ohmline.Charging";

    /// <summary>The meter's name: the same as the source's, one of each per context.</summary>
    public const string MeterName = Name;

    /// <summary>
    /// Static, as the BCL's own sources are: <c>StartActivity</c> returns null until a listener
    /// asks for <see cref="Name"/>.
    /// </summary>
    public static ActivitySource ActivitySource { get; } = new(Name);

    /// <summary>
    /// The context's meter, made by the host's <see cref="IMeterFactory"/> rather than with
    /// <c>new</c>: the factory owns it, disposes it with the host, and lets a test watch one
    /// host's instruments without seeing another's.
    /// </summary>
    public static Meter CreateMeter(IMeterFactory meters) => meters.Create(MeterName);
}
```

ADR 0009 lists the names. `StartActivity` can return `null`, so call sites write `span?.SetTag(...)`, and an unobserved span costs a null check.

A source per actor class would make every new actor a configuration change; one for all Ohmline could not sample contexts differently.

> **Version note:** .NET 11 adds `services.AddTracing(...)`, which registers `ActivityListener`s and rules that select the sources and activities each listener receives, and an `ActivitySourceFactory` that creates sources through DI (["Configure distributed tracing in .NET"](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/distributed-tracing-configuration)). The page warns that these rules do not affect listeners that telemetry exporters create. How all this interacts with the SDK's `AddSource` is untested here, so Ohmline keeps the static source.

> **Try it**
>
> ```bash
> git checkout ch17-s01
> git diff ch16-s10 ch17-s01 --stat
> git diff ch16-s10 ch17-s01 -- src/Charging/Ohmline.Charging.Actors/Diagnostics
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `14 files changed, 382 insertions(+)`. The run reports 2,121 tests and no failures, among them `Given_the_hosts_meter_factory_then_the_meter_is_made_and_owned_by_it`.

## 17.2 Wiring OpenTelemetry into ServiceDefaults and the Aspire dashboard

### One adapter for every host

All three hosts call `AddServiceDefaults()`, so the adapter goes in `Ohmline.ServiceDefaults`. Tag `ch17-s02` pins five OpenTelemetry 1.21.0 packages, and an architecture test lets only that project reference them directly; Akka.Hosting 1.5.76 brings OpenTelemetry 1.12.0 transitively.

### The pipeline

`ConfigureOpenTelemetry` sets up all three signals:

```csharp
// File: src/Ohmline.ServiceDefaults/ServiceDefaultsExtensions.cs @ ch17-s02
public TBuilder ConfigureOpenTelemetry()
{
    builder.Logging.AddOpenTelemetry(logging =>
    {
        logging.IncludeFormattedMessage = true;
        logging.IncludeScopes = true;
    });

    var telemetry = builder.Services.AddOpenTelemetry()
        .ConfigureResource(resource => resource
            .AddService(
                serviceName: ServiceName(builder),
                serviceVersion: ServiceVersion(),
                // Aspire and Kubernetes say which instance in OTEL_RESOURCE_ATTRIBUTES.
                autoGenerateServiceInstanceId: false)
            .AddAttributes(
            [
                new("deployment.environment.name", builder.Environment.EnvironmentName),
            ]))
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
        // Traces, metrics and logs, to OTEL_EXPORTER_OTLP_ENDPOINT, in one call.
        telemetry.UseOtlpExporter();
    }

    return builder;
}
```

The **resource** describes the process that produced the telemetry. Aspire sets `service.name` (`node`, `gateway`, `billing`); `service.version`, the build's informational version, tells a new release from the one still running beside it; `deployment.environment.name` comes from OpenTelemetry's **semantic conventions**, its agreed attribute names, and replaces `deployment.environment`, [deprecated in semantic conventions 1.28.0](https://github.com/open-telemetry/semantic-conventions/blob/main/CHANGELOG.md#v1280).

`OhmlineTelemetry` is `"Ohmline.*"`, a [wildcard](https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/docs/trace/customizing-the-sdk/README.md#activity-source) covering all seven sources and later ones. A source nothing listens to records nothing, without warning: the Aspire ServiceDefaults template (`Extensions.cs` in [Aspire.ProjectTemplates 17.0.1](https://www.nuget.org/packages/Aspire.ProjectTemplates/17.0.1)) registers only `AddSource(builder.Environment.ApplicationName)`, which would never match `Ohmline.Charging`.

> **Version note:** the `aspire-servicedefaults` template of [Aspire 17.0.1](https://www.nuget.org/packages/Aspire.ProjectTemplates/17.0.1) still generates a `net10.0` project with OpenTelemetry 1.18.0. If you start a host from it, ask for `--framework net11.0` and raise the packages to 1.21.0.

The filter skips `/health` and `/alive`, whose probes would bury real requests. `UseOtlpExporter()`, configured by the `OTEL_EXPORTER_OTLP_*` variables, [cannot be combined with the per-signal `AddOtlpExporter()`](https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/src/OpenTelemetry.Exporter.OpenTelemetryProtocol/README.md#enable-otlp-exporter-for-all-signals) (OTLP exporter README, "Enable OTLP Exporter for all signals").

> **Note:** In ASP.NET Core 11 the framework's own request `Activity` [carries the HTTP semantic-convention tags](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/11/http-activity-otel-semconv) by default, such as `http.request.method`, `http.route` and `http.response.status_code`, which before .NET 11 were left to the instrumentation package. The instrumentation package sees them and does not add them a second time, so the sample keeps it as it is; it is still what applies the probe filter.

### Metrics need a reader; traces do not

With no exporter, instruments stay disabled (`Enabled == false`), but spans still start: a **sampler** decides which traces to record, and the [default sampler](https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/docs/trace/customizing-the-sdk/README.md#samplers), `ParentBased(root=AlwaysOn)`, records every new trace.

### The Aspire dashboard

For every project resource, Aspire sets `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_SERVICE_NAME` ([Aspire telemetry docs](https://aspire.dev/fundamentals/telemetry/), "OpenTelemetry environment variables"), so `dotnet run --project src/Ohmline.AppHost` shows each host's telemetry in its dashboard. The dashboard, which was not inspected for this book, is a development tool and keeps a limited amount of telemetry in memory.

> **Try it**
>
> ```bash
> git checkout ch17-s02
> git diff ch17-s01 ch17-s02 --stat
> git diff ch17-s01 ch17-s02 -- src/Ohmline.ServiceDefaults
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 209 insertions(+), 5 deletions(-)`. The run reports 2,126 tests and no failures, among them `Given_the_defaults_then_every_Ohmline_source_is_listened_to_and_no_other`.

## 17.3 Why traces stop at the mailbox

### The trace that ends at 202

At `ch17-s02`, a journey's trace holds only `POST /journeys`, though every source is registered.

`Activity.Current` is an `AsyncLocal<Activity>`, part of the **execution context**, which .NET copies across an `await`, into `Task.Run` and into thread-pool work items. A `Tell` only puts a message into a mailbox; the dispatcher later runs that mailbox, with many senders' messages, and restores no context ([XML documentation of `AkkaTraceContextProcessor`](https://github.com/akkadotnet/Akka.Hosting/blob/dev/src/Akka.Hosting/Logging/AkkaTraceContextProcessor.cs#L20-L21), Akka.Hosting 1.5.76).

Before it starts a journey, the edge asks the charge point for its status. Only the actor's side of that ask loses the span:

```mermaid
sequenceDiagram
    participant Edge as Edge (POST /journeys)
    participant Region as ShardRegion
    participant Mailbox as ChargePointActor mailbox
    participant Act as ChargePointActor
    Note over Edge: Activity.Current = request span
    Edge->>Region: Ask(GetChargePointStatus)
    Region->>Mailbox: enqueue message (no execution context)
    Note over Mailbox: dispatcher thread picks up the mailbox later
    Mailbox->>Act: Receive(GetChargePointStatus)
    Note over Act: Activity.Current = null
    Act-->>Edge: reply
    Note over Edge: after await, request span is current again
```

### A test that proves it

Tag `ch17-s03` adds `tests/Ohmline.Telemetry.Tests`, whose first test tells an actor a message while a span is current:

```csharp
// File: tests/Ohmline.Telemetry.Tests/MailboxLosesTraceTests.cs @ ch17-s03
public sealed class MailboxLosesTraceTests(ITestOutputHelper output)
    : TestKit(ActorTestConfig.Config, nameof(MailboxLosesTraceTests), output)
{
    private static readonly ActivitySource Source = new("Ohmline.Telemetry.Tests.Mailbox");

    [Fact]
    public async Task Given_a_span_when_a_message_is_told_then_the_actor_sees_no_current_activity()
    {
        using var recorder = new SpanRecorder(Source.Name);
        var witness = Sys.ActorOf(Witness.Props, "witness");

        using (var request = Source.StartActivity("POST /journeys"))
        {
            request.ShouldNotBeNull();
            witness.Tell(new WhatIsCurrent(), TestActor);
        }

        var seen = await ExpectMsgAsync<Seen>(cancellationToken: Ct);
        seen.ActivityId.ShouldBeNull();
    }
    // ...
    /// <summary>Answers with the id of whatever activity is current while it runs.</summary>
    private sealed class Witness : ReceiveActor
    {
        public Witness() =>
            Receive<WhatIsCurrent>(_ => Sender.Tell(new Seen(Activity.Current?.Id)));

        public static Props Props { get; } = Akka.Actor.Props.Create(() => new Witness());
    }
```

`SpanRecorder` is a BCL `ActivityListener` that samples everything from the named sources; without it, `StartActivity` would return `null`. Listeners are process-wide and tests run in parallel, so later tests read only their own trace's spans.

### What this means

A message may be bound for another node, where no execution context could follow, so trace context must travel in the message as data. Akka.NET 1.5.76 has no `ActivitySource` or `Meter` for messaging, so the shell, or a product such as Phobos (section 17.9), must do this.

> **Try it**
>
> ```bash
> git checkout ch17-s03
> git diff ch17-s02 ch17-s03 --stat
> git diff ch17-s02 ch17-s03 -- tests/Ohmline.Telemetry.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 126 insertions(+)`. The run reports 2,129 tests and no failures, among them `Given_a_span_when_a_message_is_told_then_the_actor_sees_no_current_activity`.

## 17.4 A W3C trace envelope

### Trace context as data

[W3C Trace Context](https://www.w3.org/TR/trace-context/) defines two headers (sections 3.2 "Traceparent Header" and 3.3 "Tracestate Header"): `traceparent`, `00-{trace id}-{parent span id}-{flags}`, and `tracestate`, for vendor data. `Activity.Id` is the `traceparent` string in W3C format, .NET's default.

Hohpe and Woolf's [**Envelope Wrapper**](https://www.enterpriseintegrationpatterns.com/patterns/messaging/EnvelopeWrapper.html) (*Enterprise Integration Patterns*, ch. 8 "Message Transformation") puts infrastructure headers around an unchanged payload. A `TraceParent` property on every command would put infrastructure into the contracts and every decider's input. The envelope's cost, opening it at the receiver, is paid once, in the shell (section 17.5).

Tag `ch17-s04` adds the envelope:

```csharp
// File: src/Ohmline.ActorShell/Tracing/TraceEnvelope.cs @ ch17-s04
public sealed record TraceEnvelope(object Message, string TraceParent, string? TraceState)
{
    /// <summary>
    /// The message in an envelope with the current span, or the message itself when there is no
    /// current span: untraced traffic is sent, and costs, as before.
    /// </summary>
    public static object Wrap(object message) =>
        message is not TraceEnvelope
        && Activity.Current is { IdFormat: ActivityIdFormat.W3C } current
            ? new TraceEnvelope(message, current.Id!, current.TraceStateString)
            : message;

    /// <summary>The message inside an envelope, or the message itself.</summary>
    public static object Unwrap(object message) =>
        message is TraceEnvelope envelope ? envelope.Message : message;

    /// <summary>
    /// The sender's span, as the parent or the link of the receiver's (section 17.7); default
    /// when <see cref="TraceParent"/> is not a W3C traceparent.
    /// </summary>
    public ActivityContext ParentContext =>
        ActivityContext.TryParse(TraceParent, TraceState, isRemote: true, out var context)
            ? context
            : default;
}
```

`isRemote: true` says the parent span lives in another process or, here, beyond a mailbox.

Senders use two extension members:

```csharp
// File: src/Ohmline.ActorShell/Tracing/TracedMessagingExtensions.cs @ ch17-s04
extension(IActorRef recipient)
{
    /// <summary>Tells the message, in an envelope if a span is current.</summary>
    public void TellTraced(object message, IActorRef? sender = null) =>
        recipient.Tell(TraceEnvelope.Wrap(message), sender ?? ActorRefs.NoSender);

    /// <summary>
    /// Asks with the message in a <see cref="TraceEnvelope"/> if a span is current. The
    /// reply comes back plain: the asker's span is still current where it awaits it.
    /// </summary>
    public Task<TReply> AskTraced<TReply>(
        object message,
        TimeSpan? timeout = null,
        CancellationToken cancellationToken = default) =>
        recipient.Ask<TReply>(TraceEnvelope.Wrap(message), timeout, cancellationToken);
}
```

### The shard region looks through it

`EntityMessageExtractor` (Chapter 12) now routes by the message inside:

```diff
# git diff ch17-s03 ch17-s04 -- src/Ohmline.ActorShell/Sharding/EntityMessageExtractor.cs
@@ -24,5 +27,6 @@ public sealed class EntityMessageExtractor(Func<object, string?> entityIdOf)
     /// </summary>
     public const int NumberOfShards = 100;
 
-    public override string? EntityId(object message) => entityIdOf(message);
+    public override string? EntityId(object message) =>
+        entityIdOf(TraceEnvelope.Unwrap(message));
 }
```

The entity still receives the whole envelope. The shard id needs no change, because it is computed from `EntityId`; `HashCodeMessageExtractor.ShardId(object)` is [obsolete since Akka.NET 1.5.15](https://github.com/akkadotnet/akka.net/blob/1.5.73/src/contrib/cluster/Akka.Cluster.Sharding/ClusterSharding.cs#L177).

### A serializer that keeps the inner one

The envelope is serialized across nodes and, from section 17.7, in the journal. A general-purpose serializer would write the payload's CLR type name, which ADR 0007 forbids (section 10.3). `TraceEnvelopeSerializer` stores the inner serializer's identifier (9101 to 9104 for the contexts), manifest and bytes instead:

```csharp
// File: src/Ohmline.ActorShell/Tracing/TraceEnvelopeSerializer.cs @ ch17-s04
public override byte[] ToBinary(object obj)
{
    _ = Manifest(obj);
    var envelope = (TraceEnvelope)obj;
    var inner = system.Serialization.FindSerializerFor(envelope.Message);
    var wire = new Wire(
        envelope.TraceParent,
        envelope.TraceState,
        inner.Identifier,
        Akka.Serialization.Serialization.ManifestFor(inner, envelope.Message),
        inner.ToBinary(envelope.Message));
    return JsonSerializer.SerializeToUtf8Bytes(wire, Json);
}
// ...
/// <summary>
/// The envelope as written: the trace, and the message as its own serializer wrote it.
/// </summary>
private sealed record Wire(
    string TraceParent, string? TraceState, int SerializerId, string Manifest, byte[] Payload);
```

Its own identifier, 9100, and manifest, `ohmline.trace-envelope.v1`, are durable names (ADR 0009). Every node and the gateway register it.

### Switching the senders

The same commit switches the senders to `AskTraced` and `TellTraced`. ASP.NET Core creates an `Activity` for each request even without a tracing listener, because logging asks for one, so every endpoint now sends envelopes, in tests too. Until section 17.5 replaces it, a one-line `AroundReceive` override in the receiving actors unwraps them.

> **Warning:** in a running cluster, ship the reader before the writer. A node that does not know serializer 9100 cannot read an envelope, and the message is lost. Release the serializer and the unwrapping receivers first and the traced senders later: the read-path-before-write-path order of section 20.2.

> **Try it**
>
> ```bash
> git checkout ch17-s04
> git diff ch17-s03 ch17-s04 --stat
> git diff ch17-s03 ch17-s04 -- src/Ohmline.ActorShell
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `27 files changed, 525 insertions(+), 31 deletions(-)`. The run reports 2,148 tests and no failures, among them `Given_an_envelope_when_written_then_the_message_keeps_its_own_serializer`.

## 17.5 Consumer spans in AroundReceive

### Where the shell can intercept

`ActorBase.AroundReceive`, which is `protected virtual`, sees each message before any handler, so the shell opens the envelope and starts the span there.

[OpenTelemetry's messaging span conventions](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/), still marked Development, ask for kind CONSUMER, the name `{operation} {destination}`, `messaging.operation.name` and `messaging.system.name` (`messaging.system` before [semantic conventions 1.45.0](https://github.com/open-telemetry/semantic-conventions/blob/main/CHANGELOG.md#v1450)). No [well-known system value](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/#process-span) covers Akka.NET, so Ohmline writes `akka`. The destination should have [low cardinality](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/#span-name), so it is the actor type; the path, which contains the entity id, is a span attribute, never a metric tag.

### Two traced base classes

Tag `ch17-s05` adds `TracedPersistentActor` and, for plain actors, `TracedReceiveActor`:

```csharp
// File: src/Ohmline.ActorShell/Tracing/TracedPersistentActor.cs @ ch17-s05
public abstract class TracedPersistentActor : ReceivePersistentActor
{
    private readonly string _actorType;

    protected TracedPersistentActor() => _actorType = GetType().Name;

    protected override bool AroundReceive(Receive receive, object message)
    {
        if (message is not TraceEnvelope envelope)
        {
            return base.AroundReceive(receive, message);
        }

        using var span = ConsumerSpans.Start(_actorType, envelope, Self);
        try
        {
            return base.AroundReceive(receive, envelope.Message);
        }
        catch (Exception exception)
        {
            ConsumerSpans.Failed(span, exception);
            throw;
        }
    }
}
```

The span is `Activity.Current` exactly while the handler runs, so whatever it logs or sends with `TellTraced` joins the trace. `ConsumerSpans.Start` skips the attributes when the sampler wants the span only for propagation (`IsAllDataRequested` is false). `MessageNames.Of` names a message by its type or, for a union, by the case it holds.

`DeciderActor` (so every aggregate) and `ChargingJourneyActor` now derive from `TracedPersistentActor`, the gateway's `ChargerConnectionActor` from `TracedReceiveActor`. A request now flows like this:

```mermaid
sequenceDiagram
    participant Edge as Edge (POST /charge-points/)
    participant Region as ChargePointRegion
    participant Extractor as EntityMessageExtractor
    participant Act as ChargePointActor
    Note over Edge: request span current
    Edge->>Region: AskTraced(RegisterChargePoint) as TraceEnvelope
    Region->>Extractor: EntityId(envelope)
    Extractor-->>Region: id of the command inside
    Region->>Act: TraceEnvelope, delivered whole
    Note over Act: AroundReceive starts "process ChargePointActor", parent = request span
    Act->>Act: handler runs with the command, span current
    Act-->>Edge: CommandAccepted (plain reply)
```

> **Note:** a span started in `AroundReceive` ends when the handler returns. For a `ReceiveAsync` or `CommandAsync` handler, that is at the first `await`, long before the work is done. Ohmline's aggregates are synchronous and send I/O through `PipeTo`, the choice section 2.8 explained, so none is affected. ADR 0012 lists async handlers among the gaps.

> **Try it**
>
> ```bash
> git checkout ch17-s05
> git diff ch17-s04 ch17-s05 --stat
> git diff ch17-s04 ch17-s05 -- src/Ohmline.ActorShell/Tracing
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `10 files changed, 318 insertions(+), 16 deletions(-)`. The run reports 2,156 tests and no failures, among them `Given_a_traced_message_then_it_is_processed_in_a_child_consumer_span`.

## 17.6 Stash, persist and the double count

### Two passes for one command

Between `PersistAll` and its last callback, and during recovery, Akka.Persistence stashes every incoming command, envelope included, and replays it afterwards (section 10.5). A stashed command therefore passes through `AroundReceive` twice: when it is stashed, with no handler running, and when it is replayed. A counter there could report five for three quick commands.

The shell can notice only whether a handler ran. Tag `ch17-s06` wraps the `receive` delegate:

```csharp
// File: src/Ohmline.ActorShell/Tracing/TracedPersistentActor.cs @ ch17-s06
protected override bool AroundReceive(Receive receive, object message)
{
    var started = Stopwatch.GetTimestamp();
    var envelope = message as TraceEnvelope;
    var inner = envelope?.Message ?? message;
    using var span = envelope is null ? null : ConsumerSpans.Start(_actorType, envelope, Self);
    _handlerInvoked = false;
    try
    {
        var handled = base.AroundReceive(
            next =>
            {
                _handlerInvoked = true;
                return receive(next);
            },
            inner);
        if (_handlerInvoked)
        {
            OnMessageHandled(inner, Stopwatch.GetElapsedTime(started));
        }
        else
        {
            ConsumerSpans.Stashed(span, _actorType);
        }

        return handled;
    }
    catch (Exception exception)
    {
        ConsumerSpans.Failed(span, exception);
        throw;
    }
}
```

`OnMessageHandled` runs once per handled message. If no handler ran, the span is renamed `stash ChargePointActor` and tagged `akka.message.stashed`, not dropped, because it records how long the command waited behind a write. The journal's own replies run no handler either, so they are never counted. Tests first warm a persistent actor up with an untraced message, so that a stash during recovery adds no second span.

### Callbacks that run outside the span

`PersistAll(events, handler, onComplete)` runs its callbacks when the journal's reply arrives, after the `process` span has ended. `DeciderActor` replies to the edge from `onComplete`, so the reply and any log there would fall out of the trace. `PersistAllTraced` captures the current span when called and records the write's spans from the callbacks:

```csharp
// File: src/Ohmline.ActorShell/Tracing/WriteSpans.cs @ ch17-s06
/// <summary>
/// The event is in the journal: a span from the moment Persist was called until now, which
/// ends as soon as it is recorded, so it is never current.
/// </summary>
public void Stored(object @event, long sequenceNr)
{
    using var persist = ActorShellDiagnostics.ActivitySource.StartActivity(
        $"persist {MessageNames.Of(@event)}",
        ActivityKind.Internal,
        _parent,
        startTime: _startedAt);
    persist?.SetTag("akka.persistence.id", _persistenceId);
    persist?.SetTag("akka.persistence.sequence_nr", sequenceNr);
    persist?.SetTag("akka.event.type", MessageNames.Of(@event));
}
```

The `persist` span is recorded retroactively, through the explicit `startTime`. An `apply {EventType}` span is current around each event's handler, and a `persisted {ActorType}` span around `onComplete`. All three are children of the command's `process` span, although it has ended:

```mermaid
sequenceDiagram
    participant Edge
    participant Act as ChargePointActor
    participant Stash as internal stash
    participant Journal
    Edge->>Act: TraceEnvelope(command 1)
    Note over Act: process span: Decide, PersistAllTraced
    Act->>Journal: write events
    Edge->>Act: TraceEnvelope(command 2)
    Act->>Stash: no handler ran: stash span
    Journal-->>Act: write succeeded
    Note over Act: persist span (start = PersistAll call), apply, persisted: reply
    Stash->>Act: TraceEnvelope(command 2) again
    Note over Act: process span: handler runs, counted once
```

> **Try it**
>
> ```bash
> git checkout ch17-s06
> git diff ch17-s05 ch17-s06 --stat
> git diff ch17-s05 ch17-s06 -- src/Ohmline.ActorShell/Tracing
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 343 insertions(+), 12 deletions(-)`. The run reports 2,159 tests and no failures, among them `Given_commands_that_wait_behind_a_write_then_each_is_handled_once`.

::: story

## The story: Buy it

Matt had wanted the plain thing, a trace field on every command. He gave it up the afternoon I opened Charging's commands and asked him which of Doug's words was "trace parent". He read down the file and said nothing, which is how Matt concedes. What we built instead went round the outside. The trace traveled in an envelope round the message, and the shell opened the envelope once, for every actor, so that by the last full week of March each of them had a span of its own. Then, to be sure of what he had, Matt sent one actor three commands at once and counted the spans named `process`. He got five. He tried it again, and it wasn't always five.

That week I asked Janet for half an hour. I had never asked her for time before. Time with Janet was a thing that happened to you, mostly on the stairs. Nothing had gone wrong, which was why I wanted it. In January she had heard about a thing of mine three days after I did it.

She gave me the half hour in her own office. Kevin and Matt took the two chairs at her desk, and I ran it standing at the end of it, next to the speakerphone, with a page of notes in my hand and Northgate's letter in its plastic sleeve a few inches from my elbow. Outside her window the trees on the street had gone the green they are for about a week. I had asked Rachel to be on the line. One of the two things was her board, and I was tired of meetings about the depot with nobody from the depot in them. The phone was giving us the yard: a reversing alarm, wind across the mouthpiece, and then her voice, saying she had until the next bus.

"Two things almost shipped," I said. "Kevin."

He had it ready. "A journey sets timers. One came back inside a wrapper, and the shell didn't open the wrapper, so the journey did nothing. No error. That's every timer a journey sets, and one of them is the one that gives up on a charger."

"And the second is Rachel's."

"Mine how?" said the phone.

"We put the envelope round stored events as well," Kevin said. "The journal stopped marking them for the read side. Your board would have frozen."

"Showing what?"

"Whatever was true when we shipped."

Rachel said nothing to that. The alarm went on behind her, and an engine under it.

"A test caught each of them," Kevin said. "I didn't. I read both changes and I passed both."

I hadn't asked him to say that part. He said it in the same voice as the rest.

Janet had been writing, and she stopped. "Matt tells me somebody sells this. So why are three of you writing it, and nearly stopping the depot's board to do it? Buy it."

In September I would have said yes before she had put the pen down. I didn't answer her at all. She watched me not answer, and let it go by. I had three names on my page and the same question written beside each. Linda would have asked it differently. I had spent an evening finding out how I would. I started with the top name.

"Matt. You carry the pager. What does each of them cost you?"

"Ours is a few hundred lines. I read them when it pages. Four surprises so far, and I'd budget for a fifth. It has holes. They're written down."

"And theirs?"

"I've read about theirs. I haven't compiled it. I couldn't confirm a price."

"Then I can't approve one," Janet said.

"Rachel. At the board."

"On a morning it works? Nothing, either way." Something heavy went past her. "It costs me the morning you change it."

I wrote that down in her words.

"And Janet. In front of Northgate."

She hadn't expected to be on the page. For a second or two I thought I had gone one name too far, in her office, at her own desk. She squared the pad in front of her before she answered.

"Northgate won't ask who wrote it," she said. "It costs me the day it's switched off. A fault or an unpaid invoice, I don't mind which."

Matt had brought a list: eight questions he wanted answered in writing before anybody bought anything, and three things that would send him back up those stairs to ask for the money. He passed it over the desk, and Janet read it through.

"Keep yours. For now. Put the eight and the three somewhere I can find them."

"ADR 0012," I said. "This afternoon."

I thought that was my half hour, and I had started to fold the page. Janet hadn't finished.

"Kevin. The tests that caught your two. What do they run on?"

"Small actors. Written for the test."

"So nothing that runs at the depot." She turned her pad round and slid it toward me, so that I could read what she had put under my name: one request, real node, as far as the row. "Before anything out there sends one of these envelopes, I want one request followed on a real node, from the request to the row you store." She looked at Kevin, and not unkindly. "I've had it recited."

"And tell me which morning it goes on," Rachel said. The bus was reversing right behind her voice by then. "I'll be at the board."

:::

## 17.7 Parents versus links

### Not every hop is a child

Three hops would stretch the trace as children: a projection may read `SessionEnded` days later in a rebuild, a journey's `EnergyFlow` timer fires minutes after the step that started it, and a charger's WebSocket request span lasts for hours.

A **span link** references another span's context, recording causality without joining its trace. By [convention](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/#consumer-spans) ("Consumer spans"), a process span "SHOULD link to the message’s creation context" and MAY use it as its parent only for single messages. Ohmline uses a **parent** when the work answers someone in the same request, a **link** when it runs on its own schedule and answers no one.

### Links in the shell

Tag `ch17-s07` adds `continuesTrace` to `ConsumerSpans.Start`:

```csharp
// File: src/Ohmline.ActorShell/Tracing/ConsumerSpans.cs @ ch17-s07
var span = continuesTrace
    ? ActorShellDiagnostics.ActivitySource.StartActivity(
        $"process {actorType}", ActivityKind.Consumer, envelope.ParentContext)
    : ActorShellDiagnostics.ActivitySource.StartActivity(
        $"process {actorType}",
        ActivityKind.Consumer,
        parentContext: default,
        links: [new ActivityLink(envelope.ParentContext)]);
```

`TracedPersistentActor` gains virtual `ContinuesTrace(message)`, true by default, and `ConversationId`, null by default. The journey overrides both:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/ChargingJourneyActor.cs @ ch17-s07
protected override string ConversationId => _journeyId.ToString();
// ...
protected override bool ContinuesTrace(object message) => message is not JourneyTimerElapsed;
// ...
private Unit StartTimer(JourneyEffect.StartTimer timer)
{
    Timers.StartSingleTimer(
        timer.Timer, TraceEnvelope.Wrap(new JourneyTimerElapsed(timer.Timer)), timer.Delay);
    return Unit.Value;
}
```

Every `process` span of a journey carries the journey's id in `messaging.message.conversation_id`, the [conventions'](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/#process-span) form of Hohpe and Woolf's [**Correlation Identifier**](https://www.enterpriseintegrationpatterns.com/patterns/messaging/CorrelationIdentifier.html) (*Enterprise Integration Patterns*, ch. 5 "Message Construction"). Session subscribers set it too, because a session's id is its journey's id (section 15.2), so one search finds every trace of a charge.

Akka.NET 1.5.76 delivers a timer's message inside an internal `TimerScheduler+TimerMsg` wrapper, so the shell also opens envelopes inside the `receive` delegate (`TracedPersistentActor.Invoke`); otherwise a traced timer message goes unhandled.

### Storing the deciding span with the event

Projections read the journal, so the trace must be stored there. Akka.NET 1.5.76 has no event metadata, and a write adapter runs in the journal actor, where no span is current. So `PersistAllTraced` persists `TraceEnvelope.Wrap(event)`, carrying the deciding `process` span, and `Recover<TraceEnvelope>` opens it.

The journal picks one write adapter by persisted type, so `ChargingTagger` never sees an envelope, and traced events would be stored untagged, invisible to every projection. The node therefore binds a composite of all contexts' taggers to `TraceEnvelope`:

```csharp
// File: src/Ohmline.ActorShell/Tracing/TraceEnvelopeTagger.cs @ ch17-s07
public object ToJournal(object evt)
{
    if (evt is TraceEnvelope envelope)
    {
        foreach (var tagger in taggers)
        {
            if (tagger.ToJournal(envelope.Message) is Tagged tagged)
            {
                return new Tagged(envelope, tagged.Tags);
            }
        }
    }

    return evt;
}
```

```csharp
// File: src/Ohmline.Node/TracedEventTagger.cs @ ch17-s07
public sealed class TracedEventTagger()
    : TraceEnvelopeTagger(new ChargingTagger(), new SiteEnergyTagger());
```

> **Warning:** `Akka.Persistence.Journal.Tagged` is a struct. A first version used LINQ's `FirstOrDefault`, which returned a default `Tagged` with null tags when no tagger matched, and the SQL journal failed every write of an untagged context with `ArgumentNullException`. Match with `is Tagged`, as the loop does.

### Projections, frames and one charge

`ProjectionRunner` starts a span for every traced event:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionSpans.cs @ ch17-s07
public static Activity? Start(ProjectionStream stream, EventEnvelope envelope)
{
    if (envelope.Event is not TraceEnvelope traced)
    {
        return null;
    }

    // A root, whatever the stream's thread had current: the write is a link, not a parent.
    Activity.Current = null;
    var span = ChargingDiagnostics.ActivitySource.StartActivity(
        $"process {stream.ProjectionId}",
        ActivityKind.Consumer,
        parentContext: default,
        links: [new ActivityLink(traced.ParentContext)]);
```

The span stays current while the projection runs, so when a subscriber (section 15.1) asks an actor, the actor's span becomes a child. At the gateway, `FrameSpans` starts a root `receive ocpp` span per frame, linked to the connection's request span. One charge, ended from the charger, then looks like this:

```mermaid
flowchart LR
    subgraph T1["Trace 1: the frame"]
        F["receive ocpp"] --> C["process ChargerConnectionActor"]
        C --> S["process ChargingSessionActor"] --> W["persist SessionEnded"]
    end
    subgraph T2["Trace 2: the journey reacts"]
        R["process journey-session-relay-v1"] --> J["process ChargingJourneyActor"]
        J --> P["persisted ChargingJourneyActor"] --> B["POST /holds/{id}/capture"]
    end
    S -. link .-> R
    T2 -. "conversation_id = journey id" .- T1
```

Billing issues the receipt in a third trace. Replies are not traced (ADR 0012), so a journey step triggered by one, such as `TokenLocked`, runs in no span.

> **Try it**
>
> ```bash
> git checkout ch17-s07
> git diff ch17-s06 ch17-s07 --stat
> git diff ch17-s06 ch17-s07 -- src/Ohmline.ActorShell/Tracing src/Ohmline.Node
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `22 files changed, 803 insertions(+), 46 deletions(-)`. The run reports 2,169 tests and no failures, among them `Given_a_timer_started_in_a_trace_then_it_fires_in_a_new_trace_linked_to_it`.

## 17.8 Testing traces

### The real pipeline, observed

Tag `ch17-s08` hosts a real node in memory and adds OpenTelemetry's in-memory exporter, 1.21.0, to its provider, so the test sees what production would export:

```csharp
// File: tests/Ohmline.Telemetry.Tests/TracedNode.cs @ ch17-s08
protected override void ConfigureWebHost(IWebHostBuilder builder) =>
    builder
        .UseEnvironment("Development")
        .UseSetting("ConnectionStrings:ohmline", postgres.ConnectionString)
        .UseSetting("Akka:Remote:Port", "0")
        // A node that has just started is slow over its first commands while every test
        // assembly runs at once: more than production's 5 s before the edge gives up.
        .UseSetting("Ohmline:Charging:AskTimeout", "00:00:20")
        .UseSetting("Ohmline:SiteEnergy:AskTimeout", "00:00:20")
        .UseSetting("Ohmline:DriverAccounts:AskTimeout", "00:00:20")
        .ConfigureTestServices(services => services
            .AddSingleton<IPaymentPort, InMemoryPaymentPort>()
            .AddSingleton<IChargerCommandPort, LoggingChargerCommandPort>()
            .ConfigureOpenTelemetryTracerProvider(tracing =>
                tracing.AddInMemoryExporter(new QueueCollection(_exported))));
```

Each request carries a fresh trace id in `traceparent`, which ASP.NET Core continues, so a test can find its own spans. The journey test checks each span's parent and the conversation id:

```csharp
// File: tests/Ohmline.Telemetry.Tests/TraceShapeTests.cs @ ch17-s08
started.StatusCode.ShouldBe(HttpStatusCode.Accepted);
var journeyId = started.Headers.Location!.ToString()["/journeys/".Length..];
var spans = await SpansAsync(node, trace, "process IdTokenActor");
var request = spans.Single(span => span.Kind == ActivityKind.Server);
var asked = spans.Single(span => span.DisplayName == "process ChargePointActor");
var journey = spans.Single(span => span.DisplayName == "process ChargingJourneyActor");
var persisted = spans.Single(span => span.DisplayName == "persisted ChargingJourneyActor");
var told = spans.Single(span => span.DisplayName == "process IdTokenActor");
asked.ParentSpanId.ShouldBe(request.SpanId);
journey.ParentSpanId.ShouldBe(request.SpanId);
persisted.ParentSpanId.ShouldBe(journey.SpanId);
told.ParentSpanId.ShouldBe(persisted.SpanId);
journey.GetTagItem("messaging.message.conversation_id").ShouldBe(journeyId);
```

A second test follows `POST /charge-points/` to its journal row, stored with serializer 9100.

### What to assert

Assert relations (`ParentSpanId` against `SpanId`, `Links`), `Kind`, `Source.Name` and names, never durations or total span counts, which depend on timing. Spans end asynchronously, a parent sometimes after its child, so `SpansAsync` polls, with a deadline, until the named span and its ancestors are exported.

> **Note:** these tests carry `[Trait("Category", "Integration")]` and need Podman or Docker.

> **Try it**
>
> ```bash
> git checkout ch17-s08
> git diff ch17-s07 ch17-s08 --stat
> git diff ch17-s07 ch17-s08 -- tests/Ohmline.Telemetry.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 312 insertions(+), 2 deletions(-)`. The run reports 2,172 tests and no failures, among them `Given_a_journey_then_what_it_tells_other_actors_stays_in_the_request_trace`.

## 17.9 Buy versus build: Phobos

The shell's tracing cost a few hundred lines and four surprises, each found by a test. ADR 0012 lists its gaps. Replies and `PipeTo` results come back plain, because an envelope would break `Ask<T>`. Akka.Streams stages and DistributedPubSub publishes other than the charger commands are not traced. `ReceiveAsync` handlers would end their span at the first `await`. A frame that `ChargerConnectionActor` stashes gets two spans.

Petabridge's **Phobos** is the commercial alternative. According to its [release notes](https://phobos.petabridge.com/articles/releases/RELEASE_NOTES.html), read on 2026-11-04 and not compiled for this book because it needs a licence, version 2.12.1 (2026-08-27) upgrades to Akka.NET 1.5.71; 2.0 moved to OpenTelemetry, and 2.12.0 added trace-context propagation through Akka.Streams. Its [tracing documentation](https://phobos.petabridge.com/articles/tracing/index.html) says it creates spans "each time your actor receives a message" and propagates trace context over Akka.Remote without configuration. Its [installation guide](https://phobos.petabridge.com/articles/installation.html) says the packages come from a private Sdkbin feed, available after purchasing a licence. The 1.0.0 notes say Phobos "no longer has any per-node licensing"; current pricing is unconfirmed, and the notes say nothing about Akka.NET 1.6.

Tag `ch17-s09` records the decision as ADR 0012: keep the manual tracing, which is vendor-neutral and tested, and re-evaluate when an incident's trace stops at a gap, when Ohmline adopts streams or async handlers, or when the shell's tracing changes in consecutive releases. A purchase must first answer eight questions in writing:

| Criterion | The question |
|---|---|
| Coverage | Do `TraceShapeTests` pass against it, with the gaps closed? |
| Version lag | How soon after an Akka.NET release does it follow, and what of 1.6? |
| Distribution | Can CI restore it, and can the sample build without a licence? |
| Cost | Does the licence cost less than the time spent on the shell? |
| Overhead | What does it add per message, and can it sample by actor type? |
| Data | Does it put message contents on spans, against Ohmline's privacy rules? |
| The journal | Does serializer 9100 stay registered while envelope rows exist? |
| Exit | Does everything still run with tracing off if the licence lapses? |

Stored events contain trace envelopes, so any replacement must leave their serializer in place and never wrap a message twice.

> **Try it**
>
> ```bash
> git checkout ch17-s09
> git diff ch17-s08 ch17-s09 --stat
> git diff ch17-s08 ch17-s09 -- docs/adr
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `3 files changed, 107 insertions(+)`, all documentation. The run still reports 2,172 tests and no failures.

## Summary

- Telemetry is a port: contexts record through the BCL's `ActivitySource` and `Meter`, one of each per context under a durable name, and only the host defaults reference the OpenTelemetry SDK, listening to `Ohmline.*`.
- `Activity.Current` travels with the execution context, which a mailbox does not carry, so trace context must travel with the message as W3C strings.
- A `TraceEnvelope` with a permanent serializer that keeps the inner message's own crosses mailboxes, nodes and the journal without touching the contracts; the shard extractor routes through it.
- The shell opens envelopes in `AroundReceive` and records CONSUMER spans; wrapping the receive delegate tells a stash pass from a handled message, and retroactive `persist` spans keep callbacks in the trace.
- A span is a child when someone waits for the answer and a linked root when the work runs on its own schedule; a conversation id ties a journey's traces together.
- Whole-trace tests run the real node with an in-memory exporter, choose their trace id through `traceparent`, and assert relations rather than timings.

## DDD canon covered

Layered / Hexagonal / Clean; Functional core / actor shell; Message extractor; Serialization strategy and serializer IDs; Projections via Persistence Query; Process manager actor with timers.

## Exercises

1. **Reflect.** Replies are not traced, so the journey step after `TokenLocked` runs in no span. Decide whether to change that. Weigh wrapping replies (which breaks `Ask<T>`), a trace field in the reply contracts, a link to the span stored with the journey's last event, and how often an incident would need that span.
2. **Reflect.** `LinkTests.Given_a_timer_started_in_a_trace_then_it_fires_in_a_new_trace_linked_to_it` warms the `Alarm` up with an untraced `Arm` and then waits for that arm's `Rang` before it sends the traced one. Explain what could reach `TestActor` first without that wait on a loaded machine, why the test looks the ring's span up by its trace id with `SingleAsync` instead of searching the spans recorded so far, and how a warm-up message that starts no timer would remove the need for both.
3. **Extend.** Starting from `ch17-s07`, carry the trace through `PipeTo` in `ChargingJourneyActor.Pipe`: capture the envelope before the task runs and wrap its result. Write a test in `Ohmline.Telemetry.Tests` with a persistent actor that pipes a task's result to itself and expects the result's `process` span to be the child of the span that started the task.
4. **Break it.** At `ch17-s02`, change `AddSource(OhmlineTelemetry)` to `AddSource(builder.Environment.ApplicationName)` and run `Ohmline.Node.Tests`. Expect `Given_the_defaults_then_every_Ohmline_source_is_listened_to_and_no_other` to fail where it asserts that the `Ohmline.Probe…` source has listeners.
5. **Break it.** At `ch17-s08`, remove `.AddTraceEnvelopeTagger<TracedEventTagger>()` from `WithOhmlineJournal` and run the integration tests. Expect `Given_a_stored_event_then_a_projection_links_to_the_span_that_decided_it` to fail after its 20 s deadline with no linked span, because traced events are now stored without tags and no projection reads them. Note which other read-model tests fail with it.
