# Chapter 10. The Aggregate as a Persistent Actor: Commands, Events and the Journal

> **In this chapter you will:**
>
> - compose a node with Akka.Hosting, one `AddXxxContext()` extension per bounded context, and keep every union off the wire;
> - write events with a System.Text.Json serializer whose manifests and identifier are permanent, and freeze their shapes with golden files;
> - run a decider inside a `ReceivePersistentActor` and draw its command path, from `Decide` through `PersistAll` to the reply that carries the version;
> - prove what the actor does while a write is in flight, and choose between `Persist`, `PersistAsync`, `PersistAll` and `DeferAsync` for a given aggregate;
> - read the real journal rows that Akka.Persistence.Sql writes to SQLite, and see what the journal does when two incarnations of one aggregate both try to write;
> - extract a `DeciderActor` base class and put the session and site-budget deciders in it.

> **Starting point:** `ch09-s06`, the three deciders, their policies and the domain test suite of Chapter 9.
>
> ```bash
> git checkout ch09-s06
> ```

::: story

## The story: Then nothing happens

The review was at ten on the first Thursday of December, in the drivers' training room above the depot office. There was snow on the yard, and four corners of tape were still on the long wall where Linda's brown paper had hung in October. Somebody had pushed two tables together. We had one side, with Russ in the last chair by the door, and the fleet manager had the end.

Northgate's side was one woman in her fifties. This was Irene, the name Janet had given us in September. She had a paper notebook and a mechanical pencil, and she said no to coffee. I found out later that she had sat for years in Northgate's control room before she ever reviewed an agreement. That morning I only saw that she and Rachel nodded to each other like people who had met, and they hadn't.

She had read the incident report twice, and said so. "On that Tuesday we asked you for 40 kW back. If we asked again this morning, what decides?"

That one was mine, and I had been ready for it since about four in the morning. I showed her the rule and its owner, `SitePowerBudget`, one per site. I gave her Rachel's nineteen lines, and she read them, and then read them again. I told her about the thousand mornings, and the one Kevin had broken on purpose. Irene wrote in the notebook and gave no sign whether any of it was any good. When I stopped she went on writing until she had finished. I managed not to add anything, and I remember thinking that it was going well.

"Now I'd like to watch one thing happen," she said. "A driver at one end, a charger at the other. You choose."

I looked at Linda. I did it without deciding to, the way you put a hand out for a rail. She was looking out of the window at the yard. I waited, and looked again, and she was still looking at the yard. So I looked at Kevin.

"A reservation," he said. "At 07:40 a bus driver reserves connector 1 of charge point `OHM-SLC-0042`, for fifteen minutes."

He ran it. One event came back on his laptop, `ConnectorReserved`, valid until 07:55. "That's the decision. Every test we have agrees with it. There are 809."

"And then?"

"Then nothing happens." He said it in the voice he uses for test results.

Irene's pencil had stopped. "A second driver asks for the same connector a second later. What does he find?"

"Nothing. There's no decision there for him to respect."

"And if your laptop restarts at 07:41?"

"The reservation's gone."

"Who tells the first driver's app that the answer was yes?"

"Nothing we've built."

I had four lines in my notebook in last night's handwriting. I had written them at the kitchen table as a list of what came next, and I read them out now because I wanted one of us to say what was missing before she had to: no identity, no clock, no storage, no mailbox.

"On a server it would do those things," Irene said. I think she meant it kindly. It was the only thing she offered us all morning.

"No," I said. "A server would have a function on it that nobody calls."

She wrote that down. "Where does it run?"

"On that laptop," Kevin said. "The 809 too. None of them has been to the depot."

He had told Janet this question was coming. He had said it in our room two weeks before, for the record, and here it was in nearly his words, and he answered it as if it were news to him as well. He didn't look at Janet and he didn't look at me. I would have found it easier if he had.

"And if we sent this depot a notice at ten past ten?"

"It would meet the old system, with September's fix in it. That closes the one sequence in your report."

"And the others?"

"Me," Rachel said.

Irene turned and looked at her, and for the first time that morning wrote nothing.

The fleet manager had kept quiet until then, and said one thing. "The first bus leaves at 06:10, whoever owns the rule."

"The order of the twelve weeks was my decision," Janet said. "Two weeks ago I was told there was time to run this here or to prove it right, and not both, and that you would ask where it runs. I chose proof."

Kevin studied his keyboard. I had expected to be the one who answered for the laptop. I had never pictured Janet stepping in front of it.

Irene heard all of it out. Then she turned back a page and gave us the outcome, which was conditional and would be in writing tomorrow. No draw over the limit at this depot during the probation, and a single one ends the agreement. By the last Friday of February, a live notice here applied by software in which one component owns the rule, with nobody setting a charger by hand; Northgate would send it that week and would not name the day. And from today, for every notice, a record within one working day of what was asked, what was decided and in what order.

It took me a moment to understand that we hadn't lost. Nobody had said the agreement was over, and nobody had said it was safe. Rachel already had a clean shift sheet on her clipboard.

"One more thing, and it isn't a condition," Irene said to Janet. "I'd like to hear when something changes. Not when it's mended."

"You will."

"Thank you. That's what I needed." She closed the notebook.

Russ caught up with Janet on the stairs. He hadn't spoken in the room. "I'm going to ask Northgate what the bigger connection costs," he said, "so there is a second piece of paper." He went on down ahead of us, in no hurry.

Janet stopped on the landing with her coat over her arm. "What comes first?"

"Somewhere for it to live," I said. "Then those four."

"This time I'd like the part that runs."

"It has to be both."

"It was one of them this morning."

:::

## 10.1 What the shell owns; a composition root with Akka.Hosting

### Five responsibilities, one place each

Gary Bernhardt's ["functional core, imperative shell"](https://www.destroyallsoftware.com/screencasts/catalog/functional-core-imperative-shell) (*Destroy All Software* screencast "Functional Core, Imperative Shell", 2012) separates pure decisions from the code that performs effects. For an aggregate, that code is the actor shell (section 1.6), with five responsibilities:

| The shell owns | Because the decider cannot | Mechanism in this book |
|---|---|---|
| Identity | A pure function has no address | Persistence id `charge-point-OHM-SLC-0042`, later a shard entity (Chapter 12) |
| Concurrency | Two calls at once would both see the old state | One mailbox, one message at a time |
| Durability | Returned events vanish with the process | `PersistAll` to a journal (sections 10.4 to 10.9) |
| Time | Reading a clock makes a function untestable | `TimeProvider`, read once per command into a `DecisionContext` |
| Messaging | Nobody can be answered by a return value | Wire-safe replies (section 10.2), serialized (section 10.3) |

### The composition root

Mark Seemann's [**composition root**](https://blog.ploeh.dk/2011/07/28/CompositionRoot/) ("Composition Root", 2011) is the one place that assembles an application's object graph. Ohmline's is `src/Ohmline.Node`, where Akka.Hosting builds the `ActorSystem` from the generic host's dependency injection and configuration:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch10-s01
using Akka.Hosting;
using Ohmline.Charging.Actors;

var builder = WebApplication.CreateBuilder(args);

// The one clock of the node. Actors read it once per command into a DecisionContext.
builder.Services.AddSingleton(TimeProvider.System);

builder.Services.AddAkka("ohmline", akka => akka
    .ConfigureLoggers(loggers =>
    {
        loggers.ClearLoggers();
        loggers.AddLoggerFactory(); // Akka.NET logs through Microsoft.Extensions.Logging.
    })
    .AddChargingContext());

var app = builder.Build();

// Liveness only: the process is up and serving HTTP. Readiness arrives with the cluster.
app.MapGet("/alive", () => TypedResults.Text("alive"));

app.Run();
```

Tests can substitute a `FakeTimeProvider`. `AddChargingContext()` lives beside Charging's actors:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs @ ch10-s01
public static class ChargingAkkaExtensions
{
    extension(AkkaConfigurationBuilder akka)
    {
        /// <summary>
        /// Empty for now. Section 10.3 adds Charging's serializer and section 10.4 the charge
        /// point actor.
        /// </summary>
        public AkkaConfigurationBuilder AddChargingContext() => akka;
    }
}
```

