# Chapter 11. Recovery, Snapshots, Durable State and Failure

> **In this chapter you will:**
>
> - draw what happens between an actor's construction and its first command, and prove that a command sent during recovery is answered after it;
> - add snapshots as a measured cache with their own manifests, and show that a snapshot plus its tail equals a full replay;
> - estimate and throttle a recovery storm, and diagnose a poison event from one log line without touching the journal;
> - re-arm reservation timers from recovered state, so a reservation expires across a restart;
> - give domain errors, persist failures and persist rejections each the outcome a caller can act on;
> - build a state-sourced listing as Akka.NET's honest stand-in for Durable State, and test any decider shell with a Given-When-Then spec.

> **Starting point:** `ch10-s10`, the reusable `DeciderActor` with the charge point, session and site-budget actors of Chapter 10.
>
> ```bash
> git checkout ch10-s10
> ```

## 11.1 Recovery in depth

### Recovery is a fold

An event-sourced aggregate's state is the left fold of `Evolve` over its stored events. Evans names rebuilding it **reconstitution** ([*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 6 "The Life Cycle of a Domain Object", section "Reconstituting Stored Objects"); it is not creation, so no creation rules apply. Akka.Persistence calls it **recovery** and [runs it whenever a persistent actor starts](https://getakka.net/articles/persistence/event-sourcing.html#recovery).

The fold is safe only because `Evolve` is total, deterministic and silent (section 7.5): an unhandled event would stop the replay, a clock or feature flag would rebuild a different state, and a side effect would repeat on every start. So replay through `Evolve` only, never `Decide`, never a reply, never a side effect.

### The order of things

A charge point with 21 stored events and no snapshot receives a `ReserveConnector` during its replay:

```mermaid
sequenceDiagram
    participant TestActor
    participant ChargePointActor
    participant RecoveryPermitter
    participant SnapshotStore
    participant Journal
    participant ChargePoint as ChargePoint (decider)
    Note over ChargePointActor: constructed: recovering
    ChargePointActor->>RecoveryPermitter: ask for a recovery permit
    RecoveryPermitter-->>ChargePointActor: granted (at most 50 at once)
    ChargePointActor->>SnapshotStore: LoadSnapshot
    SnapshotStore-->>ChargePointActor: none, so no SnapshotOffer
    ChargePointActor->>Journal: replay from sequence number 1
    TestActor->>ChargePointActor: ReserveConnector(2)
    Note over ChargePointActor: internal stash: still recovering
    loop events 1 to 21, in sequence order
        Journal-->>ChargePointActor: ChargePointEvent
        ChargePointActor->>ChargePoint: Evolve(state, event)
    end
    ChargePointActor->>ChargePointActor: RecoveryCompleted: INFO line, OnRecovered()
    ChargePointActor->>ChargePoint: Decide(state, ReserveConnector(2))
    ChargePointActor-->>TestActor: CommandAccepted(22), after the write
```

