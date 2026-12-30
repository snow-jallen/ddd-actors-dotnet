# Chapter 13. CQRS I: From Journal to Read Model

> **In this chapter you will:**
>
> - explain why an event-sourced write model cannot serve lists and dashboards, and draw the pipeline from a command to a query result with the three places where it lags or fails;
> - tag events on their way into the journal and read them back with Persistence Query, by persistence id or by tag, live or finite, from an exclusive offset;
> - run a projection that resumes from a stored offset after a crash, and show with a test why storing the offset first loses an event for good;
> - write a read model that tolerates every duplicate, with its rows and its offset committed in one database transaction;
> - run each projection stream once in the cluster as a sharded daemon process, and choose per projection between stopping and skipping when an event cannot be handled;
> - answer the site live board and a driver's session history from tables, through endpoints that never touch an aggregate.

> **Starting point:** `ch12-s11`, the three-node cluster on PostgreSQL with integration tests from Chapter 12.
>
> ```bash
> git checkout ch12-s11
> ```

::: story

## The story: One screen

A storm came through over the weekend and took the inversion with it, and on Monday the mountains were back, white to the foot, where for most of a month there had been a gray lid. It was the cluster's first morning on the tap, and Kevin and I drove out to the depot before it was properly light, to be standing there when the night shift came back. We took two cars. Before Christmas we took one, and argued the whole way. I had his taillights in front of me for twenty minutes, long enough to compose a speech to the back of somebody's car and take it apart again. I had told him the facts on the first Monday of the year, all of them, in order. I still thought that was what an apology was. At the depot he turned in at the gate and I parked on the street side of the fence, as I always do.

At 07:40 the night shift brought forty buses back. We stood under the wall screen in the depot office with our coats on, Kevin and Matt and I. The office smelled of wet floor and the kettle, and through the window, for the first time since Christmas, I could see as far as the fence. Rachel stood with her back to the screen. She knew what was on it.

"In four weeks the new system sets my chargers," she said. She had her clipboard flat against her chest. "Before it does, I want one screen from it. Every connector at this depot, what it's doing, and how much power the site lets it draw."

I could not remember her asking us for anything before. She had corrected us, and ruled for us, and once put out a traffic cone on my account, and in four months she had never said she wanted something.

"Yes," I said, a little before I had thought about where it would come from.

In September Kevin would have remarked on that. He went on looking at the wall.

Then my phone rang, and it was Sam, and I put it on the speaker. "I've got a driver from the 06:10 route. She wants last month's sessions on her card, for an expense claim. What do I tell her?"

"That you'll call her back."

"She'll ask when," Sam said, and hung up.

Two people had asked me for two things inside a minute. I did what I had watched Linda do in rooms like this one. I let a silence go by first, which is not a thing I can normally manage. I believe I even folded my hands. Then I asked, slowly, "Whose rule is it?"

I'm afraid it was more or less her voice.

"It's a screen," Rachel said. "I'd own it if I had one."

Nobody laughed, which was decent of them. The question didn't fit. Each of them wanted a list, and nobody owns a list. I unfolded my hands and went looking for something that did have an owner. Ask for `OHM-SLC-0042` and the charge point answers for itself. "Then the screen asks every charge point in the yard, waits, and draws the answers."

"Then it's as quick as the slowest," Matt said. "Some of that yard is asleep, and has to wake up to tell you it's available. Draw it again every couple of seconds and your questions queue in the same place as a driver's `ReserveConnector`."

"And if one of them is recovering, the request gives up after five seconds." Kevin said it to the wall screen. "She doesn't get a slow board. She gets none."

"The last time everything here woke up at once, I'd restarted the node," Matt said. "This would do it for me."

"Then no screen asks a charge point anything," I said.

It was the right thing to say, and it left me with nothing. Everything we had built since September would tell you about one charger, if you knew its name. Rachel wanted the yard, and the yard was in the window behind her, filling with buses.

"Sam's driver is worse," Kevin said. "Hundreds of sessions, and nothing to find them by. Not the card. Not the site." He stopped. I know that stop. He has found something, and he is checking it for holes before anyone else can. "But the journal can be read in order. Something reads along behind, and keeps a table that looks like Rachel's screen. And another that looks like one card's month. A copy. Cheap to read, and a little behind the yard."

It was a good idea. It was also his, and he had given it to a wall screen rather than give it to me, and I stood there wanting to argue with it and unable to find the hole.

"How little?" Rachel asked.

"I don't know yet."

Matt had his mug in both hands. "Say a node dies under it halfway down the journal. Where does it start again?"

I wrote that down. It gave me something to do with my face.

A bus went past the window close enough to darken the room. Rachel had listened to all of it the way she would listen to a driver explaining a dent, and when the light came back she was looking at me.

"When?"

"A week," I said, and Kevin turned his head.

He didn't say anything. He looked at me, not for long, and then at the floor.

For one more week the only place to see every connector at once was the yard. Rachel tucked the clipboard under her arm and went out to it.

:::

## 13.1 Why the write model cannot answer your questions

### Asking every aggregate for the dashboard

Asking a depot's forty charge points for their status is as slow as the slowest, or times out after five seconds; it wakes every passivated entity (section 12.4), and frequent refreshes crowd out commands. No aggregate owns the list, and the journal, keyed by persistence id with events as opaque bytes (section 10.8), has no column for site, token or status.

### Separate models for writing and reading

[Command-query separation](https://martinfowler.com/bliki/CommandQuerySeparation.html) says a method either changes state or returns a value, never both (Meyer, [*Object-Oriented Software Construction*](https://www.informit.com/store/object-oriented-software-construction-9780136291558), 2nd ed., section 23.1). **CQRS**, command query responsibility segregation, splits one object into two, for commands and for queries (Young, ["CQRS, Task Based UIs, Event Sourcing agh!"](https://web.archive.org/web/20211124134459/http://codebetter.com/gregyoung/2010/02/16/cqrs-task-based-uis-event-sourcing-agh/), 2010; also *[CQRS Documents](https://cqrs.files.wordpress.com/2010/11/cqrs_documents.pdf)*, 2010, p. 17). It demands no second database, message bus or event sourcing.

The command model is the single source of truth; every read model is a disposable, rebuildable projection of it, shaped for one consumer (Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/), ch. 8, "Command-Query Responsibility Segregation"). Subscribers to domain events update the read model, so it trails the command model (Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577), ch. 4, "Command-Query Responsibility Segregation, or CQRS").

Event sourcing makes CQRS necessary, because an event-sourced aggregate must be replayed to be queried. A **projection** is the code that builds a read model: it reads events in order and keeps a table current. One PostgreSQL database, `ohmline`, holds the journal (schema `public`) and the read models (`read_models`).

