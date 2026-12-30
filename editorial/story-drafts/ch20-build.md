# Chapter 20. Events Are Forever: Evolving Schemas, Snapshots and Read Models

> **In this chapter you will:**
>
> - read any journal row on PostgreSQL or SQLite with a small tool, and name which of its parts can never change;
> - add a field to a stored event so that old rows, old nodes and new nodes all keep working;
> - upcast an old manifest version inside the serializer, and split or drop legacy events with a read event adapter;
> - keep a golden corpus that proves every shape ever written still reads, and let an unreadable snapshot fall back to replay;
> - rename a domain concept, hand the schema to a migrator, and build a new read model and a new contract version beside the old ones;
> - keep personal data out of events, and plan a restore that accounts for what already left the system.

> **Starting point:** `ch19-s08`, the driver app with its end-to-end trace, from Chapter 19.
>
> ```bash
> git checkout ch19-s08
> ```

## 20.1 What is really in your journal, and the contracts that never die

### The incident view

Today's code cannot be trusted to interpret yesterday's bytes, so this section reads them without it.

### Three schemas, not one

A stored event has three shapes; only the first is yours to change freely:

| Schema | Where it lives | Free to change? |
|---|---|---|
| Domain event | a `sealed record` in `*.Domain`, read by `Decide` and `Evolve` | Yes, as long as the serializer still maps its manifest to it |
| Persisted representation | a journal row: serializer id, manifest, payload bytes | Never in place; a new shape is a new manifest version |
| Wire message | the same bytes between two nodes in a rolling update | Only in two steps: every node reads it, then a node sends it |

