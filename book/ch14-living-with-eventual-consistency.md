# Chapter 14. CQRS II: Living with Eventual Consistency

> **In this chapter you will:**
>
> - follow a command's `Location` header to a read that waits until the read model shows at least the version the command produced, and that answers an honest 202 when it does not;
> - choose, screen by screen, between asking the aggregate, reading a read model at a minimum version and reading it as it is, and say in the UI what the user sees while it is stale;
> - tune the read journal's two polling intervals together and read each projection's measured lag from `GET /projections/status`;
> - push committed changes to browsers with Server-Sent Events and to app clients with SignalR, with DistributedPubSub carrying them to whichever node holds the connection;
> - build a third read model from the same events, shaped for one screen of the driver app, with a per-token change feed for catch-up;
> - test projection rules without a database, replay the journal into all three read models and get identical rows.

> **Starting point:** `ch13-s08`, the session history, the site live board and the query API from Chapter 13.
>
> ```bash
> git checkout ch13-s08
> ```

::: story

## The story: Stop, twice

At 18:05 on Thursday my phone lit up on the desk with Nicole's name on it.

It was the day after the second zero. That afternoon Kevin had written a 1 under it in the box, in his small figures, and now he was at his desk with his sandwich still wrapped beside the keyboard. We had both stayed late. Neither of us was getting anything done, and neither was going to be the one who went home first.

Nicole and I hadn't spoken since January. I let it buzz twice so that I wouldn't seem to have been holding it.

"I pressed Stop," she said, before I had said anything. Behind her I could hear wind, and a van door. "I want to know what your server thinks I did."

She was out at the depot's public bays in the dark, trying the driver prototype against the pilot, on its test connector, which is outside the count. She had tapped "Stop charging". The server had answered at once: `202 Accepted`, version 3. The app had reloaded her session and shown her "Charging, 7.35 kWh". So she had tapped Stop again, as anybody would. The second stop changed nothing. It was still version 3, and the screen still said "Charging".

"It's caught up now. It caught up while I was looking at it. But for most of a second it told me something false, and I believed it."

Nicole had been into the depot office to see whether the pilot's board did any better. It lagged as well, and the evening duty officer couldn't see the difficulty. "Nobody in here does anything about one connector inside a second," she had told Nicole. "It takes me longer than that to put the tea down." The duty officer repeated that to me herself when I met her, and she was still pleased with it.

I put the phone on speaker and said Kevin's name across the room. It was about the fourth word I had said to him that day.

He had the session up before Nicole had finished telling it again. "Emily. It's one session, and it ended once. The second stop changed nothing. The data is right, and nobody is charged twice."

"The screen isn't right," Nicole said. "It said Charging to a person who had stopped charging. I was the person. Make every screen wait until it's true."

Kevin looked at me over the top of his screen. Nicole was a phone lying on a desk, and somehow that was looking at me too. He wanted me to tell her nothing was broken. She wanted a yes. I had one. I could feel where it sat, like keys in a coat pocket. I had given her one in September for nothing, and I was still paying for it.

"Tomorrow at ten," I said. "In here. Bring every screen you have."

"That isn't an answer."

"No."

She hung up.

"Emily." Kevin hadn't moved. "Nothing is broken. What is there to bring?"

"I don't know yet."

He thought about that, and found nothing in it to review. Then he put the sandwich in his bag and his coat on and went home. I had outlasted him. I noticed that I had, and I am not proud of noticing.

Linda's roll of brown paper had stood in the corner since December. "Keep it," she had said. "It's most of a roll." Nobody had moved it and nobody had thrown it out, and I think each of us took it for somebody else's. On Friday morning the box said 1 and Russ's quote was still lying on Janet's desk upstairs. I carried the roll to the middle of the floor. It was heavier than it had looked under her arm. I unrolled a couple of yards, and it tried to roll up again, so I took off my shoes and stood one on each end.

Kevin watched this from his desk and asked nothing, not even about the shoes.

Nicole came at ten exactly, walking fast, with Sam a few steps behind. I was on my knees in my socks, which was not how I had pictured it. She said good morning to Kevin and then to the room, and stood at the far end of the paper with her arms folded. Sam sat down on the floor without being asked. Rachel was on the speaker from the depot office, and I put the phone in the middle of the paper.

I wrote four screens down the edge: the depot board, a driver's session, her history, whether a connector is free.

I knew which question Linda would have asked next. I had tried it myself in the depot office in January, in something like her voice, and it had fit nothing.

"Whose," I said, and stopped. Sam looked up. I started again.

"When the board is a second behind the yard, what does that cost the person looking at it?"

"Nothing," Rachel said. "I don't move a bus on one connector's last second."

Kevin came round his desk and got down by the phone. "Then I need a ruling. The board is always a second late. If late is a disagreement, no day counts."

I heard her put something down. "Late isn't wrong. A board a second behind the yard is not a disagreement. A charger that isn't on it is. Count it that way."

"Then nothing gets rebuilt to hide the second."

"Leave it."

I wrote "nothing" beside the first line. He had put that 1 in the box the afternoon before without knowing whether he was entitled to it, and I watched him find out that he was. He kept his eyes on the phone, and breathed out.

"Mine isn't nothing," Sam said. "A driver who pressed Stop and was told she hadn't presses it again. People press things twice. It's most of my job."

Nicole hadn't unfolded her arms. "So make them all wait. All four. Then nobody gets told anything false."

"Wait for what?" Rachel said. "I didn't press anything."

Nobody answered her. Behind her voice a kettle was coming to a boil.

I went down the four lines with the marker. Only one of them was ever read by the person who had changed it a moment before. Nicole had been that person, at the public bays, the night before. I drew a ring round the second line and sat back on my heels.

Nicole looked at the ring for a while. I looked at her shoes, which were at the edge of Linda's paper and not on it.

"So mine waits," she said, to the ring. "How does it know the history has caught up?"

Kevin still had Thursday's two answers on his screen. He went back and turned it round to face her.

"The server told it what to wait for," he said. "Version 3. Twice."

:::

## 14.1 Read-your-writes with the version a command returns

### The stale screen after a stop

A stop answers `202 Accepted` with `{"version":3}`, but the `session_history` row follows some hundreds of milliseconds later (section 13.5), so an immediate read usually finds the old row.

### A version is a causal token

The row stores `last_sequence_nr`, so the client can ask for the session **at least at version 3**. If the row stays behind after a brief wait, the server says which version it has and when to ask again.