### The whole pipeline

The diagram follows one fact from a command to a query result; the dotted notes mark where it can lag or fail:

```mermaid
flowchart LR
    C["POST /sessions/{id}/meter-values"] --> A["ChargingSessionActor"]
    A -->|"PersistAll, tagged"| J[("journal and tags")]
    J -->|"polled"| Q["SqlReadJournal: EventsByTag"]
    Q --> R["ProjectionRunner"]
    R --> P["SessionHistoryProjection"]
    P -->|"rows and offset, one transaction"| T[("read_models")]
    T --> E["GET /tokens/{uid}/sessions"]
    L1(["1: polling lag"]) -.- Q
    L2(["2: failure and restart"]) -.- R
    L3(["3: tables only, never an aggregate"]) -.- E
```

1. **The read journal polls** once a second by default, so a read model is always hundreds of milliseconds behind (section 13.3).
2. **The runner and its projection can fail,** stopping the read model, not the write side (sections 13.4 and 13.7).
3. **The query reads tables, never aggregates,** so it may lag by the sum of the first two (section 13.8).

### Fresh from the entity, or lagging from a view

`GET /charge-points/{id}` asks the aggregate: never stale (its version is at least the last `202 Accepted`'s, section 12.6), but it may wake an entity. A read model is cheap for any number of rows, but lags (Chapter 14). Commands go to aggregates, as may a question about one aggregate mid-decision; read models answer every list, search, count and dashboard.

## 13.2 Tagging events

### A tag is an index entry written with the event

A **tag** is a label persisted beside an event, so a query can ask for "all events tagged `charging-session`, in journal order". Given `Tagged(payload, tags)`, the journal stores the payload and indexes the tags.

Tags are a read-side concern, so actors should not know them. A **write event adapter**, between `PersistAll` and the journal, may replace each event. Tag names live in the context's contracts (`ChargingTags`), so the read side need not reference the actors. Charging's adapter tags each event by its type:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Persistence/ChargingTagger.cs @ ch13-s02
public sealed class ChargingTagger : IWriteEventAdapter
{
    /// <summary>The adapter's name in the journal's configuration.</summary>
    public const string Name = "charging-tagger";

    /// <summary>The event families the journal passes through this adapter.</summary>
    public static IReadOnlyList<Type> BoundTypes { get; } =
        [typeof(ChargePointEvent), typeof(ChargePointListingEvent), typeof(SessionEvent)];

    /// <summary>No manifest of its own: the serializer's manifest is the one that counts.</summary>
    public string Manifest(object evt) => string.Empty;

    public object ToJournal(object evt) => evt switch
    {
        ChargePointEvent or ChargePointListingEvent => new Tagged(evt, [ChargingTags.Charging]),
        SessionEvent => new Tagged(evt, [ChargingTags.ChargingSession]),
        _ => evt,
    };
}
```

`Manifest` returns an empty string because any other value would change what recovery reads. `SiteEnergyTagger` likewise tags every `SitePowerBudgetEvent` with `site-energy`.

### Designing tags

**One tag per event, by aggregate family.** Tags per event type would make projections merge streams; tags per site serve a scale Ohmline lacks.

**Disjoint tags.** No event carries both `charging` and `charging-session`, so a projection reading both never meets one twice.

**Tags are durable.** Renaming a tag strands events under the old name, and a new tag applies only to later events; history needs a one-off backfill. ADR 0009, the sample's record of durable names, lists them and reserves `tariffs` and `accounts`.

### Where the adapter is registered

The host configures the journal through an extension from each context:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs @ ch13-s02
extension(AkkaPersistenceJournalBuilder journal)
{
    // ...
    public AkkaPersistenceJournalBuilder AddChargingTagger() =>
        journal.AddWriteEventAdapter<ChargingTagger>(
            ChargingTagger.Name, ChargingTagger.BoundTypes);
}
```

```csharp
// File: src/Ohmline.Node/JournalExtensions.cs @ ch13-s02
return akka.WithSqlPersistence(
    connectionString: connectionString,
    providerName: provider,
    autoInitialize: true, // Creates missing tables; Chapter 20 owns the schema instead.
    tagStorageMode: TagMode.TagTable,
    journalBuilder: journal => journal.AddChargingTagger().AddSiteEnergyTagger());
```

> **Version note:** registering the adapter inside `AddChargingContext()` would need `WithJournal(string journalId, ...)`, which Akka.Persistence.Hosting 1.5.76 marks obsolete, so `-warnaserror` fails with `error CS0618: ... is obsolete: 'Use WithJournal(journalOptions, configureBuilder) instead to combine options configuration with event adapters and health checks. This method will be removed in v1.6.'`

### The tags table

`TagMode.TagTable` puts tags in their own table, here with one charge point's two events:

```text
tags:
ordering_id=1 | tag=charging | persistence_id=charge-point-OHM-SLC-0042 | sequence_nr=1
ordering_id=2 | tag=charging | persistence_id=charge-point-OHM-SLC-0042 | sequence_nr=2
```

`ordering_id` is the journal row's `ordering`; the primary key is `(ordering_id, tag)`. Recovery never sees tags; they are not part of the event.

> **Try it**
>
> ```bash
> git checkout ch13-s02
> git diff ch12-s11 ch13-s02 --stat
> git diff ch12-s11 ch13-s02 -- src/Charging/Ohmline.Charging.Actors
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `19 files changed, 330 insertions(+), 21 deletions(-)`. The run reports `total: 1545`, `failed: 0`; `JournalTourTests` writes the two tags rows above to its output.

## 13.3 Persistence Query: the read side of the journal

### The read journal

**Persistence Query** is Akka.Persistence's read API: a **read journal** answers queries on stored events as sources in Akka.Streams, Akka's library for processing streams of elements. Akka.Persistence.Sql's is `SqlReadJournal`:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Query/ReadJournalAccess.cs @ ch13-s03
extension(ActorSystem system)
{
    // ...
    public SqlReadJournal ReadJournal =>
        PersistenceQuery.Get(system).ReadJournalFor<SqlReadJournal>(SqlReadJournal.Identifier);
}
```

Queries return events, never state, and come in pairs:

| Query | Ends? | What Ohmline uses it for |
|---|---|---|
| `CurrentEventsByPersistenceId(id, from, to)` | Yes | One aggregate's history, in sequence order |
| `EventsByPersistenceId(id, from, to)` | No | Following one aggregate as it changes |
| `CurrentEventsByTag(tag, offset)` | Yes | Tests, reports, catching up once |
| `EventsByTag(tag, offset)` | No | Every projection in this chapter |
| `CurrentPersistenceIds()`, `PersistenceIds()` | Yes, No | Listing every entity the journal knows |

A `Current` query is **finite**: it returns what is stored, then completes. Its **live** partner stays open and delivers each new event.

### The envelope and the offset

Each `EventEnvelope` carries the deserialized `Event`, its `PersistenceId` and `SequenceNr`, a `Timestamp`, and an `Offset`, its position in the stream.

In Akka.Persistence.Sql the offset is a `Sequence` holding the journal's `ordering`. It is **global**, ordering events across all aggregates, and **exclusive**: `EventsByTag(tag, Offset.Sequence(n))` starts with the first event *after* n, so a projection resumes from the last offset it handled. `Offset.NoOffset()` means from the beginning. A test registers two charge points, reserves on the first and starts a session (ordering 4, tagged otherwise):

```csharp
// File: tests/Ohmline.Charging.ReadModels.Tests/ReadJournalTourTests.cs @ ch13-s03
var all = await CurrentByTagAsync(node, ChargingTags.Charging, Offset.NoOffset());
var afterFirst = await CurrentByTagAsync(node, ChargingTags.Charging, Offset.Sequence(1));

all.Select(OrderingOf).ShouldBe([1, 2, 3]); // The session's event is tagged otherwise.
afterFirst.Select(OrderingOf).ShouldBe([2, 3]); // The offset itself is excluded.
afterFirst.Select(envelope => (envelope.PersistenceId, envelope.SequenceNr)).ShouldBe(
[
    ("charge-point-OHM-SLC-0043", 1),
    ("charge-point-OHM-SLC-0042", 2),
]);
all.ShouldAllBe(envelope => envelope.Timestamp > 0);
```

A tag's offsets are not consecutive, so never treat the difference between two as an event count.

### Polling, and where lag comes from

A live query polls every `refresh-interval`, one second by default. Writes can commit out of order: a query that stored offset 41 before 40 became visible would never return for 40. So `JournalSequenceActor` polls, every `journal-sequence-retrieval.query-delay` (also one second), for the highest ordering with no gap below it, and event queries read only that far. A gap still open after `max-tries` (10) polls is taken for a rolled-back write and passed ([reference configuration](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/src/Akka.Persistence.Sql/persistence.conf#L390-L403)); no sample test provokes one. The plugin's README puts default latency at 500 to 1,200 ms and warns that tuning `refresh-interval` alone changes nothing (["Tuning Akka.Persistence.Query for Low-Latency Projections"](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/README.md#tuning-akkapersistencequery-for-low-latency-projections)). Section 14.3 tunes both.

> **Version note:** a finite query runs on the system's shared materializer, `system.Materializer()`. Up to Akka.NET 1.5.73 that materializer must never be disposed: `using var materializer = system.Materializer()` looks tidy and breaks every later stream of the system, the projections included. Since [1.5.74](https://github.com/akkadotnet/akka.net/releases/tag/1.5.74), and in 1.6, `Dispose` on the shared materializer is ignored, and the system still shuts it down when it terminates. The sample never disposes it either way; its test helper's summary still carries the warning written for 1.5.73.

> **Try it**
>
> ```bash
> git checkout ch13-s03
> git diff ch13-s02 ch13-s03 --stat
> dotnet test --project tests/Ohmline.Charging.ReadModels.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 356 insertions(+)`, including the new project `tests/Ohmline.Charging.ReadModels.Tests`. Its four `ReadJournalTourTests` pass in about 11 s together, most of it the live query waiting for a poll. The solution reports `total: 1549`, `failed: 0`.

::: story

## The story: The charger that was not there

On the first Wednesday of February the wall screen in the depot office was split down the middle, the old live board on the left and ours on the right. It was the screen I had promised Rachel, and it was new enough that I was still finding reasons to drive out and look at it. For about ten minutes I stood under it with a cup of the depot's coffee and thought it was the best-looking thing we had made. Rachel kept glancing from the left half to the right and back, the way you check a copy against the original.

Doug had come to see it too, and had not yet said anything against it. He counted the rows on the new board with one finger, not quite touching the glass. Then he counted them again. Then he went to the window, his keys knocking, and counted the yard.

"One out. `OHM-SLC-0043`."

Rachel stopped glancing between the halves. After that she looked at the left one.

I knew the number. It was the charger the sixth driver had held a card to in September, in the same second as the notice. It had been away at the vendor for as long as our system had been listening to the depot. It had come back on Tuesday, and Doug had registered it with the new system that afternoon, for the first time.

"I can put it through a second time," he said.

"It's registered." Kevin had his laptop open on the corner of Rachel's desk. "Once, which is the right number of times. It knows it exists. The board was never told."

The loop that fills the board from the journal was Kevin's, and last Thursday he had tidied it. It used to write the row and then note how far it had read. Now it made the note first.

"Why first?" I asked.

"Because of Sam's driver. Her session comes to 7.35 kWh. Say the loop writes that reading and the node dies before the note. It comes back, the reading arrives a second time, and if her history is a running total she claims for 14.7."

"And if it stops after the note and before the row?"

He didn't answer that. He wrote a test, standing up, bent over the corner of the desk: three events, and a write that failed once, on the second. He ran it and turned the laptop round for anyone who wanted to look. The table had received one, and then three. The note said three.

"That's Tuesday. The one in the middle was Doug's registration." His voice was level. "A doubled reading looks wrong to whoever is paying. This doesn't look like anything. There's no row there to be wrong."

What went through me then was relief, and I wish I could say it was something else. It wasn't mine. There was one zero in that box already and I had put it there. This one was his. I was ashamed of it before Doug had turned from the window. Kevin was an arm's length away, looking at his own test, and there were things I could have said to him. I didn't say any of them, the kind ones or the other kind.

Last night the box had said 7. Whether it still did was for Rachel to say, and he asked her.

"Every decision it made agreed with yours. Does the board count?"

She did not take long over it. "In three weeks I'm not supposed to be out there. The board is all I see."

"Zero," Kevin said, before anyone else had to.

Rachel looked at her watch and wrote the time down, as she does with anything that has happened. On the left half of the screen the old board went on showing every charger in the yard. Doug cleared his throat and didn't follow it with anything.

I phoned Janet. Somebody had to, and it was the one thing in that room I could do for him. She did the sum aloud while I held the phone out. "Ten more days ends on the Wednesday before Northgate's week. Then that was the last one we can afford."

Matt had waited for everyone else to finish, and now he had Tuesday's log open. "One refused write to the board's table. Three times. Same second, once from each node. Which of the three feeds the board?"

"All of them," Kevin said. "The loop starts when the program starts."

"Three loops and one note. Which of them took the event?"

"Today I can't tell you."

Rachel had written `0043` on a sticky note. She pressed it to the glass under the last row of the new board and ran her thumb along it.

"That isn't a fix," Kevin said.

"No. It's so the evening shift counts what I count."

Kevin would write the 0 himself when he got back, under the 7, the same size as the others. I knew that without having to watch. We left in two cars again, and at the light on the way downtown I could see him in his mirror, sitting very straight, not looking in it.

Janet wanted me upstairs that afternoon. There was a page on her desk that had not been there in January. It lay beside Northgate's letter in its plastic sleeve, with a crease down its length that had not quite flattened, and it had Northgate's name across the top. From where I stood I could read it upside down as far as the word "connection". It was one page. I had expected the end of the project to need more paper. Russ had the other chair, and I had begun to think of it as his.

"That's two dates," he said, to Janet, pleasantly. "This one is a number I can sign."

The first date had been mine. The second had been said aloud in that office, ten by the first Friday of February, and Friday was the day after tomorrow.

Janet pressed the speaker button and dialed. She told Irene what had changed: a charger missing from the new board, found that morning, the depot never over its limit, the count at zero. Irene let her get to the end of it.

"Who found it?"

It was her first question. She had not asked what was wrong with the loop.

Janet looked at me.

"A man counting chargers through a window," I said.

There was a short silence on the line. "I'd have counted too." I couldn't tell whether that was meant for Doug or against us, and with Irene you are not told. Then, though nobody had asked, she said that her notice would come in the week of the twenty-second, as the letter said, and that she would not say which day. "Thank you. That's what I needed."

"The week of the twenty-second," Janet said, when the line had gone. She was looking at the letter.

Russ got up then, nodded to each of us, and went. The page was still on the desk when I left. Janet had not moved it, and she had not read it again.

:::

## 13.4 A resumable projection runner: offsets and at-least-once

### Load, read, handle, store

A projection loads its stored offset, reads the tag's events after it, handles each and stores its offset. A process can die between the two writes, so their order decides what a crash costs.

- **Offset first, then rows:** the next start resumes after an event the read model never saw, which is lost for good (**at-most-once** delivery).
- **Rows first, then offset:** the next start redelivers an event the rows already include (**at-least-once** delivery).

A duplicate can be made harmless (section 13.5); a lost event cannot even be noticed, so Ohmline stores the offset last.

### The runner

A projection says what each event does to its tables; the runner owns the rest:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/IProjectionHandler.cs @ ch13-s04
public interface IProjectionHandler
{
    // Snow College students: submit "busbar" to Hidden Messages; the first three get 2 points.
    // ...
    string ProjectionId { get; }

    /// <summary>The tags it reads. Each is a stream of its own, with its own offset.</summary>
    IReadOnlyList<string> Tags { get; }

    // ...
    Task HandleAsync(
        EventEnvelope envelope, NpgsqlTransaction transaction, CancellationToken cancellationToken);
}
```

Offsets are stored under `ProjectionId`, so it is durable; a new version of a read model gets a new id (section 14.8). Each `ProjectionStream`, one projection reading one tag, has its own offset, because two tags' orderings interleave (section 13.8). `ReadModelSchema.EnsureAsync` creates `read_models.projection_offsets` under a lock, because PostgreSQL's `IF NOT EXISTS` still fails when two sessions create a table at once (a stopgap until section 20.8).

The loop is one Akka.Streams graph, a chain of stages that a materializer runs:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionRunner.cs @ ch13-s04
public RunningProjection Start(IMaterializer materializer)
{
    var (killSwitch, completion) = RestartSource
        .OnFailuresWithBackoff(EventsAfterStoredOffset, backoff)
        .ViaMaterialized(KillSwitches.Single<long>(), Keep.Right)
        .ToMaterialized(Sink.Ignore<long>(), Keep.Both)
        .Run(materializer);
    return new RunningProjection(_stream, killSwitch, completion);
}

// ...
private Source<long, NotUsed> EventsAfterStoredOffset() =>
    Source.FromTask(offsets.LoadAsync(_stream, CancellationToken.None))
        .ConcatMany(offset => readJournal.EventsByTag(_stream.Tag, Offset.Sequence(offset)))
        .SelectAsync(1, HandleAsync);
```

`SelectAsync(1, ...)` handles one envelope at a time, in journal order, and a faulted task fails the stream. `RestartSource` then calls `EventsAfterStoredOffset` again, so each restart reloads the offset. `DefaultBackoff` waits 1 s, doubling up to 30 s, with 20% randomness so projections do not retry in step. The kill switch, a handle for stopping a stream from outside, sits outside the restarts, so it stops everything.

`HandleAsync` orders the writes:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionRunner.cs @ ch13-s04
private async Task<long> HandleAsync(EventEnvelope envelope)
{
    var offset = ((Sequence)envelope.Offset).Value;
    try
    {
        await using (var connection = await dataSource.OpenConnectionAsync())
        await using (var transaction = await connection.BeginTransactionAsync())
        {
            await projection.HandleAsync(envelope, transaction, CancellationToken.None);
            await transaction.CommitAsync();
        }

        await offsets.SaveAsync(_stream, offset, CancellationToken.None);
        return offset;
    }
    catch (Exception exception)
    {
        // ...
        throw;
    }
}
```

If the projection throws, its rows roll back and the rethrow triggers the restart.

### A crash in the worst place

In this test, `DeliveryLog` inserts a row per delivery, and `CrashingOffsetStore` throws once instead of saving offset 2 of 3:

```mermaid
sequenceDiagram
    participant J as SqlReadJournal
    participant R as ProjectionRunner
    participant P as DeliveryLog
    participant DB as PostgreSQL
    participant O as CrashingOffsetStore
    J->>R: envelope at offset 2
    R->>P: HandleAsync(envelope 2, transaction)
    P->>DB: INSERT delivery for offset 2
    R->>DB: COMMIT
    R-xO: SaveAsync(2) throws IOException
    Note over R: RestartSource backs off, 100 ms in the test
    R->>O: LoadAsync
    O-->>R: 1
    R->>J: EventsByTag(charging, Sequence 1)
    J->>R: envelope at offset 2, again
    R->>P: HandleAsync(envelope 2, transaction)
    P->>DB: INSERT delivery for offset 2, the duplicate
    R->>DB: COMMIT
    R->>O: SaveAsync(2)
    J->>R: envelope at offset 3
```

The deliveries end as `[1, 2, 2, 3]`: nothing lost, one event twice. The one failure logs three lines, the runner's own and two from Akka.Streams:

```text
[ERROR][...][ActorSystem(ohmline)] Projection delivery-log/charging failed on charge-point-OHM-SLC-0043 #1 at offset 2; it restarts from its offset
Cause: System.IO.IOException: Crashed before storing offset 2.
[ERROR][...][FlowShape`2([SelectAsync.in] [SelectAsync.out])(...)] An exception occured inside SelectAsync while executing Task. Supervision strategy: Stop
[WARNING][...][SourceShape`1([] [RestartWithBackoffSource.out])(...)] Restarting graph due to failure.
```

If instead the projection throws once, after its insert at offset 2, that insert rolls back and the result is `[1, 2, 3]`.

> **Anti-pattern: saving a projection offset before the read-model write.** Branch `wrong/ch13-s04-offset-before-handler` moves `offsets.SaveAsync` above the transaction, the order that looks natural when you think "mark it as taken, then process it". Its test `Demonstrates_a_crash_after_the_offset_save_loses_the_event_for_good` uses the projection that fails once at offset 2. The offset is already stored when the write rolls back, the restart resumes after 2, and the deliveries are `[1, 3]` with stored offset 3: the registration of `OHM-SLC-0043` never reaches the read model, and nothing logs its absence. Two tests from main fail on the branch, one with `should be [1L, 2L, 3L] but was [1L, 3L]`.

> **Try it**
>
> ```bash
> git checkout ch13-s04
> git diff ch13-s03 ch13-s04 --stat
> export DOCKER_HOST=unix:///run/user/$(id -u)/podman/podman.sock
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch13-s04-offset-before-handler
> dotnet test --project tests/Ohmline.Charging.ReadModels.Tests
> ```
>
> The diff shows `14 files changed, 517 insertions(+), 1 deletion(-)`. The run reports `total: 1552`, `failed: 0`, and `ProjectionRunnerTests` logs the three lines above. On the side branch, the `Demonstrates_` test passes and two `ProjectionRunnerTests` fail: the one-time failure loses offset 2 (`[1L, 3L]`), and the crash test sees `[1L, 2L, 3L]` instead of `[1L, 2L, 2L, 3L]`.

## 13.5 Idempotent read models: upserts and the offset in one transaction

At-least-once delivery is safe only if a read model gives the same answer however often it sees an event.

### Every handler is an idempotent receiver

An **[Idempotent Receiver](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html)** is "one that can safely receive the same message multiple times" (Hohpe and Woolf, *Enterprise Integration Patterns*, ch. 10; for actors, Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836), ch. 9). Between entities that share no transaction, every recipient must be one, because "any message ever sent may be delivered multiple times" (Helland, ["Life beyond Distributed Transactions"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf), section 5, "Retries and Idempotence"). Ohmline uses two defences.

**The rows and the offset in one transaction.** Both commit or neither does, so section 13.4's crash undoes the write it interrupted:

```diff
# git diff ch13-s04 ch13-s05 -- '*Projections/ProjectionRunner.cs'
         var offset = ((Sequence)envelope.Offset).Value;
         try
         {
-            await using (var connection = await dataSource.OpenConnectionAsync())
-            await using (var transaction = await connection.BeginTransactionAsync())
-            {
-                await projection.HandleAsync(envelope, transaction, CancellationToken.None);
-                await transaction.CommitAsync();
-            }
-
-            await offsets.SaveAsync(_stream, offset, CancellationToken.None);
+            await using var connection = await dataSource.OpenConnectionAsync();
+            await using var transaction = await connection.BeginTransactionAsync();
+            await projection.HandleAsync(envelope, transaction, CancellationToken.None);
+            await offsets.SaveAsync(_stream, offset, transaction, CancellationToken.None);
+            await transaction.CommitAsync();
             return offset;
         }
         catch (Exception exception)
```

The crash test now expects `[1, 2, 3]`, which works only because offsets and read models share one database.

**A guard on every row.** Duplicates still happen when an offset is reset for a rebuild (section 14.8) or two incarnations of a projection overlap (section 13.6). So each row records `last_sequence_nr`, the source aggregate's sequence number at its last write; as one aggregate's events arrive in order, a write that is not newer changes nothing.

### SessionHistory: the rules as a pure function

A pure function applies each event to its session's row in `read_models.session_history`:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/SessionHistory/SessionHistoryRow.cs @ ch13-s05
public static SessionHistoryRow? Apply(
    SessionHistoryRow? row, SessionEvent @event, long sequenceNr)
{
    var next = (row, @event) switch
    {
        (null, SessionStarted started) => new SessionHistoryRow(
            started.SessionId.Value,
            started.TokenUid.Value,
            started.ConnectorId.ToString(),
            SessionHistoryStatus.Charging,
            EnergyKwh: 0m,
            started.MeterStartWh,
            started.OccurredAt,
            EndedAt: null,
            sequenceNr),
        (null, _) => null,
        (_, MeterValueRecorded recorded) => row with
        {
            EnergyKwh = DeliveredSince(row.MeterStartWh, recorded.RegisterWh).KilowattHours,
        },
        (_, ChargingSuspendedByEv) => row with { Status = SessionHistoryStatus.SuspendedByEv },
        (_, ChargingSuspendedByCharger) =>
            row with { Status = SessionHistoryStatus.SuspendedByCharger },
        (_, ChargingResumed) => row with { Status = SessionHistoryStatus.Charging },
        (_, SessionEnded ended) => row with
        {
            Status = SessionHistoryStatus.Ended,
            EnergyKwh = ended.EnergyDelivered.KilowattHours,
            EndedAt = ended.OccurredAt,
        },
        (_, SessionStarted or MeterAnomalyDetected or SpendCapReached) => row,
    };

    return next is null ? null : next with { LastSequenceNr = sequenceNr };
}
```

Energy is the register minus `MeterStartWh`, never an increment, so a repeated reading changes nothing: the row is **naturally idempotent**. With no catch-all arm, a new case of the closed `SessionEvent` hierarchy fails the build (CS8509).

### The projection and the guarded upsert

The projection runs in the runner's transaction:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/SessionHistory/SessionHistoryProjection.cs @ ch13-s05
public async Task HandleAsync(
    EventEnvelope envelope, NpgsqlTransaction transaction, CancellationToken cancellationToken)
{
    if (envelope.Event is not SessionEvent @event)
    {
        return;
    }

    var row = await SessionHistoryTable.FindAsync(
        transaction, @event.SessionId.Value, cancellationToken);
    if (row?.LastSequenceNr >= envelope.SequenceNr)
    {
        return; // Seen it: a redelivery, or a replay from an older offset.
    }

    if (SessionHistoryRow.Apply(row, @event, envelope.SequenceNr) is { } next)
    {
        await SessionHistoryTable.UpsertAsync(transaction, next, cancellationToken);
    }
}
```

The early return saves work; the guard that counts, in the SQL, holds even if two writers race:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/SessionHistory/SessionHistoryTable.cs @ ch13-s05
await using var upsert = new NpgsqlCommand(
    """
    INSERT INTO read_models.session_history AS current
        (session_id, token_uid, connector_id, status, energy_kwh, meter_start_wh,
         started_at, ended_at, last_sequence_nr)
    VALUES (@session_id, @token_uid, @connector_id, @status, @energy_kwh,
            @meter_start_wh, @started_at, @ended_at, @last_sequence_nr)
    ON CONFLICT (session_id) DO UPDATE SET
        status = excluded.status,
        energy_kwh = excluded.energy_kwh,
        ended_at = excluded.ended_at,
        last_sequence_nr = excluded.last_sequence_nr
    WHERE excluded.last_sequence_nr > current.last_sequence_nr
    """,
    transaction.Connection,
    transaction);
```

The `WHERE` clause makes an older or repeated write a no-op that still succeeds, so the offset moves on. In a test, a start and a reading, each delivered twice, leave one row at `last_sequence_nr` 2 with 7.35 kWh.

> **Note:** `UpsertAsync` writes `StartedAt.ToUniversalTime()`. Npgsql 6 and later accept only a zero-offset `DateTimeOffset` for a `timestamptz` parameter ([Npgsql 6.0 release notes, "Timestamp rationalization and improvements"](https://www.npgsql.org/doc/release-notes/6.0.html#timestamp-rationalization-and-improvements)), and events carry the offset of the clock that decided them.

`last_sequence_nr` is the aggregate's **Version**, which every `CommandAccepted` returns (section 10.4), so a read model can tell whether it has caught up with a write (section 14.1).

> **Try it**
>
> ```bash
> git checkout ch13-s05
> git diff ch13-s04 ch13-s05 --stat
> git diff ch13-s04 ch13-s05 -- src/Charging/Ohmline.Charging.ReadModels/Projections
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `14 files changed, 531 insertions(+), 60 deletions(-)`. The run reports `total: 1564`, `failed: 0`, among them the renamed crash test with deliveries `[1, 2, 3]`.

## 13.6 Running exactly one projector

If all three nodes ran `session-history-v1`, their transactions would contend for each row, and a slow node would store an older offset over a newer one.

### A singleton, or a daemon per stream

A **cluster singleton** (section 12.8) runs one actor on the oldest node. Projections in one would share that node's capacity and pause together during a hand-over.

A **sharded daemon process** runs a fixed number of instances, 0 to n − 1, as sharded entities. Sharding spreads them across the role's nodes, keeps each on exactly one and moves it when that node leaves; a keep-alive message, every 10 s by default ([`keep-alive-interval`](https://github.com/akkadotnet/akka.net/blob/1.5.74/src/contrib/cluster/Akka.Cluster.Sharding/reference.conf#L260-L264)), starts any that is not running ([Akka.NET, *Sharded Daemon Process*](https://getakka.net/articles/clustering/cluster-sharded-daemon-process.html)). Ohmline runs one instance per **projection stream**:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/ChargingReadModelsExtensions.cs @ ch13-s06
public AkkaConfigurationBuilder AddChargingReadModels() =>
    akka.WithShardedDaemonProcess<ProjectionDaemon>(
        ProjectionDaemon.Name,
        Streams.Count,
        (_, _, resolver) =>
        {
            var dataSource = resolver.GetService<NpgsqlDataSource>();
            return index => ProjectionDaemon.Props(
                Streams[index].Projection,
                Streams[index].Tag,
                dataSource,
                ProjectionRunner.DefaultBackoff);
        },
        new ClusterDaemonOptions
        {
            Role = ClusterRoles.Charging,
            HandoffStopMessage = Stop.Instance,
        });
```

Instance `i` runs `Streams[i]`, so the list is append only: after a mid-list insertion, old and new nodes would disagree on an index during a rolling update, and a stream could run twice. The process name is durable too.

Each `ProjectionDaemon` ensures the schema, retrying every 5 s while PostgreSQL is unreachable, then starts its `ProjectionRunner`; stopping shuts the kill switch. The read side needs `ConnectionStrings:ohmline`, so the SQLite development node has none. A node at `ch13-s08` logs one line per stream, two of them for section 13.8's live board:

```text
[INFO][...][akka.tcp://ohmline@localhost:4053/system/sharding/sharded-daemon-process-projections/0/0] session-history-v1/charging-session started on this node
[INFO][...][akka.tcp://ohmline@localhost:4053/system/sharding/sharded-daemon-process-projections/2/2] site-live-board-v1/site-energy started on this node
[INFO][...][akka.tcp://ohmline@localhost:4053/system/sharding/sharded-daemon-process-projections/1/1] site-live-board-v1/charging started on this node
```

> **Version note:** in Akka.Cluster.Hosting 1.5.76, `WithShardedDaemonProcess<TKey>` has exactly one overload: a name, the number of instances, a props factory `Func<ActorSystem, IActorRegistry, IDependencyResolver, Func<int, Props>>`, and `ClusterDaemonOptions` (`KeepAliveInterval`, `ShardingSettings`, `Role`, `HandoffStopMessage`).

### What "exactly one" means while a node fails

No sample test moves a daemon; this follows the code and sharding's [documented behaviour](https://getakka.net/articles/clustering/cluster-sharded-daemon-process.html). When a node leaves gracefully, each daemon receives `Stop`, the event in flight commits with its offset or rolls back, and the daemon resumes elsewhere from the stored offset. After a crash, daemons restart elsewhere only once the split-brain resolver downs the node (section 12.1). The read model stands still for seconds after a hand-off, longer after a crash. If two instances overlap (section 12.1), the cost is repeated work, not wrong rows: sequence guards refuse the slower one's writes.

> **Try it**
>
> ```bash
> git checkout ch13-s06
> git diff ch13-s05 ch13-s06 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `13 files changed, 415 insertions(+), 21 deletions(-)`. The run reports `total: 1567`, `failed: 0`; in `Ohmline.IntegrationTests`, `SessionHistoryTests` drives a session through HTTP (start, a reading of 1,207,350 Wh, stop) and finds its row `ended` with 7.35 kWh at version 3.

## 13.7 When a projection fails: restarts, poison events and lag

### Transient and permanent failures

A **transient** failure, such as a broken connection, says nothing about the event: retry for as long as it takes. A **permanent** failure is about the event: a handler bug, or an event the handler cannot interpret. Retrying this **poison event** (section 11.3) is futile, so after a few attempts a projection either:

- **stops loudly** at that event, its read model correct up to there but frozen until the projection is fixed; or
- **records the event and skips it**, so the read model keeps moving and the event can be repaired later.

Each projection chooses, with a C# 15 union:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionFailurePolicy.cs @ ch13-s07
public union ProjectionFailurePolicy(StopAfterRetries, RecordAndSkip)
{
    public int MaxRetries => this switch
    {
        StopAfterRetries stop => stop.MaxRetries,
        RecordAndSkip skip => skip.MaxRetries,
        null => 0,
    };
}

/// <summary>
/// Then stop, loudly, at that event: the read model stays correct up to it and stops moving.
/// For read models that must never be wrong. Fix the projection and restart the node; the
/// journal still has every event.
/// </summary>
public sealed record StopAfterRetries(int MaxRetries);

/// <summary>
/// Then write the event down in <c>read_models.projection_failures</c>, in the same transaction
/// as the offset that moves past it, and go on. For read models that must keep moving, where
/// one missing event is better than a frozen screen.
/// </summary>
public sealed record RecordAndSkip(int MaxRetries);
```

The session history chooses `StopAfterRetries(MaxRetries: 5)`, because a driver's history must never be quietly wrong; the live board chooses `RecordAndSkip(MaxRetries: 5)`, because a frozen board is worse than a missed event, which the connector's next one corrects.

### Counting attempts per event

The runner counts failures per offset, not per restart, and never counts a transient one:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionRunner.cs @ ch13-s07
catch (Exception exception) when (!IsTransient(exception))
{
    _failing = _failing.Offset == offset ? (offset, _failing.Attempts + 1) : (offset, 1);
    if (_failing.Attempts <= projection.FailurePolicy.MaxRetries)
    {
        // ...
        throw;
    }

    return await GiveUpAsync(envelope, offset, exception);
}
```

Past the retries, the policy decides (`null` is the value of a `default` union):

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionRunner.cs @ ch13-s07
private Task<long> GiveUpAsync(EventEnvelope envelope, long offset, Exception exception) =>
    projection.FailurePolicy switch
    {
        RecordAndSkip => SkipAsync(envelope, offset, exception),
        StopAfterRetries => Task.FromException<long>(Stop(envelope, offset, exception)),
        null => throw new InvalidOperationException(
            $"Projection {_stream} has no failure policy."),
    };
```

`IsTransient` is `exception is NpgsqlException { IsTransient: true }`. Akka.Streams' own limit, `RestartSettings.WithMaxRestarts`, would count outages too, so a long one could stop a healthy projection.

`SkipAsync` commits the failure row and the new offset together. `Stop` logs, aborts the kill switch, and returns its exception so the element fails too. With the abort alone, `SelectAsync` can handle the next event first, store its offset and skip the failing event for good (Exercise 6). After a stop the `ProjectionDaemon` stays alive but idle; otherwise the keep-alive would restart it in a slow retry loop.

In a test that always throws at offset 2 of 3, `StopAfterRetries(2)` makes three attempts, delivers `[1]` and keeps offset 1; a fixed projection then completes `[1, 2, 3]`. `RecordAndSkip(2)` delivers `[1, 3]` and records one failure. The last retry and the stop are logged:

```text
[ERROR][...][ActorSystem(ohmline)] Projection delivery-log/charging failed on charge-point-OHM-SLC-0043 #1 at offset 2 (2 of 2 retries); it restarts from its offset
[ERROR][...][ActorSystem(ohmline)] Projection delivery-log/charging stopped at charge-point-OHM-SLC-0043 #1, offset 2, after 2 retries. Its read model stays as it is until the projection is fixed and the node restarted
```

### Making a stuck projection visible

`GET /projections/status` shows each stream's stored offset beside the journal:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Queries/ProjectionStatusEndpoint.cs @ ch13-s07
private const string Status = """
    SELECT o.projection_id,
           o.tag,
           o.last_offset,
           (SELECT coalesce(max(j.ordering), 0) FROM journal j),
           (SELECT count(*) FROM tags t
            WHERE t.tag = o.tag AND t.ordering_id > o.last_offset),
           (SELECT count(*) FROM read_models.projection_failures f
            WHERE f.projection_id = o.projection_id),
           o.updated_at
    FROM read_models.projection_offsets o
    ORDER BY o.projection_id, o.tag
    """;
```

`eventsBehind` counts the tag rows after the stored offset: 0 when caught up, only growing when stopped. Comparing the offset with the journal's highest ordering instead would show a healthy stream as behind whenever other tags were written last. Never move a stored offset forward by hand to get past an event (`docs/runbooks/stuck-projection.md`): that is `RecordAndSkip` without the record.

> **Try it**
>
> ```bash
> git checkout ch13-s07
> git diff ch13-s06 ch13-s07 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `18 files changed, 676 insertions(+), 26 deletions(-)`. The run reports `total: 1573`, `failed: 0`; `ProjectionFailureTests` logs the "failed on", "stopped at" and "skipped" lines for offset 2.

## 13.8 Read models people use: a site live board and a query API

The site live board needs each connector's occupancy and session from Charging and its allocated kilowatts from Site Energy; no aggregate should hold both, but a read model can.

### Reading another context's events without its model

`SiteLiveBoardProjection` reads the `charging` and `site-energy` tags as two streams. Section 5.2's dependency rules, enforced by `ContextBoundaryTests`, forbid it to reference `Ohmline.SiteEnergy.Domain`, so Site Energy, the upstream supplier, publishes a view of its events in its contracts:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Contracts/Budgets/ISiteAllocationEvent.cs @ ch13-s08
public interface ISiteAllocationEvent
{
    SiteId SiteId { get; }

    /// <summary>The connectors whose allocation the event sets.</summary>
    ImmutableArray<ConnectorAllocation> Allocations { get; }

    /// <summary>
    /// True when <see cref="Allocations"/> is every allocation at the site after the event: any
    /// other connector that has asked for power now waits, with nothing allocated.
    /// </summary>
    bool CoversWholeSite { get; }
}
```

Site Energy's four allocation events implement it **explicitly**: System.Text.Json writes public properties only, so stored bytes do not change. The board matches on the interface, never on Site Energy's types:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/SiteLiveBoard/SiteLiveBoardProjection.cs @ ch13-s08
switch (envelope.Event)
{
    case ChargePointEvent chargePoint:
        foreach (var change in ConnectorStatusChange.Of(chargePoint))
        {
            await SiteLiveBoardTable.ApplyAsync(
                transaction, change, envelope.SequenceNr, cancellationToken);
        }

        break;
    case ISiteAllocationEvent allocations:
        await SiteLiveBoardTable.ApplyAsync(
            transaction, allocations, envelope.SequenceNr, cancellationToken);
        break;
}
```

The pure function `ConnectorStatusChange.Of` has one arm per charge point event.

### Two halves of a row, two guards

Each row of `read_models.site_live_board` is one connector, fed by two journals with unrelated sequence numbers, so it keeps two guards, `status_sequence_nr` and `allocation_sequence_nr`, and each upsert compares only its own. Either half may arrive first: an allocation that precedes the registration creates the row with status `unknown`, and the registration makes it `available`. `AllocationsRebalanced` covers the whole site, so it also sets every other requesting connector there to 0 kW, under the same guard.

### The end of the pipeline

`GET /sites/{id}/live-board` is one `SELECT` by site; `GET /tokens/{uid}/sessions` reads the newest 50 sessions through an index. Neither messages an actor, and both may lag. After one complete session, with the car still plugged in:

```text
$ curl localhost:5180/sites/slc-depot/live-board
{"siteId":"slc-depot","connectors":[{"connectorId":"OHM-SLC-0042/1","status":"occupied","sessionId":"019a5a3e-7c00-7d2a-9b3e-5c0a00000001","allocatedKw":null},{"connectorId":"OHM-SLC-0042/2","status":"available","sessionId":null,"allocatedKw":null}]}
$ curl localhost:5180/tokens/04A2B3C4D5E6F7/sessions
[{"sessionId":"019a5a3e-7c00-7d2a-9b3e-5c0a00000001","connectorId":"OHM-SLC-0042/1","status":"ended","energyKwh":7.35,"startedAt":"2026-11-05T11:40:42.3635+00:00","endedAt":"2026-11-05T11:40:54.317755+00:00","version":4}]
$ curl localhost:5180/projections/status
[{"projectionId":"session-history-v1","tag":"charging-session","storedOffset":8,"journalMaxOrdering":8,"eventsBehind":0,...},{"projectionId":"site-live-board-v1","tag":"charging","storedOffset":3,"journalMaxOrdering":8,"eventsBehind":0,...},{"projectionId":"site-live-board-v1","tag":"site-energy","storedOffset":6,"journalMaxOrdering":8,"eventsBehind":0,...}]
```

The `charging` stream is at offset 3 and the journal at 8, yet 0 events behind, because orderings 4 to 8 carry other tags. The session's version is 4, not 3, because a reading taken before the session's start was recorded as `MeterAnomalyDetected`, which moves only the version. `allocatedKw` is `null` because nothing asks for power over HTTP until Chapter 15.

> **Try it**
>
> ```bash
> git checkout ch13-s08
> git diff ch13-s07 ch13-s08 --stat
> dotnet test --project tests/Ohmline.Charging.ReadModels.Tests -- --filter-not-trait "Category=Integration"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `26 files changed, 881 insertions(+), 12 deletions(-)`. The fast loop runs 25 tests and needs no container; the solution reports `total: 1594`, `failed: 0`.

## Summary

- An event-sourced aggregate answers questions about itself. Lists, searches and dashboards need read models projected from the journal; that split is CQRS, whether or not the two models live in one database.
- A tag is an index entry written with each event by a write event adapter. Ohmline gives every event one family tag, disjoint across families, and treats tag names as durable because they are never rewritten.
- Persistence Query reads the journal as streams, finite or live, by persistence id or by tag. Akka.Persistence.Sql's offset is the global, exclusive `ordering`, found by polling, which is where a read model's lag begins.
- Storing a projection's offset after its write gives at-least-once delivery; storing it first loses an event silently on the next crash.
- Rows and offset committed in one transaction, and every row guarded by its source sequence number, make a read model reflect each event once however often it is delivered. That per-row number is the aggregate's version.
- A sharded daemon process runs each projection stream on exactly one node and moves it when the node leaves, which costs a short gap, never a second writer.
- A transient failure is retried for as long as it lasts; a poison event is retried a few times and then stops the projection or is recorded and skipped, a choice each read model makes. A status endpoint turns a stuck projection into a number.
- Query endpoints read tables and never touch an aggregate. A read model may combine two contexts' events when the upstream context publishes a view of them in its contracts.

## DDD canon covered

CQRS; Event Sourcing (snapshots, upcasting); Domain Events; Eventual consistency and UX; Idempotency and delivery semantics; Customer/Supplier; Supple design: Side-Effect-Free Functions; Projections via Persistence Query; Split-brain resolver and the single-writer guarantee; Functional core / actor shell; Anti-pattern catalog.

## Exercises

1. **Reflect.** Finance wants a daily energy-per-site report built from the `charging-session` tag. Choose its failure policy and say what its readers would notice under each. Weigh who acts on the numbers, whether a missing session is worse than a late report, and what a rebuild under a new projection id costs.
2. **Reflect.** At ten times today's traffic one `charging-session` stream may not keep up. Compare a tag per group of sites, several instances of one projection that each skip the others' sessions, and tuning the poll intervals. Weigh that tags apply only to events written after they exist, that order is guaranteed only within one persistence id, and how many offsets an operator must watch.
3. **Extend.** Starting from `ch13-s05`, add a CsCheck property (section 6.8) to `SessionHistoryRowTests`, with a `CsCheck` reference in the test project: applying the same event twice with the same sequence number gives the same row as applying it once, for any session event after a start. It works when the property passes, and fails if you change the `MeterValueRecorded` arm to add each reading's increase to the stored energy.
4. **Extend.** Starting from `ch13-s07`, make `GET /projections/status` count failures per stream rather than per projection. `read_models.projection_failures` has no `tag` column, so the live board's two streams report each other's skips. Start at `ReadModelSchema`, `RecordFailureAsync` and the status SQL; it works when a test in `ProjectionFailureTests` finds the failure row's tag to be `charging`.
5. **Break it.** At `ch13-s05`, delete the `WHERE excluded.last_sequence_nr > current.last_sequence_nr` line and run `SessionHistoryProjectionTests`. Expect it to pass, and explain why. Then also delete the early `return` for `row?.LastSequenceNr >= envelope.SequenceNr`: expect `Given_the_same_envelope_twice_then_one_row_and_its_version_does_not_move` to fail with `last_sequence_nr` 1 instead of 2, because the late `SessionStarted` overwrote the row's version. Say which of the two guards still protects the row when two incarnations of the projection overlap.
6. **Break it.** At `ch13-s07`, change the `StopAfterRetries` arm of `GiveUpAsync` so that it calls `Stop(...)` and then returns `Task.FromResult(offset)`: the kill switch is aborted, but the element no longer fails. Run `ProjectionFailureTests` a few times. Expect `Given_stop_after_retries_when_an_event_always_fails_then_it_stops_before_it` to fail, typically with deliveries `[1, 3]` instead of `[1]`: the next element was handled before the abort arrived, and offset 2 was skipped for good.