Wlaschin draws this line with boundary DTOs ([*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/), 2018, ch. 11 "Serialization", section "Designing for Serialization"; ["Serializing your domain model"](https://fsharpforfunandprofit.com/posts/serializing-your-domain-model/)). `ChargingSerializer` is that boundary, an Anticorruption Layer (ACL) between your model and its own past, so the journal holds no C# type names:

```mermaid
flowchart LR
    DE["ConnectorReserved (domain event)"]
    SER["ChargingSerializer (id 9101)"]
    ROW["journal row: 9101, charging.connector-reserved.v1, JSON"]
    WIRE["remote message to another node"]
    DE -->|"ToBinary + Manifest"| SER
    SER --> ROW
    SER --> WIRE
    ROW -->|"FromBinary by manifest"| SER
```

### The permanent list

Changing anything listed in `docs/contracts-that-never-die.md` (tag `ch20-s01`) is a data migration, never a refactoring:

- **serializer ids** 9100 to 9104 (ADR 0007) and **manifests**: a row nobody can read is a poison event (section 11.3);
- **persistence id formats**, `{shard type name}-{entity id}`: a new prefix orphans the history;
- **shard type names** and **`maxNumberOfShards`** = 100: a change routes one entity to two places during a rolling update;
- **event tags**, **projection ids** and the projection daemon's stream order (Chapter 13);
- **Published Language** wire names, outbox positions and the driver app's **client contracts** (Chapters 16 and 19).

### A tool that knows no Ohmline type

`tools/Ohmline.JournalInspect` reads the journal or snapshot table, on PostgreSQL or SQLite, over plain ADO.NET. It references neither Akka.NET nor Ohmline, so it shows what is stored:

```csharp
// File: tools/Ohmline.JournalInspect/JournalQueries.cs @ ch20-s01
public static class JournalQueries
{
    /// <summary>One aggregate's events in order. The message column holds the payload.</summary>
    public const string Journal = """
        SELECT ordering, persistence_id, sequence_number, created, deleted,
               manifest, identifier, writer_uuid, message
        FROM journal
        WHERE persistence_id = @persistenceId
        ORDER BY sequence_number
        """;
    // ...
}
```

Most rows are trace envelopes (section 17.7), which `StoredPayload` opens:

```csharp
// File: tools/Ohmline.JournalInspect/StoredPayload.cs @ ch20-s01
public static StoredPayload Read(int? serializerId, string? manifest, byte[] bytes)
{
    if (serializerId == TraceEnvelopeSerializerId && manifest == TraceEnvelopeManifest)
    {
        var envelope = JsonSerializer.Deserialize<EnvelopeShape>(bytes, Web)
            ?? throw new JsonException("The trace envelope is null.");
        var outer = new StoredPayload(serializerId, manifest, "", envelope.TraceParent);
        return Read(envelope.SerializerId, envelope.Manifest, envelope.Payload) with
        {
            TraceParent = envelope.TraceParent,
            Envelope = outer,
        };
    }

    return new StoredPayload(serializerId, manifest, AsText(bytes));
}
```

`JournalInspectTests` prints two rows exactly as the tool does (PostgreSQL 19, trimmed):

```text
$ dotnet test --project tests/Ohmline.IntegrationTests -- \
    --filter-class "*JournalInspectTests" --show-live-output on
ordering=1 | persistence_id=charge-point-OHM-ITG-7273 | sequence_nr=1 | ...
  | serializer_id=9100>9101
  | manifest=ohmline.trace-envelope.v1>charging.charge-point-registered.v1
  | payload={"siteId":"slc-depot","connectorMaxPowers":[22,22],...}
ordering=2 | persistence_id=charge-point-OHM-ITG-7273 | sequence_nr=2 | ...
  | serializer_id=9100>9101
  | manifest=ohmline.trace-envelope.v1>charging.connector-reserved.v1
  | payload={"tokenUid":"04A2B3C4D5E6F7","expiresAt":"2026-11-05T23:00:28...",...}
```

`9100>9101` is an envelope from 9100 holding a message from 9101; both are contracts.

> **Try it**
>
> ```bash
> git checkout ch20-s01
> git diff ch19-s08 ch20-s01 --stat
> git show ch20-s01:docs/contracts-that-never-die.md
> dotnet test --project tests/Ohmline.JournalInspect.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `18 files changed, 884 insertions(+)`. The tool's own tests report `total: 8, failed: 0`, and the full run, which includes `JournalInspectTests` against PostgreSQL, reports 2,394 tests passing.

## 20.2 Tolerant readers and expand/contract

### The phase count

One phase draws about a third of the power of three at the same current, so Site Energy needs a phase count in `SessionStarted`.

### Be strict about what you need, lenient about the rest

Recovery, nodes in a rolling update and Published Language consumers all read shapes another release wrote. Each should be a **[Tolerant Reader](https://martinfowler.com/bliki/TolerantReader.html#:~:text=only%20take%20the%20elements%20you%20need)**: take only what you need, ignore what you do not recognize (Martin Fowler, "TolerantReader", 2011). `ManifestJsonSerializer` does so explicitly (tag `ch20-s02`):

```csharp
// File: src/Ohmline.ActorShell/Serialization/ManifestJsonSerializer.cs @ ch20-s02
private static JsonSerializerOptions CreateOptions(Action<JsonSerializerOptions>? configure)
{
    var options = new JsonSerializerOptions
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Skip,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
        TypeInfoResolver = new DefaultJsonTypeInfoResolver(),
        Converters = { new ValueObjectConverter(), new JsonStringEnumConverter() },
    };
    // ...
}
```

An unknown member is skipped, so older nodes read newer shapes. A missing member is refused unless its constructor parameter has a default, so no field is lost silently; a bare `int? PhaseCount` is still required.

### Adding the field the right way

The field goes last, with a default:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/SessionEvent.cs @ ch20-s02
/// <param name="PhaseCount">
/// The phases the car charges on, added in section 20.2. Optional, with a default, because
/// every session started before then was stored without it, and those events are read for ever.
/// </param>
public sealed record SessionStarted(
    SessionId SessionId,
    SiteId SiteId,
    ConnectorId ConnectorId,
    TokenUid TokenUid,
    TariffSnapshot Tariff,
    Money SpendCap,
    long MeterStartWh,
    int? PhaseCount = null)
    : SessionEvent(SessionId);
```

`Evolve` fills the gap:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch20-s02
/// <summary>
/// The terms the session started with. A session stored before the phase count was
/// recorded has none, and gets the assumed one: Evolve fills the gap, Decide never sees it.
/// </summary>
private static SessionTerms Terms(SessionStarted started) =>
    new(started.SessionId, started.SiteId, started.ConnectorId, started.TokenUid,
        started.Tariff, started.SpendCap)
    {
        PhaseCount = started.PhaseCount ?? SessionTerms.AssumedPhaseCount,
    };
```

`AssumedPhaseCount` is 3, the most any Ohmline connector supplies: a business decision, so a named domain constant, not a JSON default. The snapshot DTO applies it too.

### Read before you write

If the gateway sent `PhaseCount` in the same release, old nodes would drop it during the rollout or after a rollback. The safe order is **[parallel change](https://martinfowler.com/bliki/ParallelChange.html)**, or expand and contract (Danilo Sato, "ParallelChange", 2014):

```mermaid
flowchart LR
    R1["Release N: every node reads phaseCount, nothing sends it"]
    R2["Release N+1: the gateway sends phaseCount"]
    R3["Contract: stop writing the old shape, keep reading it"]
    R1 --> R2 --> R3
```

Each arrow is a deployment you can roll back alone; `ch20-s02` is release N. For stored events, the old reader is never removed.

ADR 0015 sets five rules:

1. Only add, and only optional fields.
2. Read before you write.
3. Never change a field's meaning, unit or type in place.
4. Expand, migrate, contract.
5. Freeze the old golden file, by copying it to `tests/golden/corpus/`, before accepting the new one.

> **Try it**
>
> ```bash
> git checkout ch20-s02
> git diff ch20-s01 ch20-s02 --stat
> git show ch20-s02:docs/adr/0015-event-evolution-rules.md
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*OlderShapeTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `22 files changed, 485 insertions(+), 12 deletions(-)`. The filtered run reports `total: 3, failed: 0`: the frozen `SessionStarted`, `StartSession` and session snapshot all read, the snapshot with three phases assumed. The full run reports 2,402 tests passing.

## 20.3 Upcasting inside the serializer

### A change that cannot be additive

`MeterValueRecorded` stores the charger's register as `long RegisterWh`, which cannot express a register per phase and leaves every reader to convert units. Rule 3 forbids changing it in place, so the new shape is a new manifest version, `charging.meter-value-recorded.v2`.

### The idea: upcasting

**Upcasting** converts an old version of an event to the current one as it is read (Greg Young, [*Versioning in an Event Sourced System*](https://leanpub.com/esversioning), 2017, chapter ["Basic Type Based Versioning"](https://leanpub.com/read/esversioning/leanpub-auto-basic-type-based-versioning), section "Define a Version of an Event"). Nothing on disk is rewritten; every replay costs a little CPU.

Ohmline upcasts in `FromBinary`, where the manifest names the shape. An `Upcaster` pairs an old shape with its conversion (tag `ch20-s03`):

```csharp
// File: src/Ohmline.ActorShell/Serialization/Upcaster.cs @ ch20-s03
public abstract class Upcaster
{
    private protected Upcaster()
    {
    }

    /// <summary>The shape the old manifest's JSON was written in.</summary>
    public abstract Type From { get; }

    /// <summary>The type written today, which the upcaster gives back.</summary>
    public abstract Type To { get; }

    /// <summary>Reads the JSON as <typeparamref name="TOld"/>, then converts it.</summary>
    public static Upcaster Create<TOld, TNew>(Func<TOld, TNew> upcast)
        where TOld : class
        where TNew : class =>
        new Typed<TOld, TNew>(upcast);

    /// <summary>Converts what was read from the old JSON into today's type.</summary>
    public abstract object Upcast(object old);
    // ...
}
```

The new domain event holds an `Energy` and an optional phase:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/SessionEvent.cs @ ch20-s03
public sealed record MeterValueRecorded(
    SessionId SessionId, Energy Register, DateTimeOffset MeasuredAt, string? Phase = null)
    : SessionEvent(SessionId);
```

The old shape survives only in the serializer's project, as `internal`:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Serialization/Upcasting/MeterValueRecordedV1.cs @ ch20-s03
internal sealed record MeterValueRecordedV1(
    SessionId SessionId, long RegisterWh, DateTimeOffset MeasuredAt)
{
    public CommandId CommandId { get; init; }

    public DateTimeOffset OccurredAt { get; init; }

    /// <summary>Wh to kWh, exactly; a v1 reading was always the total over every phase.</summary>
    public static Upcaster Upcaster { get; } =
        Upcaster.Create<MeterValueRecordedV1, MeterValueRecorded>(v1 =>
            new MeterValueRecorded(
                v1.SessionId, Energy.FromWattHours(v1.RegisterWh), v1.MeasuredAt, Phase: null)
            {
                CommandId = v1.CommandId,
                OccurredAt = v1.OccurredAt,
            });
}
```

`ChargingSerializer` writes `.v2` and maps `.v1` to this upcaster in `Upcasters`, which `FromBinary` tries after the manifests written today:

```csharp
// File: src/Ohmline.ActorShell/Serialization/ManifestJsonSerializer.cs @ ch20-s03
public override object FromBinary(byte[] bytes, string manifest)
{
    if (_types.TryGetValue(manifest, out var type))
    {
        return Read(bytes, type, manifest);
    }

    if (_upcasters.TryGetValue(manifest, out var upcaster))
    {
        return upcaster.Upcast(Read(bytes, upcaster.From, manifest));
    }

    throw new UnknownManifestException(GetType().Name, Identifier, manifest);
}

private object Read(byte[] bytes, Type type, string manifest) =>
    JsonSerializer.Deserialize(bytes, type, _options)
        ?? throw new SerializationException($"The '{manifest}' payload is null.");
```

The serializer's constructor refuses a manifest both written and upcast, and an upcast to a type without its own manifest.

### What the domain sees

No decider or read model meets `MeterValueRecordedV1`. `Evolve` advances the meter only for `Phase: null`, the total over every phase; a per-phase register changes no state. In the golden files, v1's `"registerWh": 18210350` is v2's `"register": 18210.35`; `UpcastReplayTests` replays a v1 row, and the session ends with 7.4 kWh.

> **Tip:** keep upcasters pure and total. One that reads a clock or a database turns replay into something that can give different answers on different days.

> **Try it**
>
> ```bash
> git checkout ch20-s03
> git diff ch20-s02 ch20-s03 --stat
> git diff ch20-s02 ch20-s03 -- src/Ohmline.ActorShell/Serialization
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*UpcastTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `26 files changed, 458 insertions(+), 54 deletions(-)`. The filtered run reports `total: 4, failed: 0`, and the full run 2,412 tests passing, including `UpcastReplayTests`.

## 20.4 Upcasting with read event adapters

### Rows that do not fit one-to-one

A pilot at the bus depot stored two event types that today's model lacks. `ReservationTakenOver` must become an expiry and a new reservation; `ChargePointHeartbeatRecorded` must become nothing, because a heartbeat is not a decision. An upcaster cannot help: `FromBinary` returns one object per row.

### The idea: a read event adapter

Akka.Persistence passes each deserialized row through any **read event adapter** bound to its type before the actor sees it. An `IReadEventAdapter` returns an `IEventSequence`: `EventSequence.Single` for one event, `Create` for several, `Empty` for none (Akka.NET, ["Event Adapters"](https://getakka.net/articles/persistence/event-adapters.html), which shows `IEventAdapter`; `IReadEventAdapter` is in [`EventAdapters.cs`](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/Journal/EventAdapters.cs#L75) and `Create` in the [`EventSequence` source](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/Journal/EventSequences.cs#L176-L212)). The pilot's shapes get a closed hierarchy, `LegacyChargingEvent`, and an adapter (tag `ch20-s04`):

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Persistence/LegacyEventsReadAdapter.cs @ ch20-s04
public sealed class LegacyEventsReadAdapter : IReadEventAdapter
{
    /// <summary>The adapter's name in the journal's configuration.</summary>
    public const string Name = "charging-legacy-events";

    /// <summary>The journal passes events of these types through this adapter.</summary>
    public static IReadOnlyList<Type> BoundTypes { get; } = [typeof(LegacyChargingEvent)];

    public IEventSequence FromJournal(object evt, string manifest) => evt switch
    {
        ReservationTakenOver taken => EventSequence.Create(
            Stamped(
                new ReservationExpired(
                    taken.ChargePointId, taken.ConnectorNumber, taken.PreviousTokenUid),
                taken),
            Stamped(
                new ConnectorReserved(
                    taken.ChargePointId, taken.ConnectorNumber, taken.TokenUid, taken.ExpiresAt),
                taken)),
        ChargePointHeartbeatRecorded => EventSequence.Empty,
        _ => EventSequence.Single(evt),
    };

    private static ChargePointEvent Stamped(ChargePointEvent @event, LegacyChargingEvent from) =>
        @event with { CommandId = from.CommandId, OccurredAt = from.OccurredAt };
}
```

Each translated event keeps the old `CommandId` and `OccurredAt`, so the window of recent commands (section 12.6) survives. The node registers the adapter with `journal.AddReadEventAdapter<LegacyEventsReadAdapter>(Name, BoundTypes)`. In this recovery, row 1 is a registration, row 2 a takeover and row 3 a heartbeat:

```mermaid
sequenceDiagram
    participant J as Journal
    participant S as ChargingSerializer
    participant A as LegacyEventsReadAdapter
    participant P as ChargePointActor
    J->>S: row 2, charging.reservation-taken-over.v1
    S-->>J: ReservationTakenOver
    J->>A: FromJournal(ReservationTakenOver)
    A-->>J: ReservationExpired, ConnectorReserved
    J->>P: ReservationExpired (seq 2)
    J->>P: ConnectorReserved (seq 2)
    J->>A: FromJournal(ChargePointHeartbeatRecorded), row 3
    A-->>J: EventSequence.Empty
    J->>P: RecoveryCompleted (last sequence number 3)
```

Row 2's events share sequence number 2; the dropped heartbeat still advances the number to 3.

### Which place to upcast

| | Serializer `Upcaster` | `IReadEventAdapter` |
|---|---|---|
| Sees | bytes and manifest | an object a serializer already read |
| Old CLR type needed | no, private to the serializer | yes, deserializable and bound |
| One row becomes | exactly one object | any number of events, or none |
| Rows from a serializer you do not own | cannot help | the way to adapt them |
| Applies to | every read, including remote messages | the journal's replay |

Upcast in the serializer by default; use an adapter only where a row becomes several events or none, or was written by a serializer you do not own, a case the sample does not implement.

> **Warning:** read adapters are bound by type and see what the serializer returned. A traced event arrives as a `TraceEnvelope` (section 17.7), so an adapter bound to an event type would not see it; the pilot's rows predate tracing. Whether the SQL read journal's `EventsByTag` applies adapters is not tested in the sample.

### The alternative branch

Branch `alt/ch20-s04-adapter-only` redoes section 20.3 with an adapter alone. The cost: reads outside the journal, such as remote messages, yield `MeterValueRecordedV1`, which must stay public while one such row exists.

> **Try it**
>
> ```bash
> git checkout ch20-s04
> git diff ch20-s03 ch20-s04 --stat
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*ReadAdapterTests"
> dotnet test --solution Ohmline.slnx
> git checkout alt/ch20-s04-adapter-only
> git diff ch20-s04 alt/ch20-s04-adapter-only --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `12 files changed, 271 insertions(+), 1 deletion(-)`. The filtered run reports `total: 3, failed: 0`, and the full run 2,428 tests passing. On the branch the diff is `7 files changed, 68 insertions(+), 75 deletions(-)`, and its full run reports 2,433 tests passing.

## 20.5 The golden corpus

### What golden files stopped proving

Golden files (section 10.3) freeze what each manifest is written as *now*. Once `.v2` was accepted, they no longer proved that `.v1` rows still read.

### The idea: a corpus that only grows

A **golden corpus** is a folder of committed payloads, one per manifest version ever written, deserialized by every build.[^reader-ch20] Its files are never edited and never deleted; a file that stops reading is a journal that stops replaying, and the fix is always in the serializer. Akka.NET's [documentation for its 1.6 line](https://github.com/akkadotnet/akka.net/blob/a683c7067907e8b360c8c2b58a70daa1d19f598a/docs/articles/serialization/source-generated-serialization.md#wire-format) describes a similar corpus for its own serializers, a "committed wire-format snapshot corpus" ("Source-Generated MessagePack Serialization", section "Wire Format").

[^reader-ch20]: If you are reading this for a Snow College course: the word *supercap* is worth 2 points of extra credit to each of the first three students who submit it to the Hidden Messages assignment in Canvas.

Tag `ch20-s05` fills `tests/golden/corpus/` with 119 files. Add one when a manifest first ships.

### Checking it in both directions

`CorpusTests` compares the corpus with what the node's five serializers read today:

```csharp
// File: tests/Ohmline.Node.Tests/CorpusTests.cs @ ch20-s05
private static FrozenDictionary<string, Type> ReadToday { get; } =
    ByContext.Values
        .SelectMany(serializer => serializer.Manifests)
        .Select(pair => (Manifest: pair.Value, Type: pair.Key))
        .Concat(ChargingSerializer.Upcasters
            .Select(pair => (Manifest: pair.Key, Type: pair.Value.To)))
        .Append((
            Manifest: TraceEnvelopeSerializer.EnvelopeManifest,
            Type: typeof(TraceEnvelope)))
        .ToFrozenDictionary(read => read.Manifest, read => read.Type);

[Theory]
[MemberData(nameof(CorpusFiles))]
public void Every_file_in_the_corpus_is_still_read(string manifest)
{
    var bytes = Encoding.UTF8.GetBytes(Golden.Read($"corpus/{manifest}"));

    var read = _system.Serialization.Deserialize(bytes, IdentifierOf(manifest), manifest);

    read.ShouldBeOfType(ReadToday[manifest]);
}
```

The theory runs once per file. Two facts check that every manifest the node reads today has a file, and that every file's manifest is still read.

A serializer bound to a base type refuses a subclass without a manifest only when it is first persisted; the fourth test catches that at build time:

```csharp
// File: tests/Ohmline.Node.Tests/CorpusTests.cs @ ch20-s05
[Fact]
public void Every_type_derived_from_a_persisted_base_type_is_registered()
{
    var missing = ByContext.Values.SelectMany(serializer => serializer.BoundTypes
            .SelectMany(root => root.Assembly.GetTypes())
            .Where(type => !type.IsAbstract)
            .Where(type => serializer.BoundTypes.Any(root => root.IsAssignableFrom(type)))
            .Where(type => !serializer.Manifests.ContainsKey(type)))
        .Select(type => type.FullName);

    missing.ShouldBeEmpty();
}
```

### Consequences

Never editing or deleting a file is only a review rule. The corpus proves the serializers read every shape, not that `Evolve` makes sense of every event; replay tests cover that.

> **Try it**
>
> ```bash
> git checkout ch20-s05
> git diff ch20-s04 ch20-s05 --stat
> ls tests/golden/corpus | wc -l
> dotnet test --project tests/Ohmline.Node.Tests -- --filter-class "*CorpusTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `118 files changed, 1279 insertions(+)`. The folder holds 120 entries, 119 JSON files and the README. The filtered run reports `total: 122, failed: 0`, one row per file plus three facts, and the full run 2,550 tests passing.

## 20.6 Snapshots are a cache

### Two reasons a snapshot stops reading

First, a new shape: tag `ch20-s06` writes `charging.charge-point-snapshot.v2` and upcasts `.v1`. Second, a rollback: older code cannot load the newer version, so the charge point cannot start.

### The idea: a cache can be thrown away

A snapshot is a cache, after [Helland's line](https://www.cidrdb.org/cidr2015/Papers/CIDR15_Paper16.pdf) that the truth is the log (*Immutability Changes Everything*, CIDR 2015, section 2.1): skip an unreadable one and replay. Akka.NET's [`snapshot-is-optional`](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/persistence.conf#L194-L200) does that. Section 11.2 kept it off because it is unsafe once events are deleted; turning it on also takes a check that the history is whole:

```csharp
// File: src/Ohmline.ActorShell/Deciders/OptionalSnapshots.cs @ ch20-s06
public static class OptionalSnapshots
{
    /// <summary>On for every snapshot store, through the plugins' common fallback.</summary>
    public const string Hocon =
        "akka.persistence.snapshot-store-plugin-fallback.snapshot-is-optional = on";

    extension(AkkaConfigurationBuilder akka)
    {
        public AkkaConfigurationBuilder WithOptionalSnapshots() =>
            akka.AddHocon(Hocon, HoconAddMode.Prepend);
    }
}
```

The node calls `WithOptionalSnapshots()` before `WithSqlPersistence`. Only a failed load restarts recovery from event 1. `DeciderActor`, every aggregate's shell, then makes the check:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch20-s06
protected bool RecoveredWholeHistory =>
    _snapshotSequenceNr > 0 || (_firstReplayed ?? LastSequenceNr + 1) == 1;
// ...
private void Recovered()
{
    if (!RecoveredWholeHistory)
    {
        _log.Error(
            "{0} cannot recover: no snapshot was read, and its events start at sequence " +
            "number {1}, not 1. It stops rather than run on part of its history; see " +
            "docs/runbooks/poison-event.md",
            PersistenceId,
            _firstReplayed ?? LastSequenceNr + 1);
        Context.Stop(Self);
        return;
    }
    // ...
    if (_snapshotSequenceNr == 0 && SnapshotEvery > 0 && _eventsReplayed >= SnapshotEvery
        && ToSnapshot(State, _recent.ToSnapshot()) is { } snapshot)
    {
        SaveSnapshot(snapshot);
    }
```

History is whole if recovery started from a snapshot or event 1; otherwise the aggregate stops. Without a snapshot, replaying at least `SnapshotEvery` events saves one immediately.

`UnreadableSnapshotTests` gives an unknown manifest version to the snapshots of a charge point with 100 events and a listing whose earlier events are deleted:

```text
$ dotnet test --project tests/Ohmline.Charging.Actors.Tests -- \
    --filter-class "*UnreadableSnapshotTests" --show-live-output on
[INFO][...][.../sharding/charge-point/67/OHM-SLC-0042] Snapshot load error for persistenceId
  [charge-point-OHM-SLC-0042]. Replaying all events since snapshot-is-optional=true
[INFO][...] charge-point-OHM-SLC-0042 recovered to sequence number 100 in 53 ms: no snapshot,
  100 events replayed
[ERROR][...] charge-point-listing-OHM-SLC-0042 cannot recover: no snapshot was read, and its
  events start at sequence number 3, not 1. It stops rather than run on part of its history; ...
```

> **Version note:** Akka.NET 1.5.76 [logs the skipped snapshot at INFO](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/Eventsourced.Recovery.cs#L133), not WARNING, so a warnings dashboard will not show it; watch the shell's "no snapshot, N events replayed" line instead. Neither Akka.Persistence.Hosting 1.5.76 nor Akka.Persistence.Sql.Hosting 1.5.73 has an option for `snapshot-is-optional`; it is set in HOCON only.

> **Try it**
>
> ```bash
> git checkout ch20-s06
> git diff ch20-s05 ch20-s06 --stat
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*UnreadableSnapshot*"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `20 files changed, 476 insertions(+), 58 deletions(-)`. The filtered run reports `total: 2, failed: 0`, and the full run 2,557 tests passing.

## 20.7 Renaming a concept when events are forever

### The language moved

Field technicians say a connector is *out of order*, later *repaired*, never "faulted". Evans's **Ubiquitous Language** says the code should follow: ["Recognize that a change in the language is a change to the model"](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=11) (*Domain-Driven Design Reference*, "Ubiquitous Language", p. 4; [Evans 2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 2 "Communication and the Use of Language", and Part III, "Refactoring Toward Deeper Insight").

### The idea: names in C#, promises on disk

C# names follow the language. Manifests, status values, rejection codes, shard type names and persistence ids are promises and stay (tag `ch20-s07`):

| Before | After (C#) | Stored or sent name |
|---|---|---|
| `ConnectorFaulted` | `ConnectorOutOfOrder` | new manifest `charging.connector-out-of-order.v1`; the old one still read |
| `ConnectorFaultCleared` | `ConnectorRepaired` | manifest kept |
| `ReportConnectorFault`, `ClearConnectorFault` | `ReportConnectorOutOfOrder`, `ReportConnectorRepaired` | manifests kept |
| state `Faulted`, `ConnectorStatus.Faulted` | `OutOfOrder` | in memory, and the value `"faulted"` on the wire |
| refusal `ConnectorFaulted`, snapshot case `Faulted` | `ConnectorOutOfOrder`, `OutOfOrder` | code `connector-faulted` and `$kind` `"faulted"` kept |

Only `ConnectorOutOfOrder` gets a new manifest. Its old one names the same shape, so an alias reads it:

```diff
# git diff ch20-s06 ch20-s07 -- src/Ohmline.ActorShell/Serialization/Upcaster.cs
@@ -24,6 +24,14 @@ public abstract class Upcaster
         where TNew : class =>
         new Typed<TOld, TNew>(upcast);
 
+    /// <summary>
+    /// For a type that was renamed under a new manifest (section 20.7): the same shape, read
+    /// under the manifest it was stored with.
+    /// </summary>
+    public static Upcaster Alias<T>()
+        where T : class =>
+        new Typed<T, T>(stored => stored);
+
     /// <summary>Converts what was read from the old JSON into today's type.</summary>
     public abstract object Upcast(object old);
 
```

`ChargingSerializer` uses it:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Serialization/ChargingSerializer.cs @ ch20-s07
    // Renamed in section 20.7: written under its new name, and read under its old one too
    // (Upcasters). Every node must read the new manifest before any node writes it.
    [typeof(ConnectorOutOfOrder)] = "charging.connector-out-of-order.v1",
    // Renamed in section 20.7, but only in C#: the manifest stays.
    [typeof(ConnectorRepaired)] = "charging.connector-fault-cleared.v1",
    // ...
public static FrozenDictionary<string, Upcaster> Upcasters { get; } =
    new Dictionary<string, Upcaster>
    {
        ["charging.meter-value-recorded.v1"] = MeterValueRecordedV1.Upcaster,
        ["charging.charge-point-snapshot.v1"] = ChargePointSnapshotV1.Upcaster,
        ["charging.connector-faulted.v1"] = Upcaster.Alias<ConnectorOutOfOrder>(),
    }.ToFrozenDictionary();
```

### What the rename costs

The sample first reads and writes the new manifest in one release, breaking ADR 0015's rule 2: in a rolling update, a shard that moves to an old node would replay a manifest that node cannot read. In production, register the alias one release before writing the new manifest.

Installed driver apps read `connector-faulted` and `"faulted"`, so both stay. Telemetry's `command.type` (section 18.1) is the C# type name, so the deploy ends one series and starts another: tell the dashboards' owners.

> **Anti-pattern: changing `maxNumberOfShards`, PersistenceId formats or serializer IDs.** A rename is where section 12.2's warning tempts most. `charge-point`, `charge-point-OHM-SLC-0042` and serializer 9101 say nothing about faults, so they stay.

> **Try it**
>
> ```bash
> git checkout ch20-s07
> git diff ch20-s06 ch20-s07 --stat
> git diff ch20-s06 ch20-s07 -- src/Charging/Ohmline.Charging.Domain
> dotnet test --project tests/Ohmline.Charging.Actors.Tests -- --filter-class "*RenamedEventTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `34 files changed, 292 insertions(+), 140 deletions(-)`. The filtered run reports `total: 1, failed: 0`, and the full run 2,561 tests passing.

## 20.8 Owning the journal schema: migrations

### Three stopgaps and a privilege

Until now, the first process to start has created the tables. With `autoInitialize`, three nodes racing on an empty database fail with `23505`; read models need an advisory lock; the feed answers 503 until its table exists; and every node can, needlessly, create and drop tables.

### The idea: the schema has an owner

A deployment step owns the schema: `src/Ohmline.Migrator` (tag `ch20-s08`) applies Akka.Persistence.Sql's [idempotent DDL](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/docs/ddl/README.md#idempotency) and Ohmline's own scripts with DbUp 7.0.1 (`dbup-postgresql`), then exits:

```csharp
// File: src/Ohmline.Migrator/Migrations.cs @ ch20-s08
private static DbUp.Builder.UpgradeEngineBuilder Upgrader(
    MigrationTarget target, string connectionString) =>
    DeployChanges.To
        .PostgresqlDatabase(connectionString)
        .WithScriptsEmbeddedInAssembly(
            Scripts, name => name.StartsWith(ResourcePrefix($"Scripts.{target.Scripts}.")))
        .WithScriptsEmbeddedInAssembly(
            Scripts,
            name => name == ResourcePrefix($"Grants.{target.Grants}"),
            new SqlScriptOptions
            {
                ScriptType = ScriptType.RunAlways,
                RunGroupOrder = DbUpDefaults.DefaultRunGroupOrder + 1,
            })
        .WithTransactionPerScript()
        // DbUp reads $name$ as a variable to substitute; PostgreSQL's dollar quoting, such
        // as the $BLOCK$ in Akka.Persistence.Sql's DDL, is not one.
        .WithVariablesDisabled();
```

Each script runs once, in its own database transaction, recorded in `schemaversions`; the grants script runs every time and lets roles `ohmline_app` and `billing_app` only read and write rows.

`autoInitialize` stays on only for the single development node's SQLite file. The AppHost runs the migrator first:

```csharp
// File: src/Ohmline.AppHost/AppHost.cs @ ch20-s08
var migrator = builder.AddDotnetProject("migrator", "../Ohmline.Migrator/Ohmline.Migrator.csproj")
    .WithReference(ohmline)
    .WithReference(billingDb, connectionName: "billing")
    .WaitFor(ohmline)
    .WaitFor(billingDb);
// ...
var seed = Node("node", 0).WaitForCompletion(migrator);
```

```mermaid
flowchart LR
    PG["postgres (ohmline, billingdb)"]
    MIG["migrator"]
    N1["node (seed)"]
    N2["node-2, node-3"]
    BIL["billing"]
    PG -->|"WaitFor"| MIG
    MIG -->|"WaitForCompletion"| N1
    MIG -->|"WaitForCompletion"| BIL
    N1 -->|"WaitFor"| N2
    N1 -->|"WaitFor"| BIL
```

`WaitForCompletion` waits for a successful exit, so if migration fails, the cluster stays down ([Aspire's documented behaviour](https://aspire.dev/hub/glossary/waitforcompletion/); the tests cover only success).

### Consequences

The DDL's `CREATE TABLE IF NOT EXISTS` lets the first migration adopt existing tables and rows. `ohmline_app` can run a node but not `CREATE TABLE` (SQL state 42501), though the AppHost still connects as superuser.

> **Try it**
>
> ```bash
> git checkout ch20-s08
> git diff ch20-s07 ch20-s08 --stat
> dotnet test --project tests/Ohmline.Migrator.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `47 files changed, 902 insertions(+), 310 deletions(-)`. With `DOCKER_HOST` set, the migrator's tests report `total: 7, failed: 0`, and the full run 2,569 tests passing.

## 20.9 Rebuilding read models and versioning the Published Language

### Two new questions

Finance wants the site in a read model; Billing wants charge point and connector number separate in a contract.

### A read model is rebuilt, never migrated

`SessionHistoryV2Projection` (tag `ch20-s09`) fills its own table, `read_models.session_history_v2` (migration `0006`):

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/SessionHistory/SessionHistoryV2Projection.cs @ ch20-s09
/// <summary>Durable: the version is in the id, so its offsets are its own.</summary>
public const string Id = "session-history-v2";

public string ProjectionId => Id;

public IReadOnlyList<string> Tags { get; } = [ChargingTags.ChargingSession];

public ProjectionFailurePolicy FailurePolicy { get; } = new StopAfterRetries(MaxRetries: 5);
```

Offsets are keyed by projection id, so v2 starts from the journal's first event while v1 keeps serving. The new table adds `site_id` and `phase_count` (null for sessions from before section 20.2). `ReadModelOptions.SessionHistoryVersion` (default 1), read at startup, picks the table queried: set 2 once v2 has caught up, 1 to revert.

### A contract gets a second version beside the first

An integration event is Published Language ([Evans 2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 14 "Maintaining Model Integrity", section "Published Language"; [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=43), p. 36), so a new shape is a new wire name, `ohmline.charging.session-completed.v2`, published beside `.v1`:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Outbox/IntegrationEventRelay.cs @ ch20-s09
// Both versions while any consumer reads the first (section 20.9): v1, then v2,
// at the next position, in the same transaction.
await OutboxTables.AppendAsync(
    transaction,
    SessionCompletedTranslation.Translate(session, ended),
    cancellationToken);
await OutboxTables.AppendAsync(
    transaction,
    SessionCompletedTranslation.TranslateV2(session, ended),
    cancellationToken);
```

Each version has its own event id and position; Billing reads `.v1` and skips unknown wire names, so the pair bills one session. Only consumers can say when `.v1` may retire: in **[consumer-driven contracts](https://martinfowler.com/articles/consumerDrivenContracts.html#:~:text=introducing%20unit%20tests%20that%20assert%20each%20expectation)** (Robinson 2006, section "Implementation"), each consumer declares what it reads (Billing's `WireNamesRead`) and the provider's build checks it:

```csharp
// File: tests/Ohmline.ContractTests/BillingReadsTheFeedTests.cs @ ch20-s09
[Fact]
public void Every_version_Billing_reads_is_one_Charging_publishes()
{
    var published = typeof(ChargingIntegrationEvent)
        .GetCustomAttributes<JsonDerivedTypeAttribute>()
        .Select(derived => (string)derived.TypeDiscriminator!);

    ChargingFeedReader.WireNamesRead.ShouldBeSubsetOf(published);
}
```

Driver apps get the same rules: fields are only added, `RejectionCodes` only grows, and a break means `/app/v2`. The feed epoch of section 14.8, which would reveal a rebuild, is still unimplemented.

> **Try it**
>
> ```bash
> git checkout ch20-s09
> git diff ch20-s08 ch20-s09 --stat
> dotnet test --project tests/Ohmline.ContractTests -- --filter-class "*BillingReadsTheFeedTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `32 files changed, 716 insertions(+), 42 deletions(-)`. The filtered run reports `total: 6, failed: 0`, and the full run 2,585 tests passing.

## 20.10 Retention, privacy and backups

### Forgotten, and restored

Deletion requests and database restores both collide with keeping events for ever.

### Keep events, keep people out of them

By default, delete no event: events explain every price and rebuild every read model. So personal data must never be in one. Ohmline's events name a driver only by `TokenUid` and the opaque `DriverRef`; delete the person from the driver account system, and the events point at nobody. Tag `ch20-s10` makes that a build rule: `PersonalDataTests` walks every event type in every Domain and Contracts assembly, recursively, and fails on any property named like personal data:

```csharp
// File: tests/Ohmline.ArchitectureTests/PersonalDataTests.cs @ ch20-s10
/// <summary>Names that are not about a person, each with the reason.</summary>
private static readonly HashSet<(Type Type, string Property)> NotPersonal =
[
    (typeof(TimeOfUseBand), nameof(TimeOfUseBand.Name)), // A tariff's band, such as "peak".
];
// ...
[GeneratedRegex(
    """
    ^( \w*(Email|EMail|Phone|Mobile|Address|Birth\w*)
     | (First|Last|Full|Given|Family|Middle|Driver|Holder|Customer|Person)?Name )$
    """,
    RegexOptions.IgnorePatternWhitespace)]
private static partial Regex LooksPersonal();
```

A name check catches honest mistakes; it is not a privacy review.

> **Note:** **crypto-shredding** keeps a per-driver key that can be deleted and stores only ciphertext of personal fields in events, so deleting the key erases them from every event and backup. The sample does not implement it.

If events must be purged, record the decision and its owner (`docs/runbooks/retention.md`): purge only whole aggregates that are over, delete their `tags`, `snapshot` and `journal` rows in one database transaction, keep the highest sequence number of any aggregate that may receive another command, never touch `ordering`, and back up first.

### A restore turns back only your clock

PostgreSQL's point-in-time recovery suits an append-only journal, and read models can be rebuilt. The hard part is what already left the system, listed in `docs/runbooks/backup-restore.md`: payments at TallyPay (a rerun journey sends the same idempotency keys), feed positions Billing and the phones have stored (move the outbox sequences past them with `setval` before starting), commands chargers carried out, and receipts sent. The sample's tests run none of the runbook's commands; treat them as a starting point.

> **Try it**
>
> ```bash
> git checkout ch20-s10
> git diff ch20-s09 ch20-s10 --stat
> dotnet test --project tests/Ohmline.ArchitectureTests -- --filter-class "*PersonalDataTests"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `4 files changed, 312 insertions(+)`. The filtered run reports `total: 12, failed: 0`, one row per Domain and Contracts project plus two facts, and the full run 2,597 tests passing.

## Summary

- An event has three schemas, and only the domain type is free to change. Serializer ids, manifests, persistence ids, shard names and counts, tags, projection ids and published names are permanent.
- A stored shape grows only by optional fields with defaults; `Evolve` assumes a value for older data, and every node reads a shape one release before any node writes it.
- A change of meaning, unit or type is a new manifest version, upcast on read inside the serializer; a read event adapter is for rows that must become several events or none, or that a serializer you never owned wrote.
- A golden corpus of every manifest ever written, read by every build, turns "events are forever" from a policy into a failing test.
- Snapshots are a cache with versions of their own: skip an unreadable one and replay, but only when the history is still whole.
- Rename freely in C# when the language moves; stored and sent names stay, and a new manifest for the new word ships after every node can read it.
- A migrator owns the schema, applications get a role that cannot change it, and the cluster starts only after migration succeeds.
- Read models are rebuilt beside the old ones, contracts get versions side by side until consumers say otherwise, personal data stays out of events, and a restore accounts for what already left the system.

## DDD canon covered

Event Sourcing (snapshots, upcasting); Serialization strategy and serializer IDs; Refactoring Toward Deeper Insight; Ubiquitous Language; Published Language; Domain vs Integration events; Customer/Supplier; CQRS; Projections via Persistence Query; Anti-pattern catalog.

## Exercises

1. **Reflect.** Instead of upcasting on every read, you could copy the journal into a new store, transforming old shapes on the way. Weigh replay cost, how long old readers must live, the risk of the copy, and what a rollback looks like.
2. **Reflect.** Charging wants to stop publishing `ohmline.charging.session-completed.v1`. Decide who makes that call and when, weighing consumers that declare what they read against ones that do not, two outbox rows per session, and what a reader starting at position 0 next year should find.
3. **Extend.** Starting from `ch20-s04`, add a third pilot event, `ConnectorBlocked(ChargePointId, int ConnectorNumber)`, that `LegacyEventsReadAdapter` reads as `ConnectorMadeUnavailable`. Start in `LegacyChargingEvent.cs` and `ChargingSerializer`, add a golden file, and test it in `LegacyEventsReadAdapterTests`.
4. **Extend.** Starting from `ch20-s10`, make the AppHost run the nodes as a login in role `ohmline_app` instead of the PostgreSQL superuser. `LeastPrivilegeTests` shows how such a login is created; the Aspire system test must stay green.
5. **Break it.** At `ch20-s07`, delete the line that maps `charging.connector-faulted.v1` to `Upcaster.Alias<ConnectorOutOfOrder>()`. Expect `RenamedEventTests` to fail because the charge point cannot replay its history, and `CorpusTests` to name the manifest the node no longer reads.
6. **Break it.** At `ch20-s08`, remove `.WithVariablesDisabled()` from `Migrations` and run `tests/Ohmline.Migrator.Tests`. Expect the migrations to fail with "Variable BLOCK has no value defined", and explain why the AppHost would then never start a node.

## Further reading

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Ch. 2 "Communication and the Use of Language" on the Ubiquitous Language, Part III "Refactoring Toward Deeper Insight", and ch. 14 "Maintaining Model Integrity" on the Published Language; both patterns are summarized in his free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015).
- Greg Young, [*Versioning in an Event Sourced System*](https://leanpub.com/esversioning) (Leanpub, 2017). Upcasting ("Basic Type Based Versioning"), weak schemas ("Weak Schema") and copy-and-transform migrations ("Copy and Replace", and "Cheating", section "Copy-Transform").
- Pat Helland, ["Immutability Changes Everything"](https://www.cidrdb.org/cidr2015/Papers/CIDR15_Paper16.pdf) (CIDR 2015), section 2.1 "'Append-Only' Computing". Why an append-only log is the truth and everything else is a cache.
- Martin Fowler, ["TolerantReader"](https://martinfowler.com/bliki/TolerantReader.html) (2011). The reader's half of every additive change.
- Danilo Sato, ["ParallelChange"](https://martinfowler.com/bliki/ParallelChange.html) (2014). Expand, migrate, contract, step by step.
- Ian Robinson, ["Consumer-Driven Contracts: A Service Evolution Pattern"](https://martinfowler.com/articles/consumerDrivenContracts.html) (2006). The idea behind `WireNamesRead`.
- Akka.NET, ["Event Adapters"](https://getakka.net/articles/persistence/event-adapters.html). Read adapters, `EventSequence` and their binding rules.
- Akka.Persistence.Sql, [`docs/ddl/`](https://github.com/akkadotnet/Akka.Persistence.Sql/tree/1.5.73/docs/ddl) at tag 1.5.73, with its [README](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/docs/ddl/README.md). The published, idempotent DDL the migrator applies.