After the permit (section 11.3) and any snapshot (section 11.2), each stored event goes in order to a `Recover<T>` handler. Only after `RecoveryCompleted` does the actor handle commands; those arriving meanwhile [wait in the internal stash](https://getakka.net/articles/persistence/event-sourcing.html#internal-stash) and are handled in arrival order.

`IsRecovering` is true during the replay. `LastSequenceNr`, the sequence number of the last event applied, is the aggregate's version. `SnapshotSequenceNr` is a trap: Akka.NET 1.5.76 [documents it as returning `LastSequenceNr`](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/Eventsourced.cs#L259-L262), not the number of the snapshot recovered from. During recovery, [`Sender` is the dead-letters reference](https://getakka.net/articles/persistence/event-sourcing.html#recovery).

Recovery fails if the journal delivers nothing for `recovery-event-timeout`, 30 s. Akka.Persistence.Sql reads events in batches of `replay-batch-size`, 1,000, so a long history costs a round trip per thousand events.

### The shell measures its own recovery

Tag `ch11-s01` logs each recovery:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch11-s01
    protected DeciderActor(string typeName, string entityId, TimeProvider clock)
    {
        PersistenceId = $"{typeName}-{entityId}";
        _clock = clock;

        // Recovery: replay through Evolve only. Never Decide, never a reply, never a side effect.
        Recover<TEvent>(Replay);
        Recover<RecoveryCompleted>(_ => Recovered());
        Command<TCommand>(Handle);
    }
    // ...
    private void Replay(TEvent @event)
    {
        State = TDecider.Evolve(State, @event);
        _eventsReplayed++;
    }

    /// <summary>
    /// The last message of recovery. Commands that arrived since the actor started have waited
    /// in the internal stash and are handled after this, in the order they arrived.
    /// </summary>
    private void Recovered()
    {
        _log.Info(
            "{0} recovered to sequence number {1} in {2} ms: {3} events replayed",
            PersistenceId,
            LastSequenceNr,
            (long)Stopwatch.GetElapsedTime(_startedAt).TotalMilliseconds,
            _eventsReplayed);
        OnRecovered();
    }
```

`_startedAt` is taken at construction, so the time includes the permit wait: it is how long the charge point was unavailable. Unlike a live write's `Apply`, `Replay` never calls `OnEventApplied`, because the event's consequences already happened.

`RecoveryTests` records 21 events, then starts a new incarnation. One test asserts that the recovered status equals the fold of the events, read back with `JournalProbe`, a helper that recovers a throwaway persistent actor. Another sends a command into a held replay:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/RecoveryTests.cs @ ch11-s01
    [Fact]
    public async Task Given_a_command_sent_during_recovery_then_it_is_answered_after_it()
    {
        await RecordHistoryAsync();
        var slowReplay = HeldWrite<ChargePointRegistered>.Create();
        await Journal.OnRecovery.SetInterceptorAsync(slowReplay);

        var recovering = Start();
        await slowReplay.Reached.WaitAsync(Dilated(TimeSpan.FromSeconds(3)), Ct);
        recovering.Tell(Reserve(2, DriversCard), TestActor);

        await ExpectNoMsgAsync(Quiet, Ct);
        slowReplay.Release();

        await ExpectMsgAsync(new CommandAccepted(Recorded + 1), cancellationToken: Ct);
    }
```

`HeldWrite`, section 10.5's gate, holds the replay at its first event. Nothing is answered until the test opens it; then the reservation is accepted as version 22.

> **Try it**
>
> ```bash
> git checkout ch11-s01
> git diff ch10-s10 ch11-s01 --stat
> git diff ch10-s10 ch11-s01 -- src/Ohmline.ActorShell/Deciders/DeciderActor.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 190 insertions(+), 3 deletions(-)`. The run reports `total: 1096`, `failed: 0`, with the three tests of `RecoveryTests` new.

## 11.2 Snapshots: a cache with a cost model

A charge point writes about 10,000 events a year (section 7.1), and every restart, shard rebalance and wake-up replays its whole history.

### The idea: remember the fold, keep the facts

A **snapshot** is the aggregate's state at one sequence number. Recovery offers the latest as a `SnapshotOffer` and replays only the **tail**, the events after it. The result is the same state, so a snapshot is a cache: ["The truth is the log. The database is a cache of a subset of the log."](https://www.cidrdb.org/cidr2015/Papers/CIDR15_Paper16.pdf) (Pat Helland, *Immutability Changes Everything*, CIDR 2015, section 2.1 "'Append-Only' Computing", p. 1). It never replaces the journal: the events stay, for projections and for when the snapshot's shape changes.

With a snapshot every N events, recovery costs one snapshot load plus at most N − 1 events, however old the aggregate; the price is a write every N events and one stored row. Choose N from the Aggregate Design Canvas's size estimate (section 7.1) and the replay cost in section 11.1's INFO line. For a charge point, N = 100 means a snapshot about every three days. The depot's `SitePowerBudget`, with bigger events in bursts, needs a smaller N, found by measuring.

### A snapshot is a DTO with its own manifest

`SaveSnapshot(State)` would be wrong twice: `ChargePointState` is a union (section 10.2), and a stored in-memory model cannot change shape without a migration. Tag `ch11-s02` adds `ChargePointSnapshot` (id, site and an array of connectors), with one connector stored as:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargePoints/ConnectorSnapshot.cs @ ch11-s02
/// <summary>
/// One connector in a charge point's snapshot. The case is the connector's state, written as a
/// permanent <c>"$kind"</c>, and each case carries only the data that is true in that state, as
/// the state union's cases do.
/// </summary>
public closed record ConnectorSnapshot(int Number, Power MaxPower)
{
    public sealed record Available(int Number, Power MaxPower)
        : ConnectorSnapshot(Number, MaxPower);

    public sealed record Reserved(
        int Number, Power MaxPower, TokenUid TokenUid, DateTimeOffset ExpiresAt)
        : ConnectorSnapshot(Number, MaxPower);

    public sealed record Occupied(int Number, Power MaxPower, SessionId SessionId)
        : ConnectorSnapshot(Number, MaxPower);

    public sealed record Faulted(int Number, Power MaxPower, string ErrorCode)
        : ConnectorSnapshot(Number, MaxPower);

    public sealed record Unavailable(int Number, Power MaxPower)
        : ConnectorSnapshot(Number, MaxPower);
}
```

The manifest is `charging.charge-point-snapshot.v1`, registered in `ChargingSerializer`, with a golden file. `ChargePointSnapshotMapping` converts both ways; an unregistered charge point maps to `null`, and nothing is saved. `ChargingSession` and `SitePowerBudget` work the same way.

### Snapshots in the shell

`DeciderActor` accepts the offer and cleans up after each save:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch11-s02
        // Recovery: the latest snapshot, if there is one, then every later event, through Evolve
        // only. Never Decide, never a reply, never a side effect.
        Recover<SnapshotOffer>(offer =>
        {
            State = FromSnapshot(offer.Snapshot);
            _snapshotSequenceNr = offer.Metadata.SequenceNr;
        });
        Recover<TEvent>(Replay);
        Recover<RecoveryCompleted>(_ => Recovered());
        Command<TCommand>(Handle);

        // A new snapshot makes the older ones useless: keep one. A failure costs only replay time.
        Command<SaveSnapshotSuccess>(saved =>
            DeleteSnapshots(new SnapshotSelectionCriteria(saved.Metadata.SequenceNr - 1)));
```

A failed save is logged at WARNING and costs replay time on the next recovery, never a decision. The subclass chooses when to snapshot:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch11-s02
    /// <summary>
    /// A snapshot is saved after every event whose sequence number is a multiple of this: 100 by
    /// default. An aggregate chooses its own from its size and its measured replay cost; zero
    /// turns snapshots off.
    /// </summary>
    protected virtual int SnapshotEvery => 100;
    // ...
    private void Apply(TEvent @event)
    {
        State = TDecider.Evolve(State, @event);
        if (SnapshotEvery > 0 && LastSequenceNr % SnapshotEvery == 0
            && ToSnapshot(State) is { } snapshot)
        {
            // Asynchronous: the next command does not wait for the snapshot store.
            SaveSnapshot(snapshot);
        }

        OnEventApplied(@event);
    }
```

The check sits outside `OnEventApplied`, so a subclass overriding that hook without calling `base` cannot switch snapshots off.

> **Warning:** keep `snapshot-is-optional` off, [its default](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/persistence.conf#L193-L200). Turned on, recovery skips a snapshot it cannot read and replays from event 1, which is harmless only while every event still exists. Section 11.7 builds an aggregate for which that is false.

After 105 events, recovery logs `: snapshot at 100, 5 events replayed` and reaches the same status as a full fold. After 200 commands on SQLite, all 200 journal rows remain and the `snapshot` table holds one row:

| Column | Value |
|---|---|
| `persistence_id` | `charge-point-OHM-SLC-0042` |
| `sequence_number` | `200`; the snapshot at 100 was deleted |
| `created` | `639294661338809208`: .NET ticks, 2026-11-05T09:02:13Z |
| `manifest` | `charging.charge-point-snapshot.v1` |
| `serializer_id` | `9101`, the events' `ChargingSerializer` |
| `snapshot` | JSON: `{"chargePointId":"OHM-SLC-0042","siteId":"slc-depot",...` |

> **Try it**
>
> ```bash
> git checkout ch11-s02
> git diff ch11-s01 ch11-s02 --stat
> git diff ch11-s01 ch11-s02 -- src/Ohmline.ActorShell/Deciders/DeciderActor.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `27 files changed, 872 insertions(+), 12 deletions(-)`. The run reports `total: 1116`, `failed: 0`, including `Given_a_snapshot_and_a_tail_when_recovering_then_it_equals_a_full_replay`.

## 11.3 Recovery at scale: throttling, storms and the poison event

### Throttling and estimating the storm

Akka.Persistence guards the journal with a **recovery permitter**: a persistent actor may not begin its replay until it holds one of a fixed number of permits, [`akka.persistence.max-concurrent-recoveries`, 50 by default](https://getakka.net/articles/persistence/event-sourcing.html#recovery). The 51st actor waits, its messages stashed, until one finishes. Tag `ch11-s03` writes the default down:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch11-s03
builder.Services.AddAkka("ohmline", akka => akka
    // ...
    // At most this many persistent actors replay their journals at once; the rest wait for a
    // permit, so a node restart does not stampede the database (section 11.3). 50 is Akka.NET's
    // default, written down here so that it is a decision and not an accident.
    .AddHocon("akka.persistence.max-concurrent-recoveries = 50", HoconAddMode.Prepend)
```

A **recovery storm** is the burst of replays after a restart, a failover or a shard rebalance. Estimate its length as entities × events per entity ÷ replay rate; section 11.1's INFO lines measure the rate. For 1,000 charge points with 20,000 events each, a storm replays 20 million events; with a snapshot every 100, it loads 1,000 snapshots and replays fewer than 100,000. Passivation (section 11.5) shrinks the first term, and Vernon's second rule, small aggregates ([*Implementing Domain-Driven Design*](https://www.informit.com/articles/article.aspx?p=2020371&seqNum=3), ch. 10 "Aggregates", "Rule: Design Small Aggregates"), keeps the second small.

### When the journal itself is sick

When a database is down, each call waits for its timeout while stashes grow. So Akka.Persistence [wraps each journal and snapshot store in a **circuit breaker**](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.Persistence/persistence.conf#L136-L140), Michael Nygard's stability pattern from [*Release It!*](https://pragprog.com/titles/mnee2/release-it-second-edition/) (2nd ed., ch. 5 "Stability Patterns", "Circuit Breaker"): after a run of failures or timeouts it opens and fails calls at once, and after a pause it lets one call through as a test. The defaults are `max-failures = 10`, `call-timeout = 10s` and `reset-timeout = 30s` for the journal, and 5, 20 s and 60 s for the snapshot store; Akka.Persistence.Sql sets no breaker of its own, so these apply.

### When recovery fails

A replay fails when the journal cannot be read, when an event cannot be deserialized, or when `Evolve` throws. Akka.Persistence then [calls `OnRecoveryFailure` and stops the actor](https://getakka.net/articles/persistence/event-sourcing.html#failures), and the messages that waited for the replay become dead letters. `DeciderActor` overrides the callback to log one ERROR line an operator can act on:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch11-s03
    protected override void OnRecoveryFailure(Exception reason, object? message = null)
    {
        var unknown = Causes(reason).OfType<UnknownManifestException>().FirstOrDefault();
        _log.Error(
            reason,
            "Recovery of {0} failed after sequence number {1}{2}{3}. The actor stops; see " +
            "docs/runbooks/poison-event.md",
            PersistenceId,
            LastSequenceNr,
            message is null ? "" : $" while applying {message.GetType().Name}",
            unknown is null ? "" : $", on an event with the unknown manifest '{unknown.Manifest}'");
    }
```

The serializer throws `UnknownManifestException` with the manifest it refused.

### The poison event

A **poison event** is a row that fails its aggregate's recovery on every start, such as one with a manifest the serializer has never seen.

`PoisonEventTests` registers a charge point, inserts such a row by hand as event 2, and restarts. Every request goes unanswered and logs: `Recovery of charge-point-OHM-SLC-0042 failed after sequence number 0, on an event with the unknown manifest 'charging.connector-teleported.v1'. The actor stops; see docs/runbooks/poison-event.md`.

The sequence number is a lower bound. Event 1 is valid, yet the line says 0: Akka.Persistence.Sql deserializes up to `replay-batch-size` rows before the actor sees any, so one bad row fails its whole batch.

The runbook, `docs/runbooks/poison-event.md`, finds the row with one `SELECT` and lists the fixes in order of preference: roll forward to a version whose serializer knows the manifest; teach the serializer the old shape, by registering the manifest again or with an **upcaster**, code that converts an old stored shape to the current one on reading (Chapter 20), plus a golden file; or make `Evolve` total if it threw.

> **Anti-pattern: editing journal rows to fix a poison event.** It looks like a five-minute fix. But projections have read that row and their offsets point past it, a deleted row leaves a gap nothing explains, and an edit changes history without an event to say so. If the domain needs a correction, a command makes it, through the decider, once the aggregate recovers.

The one row you may delete is an unreadable *snapshot*, because it is a cache; section 11.7 has the exception.

> **Try it**
>
> ```bash
> git checkout ch11-s03
> git diff ch11-s02 ch11-s03 --stat
> git diff ch11-s02 ch11-s03 -- src/Ohmline.Node/Program.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 318 insertions(+), 2 deletions(-)`. The run reports `total: 1119`, `failed: 0`; the new tests are the two in `RecoveryFailureTests` and `Given_an_unreadable_event_then_every_recovery_fails_and_says_which`.

## 11.4 Timers derived from state: reservation expiry

The decider lets another driver take a lapsed reservation (section 7.4), but until someone tries, the status still says "reserved" and no `ReservationExpired` fact exists.

### Time asks, the decider decides

A reservation starts a timer due at `ExpiresAt`; when it fires, `ExpireReservation` goes through `Decide`, which applies its own rule, `held.HasExpiredAt(context.Now)`. A timer that fires early, or after the driver has plugged in, writes nothing.

Timers die with the actor, but its recovered state says which connectors are reserved and until when. So timers are never persisted but **derived from state**: armed after every event that changes a connector and re-armed after every recovery.

### The code

Tag `ch11-s04` makes `ChargePointActor` implement `IWithTimers`; Akka.NET cancels its `Timers` when it stops. The timer's message becomes a command:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargePoints/ChargePointActor.cs @ ch11-s04
        // Time asks, the decider decides: a lapsed timer is only a command like any other.
        Command<ReservationTimeUp>(timeUp => Handle(
            new ExpireReservation(CommandId.New(clock), chargePointId, timeUp.ConnectorNumber),
            ActorRefs.Nobody));
```

`Handle` now takes a `replyTo`; nobody waits for a timer's answer. The two hooks of section 10.10 arm the timers:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargePoints/ChargePointActor.cs @ ch11-s04
    /// <summary>Whatever happened to a connector, its timer follows its new state.</summary>
    protected override void OnEventApplied(ChargePointEvent @event)
    {
        if (@event is ConnectorEvent happened)
        {
            FollowReservation(happened.ConnectorNumber);
        }
    }

    /// <summary>
    /// A recovered actor has no timers: they lived in the incarnation that stopped. The state
    /// says which reservations are still running, so their timers start again from it.
    /// </summary>
    protected override void OnRecovered()
    {
        if (State.Value is Registered registered)
        {
            foreach (var connectorNumber in registered.Connectors.Keys)
            {
                FollowReservation(connectorNumber);
            }
        }
    }
```

`FollowReservation` makes the timer agree with the state:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargePoints/ChargePointActor.cs @ ch11-s04
    /// <summary>
    /// One timer per reserved connector, keyed by it, due when the reservation expires (at once
    /// if it already has); none for any other connector. Starting a timer with a key replaces
    /// the one before it.
    /// </summary>
    private void FollowReservation(int connectorNumber)
    {
        var key = $"reservation-{connectorNumber}";
        if (State.Value is Registered registered
            && registered.Connectors.TryGetValue(connectorNumber, out var connector)
            && connector.State.Value is Reserved held)
        {
            var due = held.ExpiresAt - _clock.GetUtcNow();
            Timers.StartSingleTimer(
                key, new ReservationTimeUp(connectorNumber), due > TimeSpan.Zero ? due : default);
        }
        else
        {
            Timers.Cancel(key);
        }
    }

    /// <summary>A note to itself. It never leaves the actor, so it is never serialized.</summary>
    private sealed record ReservationTimeUp(int ConnectorNumber)
        : INoSerializationVerificationNeeded;
```

### Testing time on two clocks

The decider's clock is a `FakeTimeProvider`, but Akka's timers run on its scheduler's own clock. `ReservationExpiryTests` therefore uses `ActorTestConfig.VirtualTime`, which swaps in Akka.TestKit's `TestScheduler`, and a helper advances both clocks together. Here the reservation lapses while no actor exists:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/ChargePoints/ReservationExpiryTests.cs @ ch11-s04
    [Fact]
    public async Task Given_a_reservation_that_lapsed_while_stopped_when_recovered_then_it_expires()
    {
        await StopAsync(await ReservedAsync());
        _clock.Advance(TimeSpan.FromMinutes(20)); // No actor, no timer: nothing happens.

        var restarted = Start();
        (await StatusAsync(restarted)).Version.ShouldBe(2); // Recovered; its timer is due now.
        Scheduler.Advance(TimeSpan.Zero); // Virtual time: even "now" waits for the test.

        var status = await StatusAsync(restarted);
        status.Version.ShouldBe(3);
        status.Connectors[0].State.ShouldBe(ConnectorStatus.Available);
    }
```

> **Note:** re-arming timers on recovery made an older test racy. `TwoIncarnationsTests` (section 10.9) recovered its second incarnation with a clock 16 minutes after the reservation, so the recovered timer wrote at once and raced the first incarnation for sequence number 3. It was fixed forward in `ch11-s04` and recorded in the errata. Recovered timers are behaviour, and behaviour shows up in tests that never mentioned it.

> **Try it**
>
> ```bash
> git checkout ch11-s04
> git diff ch11-s03 ch11-s04 --stat
> git diff ch11-s03 ch11-s04 -- '*ChargePoints/ChargePointActor.cs'
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 234 insertions(+), 12 deletions(-)`. The run reports `total: 1124`, `failed: 0`, with the five tests of `ReservationExpiryTests` new.

## 11.5 Passivation and rehydration: an entity's life

Because an actor can be rebuilt from its snapshot and tail, an idle one can leave memory and return on demand, which Chapter 12's cluster sharding automates:

```mermaid
stateDiagram-v2
    [*] --> Recovering: first message starts it
    Recovering --> Serving: RecoveryCompleted, timers re-armed
    Recovering --> Absent: recovery failure, actor stops
    Serving --> Serving: command, persist, reply
    Serving --> Idle: no message for a while
    Idle --> Serving: a message arrives
    Idle --> Passivating: shard sends the hand-off stop message
    Passivating --> Absent: in-flight write finished, actor stops
    Serving --> Absent: persist failure, actor stops
    Absent --> Recovering: next message, snapshot plus tail
```

An entity, sharding's word for such an actor, is **created by its first message**, **recovers**, then **serves**. After [120 s by default](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/contrib/cluster/Akka.Cluster.Sharding/reference.conf#L31-L34) without a message it is **idle**, and its shard, the group of entities it belongs to, **passivates** it: it buffers new messages and sends the entity a **hand-off stop message**. [Akka.NET's default for that message is `PoisonPill`](https://getakka.net/articles/clustering/cluster-sharding.html#shard-re-balancing); section 12.4 replaces it with an ordinary message that queues behind the mailbox and the internal stash, so a write in flight finishes and its sender is answered first. The entity is then **absent**, all of it in the journal, until the next message **rehydrates** it.

**Memory** therefore follows traffic, not the number of chargers. **Timers** are re-armed by rehydration, but only a message wakes the entity, so a process that must act on time unasked must stay alive, as Chapter 15's journey actor does with sharding's remember-entities setting. **Recovery storms** shrink, because only entities receiving messages are rehydrated.

> **Anti-pattern: `Context.Stop(Self)` or PoisonPill in sharded or persistent actors.** [`PoisonPill` is handled by the actor cell itself](https://getakka.net/articles/persistence/event-sourcing.html#safely-shutting-down-persistent-actors), so it does not wait in the internal stash behind a write in flight: the actor can stop between `PersistAll` and its callbacks, and the commands stashed behind the write are lost. [`Context.Stop(Self)`](https://getakka.net/articles/clustering/cluster-sharding.html#passivation) leaves the shard believing the entity is alive, so messages sent meanwhile go to a dead actor. Section 12.4 replaces both with passivation through a custom stop message, and its branch `wrong/ch12-s04-context-stop` shows what is lost.

Recovery must be cheap, because passivation makes it routine, and complete: everything needed, timers included, must follow from the journal.

## 11.6 Failure semantics: errors versus failures

One driver asks for a connector another driver holds, and the decider says `reserved-for-another-token`. At the same moment another reservation meets a journal that has lost its database. The first is the domain working as designed; the second is the system unable to keep a promise.

### Three things that go wrong

Scott Wlaschin separates **domain errors**, outcomes the business expects and names, from infrastructure errors and panics ([*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/), ch. 10 "Implementation: Working with Errors", section "Working with Domain Errors"). Infrastructure errors "are not part of any business process" (["Against Railway-Oriented Programming"](https://fsharpforfunandprofit.com/posts/against-railway-oriented-programming/#when-should-you-use-result), section "When should you use Result?"). [Akka.Persistence splits](https://getakka.net/articles/persistence/event-sourcing.html#failures) those once more:

| What happened | Example | Akka.NET's response | The caller sees |
|---|---|---|---|
| Domain error | Connector reserved for another token | None: `Decide` returned an error | `CommandRejected` with the decider's code |
| Persist failure | Database down or timed out; a second writer (section 10.9) | `OnPersistFailure`, then the actor stops | No reply at all |
| Persist rejection | The journal refused the events before writing, such as a serialization error | `OnPersistRejected`; the actor lives on | `CommandRejected` with `persistence-rejected` |

After a **persist failure** the actor cannot know whether the write reached the database, because a request can time out after the commit, so its memory may not match the journal; only a new incarnation, recovered from what was stored, can be trusted. A **rejection** stores nothing.

### A failed write

A second command waits behind this failing write; a backoff supervisor restarts the actor:

```mermaid
sequenceDiagram
    participant TestActor
    participant BackoffSupervisor
    participant ChargePointActor
    participant Journal
    TestActor->>ChargePointActor: ReserveConnector(1)
    ChargePointActor->>Journal: PersistAll([ConnectorReserved])
    TestActor->>ChargePointActor: ReserveConnector(2)
    Note over ChargePointActor: stashed behind the write
    Journal-->>ChargePointActor: write failed
    ChargePointActor->>ChargePointActor: OnPersistFailure: one ERROR line
    Note over ChargePointActor: stops: no reply to anyone
    Note over TestActor: ReserveConnector(2) arrives as a DeadLetter
    BackoffSupervisor->>ChargePointActor: new incarnation after 1 s, jittered
    ChargePointActor->>Journal: recover: version 1, connector available
```

Every caller must cope with no reply, because a node can die mid-request. Retry with the same command id, which section 12.6 teaches the shell to recognize: Vernon's Idempotent Receiver from [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (ch. 9 "Message Endpoints", "Idempotent Receiver", p. 382).

### A rejected write

On a rejection, Akka.NET calls `OnPersistRejected` once per rejected event and runs no event handler. On 1.5.76, the sample's version, it skips `PersistAll`'s completion callback too:

```mermaid
sequenceDiagram
    participant TestActor
    participant ChargePointActor
    participant Journal
    TestActor->>ChargePointActor: ReserveConnector(1)
    ChargePointActor->>Journal: PersistAll([ConnectorReserved]), sequence number 2
    Journal-->>ChargePointActor: rejected
    ChargePointActor->>ChargePointActor: OnPersistRejected: ERROR, no Evolve
    ChargePointActor-->>TestActor: CommandRejected("persistence-rejected")
    Note over ChargePointActor: no onComplete: nothing was stored
    TestActor->>ChargePointActor: GetChargePointStatus
    ChargePointActor-->>TestActor: version 2, connector 1 available
    TestActor->>ChargePointActor: ReserveConnector(1)
    ChargePointActor-->>TestActor: CommandAccepted(3)
```

Chapter 10's shell replies only from that callback, so its caller never gets a reply; the shell must answer a rejection itself. Akka.NET 1.5.57 to 1.5.74 still ran that callback after a rejection, a defect [fixed in 1.5.75](https://github.com/akkadotnet/akka.net/pull/8950), so there the shell answered `CommandAccepted` for an unstored write. The rejected event also uses up its sequence number, so versions are monotonic, not contiguous; callers compare them, never count them.

### The code

Tag `ch11-s06` remembers who waits for the write. The first callback answers; later ones, such as `OnPersistRejected` for the batch's other events, find nobody to tell:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch11-s06
    protected void Handle(TCommand command, IActorRef replyTo)
    {
        switch (TDecider.Decide(State, command, DecisionContext.From(_clock)))
        {
            case Ok<ImmutableArray<TEvent>> { Value.IsEmpty: true }:
                replyTo.Tell(Accepted(LastSequenceNr));
                break;
            case Ok<ImmutableArray<TEvent>> accepted:
                _writeFor = replyTo;
                PersistAll(accepted.Value, Apply, () => AnswerWrite(Accepted(LastSequenceNr)));
                break;
            case Err<TError> rejected:
                replyTo.Tell(Rejected(rejected.Error));
                break;
            case null:
                throw new InvalidOperationException("Decide returned a default Result.");
        }
    }
    // ...
    private void AnswerWrite(object reply)
    {
        _writeFor?.Tell(reply);
        _writeFor = null;
    }
```

A rejection is logged at ERROR: it is a bug in the code or serializer, not a domain outcome. Each actor implements `Rejected(string code, string message)` to build its context's reply type:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch11-s06
    protected override void OnPersistRejected(Exception cause, object @event, long sequenceNr)
    {
        _log.Error(
            cause,
            "{0} could not persist {1} with sequence number {2}: the journal rejected it. " +
            "Nothing changed, and the sender is told {3}",
            PersistenceId,
            @event.GetType().Name,
            sequenceNr,
            ShellRejectionCodes.PersistenceRejected);
        AnswerWrite(Rejected(
            ShellRejectionCodes.PersistenceRejected,
            $"The decision could not be stored ({cause.Message}). Nothing changed."));
    }
```

`OnPersistFailure` only logs; Akka.NET then stops the actor. Until Chapter 12's shard region takes over, `ChargePointDirectory` runs each charge point under a `BackoffSupervisor` that restarts it after 1 s, doubling up to 30 s, without limit and with a jitter of 0.2, so that actors failing together do not retry together. It uses `Backoff.OnStop`, not `OnFailure`, because a failed write stops a persistent actor without throwing. An actor with a poison event is restarted too, repeating its ERROR line about every 30 s. ADR 0008, `docs/adr/0008-errors-versus-failures.md`, records these choices and forbids stopping any persistent actor with `PoisonPill`.

> **Note:** with `serialize-messages` on, the first versions of these tests hung. Akka.Persistence passes the journal's exception between its own internal actors, Akka's Newtonsoft copy cannot serialize an exception, and the message was dropped while the actor waited in its stash. `LocalExceptionJsonConverter` in `tests/Ohmline.Testing` lets the test copy keep the exception by reference; these messages never leave the process in production either.

> **Try it**
>
> ```bash
> git checkout ch11-s06
> git diff ch11-s04 ch11-s06 --stat
> git diff ch11-s04 ch11-s06 -- src/Ohmline.ActorShell/Deciders
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `10 files changed, 334 insertions(+), 4 deletions(-)`. The run reports `total: 1128`, `failed: 0`, with the four tests of `PersistenceFailureTests` new.

## 11.7 Durable State: the non-event-sourced alternative

The **charge point listing** holds a charger's display name, how to find it (`Level -2, bays 14-19`) and the opening hours. Event sourcing it would keep every typo, and an upcaster for every old shape, forever.

### Choosing by the question, not the tool

Vlad Khononov's catalog of business-logic patterns runs from transaction script and active record to the event-sourced domain model, whose source of truth is the events, not the state ([*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/), ch. 5 "Implementing Simple Business Logic" to ch. 7 "Modeling the Dimension of Time"). The question for each aggregate is **whether anyone will ever ask what happened**. For a charging session, whose events are its invoice and dispute record, yes; for the listing, no.

JVM Akka's [**Durable State**](https://doc.akka.io/libraries/akka-core/current/typed/durable-state/persistence.html) is a persistent actor that keeps only its latest state: each write replaces the stored state, tagged with a revision number, in a durable state store. **Akka.NET 1.5.76 has no Durable State store, and neither has 1.6.0-beta5.** What follows is the closest equivalent, not an Akka.NET feature. `docs/persistence-choices.md` compares four options:

| | Event sourcing | State sourcing on the journal | State-stored repository behind an actor | No actor at all |
|---|---|---|---|---|
| History | Complete | Latest only | Latest only | What the service records |
| Projections | Yes (Chapter 13) | No: events are deleted | Poll, or an outbox | The service's outbox (Chapter 16) |
| Storage growth | With activity | One snapshot and one deleted row each | One row each | Up to the service |
| Schema evolution | Every event version, forever | The snapshot DTO, forever | Migrate the table | Migrate the table |
| Concurrency | One writer, sequence numbers | One writer, sequence numbers | Revision column, optimistic | Database transactions |
| In Ohmline | Core aggregates | `ChargePointListing` | Nothing | Billing (section 16.3) |

A state-stored repository behind an actor, one row written with `UPDATE ... WHERE revision = @expected`, is the closest match to JVM Durable State, but it needs a table, a migration and data-access code. **State sourcing on the journal** gets the same result without them: persist each change as one event carrying the whole new state, snapshot after every write, and delete what came before.

### The listing decider

Tag `ch11-s07` adds a union `ListingState(Unlisted, Listed)` and one event, `ChargePointListingRevised`, that carries the whole listing and a `Revision`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Listings/ChargePointListing.cs @ ch11-s07
    public static Result<ImmutableArray<ChargePointListingEvent>, ListingError> Decide(
        ListingState state, ChargePointListingCommand command, DecisionContext context) =>
        (state, command) switch
        {
            (_, ReviseChargePointListing revise) when Check(revise) is { } error => Reject(error),
            (Listed listed, ReviseChargePointListing revise) when Unchanged(listed, revise) =>
                NoChange,
            (Unlisted, ReviseChargePointListing revise) => Revision(revise, 1, context),
            (Listed listed, ReviseChargePointListing revise) =>
                Revision(revise, listed.Revision + 1, context),
            (null, _) => throw DefaultState(),
        };

    /// <summary>Total, and a replacement: the latest revision is the whole state.</summary>
    public static ListingState Evolve(ListingState state, ChargePointListingEvent @event) =>
        @event switch
        {
            ChargePointListingRevised revised => new Listed(
                revised.ChargePointId,
                revised.DisplayName,
                revised.AccessInstructions,
                revised.OpeningHours,
                revised.Revision),
        };
```

A replacing `Evolve` is what makes state sourcing possible: the latest event alone is the state, so the ones before it can go. `Revision` is the listing's own counter; the `Version` in `CommandAccepted` is still the journal's sequence number.

### The state-sourced shell

`DeciderActor` gains a virtual `OnSnapshotSaved`, called on `SaveSnapshotSuccess`, whose default deletes older snapshots. The state-sourced variant changes when to snapshot and what to delete:

```csharp
// File: src/Ohmline.ActorShell/Deciders/StateSourcedDeciderActor.cs @ ch11-s07
public abstract class StateSourcedDeciderActor<TDecider, TState, TCommand, TEvent, TError>
    : DeciderActor<TDecider, TState, TCommand, TEvent, TError>
    where TDecider : IDecider<TState, TCommand, TEvent, TError>
    where TCommand : class
    where TEvent : class
{
    private readonly ILoggingAdapter _log = Context.GetLogger();

    protected StateSourcedDeciderActor(string typeName, string entityId, TimeProvider clock)
        : base(typeName, entityId, clock)
    {
        Command<DeleteMessagesSuccess>(_ => { });
        Command<DeleteMessagesFailure>(failed => _log.Warning(
            failed.Cause,
            "{0} could not delete its events up to sequence number {1}; they stay until the " +
            "next snapshot",
            PersistenceId,
            failed.ToSequenceNr));
    }

    /// <summary>After every event: the snapshot is the state.</summary>
    protected sealed override int SnapshotEvery => 1;

    /// <summary>
    /// Only now, with the snapshot stored, are the older snapshots and the events it includes
    /// deleted: if the actor stops before this, recovery still has the events.
    /// </summary>
    protected override void OnSnapshotSaved(SnapshotMetadata saved)
    {
        base.OnSnapshotSaved(saved);
        DeleteMessages(saved.SequenceNr);
    }
}
```

The order makes this safe: the event is persisted and the command answered, then the snapshot is saved, and only when the store confirms the save are the events up to it deleted. If the actor stops between any two steps, recovery finds the event or the snapshot.

### What the journal really keeps

`StateSourcingTourTests` revises the listing three times on SQLite. Rows 1 and 2 are physically gone; row 3 stays, marked `deleted = True` with its JSON payload intact, beside one snapshot row at sequence number 3. The auto-initialized SQLite schema has no `journal_metadata` table, so that kept row is how the journal knows the highest sequence number: after a restart the listing logs `snapshot at 3, 0 events replayed`, and the next revision is version 4.

> **Version note:** this is Akka.Persistence.Sql 1.5.73 on SQLite with `delete-compatibility-mode = false`, the default, as observed by a test that runs on every build. Other providers and settings may behave differently.

"Deleted" does not mean erased: the last payload is still readable, which matters for privacy (section 20.10). No projection can rely on the listing's events, because one that falls behind finds them deleted; a read model must use the listing's current view. And the snapshot is now the only copy of the state, so its DTO is as permanent as any event, `snapshot-is-optional` must stay off, and an unreadable listing snapshot must never be deleted.

If history ever matters, move the listing to event sourcing: the decider stays, and the actor's base class becomes `DeciderActor`.

> **Try it**
>
> ```bash
> git checkout ch11-s07
> git diff ch11-s06 ch11-s07 --stat
> git diff ch11-s06 ch11-s07 -- src/Ohmline.ActorShell/Deciders
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `27 files changed, 957 insertions(+), 3 deletions(-)`. The run reports `total: 1166`, `failed: 0`; the new tests include `Given_revisions_when_a_new_incarnation_starts_then_the_snapshot_is_enough` and `Given_three_revisions_then_a_snapshot_and_one_deleted_row_remain`.

## 11.8 Testing the shell with Akka.Persistence.TestKit

### A scriptable journal and snapshot store

Akka.Persistence.TestKit replaces the journal and snapshot store with in-memory versions that a test scripts for one block ([built-in journal behaviors](https://getakka.net/articles/persistence/persistence-testing.html#built-in-journal-behaviors)). `WithJournalWrite` offers `Pass`, `Fail` and `Reject`, the last two also with a delay, a predicate or an event type, plus `SetInterceptorAsync` for anything else. `WithJournalRecovery` has no `Reject`. `WithSnapshotSave`, `WithSnapshotLoad` and `WithSnapshotDelete` script snapshots. For xUnit v3, use `Akka.TestKit.Xunit` and `Akka.Persistence.TestKit.Xunit`, both 1.5.76; the [Akka.NET documentation page on persistence testing](https://getakka.net/articles/persistence/persistence-testing.html) still names the legacy `Akka.Persistence.TestKit.Xunit2`.

> **Anti-pattern: using the in-memory journal, which hides serialization bugs.** The test journal stores objects, not bytes. An event the serializer cannot write passes every in-memory test and fails on the first real write. Every actor test in this book therefore runs with `akka.actor.serialize-messages = on` through `ActorTestConfig` (section 10.4), and `ChargePointActorTests` opens with a test asserting it; the SQLite tests of sections 11.2 and 11.7 add real rows.

### A Given-When-Then spec for the shell

Tag `ch11-s08` adds the shell's counterpart of Chapter 9's `DeciderSpec`, the abstract `PersistenceShellSpec`: given the events already in the journal, when the actor gets a message, then it replies this and persists exactly these events. A seeding actor persists the history under the persistence id and stops, so the actor under test recovers it as in production:

```csharp
// File: tests/Ohmline.Testing/PersistenceShellSpec.cs @ ch11-s08
        public Task<IActorRef> ThenAsync(object reply, params IEnumerable<object> persisted) =>
            ThenAsync<object>(actual => actual.ShouldBe(reply), persisted);

        /// <summary>
        /// It replies with a <typeparamref name="TReply"/> that passes the check, and persists
        /// exactly these events.
        /// </summary>
        public async Task<IActorRef> ThenAsync<TReply>(
            Action<TReply> check, params IEnumerable<object> persisted)
        {
            var kit = _scenario.Kit;
            var actor = await _scenario.StartAsync();
            await DuringAsync(async () =>
            {
                actor.Tell(_message, kit.TestActor);
                check(await kit.ExpectMsgAsync<TReply>(cancellationToken: Ct));
            });

            (await _scenario.PersistedSinceGivenAsync()).ShouldBe(persisted);
            return actor;
        }
```

Events are read back with `JournalProbe`, because the test journal cannot be queried. Scripted behaviours apply only while the message is handled, never to seeding or reading back.

### Tests that read like the decision they check

Chapter 10's tests now state their history directly:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/ChargePoints/ChargePointActorTests.cs @ ch11-s08
    [Fact]
    public async Task Given_accepted_commands_then_each_version_counts_the_events_persisted()
    {
        var later = Morning.AddMinutes(16);
        _clock.SetUtcNow(later);

        // The lapsed reservation expires and the new one is made: two events in one decision.
        await ChargePoint.Given(Registered(), Reserved(1, DriversCard))
            .When(Reserve(1, SomeoneElsesCard))
            .ThenAsync(
                new CommandAccepted(4),
                Stamped(new ReservationExpired(Charger, 1, DriversCard), later),
                Reserved(1, SomeoneElsesCard, later));
    }

    [Fact]
    public async Task Given_a_reservation_when_someone_else_plugs_in_then_nothing_is_persisted() =>
        await ChargePoint.Given(Registered(), Reserved(1, DriversCard))
            .When(Occupy(1, SomeoneElsesCard))
            .ThenAsync<CommandRejected>(
                rejected => rejected.Code.ShouldBe("reserved-for-another-token"));
```

The second test names no events, which asserts that nothing is persisted. Section 11.6's failure cases become one scenario each:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/PersistenceFailureTests.cs @ ch11-s08
    [Fact]
    public async Task Given_a_failed_write_then_the_actor_stops_and_its_sender_hears_nothing() =>
        await ChargePoint.Given(Registered())
            .When(Reserve(1, DriversCard))
            .WithJournalWrite(write => write.Fail())
            .ThenStopsAsync();
```

`ThenStopsAsync` asserts that the actor terminates, nobody hears back, and the journal gains nothing. `SnapshotFailureTests` shows that a failed snapshot changes neither the reply nor the persisted event, and that a state-sourced listing then keeps its event.

### What not to test here

Business rules, such as whether a lapsed reservation can be taken over, belong in Chapter 9's fast, synchronous decider tests. A shell test covers what only the shell can get wrong: recovery, mapping decisions to replies, what reaches the journal, and a misbehaving journal or snapshot store. One rejection per error mapping is enough. Tests that drive several incarnations, a held replay or virtual time stay on the plain `PersistenceTestKit`.

> **Try it**
>
> ```bash
> git checkout ch11-s08
> git diff ch11-s07 ch11-s08 --stat
> git diff ch11-s07 ch11-s08 -- tests/Ohmline.Charging.Actors.Tests/ChargePoints
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `11 files changed, 496 insertions(+), 245 deletions(-)`. The run reports `total: 1170`, `failed: 0`, with the two tests of `SnapshotFailureTests` new and the rewritten classes passing on `PersistenceShellSpec`.

## Summary

- Recovery is a fold: the latest snapshot, then every later event through `Evolve` only. Commands that arrive meanwhile wait in the internal stash, so nothing is decided against half a history.
- A snapshot is a cache of that fold, stored as a DTO under its own manifest. It bounds recovery to one load plus a short tail, never replaces the events, and costs only time when it fails.
- Snapshot cadence comes from the canvas's size and the measured replay cost; recovery storms are bounded by permits, shrunk by snapshots and spread out by passivation.
- A row the serializer cannot read fails its aggregate on every start. That poison event is fixed in the code, with a serializer that knows the manifest or an upcaster, never by editing history.
- Timers are derived from state, never stored, and re-armed after each recovery, so promises about time survive restarts and passivation; the decider still decides.
- Domain errors and rejected writes are replies; a failed write stops the actor and dead-letters its stash, and callers recover by retrying with the same command id. Versions are monotonic, not contiguous.
- Akka.NET 1.5.76 ships no Durable State store. When nobody will ask what happened, state sourcing on the journal gives the same result with the same shell, at the price of a snapshot that is the only copy.
- Shell tests state the journal before and after one message and script the journal's failures; business rules stay in the decider tests.

## DDD canon covered

Event Sourcing (snapshots, upcasting); Business-logic pattern choice ([Khononov](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/)); Aggregate Design Canvas; Passivation; Aggregates and [Vernon's 4 rules](https://www.informit.com/articles/article.aspx?p=2020371); Functional core / actor shell; Idempotency and delivery semantics; Serialization strategy and serializer IDs; Anti-pattern catalog.

## Exercises

1. **Reflect.** The depot's `SitePowerBudget` writes tens of thousands of events a year, most of them at shift change, and each `AllocationsRebalanced` carries the whole allocation table. Choose its `SnapshotEvery`. Weigh the tail replayed on each recovery, the size and write cost of each snapshot, and how rarely the budget is idle.
2. **Reflect.** An auditor asks who changed the depot's access instructions on 2026-10-14. Decide whether to move `ChargePointListing` to event sourcing. Consider what the move recovers (nothing before it), what it costs from then on, and whether an audit log outside the aggregate would answer the question instead.
3. **Extend.** Starting from `ch11-s08`, add a listing scenario on `PersistenceShellSpec`: given one `ChargePointListingRevised`, when the same text is revised again, then `CommandAccepted(1)` and nothing persisted. Start from `SnapshotFailureTests`, which already builds a listing scenario. It works when the test passes, and fails as soon as you list an expected event.
4. **Extend.** Starting from `ch11-s02`, override `SnapshotEvery` in `SitePowerBudgetActor` to return 10, and write a recovery test in `Ohmline.SiteEnergy.Actors.Tests` modeled on `Given_a_snapshot_and_a_tail_when_recovering_then_it_equals_a_full_replay`. It works when the INFO line says `snapshot at 10` and the recovered budget equals the fold of all its events.
5. **Break it.** At `ch11-s04`, delete the `OnRecovered` override in `ChargePointActor` and run `ReservationExpiryTests`. Expect the three tests without a restart to pass and the two restart tests to fail with the version still 2: the reservation now outlives its fifteen minutes until another driver happens to try the connector.
6. **Break it.** At `ch11-s06`, make `Handle` reply from the completion callback again, `() => replyTo.Tell(Accepted(LastSequenceNr))`, and remove `_writeFor = replyTo;`. Run `PersistenceFailureTests`. Expect the rejected-write test to fail while it waits for `CommandRejected`: on Akka.NET 1.5.76 no reply arrives at all, so `ExpectMsgAsync` times out. Explain from section 11.6 why, and what the same change answered on 1.5.73.

## Further reading

- Akka.NET, [*Event Sourcing*](https://getakka.net/articles/persistence/event-sourcing.html) (2026). Recovery, the internal stash, persist failure versus rejection, and why a persistent actor is never stopped with `PoisonPill`.
- Akka.NET, [*Snapshots*](https://getakka.net/articles/persistence/snapshots.html) (2026). `SaveSnapshot`, `SnapshotOffer`, selection criteria and deletion.
- Akka.NET, [*Persistence Testing*](https://getakka.net/articles/persistence/persistence-testing.html) (2026). The scriptable journal and snapshot store; use the `.Xunit` packages, not the `.Xunit2` ones it names.
- Akka, [*Durable State*](https://doc.akka.io/libraries/akka-core/current/typed/durable-state/persistence.html) (2026). The JVM feature section 11.7 compares against.
- Pat Helland, [*Immutability Changes Everything*](https://www.cidrdb.org/cidr2015/Papers/CIDR15_Paper16.pdf) (CIDR 2015), section 2.1 "'Append-Only' Computing". Why the log is the truth and everything derived from it, snapshots included, is a cache.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021), chs. 5-7 and ch. 10 "Design Heuristics". Business-logic patterns from active record to the event-sourced domain model, and how a subdomain chooses.
- Michael T. Nygard, [*Release It!*, 2nd ed.](https://pragprog.com/titles/mnee2/release-it-second-edition/) (Pragmatic Bookshelf, 2018), ch. 5 "Stability Patterns". Circuit breakers, timeouts and the stability patterns behind the journal's breaker and the backoff supervisor.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018), ch. 10 "Implementation: Working with Errors". Domain errors versus infrastructure errors and panics, the distinction section 11.6 builds on.