One extension member (section 3.7) per bounded context keeps wiring with its code; test hosts share it. The node references only `Ohmline.Charging.Actors` from Charging and holds no domain logic.

> **Try it**
>
> ```bash
> git checkout ch10-s01
> git diff ch09-s06 ch10-s01 --stat
> dotnet run --project src/Ohmline.Node
> curl -i http://localhost:5180/alive     # in a second terminal
> ```
>
> The diff shows `9 files changed, 94 insertions(+)`. The node logs `Now listening on: http://localhost:5180`, and `curl` prints `HTTP/1.1 200 OK` followed by `alive`. Stopping the node logs `CoordinatedShutdown invoked due to [Reason:Akka.Actor.CoordinatedShutdown+ClrExitReason]`. The test total stays at 809.

## 10.2 Protocol: commands in, replies out, and the union trap

The decider's answer, a `Result<ImmutableArray<ChargePointEvent>, ChargePointError>`, never goes on the wire.

### Replies are closed records

Akka.NET 1.5's default serializer restores a told union with `Value == null` (section 3.9). So ADR 0003 requires a `closed record` hierarchy for anything told, asked, replied with or persisted:

```csharp
// File: src/Charging/Ohmline.Charging.Contracts/Replies.cs @ ch10-s02
// ...
public closed record CommandReply;

/// <summary>
/// The command was decided and every event it caused is in the journal. The version is the
/// aggregate's sequence number afterwards: the number of events it has ever recorded. A command
/// that changed nothing answers with the version it found.
/// </summary>
public sealed record CommandAccepted(long Version) : CommandReply;

/// <summary>
/// The command was refused and nothing was recorded. The code is stable and meant for programs
/// (<c>reserved-for-another-token</c>); the message is a sentence for people and logs, and may
/// change wording at any time.
/// </summary>
public sealed record CommandRejected(string Code, string Message) : CommandReply;
```