This is **read-your-writes**: a read reflects every write made earlier in the same session ([Terry and colleagues](https://doi.org/10.1109/PDIS.1994.331722), 1994, section 3.1; [Vogels](https://www.allthingsdistributed.com/2008/12/eventually_consistent.html#:~:text=Read%2Dyour%2Dwrites%20consistency), 2008). It is weaker than strong consistency: another driver's writes may be missing. The version is a **causal token**: the server hands it out after a write and the client hands it back to say "at least this much has happened". It needs no clock, because only the aggregate writes its sequence numbers (section 10.9).

### The flow

Here a stop produces version 7:

```mermaid
sequenceDiagram
    participant C as Client
    participant SE as SessionEndpoints
    participant A as ChargingSessionActor
    participant J as Journal
    participant P as SessionHistoryProjection
    participant Q as SessionEndpoint
    participant R as ReadYourWrites
    participant H as session_history
    C->>SE: POST /sessions/{id}/stop
    SE->>A: StopSession
    A->>J: PersistAll(SessionEnded), sequence nr 7
    A-->>SE: CommandAccepted(7)
    SE-->>C: 202 version 7, Location ?minVersion=7
    C->>Q: GET /sessions/{id}?minVersion=7
    Q->>R: ReadAsync(minVersion 7)
    R->>H: SELECT row, finds version 6
    Note over R: waits 50 ms
    J-->>P: SessionEnded via SqlReadJournal poll
    P->>H: upsert version 7 and offset, commit
    R->>H: SELECT row, finds version 7
    R-->>Q: CaughtUp(row)
    Q-->>C: 200, ETag "7"
```

The client follows `Location` and never computes the version.

### The command's location carries the version

At `ch14-s01`, session commands put the new version in `Location`:

```csharp
// File: src/Charging/Ohmline.Charging.Api/SessionEndpoints.cs @ ch14-s01
/// <summary>
/// Where to read the session after a command: its history row, at least at
/// <paramref name="version"/>, so a client that follows it reads its own write.
/// </summary>
public static string SessionLocation(SessionId sessionId, long version) =>
    $"/sessions/{sessionId}?minVersion={version}";
```

Charge point and listing commands keep a plain `Location`: `GET /charge-points/{id}` asks the aggregate, which is never behind.

### Waiting, with a deadline

`ReadYourWrites` polls until a deadline:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Queries/ReadYourWrites.cs @ ch14-s01
public sealed class ReadYourWrites(TimeProvider clock, IOptions<ReadModelOptions> options)
{
    /// <summary>How often the read model is asked again while it is behind.</summary>
    public static TimeSpan PollInterval { get; } = TimeSpan.FromMilliseconds(50);

    // ...
    public async Task<CatchUp<T>> ReadAsync<T>(
        Func<CancellationToken, Task<T?>> read,
        Func<T, long> versionOf,
        long minVersion,
        CancellationToken cancellationToken)
        where T : class
    {
        var deadline = clock.GetUtcNow() + options.Value.ReadYourWritesTimeout;
        while (true)
        {
            var row = await read(cancellationToken);
            var version = row is null ? 0 : versionOf(row);
            if (row is not null && version >= minVersion)
            {
                return new CaughtUp<T>(row);
            }

            if (clock.GetUtcNow() >= deadline)
            {
                return new StillBehind(version);
            }

            await Task.Delay(PollInterval, clock, cancellationToken);
        }
    }
}
```

A missing row is version 0; `TimeProvider` lets tests fake the clock. The result is a union, because it stays in process and its consumer must handle both outcomes:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Queries/CatchUp.cs @ ch14-s01
public union CatchUp<T>(CaughtUp<T>, StillBehind);

/// <summary>The read model has the version asked for, or a newer one.</summary>
public sealed record CaughtUp<T>(T Row);
// ...
public sealed record StillBehind(long Version);
```

`Ohmline:ReadModels:ReadYourWritesTimeout` defaults to 2 s, limited to 0 to 10 s and validated at host start. Choose a few times the projection's usual lag, so that 202 is rare but a stuck projection does not hold requests open.

### Two answers on the wire

Without `minVersion`, `SessionEndpoint.GetAsync` is a plain read, 200 or 404. With it:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Queries/SessionEndpoint.cs @ ch14-s01
    var read = await readYourWrites.ReadAsync(
        token => FindAsync(readModels, sessionId, token),
        row => row.Version,
        atLeast,
        cancellationToken);
    return read switch
    {
        CaughtUp<SessionResponse> caughtUp => Current(caughtUp.Row, response),
        StillBehind behind => NotYet(sessionId, behind.Version, atLeast, response),
        null => throw new InvalidOperationException("A read found neither answer."),
    };
}

// ...
private static Ok<SessionResponse> Current(SessionResponse row, HttpResponse response)
{
    response.Headers.ETag = $"\"{row.Version}\"";
    return TypedResults.Ok(row);
}

/// <summary>Not yet: ask the same question again in a second.</summary>
private static Accepted<ReadModelBehindResponse> NotYet(
    SessionId sessionId, long version, long minVersion, HttpResponse response)
{
    response.Headers.RetryAfter = "1";
    return TypedResults.Accepted(
        SessionEndpoints.SessionLocation(sessionId, minVersion),
        new ReadModelBehindResponse(version, minVersion));
}
```

A 503 would call a merely late server unwell; a 200 would present the old row as current. A 202 says "not done yet, ask again here", with the body `{"version":1,"minVersion":2}`.

Here is a stop at `ch14-s07`, then the read its `Location` names (trimmed):

```text
$ curl -i -X POST localhost:5180/sessions/019a5a3e-7c00-7d2a-9b3e-5c0a00000014/stop
HTTP/1.1 202 Accepted
Content-Type: application/json; charset=utf-8
Location: /sessions/019a5a3e-7c00-7d2a-9b3e-5c0a00000014?minVersion=3
...
{"version":3}

$ curl -i 'localhost:5180/sessions/019a5a3e-7c00-7d2a-9b3e-5c0a00000014?minVersion=3'
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
ETag: "3"
...
{"sessionId":"019a5a3e-...","status":"ended","energyKwh":7.35,...,"version":3}
```

### Forcing the slow path

`ReadYourWritesTests` locks the projection's offset row with `SELECT … FOR UPDATE`, blocking the projection before its commit. PostgreSQL readers do not wait for row locks, so the endpoint reads version 1 until it answers 202.

### What it costs

While a projection is behind or stopped, each such request is held up to 2 s and runs up to 41 one-row queries. An invented `minVersion=1000` gets 202 for ever; the server cannot tell it from lag.

> **Try it**
>
> ```bash
> git checkout ch14-s01
> git diff ch13-s08 ch14-s01 --stat
> git diff ch13-s08 ch14-s01 -- src/Charging/Ohmline.Charging.Api/Edge.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `15 files changed, 593 insertions(+), 10 deletions(-)`. The solution reports `total: 1607`, `failed: 0`, among them `Given_a_paused_projection_when_read_at_the_new_version_then_202_for_now`.

## 14.2 Consistency choices per screen

### One guarantee does not fit every screen

The operator did not cause the live board's changes, so has no version to send. A driver about to reserve needs more than read-your-writes: another driver may have just taken the connector.

A screen over a replica is a guess, and businesses sometimes handle wrong guesses by apology (Helland and Campbell, ["Building on Quicksand"](https://www.cidrdb.org/cidr2009/Paper_133.pdf), 2009, section 5.7).

### The decision table

Tag `ch14-s02` adds `docs/consistency-per-screen.md`; a new screen gets a row there before an endpoint. Its rule is "Choose by what a wrong answer costs the person looking at the screen." If a stale value could strand someone or cost them money, ask the aggregate; if they have just changed something and will look for it, read at least at that version; otherwise read the read model as it is. The table, shortened:

| Screen | Read source | Guarantee | While stale, the user sees |
|---|---|---|---|
| Operator: site live board | `site_live_board` | Eventual, pushed | The board as it was, with the time of its last change |
| Driver: the active session | `?minVersion=n`, then pushes | Read-your-writes, then pushed | "Updating…" beside the last known state |
| Driver: receipt of an ended session | `session_history`, price from Billing | Eventual | "Your receipt is being prepared" |
| Driver: is this connector free | `GET /charge-points/{id}` | Up to date, one charge point | Nothing stale; the reservation may still be rejected |
| Driver: session history | `session_history` | Eventual | The list without a session started a moment ago |
| Driver app: cards and recent sessions | `/app/v1` cards and feed, then pushes | Eventual, pushed, with catch-up | Cards marked "updating…" until the feed catches up |
| Operations: projection status | `GET /projections/status` | Up to date | Events behind and lag, read from offsets and the journal |

The aggregate's invariant, never a query, makes a later command safe. The live board's push is designed, not yet coded; the operator console polls for now.

### Three tools and their costs

Every row above uses one of three tools:

| Tool | Guarantee | Cost | Use it for |
|---|---|---|---|
| Ask the aggregate | Up to date | One entity per question; wakes a passivated one; a list is a fan-out | A decision about one thing whose staleness has a price |
| Read model at a minimum version | Your own write, or an honest 202 | A few one-row reads every 50 ms while behind; a request held up to 2 s | The screen a user lands on right after a command |
| Read model as it is | Eventual | One query, however many entities | Lists, boards, history: everything else |

A push is not a fourth tool: it removes polling but leaves the guarantee unchanged, and never replaces the read on (re)connect, because pushes sent in the client's absence are gone.

Data on a screen may already have changed; ask how stale it may be, with what consequence (Dahan, ["Clarified CQRS"](https://udidahan.com/2009/12/09/clarified-cqrs/#:~:text=once%20data%20has%20been%20shown%20to%20a%20user), 2009). Vernon ([*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577), ch. 4) and Khononov ([*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch08.html), ch. 8) describe query models that trail the command model.

### The words on the screen

The document also sets the wording:

- **Say "updating…", not nothing.** After a 202, mark the last known state as updating and ask again after `Retry-After`.
- **Never fake certainty.** An optimistic value needs a visible pending mark, removed by the read model, not the command's 202 (Chapter 19).
- **Show the age when it matters.** A last-change time tells a quiet site from a stopped projection.
- **Do not spin for ever.** After a few 202s, say the history is late and offer a retry.

> **Try it**
>
> ```bash
> git checkout ch14-s02
> git diff ch14-s01 ch14-s02 --stat
> cat docs/consistency-per-screen.md
> ```
>
> The diff shows `1 file changed, 53 insertions(+)`: the tag adds a document and no code, so `dotnet test --solution Ohmline.slnx` still reports `total: 1607`, `failed: 0`.

## 14.3 Tuning and measuring projection lag

### Half a second, from two pollers

Two pollers (section 13.3) set the lag: the event poll, `akka.persistence.query.journal.sql.refresh-interval`, and the `JournalSequenceActor`'s search for the highest ordering without gaps, `journal-sequence-retrieval.query-delay`. Both default to [1 s](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/src/Akka.Persistence.Sql/persistence.conf#L363-L400), and an event waits for both: the sequence poll must move past it before the event poll can fetch it, so lowering only one does not help. Akka.Persistence.Sql's [`persistence.conf`](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/src/Akka.Persistence.Sql/persistence.conf#L390-L400) warns "Tuning only refresh-interval will NOT reduce latency" and gives "Default (1s/1s) = 500-1200ms, Optimized (10ms/10ms) = 20-100ms".

### Two settings, validated together

Tag `ch14-s03` makes both configurable:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionOptions.cs @ ch14-s03
public sealed class ProjectionOptions
{
    public const string Section = "Ohmline:Projections";

    /// <summary><c>akka.persistence.query.journal.sql.refresh-interval</c>.</summary>
    [Range(typeof(TimeSpan), "00:00:00.010", "00:00:10")]
    public TimeSpan RefreshInterval { get; set; } = TimeSpan.FromMilliseconds(100);

    /// <summary>
    /// <c>akka.persistence.query.journal.sql.journal-sequence-retrieval.query-delay</c>.
    /// </summary>
    [Range(typeof(TimeSpan), "00:00:00.010", "00:00:10")]
    public TimeSpan QueryDelay { get; set; } = TimeSpan.FromMilliseconds(100);

    /// <summary>The settings as HOCON for the read journal.</summary>
    public string ToHocon() => $$"""
        akka.persistence.query.journal.sql {
          refresh-interval = {{RefreshInterval.TotalMilliseconds:0}}ms
          journal-sequence-retrieval.query-delay = {{QueryDelay.TotalMilliseconds:0}}ms
        }
        """;
}
```

`AddChargingReadModels(options)` prepends that HOCON, because Akka.NET does not read `IOptions`; `ValidateOnStart()` stops a node with out-of-range values.

Each setting is a timed query against the journal's database. At 100 ms, the four projection streams of this chapter's end make, while idle, about forty event queries a second in all, and each node running one adds ten sequence queries a second; 10 ms makes that tenfold.

### Measuring instead of guessing

**Projection lag** is the time between an event entering the journal and a read model reflecting it. The offset row records both ends: `last_event_at` is `EventEnvelope.Timestamp`, the writing node's `DateTime.UtcNow` in ticks (not Unix milliseconds, not the actor's `TimeProvider`); `updated_at` is `clock_timestamp()`, the statement's time, not `now()`, the transaction's start. `GET /projections/status` subtracts:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Queries/ProjectionStatusEndpoint.cs @ ch14-s03
o.updated_at,
o.last_event_at,
round(extract(epoch FROM o.updated_at - o.last_event_at) * 1000)::bigint
```

`ProjectionLagTests` measured 98, 90 and 92 ms in three runs; the defaults were not re-measured. A manual run at `ch14-s07` (trimmed; `null` means nothing handled yet):

```text
$ curl localhost:5180/projections/status
[{"projectionId":"driver-app-v1",...,"lagMs":180},{"projectionId":"session-history-v1",...,"lagMs":179},...]
```

### What the number does and does not say

`lagMs` describes the **last event a stream handled**, so a stopped stream keeps its last good lag; read it beside `eventsBehind` (section 13.7). It subtracts **two clocks**, the node's and the database's, so skew looks like lag. It ends at the **offset write, not the commit**, before any lock wait, so contention makes it too low: the 179 ms above hides about five seconds behind a lock like section 14.1's.

> **Try it**
>
> ```bash
> git checkout ch14-s03
> git diff ch14-s02 ch14-s03 --stat
> git diff ch14-s02 ch14-s03 -- src/Charging/Ohmline.Charging.ReadModels/Projections
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `15 files changed, 312 insertions(+), 25 deletions(-)`. The solution reports `total: 1614`, `failed: 0`; `Given_tuned_polling_then_a_started_session_is_in_its_history_within_1_s` writes its two numbers to the test output, around 90 to 100 ms each in the coder's runs.

## 14.4 Live push with Server-Sent Events

### Who announces a change

A driver who scans the QR code on a charger can follow the session in a browser. Polling `GET /sessions/{id}` every second works, mostly to hear "no change"; the page wants to be told.

The aggregate is the wrong announcer: when it persists version 2, the history may still show version 1. The **projection** announces a change, and only **after its database transaction commits**, so what a push says can always be read back, at that version or a newer one. The push is a notification, not a source of truth.

### The runner publishes after the commit

At `ch14-s04`, `IProjectionHandler.HandleAsync` returns what changed, and the runner publishes it after the commit:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionRunner.cs @ ch14-s04
private async Task WriteAsync(
    EventEnvelope envelope, Func<NpgsqlTransaction, Task<ImmutableArray<LiveUpdate>>> write)
{
    await using var connection = await dataSource.OpenConnectionAsync();
    await using var transaction = await connection.BeginTransactionAsync();
    var changes = await write(transaction);
    await offsets.SaveAsync(
        _stream,
        OffsetOf(envelope),
        WrittenAt(envelope),
        transaction,
        CancellationToken.None);
    await transaction.CommitAsync();
    foreach (var change in changes)
    {
        publish(change);
    }
}
```

A crash between the commit and the loop loses the notification, never the row. For a duplicate event the handler returns `[]`.

### DistributedPubSub carries it to the right node

The projection stream and the browser's connection may be on different nodes, so Akka.NET's [**DistributedPubSub**](https://getakka.net/articles/clustering/distributed-publish-subscribe.html) carries the change. Every node runs a mediator actor, with which local subscribers register for a topic. The mediators gossip their registries, so a `Publish` on any node reaches every subscriber. `ProjectionDaemon` hands the runner a publish function:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Projections/ProjectionDaemon.cs @ ch14-s04
var mediator = DistributedPubSub.Get(Context.System).Mediator;
// ...
    change => mediator.Tell(new Publish(LiveTopics.Of(change), change)),
```

The mediator is fetched up front because the runner publishes from stream threads, where `Context` is unavailable. The update, shown below, crosses nodes, so it is a wire message with a manifest and a golden file. `LiveTopics.Of` maps each case to its durable topic, here `session-summaries`, in an exhaustive switch.

```csharp
// File: src/Charging/Ohmline.Charging.Contracts/Live/LiveUpdate.cs @ ch14-s04
public closed record LiveUpdate;
// ...
public sealed record SessionSummaryChanged(
    SessionId SessionId, long Version, string Status, decimal EnergyKwh) : LiveUpdate;
```

### One subscriber actor per request

[**Server-Sent Events**](https://html.spec.whatwg.org/multipage/server-sent-events.html) (SSE) is the browser's built-in one-way stream: a long-lived `GET` whose response is a sequence of text events with optional `id:` and `data:` lines. `EventSource` reconnects by itself and sends the last id it saw as [`Last-Event-ID`](https://html.spec.whatwg.org/multipage/server-sent-events.html#the-last-event-id-header). ASP.NET Core 10 [added `TypedResults.ServerSentEvents`](https://learn.microsoft.com/aspnet/core/release-notes/aspnetcore-10.0#:~:text=TypedResults.ServerSentEvents), which writes an `IAsyncEnumerable<SseItem<T>>` in that format.

One short-lived actor per request writes its session's changes to a channel:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Live/SessionSummarySubscriber.cs @ ch14-s04
    Receive<SubscribeAck>(_ => subscribed.TrySetResult());
    Receive<SessionSummaryChanged>(
        changed => changed.SessionId == sessionId, changed => _changes.TryWrite(changed));
    Receive<SessionSummaryChanged>(_ => { }); // Another session's.
}
// ...
protected override void PreStart() =>
    _mediator.Tell(new Subscribe(LiveTopics.SessionSummaries, Self));

protected override void PostStop()
{
    _mediator.Tell(new Unsubscribe(LiveTopics.SessionSummaries, Self));
    _changes.TryComplete();
}
```

The endpoint turns the channel into events:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Live/SessionEventsEndpoint.cs @ ch14-s04
try
{
    // Subscribed first, then read: a change committed in between arrives on the channel.
    await subscribed.Task.WaitAsync(cancellationToken);
    var current = await SessionEndpoint.FindAsync(readModels, sessionId, cancellationToken);
    var summaries = changes.Reader.ReadAllAsync(cancellationToken)
        .Select(SessionSummaryDto.From);
    if (current is not null)
    {
        summaries = summaries.Prepend(SessionSummaryDto.From(current));
    }

    await foreach (var summary in summaries)
    {
        if (summary.Version <= seen)
        {
            continue; // Sent already, or older than what was sent.
        }

        seen = summary.Version;
        yield return new SseItem<SessionSummaryDto>(summary)
        {
            EventId = summary.Version.ToString(CultureInfo.InvariantCulture),
        };
        if (summary.Status == Ended)
        {
            yield break;
        }
    }
}
finally
{
    system.Stop(subscriber);
}
```

LINQ over `IAsyncEnumerable` is [part of .NET since version 10](https://learn.microsoft.com/dotnet/core/compatibility/core-libraries/10.0/asyncenumerable).

Reading the row before subscribing would miss a commit made in between; subscribing first closes that window, and the `seen` check drops a version seen twice. The event id is the version, so `Last-Event-ID: 1` means "I have version 1". If the browser has already seen `ended`, `GetAsync` answers `204 No Content`, the [SSE specification's](https://html.spec.whatwg.org/multipage/server-sent-events.html#:~:text=a%20client%20can%20be%20told%20to%20stop%20reconnecting) signal to stop reconnecting. The channel holds 16 summaries with `DropOldest`, which loses nothing because each is complete.

This follows one change from the projection's node to a browser on another:

```mermaid
sequenceDiagram
    participant B as Browser
    participant E as SessionEventsEndpoint
    participant S as SessionSummarySubscriber
    participant MB as Mediator node B
    participant MA as Mediator node A
    participant R as ProjectionRunner
    B->>E: GET /sessions/{id}/events
    E->>S: start actor
    S->>MB: Subscribe session-summaries
    MB-->>S: SubscribeAck
    E-->>B: id 1, row from session_history
    R->>R: commit version 2
    R->>MA: Publish SessionSummaryChanged v2
    MA->>MB: to subscribers on node B
    MB->>S: SessionSummaryChanged v2
    S->>E: channel write
    E-->>B: id 2
```

A run at `ch14-s07` got the row, two pushes and, on reconnecting, a 204:

```text
$ curl -N localhost:5180/sessions/019a5a3e-7c00-7d2a-9b3e-5c0a00000014/events
data: {"sessionId":"019a5a3e-...","version":1,"status":"charging","energyKwh":0}
id: 1

data: {"sessionId":"019a5a3e-...","version":2,"status":"charging","energyKwh":7.35}
id: 2

data: {"sessionId":"019a5a3e-...","version":3,"status":"ended","energyKwh":7.35}
id: 3

$ curl -i -H 'Last-Event-ID: 3' localhost:5180/sessions/019a5a3e-7c00-7d2a-9b3e-5c0a00000014/events
HTTP/1.1 204 No Content
```

### What it costs

DistributedPubSub delivers at most once, like [Akka.NET messaging in general](https://getakka.net/articles/concepts/message-delivery-reliability.html#the-general-rules): a restarting node, a mediator that has not yet heard of a subscriber, or a crash after the commit loses a notification, so every client must also read. Every stream's actor receives every session's changes and discards most; a topic per session would cut that traffic. Each open stream holds an actor, a subscription and an HTTP connection for the length of a session.

> **Try it**
>
> ```bash
> git checkout ch14-s04
> git diff ch14-s03 ch14-s04 --stat
> git diff ch14-s03 ch14-s04 -- src/Charging/Ohmline.Charging.ReadModels/Projections
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `24 files changed, 555 insertions(+), 20 deletions(-)`. The solution reports `total: 1626`, `failed: 0`, among them `Given_a_browser_that_has_seen_the_end_when_it_reconnects_then_204`.

## 14.5 Live push to app clients with SignalR

### What an app client needs

ASP.NET Core [**SignalR**](https://learn.microsoft.com/aspnet/core/signalr/introduction) gives the driver app one connection with several subscriptions. A **hub** is a server class that clients reach over WebSockets, SSE or long polling; a [**group**](https://learn.microsoft.com/aspnet/core/signalr/groups) is a named set of connections the server sends to. The .NET client, `Microsoft.AspNetCore.SignalR.Client`, can [reconnect automatically](https://learn.microsoft.com/aspnet/core/signalr/dotnet-client#automatically-reconnect) and has an [`ActivitySource` for tracing](https://learn.microsoft.com/aspnet/core/signalr/diagnostics#:~:text=SignalR%20has%20an%20ActivitySource).

### The hub: groups per session and per token

Tag `ch14-s05` maps `ChargingHub` at `/hubs/charging`. A client joins the groups of what it shows:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Live/ChargingHub.cs @ ch14-s05
public static string SessionGroup(SessionId sessionId) => $"session-{sessionId}";

public static string TokenGroup(TokenUid tokenUid) => $"token-{tokenUid}";

/// <summary>From now on, this connection hears about the session.</summary>
public Task JoinSession(Guid sessionId) =>
    SessionId.TryCreate(sessionId).TryGet(out var id, out var error)
        ? Groups.AddToGroupAsync(Context.ConnectionId, SessionGroup(id))
        : throw new HubException(error.Message);

/// <summary>From now on, this connection hears about the token's sessions.</summary>
public Task JoinToken(string tokenUid) =>
    TokenUid.TryCreate(tokenUid).TryGet(out var uid, out var error)
        ? Groups.AddToGroupAsync(Context.ConnectionId, TokenGroup(uid))
        : throw new HubException(error.Message);
```

The hub is an edge, so its arguments pass through the smart constructors (section 6.2); a `HubException` carries the message to the client. The hub path, group names and client method names are durable (ADR 0009), because installed apps depend on them.

### DistributedPubSub is the backplane

A SignalR server knows only its own connections, but a group may have members on every node, so [scale-out](https://learn.microsoft.com/aspnet/core/signalr/scale) normally needs a **backplane** such as Redis or Azure SignalR Service. Here it is DistributedPubSub: `LiveUpdatesBridge`, one actor per node, subscribes to the SSE streams' topic and sends each update to its own node's group members:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Live/LiveUpdatesBridge.cs @ ch14-s05
public LiveUpdatesBridge(IHubContext<ChargingHub> hub)
{
    ReceiveAsync<SessionSummaryChanged>(changed => hub.Clients
        .Group(ChargingHub.SessionGroup(changed.SessionId))
        .SendAsync(ChargingHub.SessionSummaryChanged, SessionSummaryDto.From(changed)));
    Receive<SubscribeAck>(_ => { });
}

protected override void PreStart() =>
    DistributedPubSub.Get(Context.System).Mediator
        .Tell(new Subscribe(LiveTopics.SessionSummaries, Self));
```

`ReceiveAsync` handles one update at a time, keeping a session's versions in order. A send that throws loses that update and restarts the bridge, which resubscribes; clients catch up by reading.

### No replay, so read after every connect

SignalR keeps nothing for a client that is away, and a reconnect is a new connection, [in no group](https://learn.microsoft.com/aspnet/core/signalr/groups#:~:text=Group%20membership%20isn). So after each (re)connect, the app must rejoin its groups, then read what it missed. [`WithAutomaticReconnect()`](https://learn.microsoft.com/aspnet/core/signalr/dotnet-client#automatically-reconnect) retries after 0, 2, 10 and 30 s by default, then gives up.

SignalR's server side is [part of the ASP.NET Core shared framework](https://learn.microsoft.com/aspnet/core/signalr/hubs#:~:text=SignalR%20server%2Dside%20assemblies); only the client needs a package.

> **Version note:** `Microsoft.AspNetCore.SignalR.Client` is pinned at 11.0.0, the release that ships with the SDK (11.0.100). It moves with the SDK on Appendix A's re-pin checklist.

### SSE or SignalR

| | Server-Sent Events | SignalR |
|---|---|---|
| Client | Any browser's `EventSource` | .NET, JavaScript and Java clients |
| Subscriptions | One session per stream | Groups: `session-{id}`, `token-{uid}` |
| Missed messages | Resumed from `Last-Event-ID` (the version) | None replayed; read after reconnect |
| Reconnect | Automatic, by the browser | `WithAutomaticReconnect`, then rejoin groups |
| End of stream | 204 once the session has ended | The client leaves |
| Tracing | Ordinary HTTP request spans | Client `ActivitySource` per invocation |

Use SSE for a page that follows one thing, SignalR for an app that shows many.

> **Try it**
>
> ```bash
> git checkout ch14-s05
> git diff ch14-s04 ch14-s05 --stat
> git diff ch14-s04 ch14-s05 -- src/Ohmline.Node/Program.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 194 insertions(+), 1 deletion(-)`. The solution reports `total: 1628`, `failed: 0`; the two new tests are in `LiveHubTests`.

::: story

## The story: Names, not codes

The thaw came over the weekend, and by Tuesday everybody in the building had mud on their shoes. Doug's boots left a trail across the Mobile team's carpet to the whiteboard, where Nicole had told the three of us to be at nine. She looked at the trail and then at Doug. Doug looked at the whiteboard. I stood where I couldn't see my old desk.

She drew the driver prototype's home screen: a card at the top for the session in progress, and under it a column of cards for the last few. Then she counted how it got filled, touching the pen to each card.

"One request for the sessions. Then one more for each charge point, to its listing, to get a name. Ten requests to draw one screen. Underground, on one bar, each of those is a separate chance to fail. I haven't watched it do that. I've counted it." She erased the bottom half of the column with the side of her hand. "That's my reckoning of what a driver ends up holding."

In the top card she wrote `OHM-SLC-0042/1`.

"That's right," Doug said. "It's what it's called."

"By you. No driver has ever said they were parked at `OHM-SLC-0042/1`."

"I have."

She let him have that one. "A driver wants 'Salt Lake bus depot, public bays', which your listing already has. So I want three things. That name on the card. The whole screen in one request. And a way for the app to ask what it missed."

She said it to Kevin. I had been her API for three years, at the desk facing hers, and she said it to Kevin. I couldn't pretend I didn't know why.

"One more read table," he said. "The names I can take from Charging's events. A listing is revised, it says so, I copy the name across."

"It doesn't say so." Doug's keys shifted when he turned. "The listing keeps what's true now and nothing else. You asked me in January who had ever wanted its history."

"I remember who asked."

It took the two of us two days, from opposite ends of the Sessions room, in reviews. His comments on my half still came as whole sentences.

By Wednesday afternoon Nicole had all three. The third was a numbered list of changes: the app gives the last position it saw and asks for whatever came after. We took it back to her corner, and she tried it twice before she said anything.

"Two days." If she was pleased, it made no difference to what came next. "I asked in September. This is February, and what did it was me pressing Stop twice."

I had an answer to that. It had a review in it and two zeros, and I knew what kind of answer it was before any of it got out. Kevin looked at the carpet, where Tuesday's mud had dried.

She opened her notebook, wrote a line inside the front cover, and shut it. I didn't ask to see it. I had a fair idea what was in the column above.

"And when one of these is wrong? You ship a bug and a thousand cards have the wrong energy."

"I empty the table and let it fill again from the journal," Kevin said. "It's only a read table."

I had been reading the numbers down the left side of her screen. "Say her app has read as far as position 1,207. You empty the table overnight. In the morning it asks for what came after 1,207. What does it see?"

He had "it fills again" half said, and stopped. The positions aren't in the journal. The table hands them out as it is written to.

"A list that has been numbered again from the start." He was working it out as he spoke. "Either nothing is there, or something is and it isn't what the app missed. It can't tell which."

"So the table you can throw away," Nicole said. "It's the number you gave me that you can't."

"What tells the app the list has started again?" I asked.

"Nothing does."

He could have left it there. He had been wrong in front of Nicole on two days running, and I would have picked up my laptop and gone. He turned his round on her desk.

"There's one more, and it's mine. The card's rules have thirteen tests, all passing. The events in them are ones I typed, the way I believe the session writes them. If it writes something else, my rule and my test agree with each other and her card is wrong."

I had said "it's mine" to him myself, in Matt's corner, on the first Monday of January. He had asked me one question and gone back to his desk.

"Does it?" I asked.

"I don't know. I have only ever asked myself."

Late that afternoon, back in the Sessions room, Rachel's line came in from the depot. He read it, went to the box, and wrote 5 at the bottom of the column. That number he trusts, because he didn't make it up. Then he sat down and opened the thirteen tests again.

It was five weeks since he had said anything to me that wasn't about the work, and five weeks since I had wanted to say anything to him that wasn't. I stood behind his chair with my coat on. On his screen the first of the thirteen was open, and he was reading his own event a field at a time, as he would have read one of mine. What I had to say was short, and I had it ready.

I went home without saying it.

:::

## 14.6 Many read models from one stream, including one for the driver app

### A screen on a cellular link

The driver app's home screen shows recent sessions with their charge points' display names. The generic API needs one request for the sessions plus one per charge point, and on a weak link any failure can leave the screen half drawn.

A single model can rarely serve all of a system's needs, and a read model can be wiped and regenerated (Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch08.html), ch. 8). Tag `ch14-s06` adds one shaped for this screen, with the name joined in, so the phone makes one request. The diagram shows what feeds each read model:

```mermaid
flowchart LR
    T1[charging-session tag] --> H[session-history-v1]
    T1 --> D[driver-app-v1]
    T2[charging tag] --> L[site-live-board-v1]
    T3[site-energy tag] --> L
    G[listing actor] -. display name .-> D
    H --> HT[(session_history)]
    D --> DC[(driver_app_cards)]
    D --> DF[(driver_app_feed)]
    L --> LT[(site_live_board)]
    H -. session-summaries .-> P[DistributedPubSub]
    D -. driver-app-cards .-> P
```

Each projection has its own id, offsets, failure policy and rebuild story, and one can stall while the others carry on. The session history stops after five retries, because a driver's bill must never be quietly wrong (section 13.7). The driver app records and skips: one card missing an event until the session's next one is better than cards that stop for every driver.

### The display name, from the listing's current view

The display name belongs to the state-sourced listing (section 11.7). A projection cannot read it from events, because the listing deletes its events once its snapshot is saved, and the tag query skips deleted rows. So `driver-app-v1` asks the listing actor, through an `IChargePointNames` port, when it makes a card. A projection is constructed before the actor system exists, so it receives the system when it runs:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/DriverApp/DriverAppProjection.cs @ ch14-s06
/// <summary>In a node, names come from the listings' shard region.</summary>
public IProjectionHandler RunningIn(ActorSystem system) =>
    new DriverAppProjection(new ListingDisplayNames(system));
```

`ListingDisplayNames` asks with a 3 s timeout, then returns `null` rather than failing the event. The handler:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/DriverApp/DriverAppProjection.cs @ ch14-s06
var card = await DriverAppTables.FindCardAsync(
    transaction, @event.SessionId.Value, cancellationToken);
if (card?.Version >= envelope.SequenceNr)
{
    return []; // Seen it: a redelivery, or a replay from an older offset.
}

var displayName = card?.ChargePointDisplayName
    ?? await NameAsync(ChargePointOf(card, @event), cancellationToken);
if (DriverAppCard.Apply(card, @event, envelope.SequenceNr, displayName) is not { } next)
{
    return [];
}

await DriverAppTables.UpsertCardAsync(transaction, next, cancellationToken);
var position =
    await DriverAppTables.AppendToFeedAsync(transaction, next, cancellationToken);
return [Changed(next, position)];
```

`DriverAppCard.Apply` keeps the first name, the one the charge point had when the session started. The question is asked inside the open database transaction, so a slow listing holds the whole stream for up to 3 s per event until the card has a name; a busier system would cache the names.

### A change feed for catch-up

A per-token **change feed** lets a phone catch up on missed pushes: every new card version is also appended to `driver_app_feed` with a `bigserial` position.

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/DriverApp/DriverAppTables.cs @ ch14-s06
/// <summary>
/// Appends the card to its token's change feed and returns the entry's position. The
/// projection is one stream, which handles one event at a time, so positions are committed
/// in order: an app that has read up to a position never later finds an entry below it. A
/// rolled-back append leaves a gap, which a reader never notices.
/// </summary>
public static async Task<long> AppendToFeedAsync(
    NpgsqlTransaction transaction, DriverAppCard card, CancellationToken cancellationToken)
{
    await using var insert = new NpgsqlCommand(
        """
        INSERT INTO read_models.driver_app_feed (token_uid, session_id, version, payload)
        VALUES (@token_uid, @session_id, @version, @payload)
        RETURNING position
        """,
        transaction.Connection,
        transaction);
    // ...
    insert.Parameters.AddWithValue(
        "payload", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(card, Web));
    return (long)(await insert.ExecuteScalarAsync(cancellationToken))!;
}
```

A sequence is safe here, unlike in the journal (section 13.3), because the feed has one writer. All tokens share it, so a token's positions have gaps, and a client can find a missed push only by reading the feed after its stored position. `GET /app/v1/tokens/{uid}/cards` returns the active card, up to ten recent ones and the feed position, read in one `REPEATABLE READ` database transaction so that they match. `GET .../feed?after={position}&limit={n}` returns entries oldest first, 100 by default, at most 500. At `ch14-s07` (trimmed):

```text
$ curl localhost:5180/app/v1/tokens/04A2B3C4D5E6F7/cards
{"active":null,"recent":[{"sessionId":"019a5a3e-...-5c0a00000015",...,"version":2},...],"position":5}
$ curl "localhost:5180/app/v1/tokens/04A2B3C4D5E6F7/feed?after=0&limit=2"
{"entries":[{"position":1,"card":{...,"version":1}},{"position":2,"card":{...}}],"position":2}
```

The projection also returns a `DriverCardChanged`, which `LiveUpdatesBridge` pushes to the group `token-{uid}`. It is shaped like a feed entry, so the app applies both alike.

### The server still owns the contract

This API is still part of Charging's Open Host Service (OHS), under a durable prefix, `/app/v1`; a breaking change becomes `/app/v2` beside it. The driver app is a downstream customer that can ask for changes. Chapter 19 extracts the DTOs into a Published Language.

> **Try it**
>
> ```bash
> git checkout ch14-s06
> git diff ch14-s05 ch14-s06 --stat
> git diff ch14-s05 ch14-s06 -- src/Charging/Ohmline.Charging.ReadModels/DriverApp
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `28 files changed, 1187 insertions(+), 7 deletions(-)`. The solution reports `total: 1655`, `failed: 0`, among them `Given_one_session_then_it_has_a_row_in_all_three_read_models`.

## 14.7 Testing projections

### Pure rules, over the events the actors really write

Every projection keeps its rules in a pure function, such as `SessionHistoryRow.Apply` and `DriverAppCard.Apply`. Unit tests with hand-made events leave a blind spot: they still pass if the actor writes its events differently.

Tag `ch14-s07` closes the gap without a database, using `Akka.Persistence.Query.InMemory` (1.5.76), the read side of Akka.NET's in-memory journal. `MemoryJournal`, a test helper, tags events exactly as the node does and sets the read journal's `refresh-interval` to 50 ms instead of its [default 3 s](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/contrib/persistence/Akka.Persistence.Query.InMemory/reference.conf#L11). `ProjectionRulesTests` then drives Charging's real actors, reads their events back with `CurrentEventsByTag`, and folds them through the rules with each projection's version check in front:

```csharp
// File: tests/Ohmline.Charging.ReadModels.Tests/Projections/ProjectionRulesTests.cs @ ch14-s07
[Fact]
public async Task Given_every_event_again_then_neither_the_row_nor_the_card_changes()
{
    await using var journal = await MemoryJournal.StartAsync(Ct);
    var events = await ChargeForHalfAnHourAsync(journal);
    var twice = events.Concat(events).ToList();

    twice.Aggregate((SessionHistoryRow?)null, ApplyToHistory)
        .ShouldBe(events.Aggregate((SessionHistoryRow?)null, ApplyToHistory));
    twice.Aggregate((DriverAppCard?)null, ApplyToCard)
        .ShouldBe(events.Aggregate((DriverAppCard?)null, ApplyToCard));
}
// ...
/// <summary>What <see cref="SessionHistoryProjection"/> does, without its table.</summary>
private static SessionHistoryRow? ApplyToHistory(SessionHistoryRow? row, EventEnvelope next) =>
    row?.LastSequenceNr >= next.SequenceNr
        ? row
        : SessionHistoryRow.Apply(row, (SessionEvent)next.Event, next.SequenceNr);
```

A projection is a left fold over its events, which is LINQ's `Aggregate`.

> **Note:** the in-memory read journal numbers a tag's events from 0, while Akka.Persistence.Sql's offsets are the journal's global ordering from 1, and it reads `Offset.Sequence(0)` as "from the start". The runner stores 0 for "nothing handled yet", so on the in-memory journal a restarted runner gets the first event again. An idempotent projection does not notice; a test that expects exact offsets does.

### The runner, and replaying everything

`InMemoryRunnerTests` takes its events from memory but still needs PostgreSQL, because the runner's purpose is one database transaction for rows and offset.

`ReplayTests` runs a session, records the rows of all three read models and the feed's length, stops the node, sets the projections' `last_offset` to 0, and lets a new node replay everything. The rows and the feed length are identical, because every row's version guard (section 13.5) skipped every replayed event.

> **Try it**
>
> ```bash
> git checkout ch14-s07
> git diff ch14-s06 ch14-s07 --stat
> dotnet test --project tests/Ohmline.Charging.ReadModels.Tests -- --filter-not-trait "Category=Integration"
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 474 insertions(+)`. The fast loop runs 45 tests with no container (25 at `ch13-s08`); the solution reports `total: 1661`, `failed: 0`, among them `Given_every_event_replayed_from_the_start_then_the_same_rows`.

## 14.8 Rebuilding a read model: a preview

A read model that needs a new column or holds wrong values can be rebuilt from the journal. Resetting a projection's offsets to 0 replays every event into the **same** tables, but repairs nothing, because the version guards skip every event a row has already seen. A real change gets a **new projection id**, such as `session-history-v2`, with its own table and its own offsets from 0. That is why `ProjectionId` is durable.

Build the new version **side by side**; do not truncate the live table. A rebuild takes time proportional to the number of events, read from the live journal in batches of `max-buffer-size` ([500 by default](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/src/Akka.Persistence.Sql/persistence.conf#L358-L361)), and truncating `session_history` would show every driver an empty history for that whole time. Instead the old table serves until the new projection's events behind reach zero, and then readers move.

Every row's version is the source aggregate's sequence number, so it survives a rebuild: a client holding "version 3" compares correctly against old and new tables alike. The feed's `position` does not: it is a `bigserial` local to one projection run. A `driver-app-v2` would number its feed from 1 again, and an app holding position 1,207 would ask for entries that do not exist, or are different ones. Clients **must** detect that the feed has been renumbered, a new **epoch**, and start again from `GET /cards`. The sample does not yet: the feed's DTO has no epoch field. Treat every number you hand a client as part of a contract.

Rebuilt driver cards also carry the names of the day the rebuild ran, not the day each session started. Section 20.9 completes the rebuild.

## Summary

- A command's reply carries the aggregate's version, and every read-model row stores it, so a read can ask for "at least version n" and get the row, a short wait, or an honest 202 with `Retry-After` and the version it has.
- How stale a screen may be is a design decision made per screen, by what a wrong answer costs its user: ask the aggregate before an action that can strand someone, read at a minimum version after the user's own command, and read the read model as it is everywhere else.
- Projection lag comes from two pollers, and only tuning both `refresh-interval` and `query-delay` lowers it; at 100 ms each a session reached its history in about 100 ms, at the price of steady polling queries.
- Lag is measured, not guessed: from the event's journal timestamp to the projection's offset write, per stream, beside the count of events behind.
- Pushes come from the projection after its commit, so every pushed version can be read back. DistributedPubSub carries them to every node, which makes it the backplane for both SSE and SignalR.
- No push replaces a read: SSE resumes from the version in `Last-Event-ID`, while SignalR replays nothing, so app clients read after every (re)connect.
- One event stream can feed many read models, each shaped for its reader, with its own id, offsets, failure policy and rebuild story; a screen-shaped one with a change feed suits a phone on a weak link.
- Versions from the journal survive any replay or rebuild; positions a projection invents do not.

## DDD canon covered

CQRS; Eventual consistency and UX; Projections via Persistence Query; Idempotency and delivery semantics; OHS; Published Language; Customer/Supplier; Supple design: Side-Effect-Free Functions; Functional core / actor shell.

## Exercises

1. **Reflect.** Every SSE stream and every bridge hears every session's summary and discards most of them. Compare a topic per session, DistributedPubSub's `Send` to an actor path, and today's single topic. Weigh the number of topics the mediators must gossip about, what happens when a session's topic has no subscribers, and how many sessions are live at Ohmline's busiest hour.
2. **Reflect.** The driver card keeps the display name the charge point had when the session started, but a rebuild gives it today's name. Decide which a driver should see in their history a year later, and what the receipt in Billing should say. Weigh receipts as records, the cost of storing the name in the session's events, and section 11.7's choice to keep no listing history.
3. **Extend.** Starting from `ch14-s01`, make `GET /sessions/{id}` answer `304 Not Modified` when the request's `If-None-Match` equals the row's ETag. Start at `SessionEndpoint.Current`; it works when a new case in the integration `ReadYourWritesTests` reads the row twice, sends the first `ETag` back, and gets 304 with an empty body.
4. **Extend.** Starting from `ch14-s07`, give the driver app's feed an epoch: a value that changes whenever the feed is rebuilt, returned by `/cards` and `/feed`, with `/feed` answering 409 when a client sends an epoch that is not the current one. Start at `DriverAppFeedDto` and `GetFeedAsync`; it works when a test that empties `driver_app_feed` and resets the projection's offsets sees the old epoch rejected.
5. **Break it.** At `ch14-s04`, move the `foreach (var change in changes)` loop in `ProjectionRunner.WriteAsync` above `offsets.SaveAsync`. Run `ProjectionRunnerTests`. Expect `Given_a_crash_before_the_commit_then_the_change_is_published_once_after` to fail: version 2 is now published by the first attempt, whose transaction was rolled back, and again by the retry, so a client was told about a row that did not yet exist.
6. **Break it.** At `ch14-s06`, add a new case `public sealed record SiteBoardChanged(string SiteId, long Version) : LiveUpdate;` to `LiveUpdate.cs` and build. Expect `error CS8509` in `LiveTopics.cs`, naming the new record as not covered: a live update without a topic cannot ship, because the topic name is durable and must be chosen on purpose.