`CommandAccepted` carries the aggregate's **version**, its sequence number after the command. A command answered this way is Request-Reply in Vernon's [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (ch. 6 "Message Construction", section "Request-Reply", p. 209): the reply type is as much a part of the protocol as the command.

`GetChargePointStatus` derives from a separate `ChargePointQuery`, so no decider sees a question. Its answer, `ChargePointStatus`, is plain data at a version.

### Mapping the error union in the shell

One exhaustive switch maps the `ChargePointError` union:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ErrorMapping.cs @ ch10-s02
public static class ErrorMapping
{
    extension(ChargePointError error)
    {
        public string Code => error switch
        {
            ChargePointError.NotRegistered => "not-registered",
            ChargePointError.AlreadyRegistered => "already-registered",
            ChargePointError.UnknownConnector => "unknown-connector",
            ChargePointError.ConnectorUnavailable => "connector-unavailable",
            ChargePointError.ReservedForAnotherToken => "reserved-for-another-token",
            ChargePointError.ConnectorFaulted => "connector-faulted",
            null => throw DefaultError(nameof(ChargePointError)),
        };

        public CommandRejected ToReply() => new(error.Code, error.Message);
    }
// ...
}
```

An unmapped reason does not compile. The `null` arm handles `default(ChargePointError)` (section 3.3).

Inbound messages need a protocol union only when they share no common base (section 15.2).

### A `Send` that never tells a union

Unwrap a union before telling it:

```csharp
// File: src/Ohmline.ActorShell/Messaging/SendExtensions.cs @ ch10-s02
public static class SendExtensions
{
    extension(IActorRef recipient)
    {
        /// <summary>Tells the case, from the current actor (no one, outside an actor).</summary>
        public void Send<TProtocol>(TProtocol message)
            where TProtocol : IUnion =>
            recipient.Tell(CaseOf(message));

        /// <summary>Tells the union's case, from <paramref name="sender"/>.</summary>
        public void Send<TProtocol>(TProtocol message, IActorRef sender)
            where TProtocol : IUnion =>
            recipient.Tell(CaseOf(message), sender);
    }
// ...
}
```

`CaseOf` returns the case record, or throws for a default union. The tests set `akka.actor.serialize-messages = on`, which serializes every message as if it crossed nodes.

> **Anti-pattern: persisting or telling a union wrapper.** Branch `wrong/ch10-s02-union-on-the-wire` contains a shell that replies with `Sender.Tell(refusal)`, where `refusal` is a `ChargePointError`, instead of `Sender.Tell(refusal.ToReply())`. With `serialize-messages` on, the test receives a `ChargePointError` whose `Value` is `null`: the reason, the connector and the expiry are all gone, and nothing threw.

> **Try it**
>
> ```bash
> git checkout ch10-s02
> git diff ch10-s01 ch10-s02 --stat
> git diff ch10-s01 ch10-s02 -- src
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch10-s02-union-on-the-wire
> dotnet test --project tests/Ohmline.Charging.Actors.Tests
> ```
>
> The diff shows `12 files changed, 308 insertions(+)`, including the new projects `tests/Ohmline.ActorShell.Tests` and `tests/Ohmline.Charging.Actors.Tests`. The run reports `total: 822`, `failed: 0`. On the side branch, `Demonstrates_an_error_union_replied_as_it_is_arrives_empty` passes: it asserts that the reply's `Value` is `null`.

::: story

## The story: While the journal is empty

By Friday afternoon there was a process running on my desk. If you asked it whether it was alive, it said `alive`.

"That's its whole conversation," Kevin said. "I checked."

I had asked it more often than I would have admitted. It was Linda's last day, and nobody had mentioned that since nine. She was at the end table, reading, with her roll of paper propped against the chair, and I had a sentence ready for her. I'd had it since Wednesday night. It had "twelve weeks" in it and the word "taught", and I had taken "grateful" out twice and put it back. At lunch, at his desk, I had tried it on Kevin over his sandwich. He said it was accurate, and that she would dislike every word of it.

Janet came down at two with Northgate's letter. It was addressed to her by name, as the officer accountable for each condition, and every record was to go over her signature.

"Three conditions and one name," she said. She put it down on Linda's table and not on ours. "I can extend you. Twelve more weeks, same terms."

I hadn't known she was going to offer. For about three seconds I had another twelve weeks of somebody at the end of the table.

"No, thank you," Linda said. "The first twelve were about what the rule is. The next twelve are about whether it runs, and I know telephone switches, not chargers."

"I've paid for worse."

"And if I stay, the questions stay mine." She nodded toward me. "She waited for me twice yesterday. I was looking out of the window on purpose."

I had worked that much out on the drive home. It was different hearing it said, with Janet standing there, and I got out from under it the quickest way I know, which is with a plan.

"We store one `ConnectorReserved` tonight," I told Janet. "In the default format. We pick the format properly next week." After Thursday I wanted her to go back upstairs with one thing that had been written down somewhere a restart couldn't reach.

"`status2`," Kevin said. "That was going to be fixed later. Later turned out to be after the first row."

He had tried the default on a branch before lunch, and he turned his screen round. Near the front of the stored reservation was a name: `Ohmline.Charging.Domain.ChargePoints.ConnectorReserved, Ohmline.Charging.Domain`.

"Which of these names are written down with the data?" Linda said. It was his own question, from October, and he knew it when he heard it.

"The namespace, the class and the project. The one we chose, `charging.connector-reserved.v1`, isn't in there."

"It's one row," I said. "I'll delete it on Monday."

"Then that isn't stored. It's a demonstration." He turned the screen back. "Which did you want to show Janet?"

Janet looked from him to me. "Is anything stored today or not?"

"No," I said, and it cost me something. "Next week. The format, and then the first row."

"And if you get the format wrong?"

"Then we get it wrong while the journal's empty," Kevin said. "A mistake in an empty one costs nothing. I don't know another day I'll be able to say that."

She took the letter back upstairs. Kevin printed the stored names, twenty-four of them now, and went down the page with his pencil. Around four he looked up, at Linda.

"October. The workshops. Did that need four weeks?"

"No. Three. I should have had you write one rule partway through, and watched it fail."

"That's a week of Rachel in the yard."

"Yes."

She didn't dress it up and he didn't press. He went back to his names. I sat with my sentence and waited for a gap of the right shape. Twice I thought I had one. The first time she turned a page, and the second time Kevin sneezed.

At five she put her coat on and stood the roll of brown paper in the corner by the whiteboard.

"Keep it," she said. "It's most of a roll."

She said good night to both of us, as she had every other Friday, and went, on time. I still had the sentence.

:::

## 10.3 Serialization before the first persisted event

Choose the event format while the journal is empty: every later version must read it.

### What Akka.NET writes by default

An event is stored as its serializer's **identifier**, a **manifest** saying what the bytes are, and the bytes. Akka.NET 1.5's default for user types is Newtonsoft.Json, identifier 1, with an empty manifest and the CLR type in the data: `"$type":"Ohmline.Charging.Domain.ChargePoints.ConnectorReserved, Ohmline.Charging.Domain"`. Three consequences:

- **A rename breaks replay** with `Could not find type ...`.
- **Value objects with private constructors do not come back.** `SiteConfiguration` is written, then refused on reading.
- **Unions arrive empty** (section 3.9).

`SerializerWithStringManifest` separates a stored record's name from the class that reads it. The [Akka.NET documentation](https://getakka.net/articles/serialization/serialization.html#serializer-with-string-manifest) (*Serialization*, section "Serializer with String Manifest") recommends it for evolving data.

### A manifest serializer on System.Text.Json

`ManifestJsonSerializer`, the base of every context's serializer, builds two lookups from a hand-written registry:

```csharp
// File: src/Ohmline.ActorShell/Serialization/ManifestJsonSerializer.cs @ ch10-s03
public abstract class ManifestJsonSerializer : SerializerWithStringManifest
{
    private readonly FrozenDictionary<Type, string> _manifests;
    private readonly FrozenDictionary<string, Type> _types;
    private readonly JsonSerializerOptions _options;
// ...
    protected ManifestJsonSerializer(
        ExtendedActorSystem system,
        IReadOnlyDictionary<Type, string> manifests,
        Action<JsonSerializerOptions>? configure = null)
        : base(system)
    {
        _manifests = manifests.ToFrozenDictionary();
        _types = manifests
            .ToDictionary(pair => pair.Value, pair => pair.Key) // Throws on a manifest used twice.
            .ToFrozenDictionary();
        _options = CreateOptions(configure);
    }

    public override string Manifest(object o) =>
        _manifests.TryGetValue(o.GetType(), out var manifest)
            ? manifest
            : throw new ArgumentException(
                $"{GetType().Name} has no manifest for {o.GetType()}. Add one to its registry.",
                nameof(o));
```

`ToDictionary` throws on a duplicate manifest; building a `FrozenDictionary` directly silently keeps the last one.

Reading uses the second lookup, from manifest to type:

```csharp
// File: src/Ohmline.ActorShell/Serialization/ManifestJsonSerializer.cs @ ch10-s03
    public override object FromBinary(byte[] bytes, string manifest) =>
        _types.TryGetValue(manifest, out var type)
            ? JsonSerializer.Deserialize(bytes, type, _options)
                ?? throw new SerializationException($"The '{manifest}' payload is null.")
            : throw new SerializationException(
                $"{GetType().Name} ({Identifier}) does not know the manifest '{manifest}'.");

    private static JsonSerializerOptions CreateOptions(Action<JsonSerializerOptions>? configure)
    {
        var options = new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            RespectNullableAnnotations = true,
            RespectRequiredConstructorParameters = true,
            TypeInfoResolver = new DefaultJsonTypeInfoResolver(),
            Converters = { new ValueObjectConverter(), new JsonStringEnumConverter() },
        };
        configure?.Invoke(options);
        options.MakeReadOnly();
        return options;
    }
```

Akka.NET expects `SerializationException` for an unreadable message. The `Respect...` options make the reader strict about what must be present; unknown properties are ignored (section 20.2). `ValueObjectConverter` writes a value object as its raw value and reads it through `TSelf.Create` (section 3.6), which refuses an invalid one.

Charging's serializer supplies the registry and the identifier:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Serialization/ChargingSerializer.cs @ ch10-s03
public sealed class ChargingSerializer(ExtendedActorSystem system)
    : ManifestJsonSerializer(system, Manifests)
{
    /// <summary>The name Akka.NET knows the serializer by, in configuration and logs.</summary>
    public const string Name = "charging";

    /// <summary>Every message whose type derives from one of these is written here.</summary>
    public static IReadOnlyList<Type> BoundTypes { get; } =
    [
        typeof(ChargePointCommand),
        typeof(ChargePointEvent),
        typeof(ChargePointQuery),
        typeof(ChargePointStatus),
        typeof(CommandReply),
    ];

    public static FrozenDictionary<Type, string> Manifests { get; } = new Dictionary<Type, string>
    {
        [typeof(RegisterChargePoint)] = "charging.register-charge-point.v1",
        [typeof(ReserveConnector)] = "charging.reserve-connector.v1",
// ...
        [typeof(ChargePointRegistered)] = "charging.charge-point-registered.v1",
        [typeof(ConnectorReserved)] = "charging.connector-reserved.v1",
// ...
        [typeof(CommandAccepted)] = "charging.command-accepted.v1",
        [typeof(CommandRejected)] = "charging.command-rejected.v1",
    }.ToFrozenDictionary();

    /// <summary>Permanent: Ohmline's serializer ids are listed in ADR 0007.</summary>
    public override int Identifier => 9101;
}
```

All 24 manifests follow `{context}.{kebab-type-name}.v{N}`. Commands, queries and replies are registered because they cross the cluster. Binding the five base types covers every leaf:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs @ ch10-s03
        public AkkaConfigurationBuilder AddChargingContext() =>
            akka.WithCustomSerializer(
                ChargingSerializer.Name,
                ChargingSerializer.BoundTypes,
                system => new ChargingSerializer(system));
```

### Freezing the shapes with golden files

A registry does not catch a removed field, so each manifest gets a **golden file**, the exact JSON written:

*File: tests/golden/charging.connector-reserved.v1.json @ ch10-s03*

```json
{
  "tokenUid": "04A2B3C4D5E6F7",
  "expiresAt": "2026-11-04T07:55:00-07:00",
  "connectorNumber": 1,
  "chargePointId": "OHM-SLC-0042",
  "commandId": "019a4f6e-1c00-7d2a-9b3e-5c0a00000042",
  "occurredAt": "2026-11-04T07:40:00-07:00"
}
```

`SerializationTests` checks each message's identifier, round trip and golden file, both ways. For a shape never released, `OHMLINE_ACCEPT_GOLDEN=1` rewrites the files.

ADR 0007 makes permanent the manifest scheme and identifiers 9100 to 9104, with 9105 to 9199 reserved, far above Akka.NET's own (its [*Serialization* guide](https://getakka.net/articles/serialization/serialization.html#creating-new-serializers) says 0 to 40, its [*Serializer ID Code Table*](https://getakka.net/articles/serialization/codes.html) 1 to 100). Renaming or moving a C# type, or adding an optional field, keeps the manifest. Any other change of shape needs a new manifest version, read for ever beside the old one (section 20.3).

> **Anti-pattern: the default Newtonsoft serializer in the journal.** It works on the first day and fails on the first rename. Branch `wrong/ch10-s03-default-serializer` removes the registration from `AddChargingContext()`; its two `Demonstrates_` tests pass by asserting that the payload contains the assembly-qualified type and that a renamed type makes stored events unreadable.

The cost is one registry line and one golden file per message type; in return, a pull request that changes stored data shows it.

> **Try it**
>
> ```bash
> git checkout ch10-s03
> git diff ch10-s02 ch10-s03 --stat
> git diff ch10-s02 ch10-s03 -- src/Ohmline.ActorShell
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch10-s03-default-serializer
> dotnet test --project tests/Ohmline.Charging.Actors.Tests
> ```
>
> The diff shows `38 files changed, 893 insertions(+), 4 deletions(-)`, 24 of them golden files. The run reports `total: 934`, `failed: 0`. On the side branch, both `Demonstrates_` tests in `DefaultSerializerTests` pass.

## 10.4 ReceivePersistentActor: Decide, PersistAll, Evolve, reply

### The command path

A `ReceivePersistentActor` stores events in the journal under a durable name, its **persistence id**. `Recover<T>` handlers rebuild state from stored events; `Command<T>` handlers take live messages. The diagram follows one `ReserveConnector`:

```mermaid
sequenceDiagram
    participant Sender
    participant ChargePointActor
    participant ChargePoint as ChargePoint (decider)
    participant Journal
    Sender->>ChargePointActor: ReserveConnector
    ChargePointActor->>ChargePointActor: replyTo = Sender, then DecisionContext.From(clock)
    ChargePointActor->>ChargePoint: Decide(state, command, context)
    ChargePoint-->>ChargePointActor: Ok([ConnectorReserved])
    ChargePointActor->>Journal: PersistAll: one AtomicWrite
    Journal-->>ChargePointActor: stored as sequence number 2
    ChargePointActor->>ChargePoint: Evolve(state, ConnectorReserved), in the event callback
    ChargePointActor-->>Sender: CommandAccepted(2), in the onComplete callback
    Note over ChargePointActor,Journal: A rejection skips the journal: CommandRejected at once
```

`PersistAll` hands a decision's events to the journal as one **atomic write**. Once they are stored, each event's callback applies it with `Evolve`, then `onComplete` replies with `LastSequenceNr`, the version: a yes must survive a crash. A decision with no events is accepted at the current version.

Never evolve before the write: if the write then failed, memory would disagree with the journal, and the next command would be decided against an event that was never stored.

### The actor

The constructor registers the handlers:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargePoints/ChargePointActor.cs @ ch10-s04
public sealed class ChargePointActor : ReceivePersistentActor
{
    private readonly ChargePointId _chargePointId;
    private readonly TimeProvider _clock;
    private ChargePointState _state = ChargePoint.Initial;

    public ChargePointActor(ChargePointId chargePointId, TimeProvider clock)
    {
        _chargePointId = chargePointId;
        _clock = clock;
        PersistenceId = PersistenceIdOf(chargePointId);

        Recover<ChargePointEvent>(Apply);

        // First match wins: questions are answered before anything is decided.
        Command<GetChargePointStatus>(_ =>
            Sender.Tell(_state.ToStatus(_chargePointId, LastSequenceNr)));
        Command<ChargePointCommand>(Handle);
    }

    /// <summary>Durable vocabulary: <c>charge-point-OHM-SLC-0042</c>, for ever.</summary>
    public override string PersistenceId { get; }

    public static string PersistenceIdOf(ChargePointId chargePointId) =>
        $"charge-point-{chargePointId}";
```

If the persistence id format changes, every charge point recovers empty. Recovery and live commands share `Apply` because `Evolve` is total and deterministic (section 7.5). The command handler is the diagram in code:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargePoints/ChargePointActor.cs @ ch10-s04
    private void Handle(ChargePointCommand command)
    {
        var replyTo = Sender;
        var decision = ChargePoint.Decide(_state, command, DecisionContext.From(_clock));
        switch (decision)
        {
            case Ok<ImmutableArray<ChargePointEvent>> { Value.IsEmpty: true }:
                replyTo.Tell(new CommandAccepted(LastSequenceNr));
                break;
            case Ok<ImmutableArray<ChargePointEvent>> accepted:
                // One decision, one atomic write. Each event is applied once it is stored, and
                // the sender hears yes only after the last one.
                PersistAll(
                    accepted.Value,
                    Apply,
                    () => replyTo.Tell(new CommandAccepted(LastSequenceNr)));
                break;
            case Err<ChargePointError> rejected:
                replyTo.Tell(rejected.Error.ToReply());
                break;
            case null:
                throw new InvalidOperationException("Decide returned a default Result.");
        }
    }

    private void Apply(ChargePointEvent @event) => _state = ChargePoint.Evolve(_state, @event);
```

Only `accepted.Value`, closed-record cases, is persisted, never the `Result` union. Capture `replyTo` before persisting: the [Akka.NET documentation](https://getakka.net/articles/persistence/event-sourcing.html#:~:text=The%20sender%20of%20a%20persisted%20event) (*Event Sourcing*) says a persisted event's sender is the command's sender, which we have not tested for the newer `onComplete` callback.

Until sharding (Chapter 12), a parent, `ChargePointDirectory`, starts one `ChargePointActor` per charge point and forwards with the original sender. The journal is in memory until section 10.7.

### The first shell tests, serialized from the start

The shell tests use `PersistenceTestKit`'s in-memory journal and this configuration:

```csharp
// File: tests/Ohmline.Testing/ActorTestConfig.cs @ ch10-s04
    public static Config Config { get; } = ConfigurationFactory.ParseString(
        $"""
        akka.actor.serialize-messages = on
        akka.actor.serialize-creators = off
        akka.test.timefactor = {TimeFactor.ToString(CultureInfo.InvariantCulture)}
        """);
```

`serialize-messages = on` makes a union or a type without a manifest fail in the test, not in the first cluster. Props are not serialized, because they hold a clock. This test pins down what the version means:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/ChargePoints/ChargePointActorTests.cs @ ch10-s04
    [Fact]
    public async Task Given_accepted_commands_then_each_version_counts_the_events_persisted()
    {
        var chargePoint = Start();
        await Accept(chargePoint, Register(), version: 1);
        await Accept(chargePoint, Reserve(1, DriversCard), version: 2);
        _clock.Advance(TimeSpan.FromMinutes(16));

        // The lapsed reservation expires and the new one is made: two events in one decision.
        chargePoint.Tell(Reserve(1, SomeoneElsesCard), TestActor);

        await ExpectMsgAsync(new CommandAccepted(4), cancellationToken: Ct);
    }
```

The version counts events, not commands, so it jumps from 2 to 4.

> **Try it**
>
> ```bash
> git checkout ch10-s04
> git diff ch10-s03 ch10-s04 --stat
> git diff ch10-s03 ch10-s04 -- src/Charging/Ohmline.Charging.Actors
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `16 files changed, 486 insertions(+), 21 deletions(-)`. The run reports `total: 944`, `failed: 0`; the new tests are in `ChargePointActorTests` and `ChargePointDirectoryTests`.

## 10.5 While the write is in flight: the internal stash

Until a write completes, its event is decided but not applied, so the actor must decide nothing else.

### The idea: a slow journal becomes mailbox latency

Between `PersistAll` and its last callback, Akka.Persistence parks incoming messages in an **internal stash**, separate from an actor's own `IWithStash` stash, then returns them to the front of the mailbox in arrival order.

```mermaid
sequenceDiagram
    participant TestActor
    participant ChargePointActor
    participant Stash as internal stash
    participant Journal
    TestActor->>ChargePointActor: ReserveConnector(1, driver's card)
    ChargePointActor->>Journal: PersistAll([ConnectorReserved])
    Note over Journal: HeldWrite holds the write
    TestActor->>ChargePointActor: GetChargePointStatus
    ChargePointActor->>Stash: stashed
    TestActor->>ChargePointActor: OccupyConnector(1, someone else's card)
    ChargePointActor->>Stash: stashed
    Note over TestActor: no reply for 500 ms
    Journal-->>ChargePointActor: stored as 2 (test releases the write)
    ChargePointActor-->>TestActor: CommandAccepted(2)
    Stash->>ChargePointActor: unstash in arrival order
    ChargePointActor-->>TestActor: ChargePointStatus, version 2, connector 1 reserved
    ChargePointActor-->>TestActor: CommandRejected("reserved-for-another-token")
```

Per persistence id, events are written in the order `Decide` returned them, their callbacks run in that order, and no command or query observes a half-applied decision. The second driver is refused because their command is decided only after the reservation has been applied: a slow journal costs latency, never a race.

### Holding a write in a test

Akka.Persistence.TestKit 1.5.76 cannot hold a write, but accepts an `IJournalInterceptor`, called once per event. `HeldWrite<TEvent>` awaits a gate the test opens, and `Quiet` is 500 ms:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/ChargePoints/InFlightWriteTests.cs @ ch10-s05
        var slowJournal = HeldWrite<ConnectorReserved>.Create();
        await Journal.OnWrite.SetInterceptorAsync(slowJournal);

        chargePoint.Tell(Reserve(1, DriversCard), TestActor);
        await slowJournal.Reached.WaitAsync(Dilated(TimeSpan.FromSeconds(3)), Ct);
        chargePoint.Tell(Status(), TestActor);
        chargePoint.Tell(Occupy(1, SomeoneElsesCard), TestActor);

        await ExpectNoMsgAsync(Quiet, Ct);
        slowJournal.Release();

        await ExpectMsgAsync(new CommandAccepted(2), cancellationToken: Ct);
        var status = await ExpectMsgAsync<ChargePointStatus>(cancellationToken: Ct);
        status.Version.ShouldBe(2);
        status.Connectors[0].State.ShouldBe(ConnectorStatus.Reserved);
        status.Connectors[0].ReservedFor.ShouldBe(DriversCard);
        var rejected = await ExpectMsgAsync<CommandRejected>(cancellationToken: Ct);
        rejected.Code.ShouldBe("reserved-for-another-token");
```

> **Note:** `HeldWrite` keeps its gates in a static dictionary keyed by an id. With `serialize-messages` on, `SetInterceptorAsync` sends the interceptor to the journal in a message, so the journal holds a serialized copy, and a `TaskCompletionSource` completed in the copy does nothing for the test. Delegate predicates such as `FailIf` have the same problem, one reason section 10.6's learning tests run without `serialize-messages`.

### What the stash costs

The stash is unbounded by default, so one slow database grows the stash of every busy aggregate it serves. The [reference configuration's](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/persistence.conf#L19-L23) `akka.persistence.internal-stash-overflow-strategy` throws `StashOverflowException` past a bound, but when we tried 1.5.73 with `stash-capacity = 2`, on the default and a deque-based mailbox, it still handled three stashed messages, so this book does not claim to know how to bound it. Against a slow journal, use the journal circuit breaker (section 11.3), `stash` spans (section 17.6; mailbox depth misses this wait, section 18.2) and a journal connectivity check (section 18.5).

> **Try it**
>
> ```bash
> git checkout ch10-s05
> git diff ch10-s04 ch10-s05 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `2 files changed, 103 insertions(+)`. The run reports `total: 945`, `failed: 0`, with `Given_a_write_in_flight_when_more_messages_arrive_then_they_wait_in_order` the new test.

## 10.6 Persist, PersistAsync, PersistAll and DeferAsync

### Four calls in one table

| Call | Stashes new messages? | Callback order | Per-entity throughput | Right for |
|---|---|---|---|---|
| `Persist` | Yes, until its callback has run | Per call, in order | One write round trip per event | One event per command |
| `PersistAll` | Yes, until the last callback and `onComplete` | Event order, then `onComplete` | One atomic write per decision | Every decider (house rule) |
| `PersistAsync`, `PersistAllAsync` | No | In order, interleaved with new commands | Highest | Recording facts that are never refused |
| `DeferAsync` | No, and writes nothing | After every earlier `PersistAsync` callback | Not a write | An acknowledgement after async writes |

In `learn/Ch10.PersistenceLab.Tests`, `InterleavingCounter` differs from `StashingCounter` only in calling `PersistAsync` instead of `Persist`:

```csharp
// File: learn/Ch10.PersistenceLab.Tests/Counters/InterleavingCounter.cs @ ch10-s06
        Command<GetCount>(_ => Sender.Tell(new Count(_count)));
        Command<Increment>(_ =>
        {
            var replyTo = Sender;
            PersistAsync(new Incremented(), _ =>
            {
                _count++;
                replyTo.Tell(new Counted(_count));
            });
        });
```

With the write held, `StashingCounter` leaves `GetCount` unanswered, then sends `Counted(1)` and `Count(1)`. `InterleavingCounter` answers at once:

```csharp
// File: learn/Ch10.PersistenceLab.Tests/PersistAsyncInterleavesTests.cs @ ch10-s06
        counter.Tell(new Increment(), TestActor);
        await journal.Reached.WaitAsync(Dilated(TimeSpan.FromSeconds(3)), Ct);
        counter.Tell(new GetCount(), TestActor);

        // Answered while the event is still being written: the count does not include it.
        await ExpectMsgAsync(new Count(0), cancellationToken: Ct);
        journal.Release();
        await ExpectMsgAsync(new Counted(1), cancellationToken: Ct);
```

For a counter that is a stale read; for a decider it is a wrong decision.

### Where PersistAsync and DeferAsync belong

`PersistAsync` suits an actor that records facts and never refuses one. The lab's `MeterLog` stores readings this way and answers a `Checkpoint` with `DeferAsync`: the checkpoint waits for the writes before it, not those after.

### PersistAll keeps one decision atomic

`PersistAll` hands the journal one `AtomicWrite`, stored whole or not at all; `Persist` in a loop hands it one write per event. [Akka.Analyzers flags the loop](https://getakka.net/articles/debugging/rules/AK1006.html) (rule AK1006; message text in [`RuleDescriptors.cs`](https://github.com/akkadotnet/akka.analyzers/blob/dev/src/Akka.Analyzers/Utility/RuleDescriptors.cs)) as non-performant. The stronger reason is atomicity: the lab's `OneByOneCounter` calls `Persist` in a loop, and when it stands at 2, handles a three-event increment and fails to write event 4, it recovers at 3, a partial decision.

> **Warning:** the test journal does not write a batch atomically. In the lab's third test, a failure injected at event 4 of a three-event `PersistAll` still leaves event 3 stored. A database journal writes the batch in one database transaction, which section 10.9 demonstrates on SQLite. Test atomicity against the real journal, never against the in-memory one.

> **Version note:** the `PersistAll` overloads with an `onComplete` callback exist in 1.5.76; [Petabridge dates them](https://petabridge.com/blog/crud-to-cqrs-akka-persistence/), with the async handler overloads, to 1.5.57 (Aaron Stannard, "Migrating from CRUD to CQRS and Event-Sourcing with Akka.Persistence", section "New Akka.Persistence APIs: Async Event Handlers").

> **Anti-pattern: `PersistAsync` in a decider shell.** Branch `wrong/ch10-s06-persist-async-decider` changes one call in `ChargePointActor`, and two drivers can both be told yes for one connector.

```diff
# git diff ch10-s06 wrong/ch10-s06-persist-async-decider -- '*ChargePointActor.cs'
@@ -56,9 +56,9 @@ public sealed class ChargePointActor : ReceivePersistentActor
                 replyTo.Tell(new CommandAccepted(LastSequenceNr));
                 break;
             case Ok<ImmutableArray<ChargePointEvent>> accepted:
-                // One decision, one atomic write. Each event is applied once it is stored, and
-                // the sender hears yes only after the last one.
-                PersistAll(
+                // WRONG ON PURPOSE (branch wrong/ch10-s06-persist-async-decider): nothing waits
+                // for this write, so the next command is decided before these events are applied.
+                PersistAllAsync(
                     accepted.Value,
                     Apply,
                     () => replyTo.Tell(new CommandAccepted(LastSequenceNr)));
```

With the first write held, two `OccupyConnector` commands for connector 1, from two cards, are both accepted, as versions 2 and 3.

The house rule: **deciders always use `PersistAll`**, because every Ohmline aggregate can refuse a command.

> **Try it**
>
> ```bash
> git checkout ch10-s06
> git diff ch10-s05 ch10-s06 --stat
> dotnet test --project learn/Ch10.PersistenceLab.Tests
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch10-s06-persist-async-decider
> dotnet test --project tests/Ohmline.Charging.Actors.Tests
> ```
>
> The diff shows `13 files changed, 419 insertions(+)`. The lab runs 7 tests, and the solution reports `total: 952`, `failed: 0`. On the side branch, `Demonstrates_two_drivers_both_occupy_one_connector` passes and `InFlightWriteTests` fails with `Expected no messages during 00:00:00.5000000, instead we received <ChargePointStatus { ... Version = 1 ... }>`: nothing was stashed.

::: story

## The story: Ten days

The Thursday after Linda left there was a new machine under Matt's desk, and Kevin and I went to his corner to tell him what it was for. Matt let us both finish before he said anything.

"What do I look at when it breaks?"

Kevin opened the journal, which was a file now, and read him one morning of `OHM-SLC-0042` row by row.

"Who's allowed to change one?"

"Nobody."

"You."

"Nobody."

"So it's a log nobody's allowed to tidy." Matt wrote that on his whiteboard, in capitals. "First one I've had."

That was how Matt joined. Until then he had heard about our work the way he heard about everybody's, by being phoned when it stopped. By the Monday we had 1,093 tests, all passing, which Kevin no longer took as news from the depot, and Janet came down to ask when the depot would start obeying the new system.

"Not on what we've tested," Kevin said. "First it listens. Nothing at the depot obeys it until it has agreed with the yard for ten working days running. A day it disagrees, zero. Rachel says whether a day agreed."

I would have said it sooner and softer, and she would have heard a date in it.

"My name is on the letter," Janet said, "so it's my condition too. Ten."

The tap went on that morning: from then on the old system sent Matt's machine, which we had started calling the pilot, a copy of everything it was asked at the depot, and ignored the answer. The pilot started with a new journal and nothing in it. In the depot office a second display went up beside the live board to show what the pilot had decided, and that was the comparison. After her shift Rachel sent Kevin one line. The pilot had agreed with the yard all day, and it had not met 0043, which was at the vendor.

"That's a day," Kevin said, and wrote a 1 under the sentence in the box.

He wrote a number there every afternoon that week, each under the last, and I got into the habit of being in the room when he did. It was the first week since September that had ended better than it began. On Friday the box said 5. The office was shutting for two weeks, people were carrying their plants home, and Janet stopped in our doorway with her coat on.

"Can I tell the board the first week back?"

I did the sum while she was still asking, which felt like thinking. Rachel was working the closure. The comparison didn't take holidays. We would be past ten before anybody was back at a desk.

"Yes," I said.

Kevin looked at the box. He didn't look at me.

I drove to Vernal on Christmas Eve and stayed three days. At the sink, with a dish towel in my hand, I promised my mother that the laptop would stay shut until the fourth. I meant it when I said it, which is how I mean most things.

On New Year's Day it was open on the kitchen table. The inversion had been down on the valley all week, a gray lid with the mountains gone behind it, and from the window I could see the neighbor's carport and not much else. I had been thinking about the first week back since I got home. From what I could see of it, the comparison had gone on agreeing with the yard right through the closure. But what was agreeing was the build from before Christmas, and the one we meant to switch to had never heard a bus. I had said yes to a date. It seemed the careful thing to let the new build hear a few buses before I stood behind it. So I put a release candidate on the pilot's node, from my kitchen, on a holiday, and watched it start.

The phone rang. My father phones on Sundays at six. This was a Friday afternoon, and I had it to my ear before I had thought about who it might be.

"It's your dad. Happy New Year. You working?"

"No."

I was looking straight at it. He said good, and told me about the snow on the pass: how far up they had plowed, and who had tried it anyway. I made the right noises in the right places. While he talked I looked at the sill, at the glass insulator he gave me when I moved out. On the screen the candidate was agreeing with everything it was sent. I remember being pleased, and thinking that I would tell him about it some Sunday, once it had worked.

The call lasted as long as his coffee. The candidate had not been on an hour when there was a line in the comparison that I couldn't explain.

I read it several times. My first thought was the box, and what one bad day did to the number in it. I took the candidate off, and sat and watched the comparison go on agreeing, line after line, until it was dark enough outside that the window had my kitchen in it. Afterward nothing looked different.

I closed the laptop. I didn't phone Kevin, or Matt. There was nothing to tell them, was how I put it to myself: it had been on, and now it was off. The insulator on the sill had my pens in it.

:::

## 10.7 Real storage: Akka.Persistence.Sql on SQLite

A developer node stores its journal in a SQLite file, through the plugin and tables the cluster of section 12.10 uses on PostgreSQL.

The plugin, **Akka.Persistence.Sql**, is built on Linq2Db and serves SQLite, PostgreSQL, SQL Server and others. It replaces the per-database plugins: [`Akka.Persistence.PostgreSql`](https://www.nuget.org/packages/Akka.Persistence.PostgreSql) and [`Akka.Persistence.SqlServer`](https://www.nuget.org/packages/Akka.Persistence.SqlServer) are deprecated on NuGet in its favor, and [`Akka.Persistence.Sqlite`](https://www.nuget.org/packages/Akka.Persistence.Sqlite) has had no release since 1.5.39. It releases on its own schedule, so it has its own pinned version, 1.5.73. The node adds it with `WithSqlPersistence`:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch10-s07
var journal = builder.Configuration.GetConnectionString("journal")
    ?? throw new InvalidOperationException(
        "ConnectionStrings:journal is not set. In Development, appsettings.Development.json " +
        "sets it to a SQLite file.");

builder.Services.AddAkka("ohmline", akka => akka
    .ConfigureLoggers(loggers =>
    {
        loggers.ClearLoggers();
        loggers.AddLoggerFactory(); // Akka.NET logs through Microsoft.Extensions.Logging.
    })
    .WithSqlPersistence(
        connectionString: journal,
        providerName: ProviderName.SQLiteMS,
        autoInitialize: true, // Creates missing tables; Chapter 20 owns the schema instead.
        tagStorageMode: TagMode.TagTable)
    .AddChargingContext());
```

`ProviderName.SQLiteMS` is the Linq2Db provider for Microsoft.Data.Sqlite, the most specific name, as the [plugin's documentation](https://github.com/akkadotnet/Akka.Persistence.Sql#the-classic-way-using-hocon) advises for performance. Owned migrations replace `autoInitialize` in section 20.8. `TagMode.TagTable` keeps event tags in their own table (Chapter 13).

The first persistent actor creates the database file. The node has no command endpoint until section 12.5, so `NodeRestartTests` reserves, restarts on the same file, and reads version 2 with connector 1 still reserved.

> **Try it**
>
> ```bash
> git checkout ch10-s07
> git diff ch10-s06 ch10-s07 --stat
> git diff ch10-s06 ch10-s07 -- src/Ohmline.Node
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 157 insertions(+), 3 deletions(-)`. The run reports `total: 953`, `failed: 0`; the new test is `Given_a_reservation_when_the_node_restarts_then_the_reservation_is_kept`.

## 10.8 A guided tour of the journal

`JournalTourTests` sends a node on SQLite `RegisterChargePoint`, `ReserveConnector` and an `OccupyConnector` for someone else's card, then reads the tables:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/JournalTour/JournalTourQueries.cs @ ch10-s08
    /// <summary>One aggregate's events in order. The message column is UTF-8 JSON.</summary>
    public const string Journal = """
        SELECT ordering, persistence_id, sequence_number, created, deleted,
               manifest, identifier, writer_uuid, message
        FROM journal
        WHERE persistence_id = $persistenceId
        ORDER BY sequence_number
        """;
```

### The tables

`autoInitialize` created three tables. The journal:

```sql
-- File: docs/journal-tour.md @ ch10-s08
CREATE TABLE [journal]
(
	[ordering]        INTEGER        NOT NULL PRIMARY KEY AUTOINCREMENT,
	[created]         INTEGER        NOT NULL,
	[deleted]         Bit            NOT NULL,
	[persistence_id]  NVarChar(255)  NOT NULL,
	[sequence_number] INTEGER        NOT NULL,
	[message]         VarBinary      NOT NULL,
	[manifest]        NVarChar(500)      NULL,
	[identifier]      INTEGER            NULL,
	[writer_uuid]     NVarChar(128)      NULL
)
CREATE UNIQUE INDEX journal_uq ON journal (persistence_id, sequence_number)
CREATE INDEX journal_created_idx ON journal (created)
CREATE INDEX journal_sequence_number_idx ON journal (sequence_number)
```

The others are `tags`, keyed by `(ordering_id, tag)`, and `snapshot`, keyed by `(persistence_id, sequence_number)`.

### The rows

These rows come from a real run, shown without the payloads:

```text
# File: docs/journal-tour.md @ ch10-s08
ordering=1 | persistence_id=charge-point-OHM-SLC-0042 | sequence_number=1
  | created=639294642278539950 (2026-11-05T08:30:27.8539950+00:00) | deleted=False
  | manifest=charging.charge-point-registered.v1 | identifier=9101
  | writer_uuid=2620fa9aa3da4417baa4f57738f9d859
# ...
ordering=2 | persistence_id=charge-point-OHM-SLC-0042 | sequence_number=2
  | created=639294642278638408 (2026-11-05T08:30:27.8638408+00:00) | deleted=False
  | manifest=charging.connector-reserved.v1 | identifier=9101
  | writer_uuid=2620fa9aa3da4417baa4f57738f9d859
# ...
tags: 0 rows
snapshot: 0 rows
```

Each payload is the JSON of section 10.3, read back with `Sys.Serialization.Deserialize(bytes, identifier, manifest)`, as recovery does. Column by column:

| Column | What it holds | Used by |
|---|---|---|
| `ordering` | A position across all persistence ids, in insert order | Persistence Query's offset (Chapter 13) |
| `persistence_id` | The aggregate's durable name | Recovery; sharding (Chapter 12) |
| `sequence_number` | 1, 2, ... per persistence id, without gaps: the version | Recovery; `journal_uq` (section 10.9) |
| `created` | .NET ticks, UTC, when the journal wrote the row | Retention, incident timelines |
| `deleted` | Marks the highest row kept after a delete | `DeleteMessages` (section 11.7) |
| `manifest`, `identifier` | `charging.connector-reserved.v1` and `9101`, from our serializer | Choosing the reader on replay |
| `message` | The event as UTF-8 JSON | The serializer only |
| `writer_uuid` | One id per actor incarnation | The replay filter (section 10.9) |

`created` is a storage fact, from the wall clock of the machine that wrote the row, not the node's `TimeProvider`; the decision's time is a domain fact, `occurredAt`.

The rejected `OccupyConnector` has no row, and no command is stored: the journal records what happened, never what was asked.

> **Warning:** reading these tables is for learning and for incident work. Application code never reads them and never writes them: it asks the aggregate, and from Chapter 13 it reads the read journal. A row edited by hand to fix a poison event breaks the guarantees of this whole chapter (section 11.3).

> **Try it**
>
> ```bash
> git checkout ch10-s08
> git diff ch10-s07 ch10-s08 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 351 insertions(+)`. The run reports `total: 955`, `failed: 0`. `docs/journal-tour.md` holds the full rows and DDL as the test printed them; `writer_uuid`, `created` and `commandId` differ on every run.

## 10.9 One writer per persistence id: sequence numbers instead of locks

A relational repository protects an aggregate with **optimistic concurrency**: load the row with its version, decide, and write back only if the version is unchanged (Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577), ch. 10 "Aggregates", section "Implementation", ["Optimistic Concurrency"](https://www.informit.com/articles/article.aspx?p=2020371&seqNum=8)).

### The actor is the lock

`ChargePointActor` relies instead on the **single-writer guarantee**: at most one live incarnation of each persistence id at any moment. On one node, `ChargePointDirectory` gives it; in a cluster, sharding and the split-brain resolver do (sections 12.1 and 12.2). Helland's ["Life Beyond Distributed Transactions"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007, section 2 "Entities") describes the same shape: a uniquely keyed entity, updated atomically by one owner, with no transaction spanning entities.

Given one writer, its mailbox decides one command at a time and `Decide` always sees every earlier event, so an optimistic check has nothing to catch. Where a person decides from a screen that may be stale, the command can still carry the version they saw (section 19.3).

### What two writers look like

Two live incarnations would both recover to sequence number n and write n + 1. `TwoIncarnationsTests` stages that by bypassing the directory:

```mermaid
sequenceDiagram
    participant first as ChargePointActor (first)
    participant second as ChargePointActor (second)
    participant Journal
    first->>Journal: 1 ChargePointRegistered, 2 ConnectorReserved
    second->>Journal: recover: replays 1 and 2
    first->>Journal: 3 ConnectorReserved (connector 2)
    Journal-->>first: stored
    second->>Journal: 3 ReservationExpired, 4 ConnectorReserved (one batch)
    Journal-->>second: UNIQUE constraint failed: whole batch refused
    second->>second: OnPersistFailure: logs ERROR and stops
    Note over second: stashed GetChargePointStatus becomes a dead letter
```

`second` runs on a clock 16 minutes ahead:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/JournalTour/TwoIncarnationsTests.cs @ ch10-s09
        // Both are at sequence number 2. The first writes 3.
        await AcceptAsync(first, Reserve(2, DriversCard), 3);

        // The second decides from what it recovered: the reservation of connector 1 has lapsed,
        // so it writes ReservationExpired and ConnectorReserved as 3 and 4, in one batch.
        second.Tell(Reserve(1, SomeoneElsesCard), ActorRefs.NoSender);
        second.Tell(Status(), ActorRefs.NoSender); // Waits in the internal stash.
// ...
        rows.Select(row => row.SequenceNumber).ShouldBe([1, 2, 3]); // No 4: the batch failed.
// ...
        rows.Select(row => row.WriterUuid).Distinct().ShouldHaveSingleItem();
        failure.Cause.ShouldNotBeNull().GetBaseException().ShouldBeOfType<SqliteException>()
            .SqliteErrorCode.ShouldBe(19); // SQLITE_CONSTRAINT
```

The logged cause is `SQLite Error 19: 'UNIQUE constraint failed: journal.persistence_id, journal.sequence_number'.` Four consequences:

- **The second write is refused whole.** Only sequence number 3 collided, yet there is no row 4: Akka.Persistence.Sql writes an atomic write in one database transaction.
- **`OnPersistFailure` stops the actor.** The sender gets no reply and would time out.
- **Stashed messages become dead letters.** Chapter 11 sets the failure policy; retries carry the same idempotency key (section 12.6).
- **History stays linear.** Every row is from the first writer, and a fresh incarnation recovers version 3.

On a journal without a unique index like `journal_uq`, Akka.Persistence's replay filter, `repair-by-discard-old` in [1.5.76's reference configuration](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/persistence.conf#L142-L152), is documented to use `writer_uuid` to discard an older writer's events that overlap a newer one's, and to log a warning. The sample does not exercise that path.

> **Warning:** none of this is a concurrency strategy. It is the net under the single-writer guarantee, which sharding and the split-brain resolver provide. Never run the same entities in two clusters or two deployments at once (section 21.8).

> **Try it**
>
> ```bash
> git checkout ch10-s09
> git diff ch10-s08 ch10-s09 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `2 files changed, 156 insertions(+)`. The run reports `total: 956`, `failed: 0`. The "Two writers" section of `docs/journal-tour.md` quotes the test's output.

## 10.10 A reusable DeciderActor and the other aggregates

Every decider has the shape of `IDecider<TState, TCommand, TEvent, TError>` (section 7.6), so one abstract base class in `Ohmline.ActorShell` holds the command path.

### Extracting the shell

The constructor registers the handlers, and two abstract members supply the replies:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch10-s10
public abstract class DeciderActor<TDecider, TState, TCommand, TEvent, TError>
    : ReceivePersistentActor
    where TDecider : IDecider<TState, TCommand, TEvent, TError>
    where TCommand : class
    where TEvent : class
{
    private readonly TimeProvider _clock;
// ...
    protected DeciderActor(string typeName, string entityId, TimeProvider clock)
    {
        PersistenceId = $"{typeName}-{entityId}";
        _clock = clock;

        Recover<TEvent>(@event => State = TDecider.Evolve(State, @event));
        Recover<RecoveryCompleted>(_ => OnRecovered());
        Command<TCommand>(Handle);
    }

    public override string PersistenceId { get; }

    /// <summary>The fold of every event so far, changed only here, through Evolve.</summary>
    protected TState State { get; private set; } = TDecider.Initial;

    /// <summary>The reply to a command that was accepted, at the aggregate's new version.</summary>
    protected abstract object Accepted(long version);

    /// <summary>The reply to a command the decider refused: the error mapped to the wire.</summary>
    protected abstract object Rejected(TError error);
```

`Decide` and `Evolve` are static abstract members, so the decider needs no instance. `Handle` is section 10.4's switch, replying through `Accepted` and `Rejected`. Two empty hooks serve Chapter 11's snapshots and timers: `OnEventApplied` runs after each stored event but not during recovery, and `OnRecovered` runs on `RecoveryCompleted`.

The replies are hooks because `Ohmline.ActorShell` may reference no bounded context. The cost is that Site Energy has its own `BudgetCommandAccepted` and `BudgetCommandRejected`, a second reply hierarchy for the HTTP edge of Chapter 12.

`ChargePointActor` shrinks from 75 lines to 38:

```diff
# git diff ch10-s09 ch10-s10 -- '*ChargePoints/ChargePointActor.cs'
-public sealed class ChargePointActor : ReceivePersistentActor
+public sealed class ChargePointActor
+    : DeciderActor<ChargePoint, ChargePointState, ChargePointCommand, ChargePointEvent,
+        ChargePointError>
 {
-    private readonly ChargePointId _chargePointId;
-    private readonly TimeProvider _clock;
-    private ChargePointState _state = ChargePoint.Initial;
+    /// <summary>Durable vocabulary: the shard type name and the persistence id prefix.</summary>
+    public const string TypeName = "charge-point";
 
     public ChargePointActor(ChargePointId chargePointId, TimeProvider clock)
-    {
-        _chargePointId = chargePointId;
-        _clock = clock;
-        PersistenceId = PersistenceIdOf(chargePointId);
-
-        Recover<ChargePointEvent>(Apply);
-
-        // First match wins: questions are answered before anything is decided.
+        : base(TypeName, chargePointId.Value, clock) =>
         Command<GetChargePointStatus>(_ =>
-            Sender.Tell(_state.ToStatus(_chargePointId, LastSequenceNr)));
-        Command<ChargePointCommand>(Handle);
-    }
+            Sender.Tell(State.ToStatus(chargePointId, LastSequenceNr)));
```

The base class registers `Command<TCommand>` before the subclass's query handler, which is safe only because queries never derive from the command base.

### The other aggregates

`ChargingSessionActor` and `SitePowerBudgetActor` are each a type name, a constructor and two overrides. The budget's test reaches `BudgetCommandAccepted(5)` after a configuration, two requests and a two-event curtailment.

`SiteEnergySerializer`, identifier 9102, has 14 manifests `site-energy.<kebab-name>.v1` with golden files. Its converters read configurations through `Create`, so constructors stay private and an invalid one is refused with `JsonException`. Variant values inside messages, such as `PriorityClass`, carry a `"$kind"` discriminator.

> **Note:** with `serialize-messages` on, Akka.Persistence copies its own journal-internal messages with Newtonsoft, events included, and that copy failed on `SiteConfiguration`'s private constructor. `ActorTestConfig.With` now installs a `BoundTypeJsonConverter` that hands such objects to their own serializer.

> **Anti-pattern: anemic actor and logic in Receive.** An anemic actor takes setter-like messages and leaves the rules to its callers. Its mirror image puts the rules in handlers, tangled with `Persist` and `Tell`, where only actor tests reach them. Branch `wrong/ch10-s10-logic-in-receive` gives `ChargePointActor` a `Command<ReserveConnector>` handler that rejects whenever the connector is reserved for another token, forgetting that reservations lapse. Every decider test still passes, because the decider is no longer asked; `LogicInReceiveTests` shows the next driver turned away after 16 minutes. On `main`, a `DeciderActor` subclass cannot do this by adding a handler: the base registered `Command<TCommand>` first, and the first match wins.

> **Try it**
>
> ```bash
> git checkout ch10-s10
> git diff ch10-s09 ch10-s10 --stat
> git diff ch10-s09 ch10-s10 -- '*ChargePoints/ChargePointActor.cs'
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch10-s10-logic-in-receive
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `62 files changed, 1560 insertions(+), 60 deletions(-)`. The run reports `total: 1093`, `failed: 0`. On the side branch, `Demonstrates_a_lapsed_reservation_still_turns_the_next_driver_away` passes, every decider test passes, and two shell tests fail: `Given_accepted_commands_then_each_version_counts_the_events_persisted` and the two-writers test.

## Summary

- The shell owns identity, concurrency, durability, time and messaging, and nothing else; every rule stays in the decider.
- Anything told, replied with or persisted is a closed record under a permanent manifest; unions stay inside the actor, where they give exhaustive switches over decisions, errors and state.
- The serializer and its manifests are part of the stored data, so they are chosen before the first event is written and frozen by golden files; a rename is free, a shape change is a new manifest version.
- A command is decided, its events are written as one atomic write, each is applied only after it is stored, and the sender hears yes with the aggregate's version after the last one; a rejection writes nothing.
- While a write is in flight the actor decides nothing: later messages wait in the internal stash and run in arrival order, so a slow journal costs latency, never correctness. `PersistAsync` gives that up and belongs only to recorders that refuse nothing.
- One live writer per persistence id makes the sequence number the aggregate's version and the actor its own lock; if two writers ever collide, the journal's unique index refuses the second whole and stops it.

## DDD canon covered

Functional core / actor shell; Aggregates and [Vernon's 4 rules](https://www.informit.com/articles/article.aspx?p=2020371) (*Implementing Domain-Driven Design*, ch. 10 "Aggregates"); Event Sourcing (snapshots, upcasting); Serialization strategy and serializer IDs; Split-brain resolver and the single-writer guarantee; Domain Events; Refactoring Toward Deeper Insight; Anti-pattern catalog.

## Exercises

1. **Reflect.** Charging replies with `CommandAccepted` and Site Energy with `BudgetCommandAccepted`, the same shape twice. Weigh one shared reply type in the shared kernel against one per context: who owns the codes, how many serializers write them, what an HTTP edge serving both must do, and what changes when a third context arrives.
2. **Extend.** Starting from `ch10-s10`, add a query `GetSitePowerBudgetStatus` to Site Energy with a `SitePowerBudgetStatus` answer, a manifest in `SiteEnergySerializer` and a golden file. Start in `Ohmline.SiteEnergy.Contracts`, register the handler in `SitePowerBudgetActor`'s constructor, and write a test that asks for the status after the curtailment and sees version 5.
3. **Extend.** Starting from `ch10-s08`, extend `JournalTourTests` with a `ReleaseConnector` for connector 2, which changes nothing. Before running it, predict the reply and the number of rows; expect `CommandAccepted(2)` and still two rows.
4. **Break it.** At `ch10-s03`, change the manifest of `ConnectorReserved` to `charging.connector-held.v1` and run the Charging actor tests. Expect the golden-file theory to fail for the new name with "There is no golden file", and explain from ADR 0007 what this change would have done to a journal that already held reservations.
5. **Break it.** At `ch10-s04`, make `ChargePointActor` reply to a rejection with `rejected.Error`, the union itself, instead of `rejected.Error.ToReply()`. Run `Given_a_reservation_when_someone_else_plugs_in_then_nothing_is_persisted` with `serialize-messages` on, then off. Expect a `ChargePointError` where a `CommandRejected` was expected both times, empty only with serialization on, and explain which run tells the truth about a cluster.
