# Chapter 15. Process Managers and Sagas

> **In this chapter you will:**
>
> - turn a session's end into other contexts' commands with a subscriber that sends the same command ids however often it runs;
> - write the charging journey as one pure `Next` function over a union of inputs from four projects, with effects as data, tested by plain comparisons;
> - host it in a persistent actor that stores each step before acting, re-arms its timers after recovery and survives a shard rebalance;
> - reach the payment side and the charge points through ports, and play whole contexts in tests with probes and autopilots;
> - make every request safe to repeat with an idempotency key, and compensate in the domain's own events when a deadline passes or a capture keeps failing;
> - test a two-minute timeout without waiting two minutes, with a transition table for the pure machine and virtual time for the actor.

> **Starting point:** `ch14-s07`, the read models, live push and projection tests from Chapter 14.
>
> ```bash
> git checkout ch14-s07
> ```

::: story

## The story: Fifty dollars pending

Plugging a car in badly turns out to be hard. On Thursday, before lunch, Sam stood at connector `OHM-SLC-0107/2` in `slc-west-garage` with the pool car's charging cable and tried, and three times running the plug seated itself with a click that carried across the bay. Sam has talked too many callers through it to get it wrong on purpose.

We had driven out in the pool car, the three of us, with Sam in the back reading the ticket and nobody touching the radio. The thaw had tracked mud into the garage as far as the first pillar. Kevin had his laptop open on the car's roof. The last time he and I had stood in this garage it had been on the roof of Doug's, and the two of us had been speaking.

On the fourth try Sam was reading the ticket again, and the plug stopped short.

"That's how she did it," Sam said. "She wasn't trying."

The ticket said that at 07:52 a driver here had tapped "Start charging". The west garage was still on the old system, and the old system said yes to her three times over. It locked her card's token to the new session. It held USD 50.00 on the card. It allocated her 22 kW. Then nothing happened, because the cable wasn't seated and no energy went anywhere. She gave it five minutes and drove to another garage, where the charger refused her card, because its token was still locked to a session that had never begun. Back here 22 kW sat on an idle connector while a delivery van's request waited. And her bank showed USD 50.00 pending.

I thought about her at the second garage, being refused, with a card that was perfectly good.

Kevin had given all three back by hand first thing that morning. Now Sam had done it to us again, and Kevin gave them back again, without comment.

"So which part do I say broke?" Sam asked.

"None of it." He turned the laptop so that we could see. He had written her morning as a test against the new code, ours, and it was green. "Every rule is kept. It ends with the same three things stranded."

I stood in the cold and looked at it. It was green, and it was the bad news.

"Each piece has an owner," I said. "The whole charge doesn't. Somebody taps, and from there to the end of it, with a deadline, and a way back if it never gets going, that belongs to nobody." Our own glossary has a name for it, the charging journey. Nothing in the code is called that.

Kevin started the first step there on the car roof, as he has written handlers for six years: tell the token to lock, then record that the journey has begun.

"What does a restart find between those two lines?" I asked.

He stopped typing. The lock has gone out. The node comes back to a journal with no journey in it, and somewhere there is a card locked for a journey that nothing has ever heard of.

Sam held up the ticket. "I have one of these."

He didn't tell me why it had worked for six years. He swapped the two lines. "Emily. Save, then send. Now a restart finds a journey waiting for a lock, and asks again. So it can ask twice, and the next step asks a bank for fifty dollars."

Sam was still looking at the ticket. "What do I tell her?"

"That her card works, and the fifty dollars will drop off," I said.

"When?"

Nobody in the garage knew.

"I'll tell her it's pending. She knows that. It's why she called."

On Monday the first line on Paula's list was USD 19.60, and by five past nine nobody on the operations call could say where it was. It was a capture, on Saturday night at the depot's public bays, against a hold of USD 50.00. TallyPay had been asked, and the request had timed out.

"Did we take it?" Paula said.

Kevin had the old system's log open. "We sent it. Nothing came back."

"That's what we did. I asked whether we took it." I could hear her calculator running under the words. "I said this in October, slowly. A capture that is asked for twice must never take the money twice."

"I wrote it down."

"I watched you write it down."

The rest of the call was hers. Four attempts, she said, with a longer pause each time. After four it is a debt, with an amount and a name on it, and debts are hers. Thursday's cable got a deadline as well, and the number was Doug's: two minutes.

On Tuesday we carried the laptop up to her desk. A line of TallyPay's statement was circled in pencil, and the calculator's paper roll had curled over the edge of the desk and down toward the floor.

"We took it. Once. I phoned them."

She didn't look pleased about it, or relieved. She looked like somebody whose column had added up, which I suppose it had.

Kevin showed her one capture fail and the pause begin. To see the debt she would have to sit through three pauses, he said. He could move the clock on instead, once he was sure the timer had been set before he moved it, and he wasn't sure yet.

Paula circled the next line down. "Come back when you know the timer is set. I want to watch the fourth one fail."

:::

## 15.1 Saga or process manager? Choreography first

### A session ends, and two other contexts must hear of it

Nothing yet runs section 8.5's pure policy `ReleaseOnSessionEnded` (release the power allocation, unlock the token).

### Three words for coordination

Garcia-Molina and Salem's [*Sagas*](https://dl.acm.org/doi/10.1145/38713.38742) (SIGMOD 1987, section 1 "Introduction" and section 4 "Backward Recovery") split a long-lived database transaction into short ones, T1 to Tn, each with a compensating transaction that semantically undoes it: a failure at step k runs Ck-1 down to C1. Today a "saga" is any long-running process across consistency boundaries that compensates instead of rolling back.

Hohpe and Woolf's [*Enterprise Integration Patterns*](https://www.informit.com/store/enterprise-integration-patterns-designing-building-9780321200686) (2003, ch. 7 "Message Routing") describe the [**Process Manager**](https://www.enterpriseintegrationpatterns.com/patterns/messaging/ProcessManager.html), which keeps a sequence's state and decides its next step; Vernon ([*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836), 2015, ch. 7 "Message Routing", section "Process Manager") implements it as an actor. Khononov ([*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch09.html), 2021, ch. 9 "Communication Patterns", sections "Saga" and "Process Manager") in effect draws the line: a saga maps events to commands along a linear flow; a process manager branches on accumulated state. It does the work of Helland's **activity**, the state through which an entity manages its workflow with its partners ([*Life Beyond Distributed Transactions*](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf), section "Entities Manage Per-Partner State (“Activities”)").

In **choreography** each context reacts to the facts it cares about, with no coordinator. In **orchestration** one participant tells the others what to do.

| Question | Choreography | Process manager |
|---|---|---|
| Where the flow lives | Spread across subscribers | In one state machine |
| State between events | None | Explicit, persisted |
| Deadlines | Hard to express | Timers it owns |
| Compensation | Each subscriber for itself | Decided in one place |
| "Where is this charge now?" | Reconstructed from logs | One query |

The policy's two reactions are independent and need no memory or urgent deadline, so a subscriber is enough.

### A subscriber is a projection with no table

A subscriber is a projection (section 13.4) whose handler sends commands instead of writing rows. `SessionEndedSubscriber` (`session-ended-subscriber-v1`) reads the `charging-session` tag, one instance per cluster (section 13.6). It uses `RecordAndSkip(MaxRetries: 5)` (section 13.7): a missed release strands one connector's power, a stopped subscriber every connector's. Its translation is pure:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Policies/SessionEndedSubscriber.cs @ ch15-s01
public static ImmutableArray<SessionEndedCommand> CommandsFor(SessionEvent @event) =>
[
    .. Policy.React(@event)
        .Select(intent => Translate(intent, @event.CommandId))
        .OfType<SessionEndedCommand>(),
];

/// <summary>
/// Charging's intents in the other contexts' words: the subscriber is where Charging conforms
/// to their contracts, so the policy never has to.
/// </summary>
private static SessionEndedCommand? Translate(ChargingIntent intent, CommandId cause) =>
    intent switch
    {
        ChargingIntent.ReleaseSiteAllocation release => new ReleaseAllocation(
            CommandId.Derive(cause, "release-allocation"),
            release.SiteId,
            release.ConnectorId,
            release.SessionId),
        ChargingIntent.UnlockToken unlock => new UnlockFromSession(
            CommandId.Derive(cause, "unlock-token"), unlock.TokenUid, unlock.SessionId),

        // Not this subscriber's: ReleaseOnSessionEnded never intends them.
        ChargingIntent.StopCharging or ChargingIntent.WarnOfIdleFee => null,
        null => null,
    };
```

`SessionEndedCommand` is a union of the two commands, and the subscriber's `SendAsync` asks each one's shard region, with a 5 s timeout. Intents this subscriber never receives map to `null` explicitly, so a new kind is a compile error.

### The same command every time

The runner stores the offset after the handler, so delivery is at least once: a crash in between repeats the commands. Fresh ids would make them new commands, so ids are derived from the cause:

```csharp
// File: src/Ohmline.SharedKernel/Identity/CommandId.cs @ ch15-s01
/// <summary>
/// The id of a command that follows from another, such as the release a subscriber sends
/// when a session ends: derived from the cause's id and the command's purpose, so whoever
/// sends it again sends it with the same id, and its receiver deduplicates it (section 15.1).
/// </summary>
public static CommandId Derive(CommandId cause, string purpose) =>
    new(GuidV7.Derive(cause.Value, purpose));
```

`GuidV7.Derive` keeps the origin's timestamp, so the result sorts where its cause does, and fills the other bits from a SHA-256 hash of origin and purpose. The receiving shell answers a known command id with its first answer (section 12.6), and the deciders treat a second release or unlock as no change.

One delivery, end to end:

```mermaid
sequenceDiagram
    participant J as Journal
    participant R as ProjectionRunner
    participant S as SessionEndedSubscriber
    participant B as SitePowerBudgetRegion
    participant T as IdTokenRegion
    participant O as projection_offsets
    R->>J: EventsByTag(charging-session, offset)
    J-->>R: SessionEnded
    R->>S: HandleAsync(envelope)
    S->>B: Ask ReleaseAllocation (derived id)
    B-->>S: BudgetCommandAccepted
    S->>T: Ask UnlockFromSession (derived id)
    T-->>S: TokenCommandAccepted
    R->>O: store offset in the same database transaction
```

The offset moves only after both answers. If an ask times out, the runner resends both commands; after five failed tries it records the event in `projection_failures` and moves on.

> **Try it**
>
> ```bash
> git checkout ch15-s01
> git diff ch14-s07 ch15-s01 --stat
> git diff ch14-s07 ch15-s01 -- src/Charging/Ohmline.Charging.ReadModels/Policies
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `11 files changed, 360 insertions(+), 1 deletion(-)`. The solution reports `total: 1669`, `failed: 0`, among them `Given_the_same_event_read_twice_then_its_commands_carry_the_same_ids` and the integration test `Given_an_ended_session_then_the_others_are_told_and_the_offset_moves_past_it`.

## 15.2 The charging journey as a pure state machine

### A chain with memory

When a charge starts, each answer decides the next step and a late failure must undo the earlier ones: [Khononov's signal](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch09.html) for a process manager. Ohmline calls it the **charging journey**.

Its core is a pure function that returns the new state, the events that record the step and, unlike section 7.6's decider, **effects**: what others must do next, as data.

```mermaid
stateDiagram-v2
    [*] --> NotStarted
    NotStarted --> AwaitingTokenLock: StartCharging
    AwaitingTokenLock --> AwaitingHold: TokenLocked
    AwaitingHold --> AwaitingAllocation: HoldPlaced
    AwaitingAllocation --> AwaitingEnergyFlow: PowerAllocated or QueuedForPower
    AwaitingEnergyFlow --> Charging: SessionStarted
    Charging --> Settling: SessionEnded
    Settling --> Completed: PaymentCaptured
    AwaitingTokenLock --> Abandoned: TokenLockRefused
    AwaitingHold --> Abandoned: HoldDeclined
    AwaitingAllocation --> Abandoned: BudgetCommandRejected
    AwaitingEnergyFlow --> Abandoned: ChargerRejected
    Completed --> [*]
    Abandoned --> [*]
```

Each arrow is labelled with the input that moves the journey. Sections 15.5 and 15.6 add timer arrows.

### The best use of a union

A union, unlike a closed hierarchy, can gather inputs from four projects that share no base type (section 3.3):

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/JourneyInput.cs @ ch15-s02
/// <summary>
/// Everything a charging journey reacts to, from wherever it comes: the edge's command, Driver
/// Accounts' and Site Energy's replies in their own published words, the results of the
/// journey's own ports, the events of its session, and its timers. These records share no base
/// type and live in four projects; a union makes them one closed set, so the journey's decision
/// table must say what each does in each state.
/// </summary>
public union JourneyInput(
    StartCharging,
    TokenLocked,
    TokenLockRefused,
    HoldPlaced,
    HoldDeclined,
    HoldVoided,
    PowerAllocated,
    QueuedForPower,
    BudgetCommandRejected,
    ChargerAccepted,
    ChargerRejected,
    SessionStarted,
    SessionEnded,
    PaymentCaptured,
    CaptureFailed,
    JourneyTimerElapsed);
```

ADR 0003 reserves unions for this: a closed set of existing types, decided in one place, never sent or persisted. `Ohmline.Charging.Domain` now references two other contexts' contracts, as a downstream context may, but no actor package.

In a second union, `JourneyState`, each waiting case holds the `JourneyTerms` (ids, maximum power and hold), what earlier steps produced, and `Since`, when the step began. `Abandoned(JourneyState From, string Reason, string Detail)` keeps the state it left. A third, `JourneyEffect`, has one record per thing the shell can do.

### Next: decide, evolve, enter

`Next` decides the events, folds them into the new state with `Evolve`, and asks that state for its effects with `Enter`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/ChargingJourney.cs @ ch15-s02
public static JourneyStep Next(
    JourneyState state, JourneyInput input, DecisionContext context)
{
    ImmutableArray<JourneyEvent> events =
        [.. Decide(state, input).Select(@event => @event with { OccurredAt = context.Now })];
    if (events.IsEmpty)
    {
        return new JourneyStep(state, [], []);
    }

    var next = events.Aggregate(state, Evolve);
    return new JourneyStep(next, events, Enter(next, context.Now));
}
```

`Decide` is the decision table:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/ChargingJourney.cs @ ch15-s02
private static ImmutableArray<JourneyEvent> Decide(JourneyState state, JourneyInput input) =>
    (state, input) switch
    {
        (NotStarted, StartCharging start) => [Started(start)],

        (AwaitingTokenLock waiting, TokenLocked locked)
            when locked.SessionId == waiting.Terms.SessionId =>
            [new TokenSecured(waiting.Terms.JourneyId, locked.Driver)],
        (AwaitingTokenLock waiting, TokenLockRefused refused)
            when refused.SessionId == waiting.Terms.SessionId =>
            [Abandon(waiting.Terms, AbandonReasons.TokenRefused, refused.Message)],

        // ...
        (null, _) => throw DefaultState(),
        (_, null) => throw new ArgumentException("The input is default: it holds no case."),

        // Anything else changes nothing: a reply that is late, repeated or for another
        // session, a void's confirmation, a timer this step does not use.
        _ => [],
    };
```

A `when` guard checks that a reply naming a session names the journey's own; results from the journey's ports (section 15.4) need none, because only this journey's calls are piped back to it. The last arm, which ignores everything else, is half of idempotency (section 15.6).

`Enter` takes the effects from the state entered, not the input:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/ChargingJourney.cs @ ch15-s02
private static ImmutableArray<JourneyEffect> Enter(JourneyState state, DateTimeOffset now) =>
    state switch
    {
        NotStarted or Completed => [],
        AwaitingTokenLock waiting =>
            [new JourneyEffect.LockToken(waiting.Terms.TokenUid, waiting.Terms.SessionId)],
        // ...
        AwaitingEnergyFlow waiting =>
        [
            new JourneyEffect.StartCharger(
                waiting.Terms.ConnectorId,
                waiting.Terms.TokenUid,
                waiting.Terms.SessionId,
                waiting.Allocated),
            StartTimer(JourneyTimer.EnergyFlow, waiting.Since + EnergyFlowTimeout, now),
        ],
        Charging => [new JourneyEffect.CancelTimer(JourneyTimer.EnergyFlow)],
        Settling settling =>
            [new JourneyEffect.CapturePayment(settling.HoldId, settling.Amount)],
        Abandoned abandoned => GiveBack(abandoned.From),
        null => throw DefaultState(),
    };
```

So a journey that recovered (section 15.3) or lost an answer (section 15.6) asks again through `Enter`. The energy-flow timer elapses two minutes after `Since`, however late it starts.

### The start event carries its data

A journey restarted on another node has only its journal, so the first event holds everything it was started with:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/JourneyEvent.cs @ ch15-s02
public sealed record JourneyStarted(
    JourneyId JourneyId,
    CommandId CommandId,
    SessionId SessionId,
    TokenUid TokenUid,
    ConnectorId ConnectorId,
    SiteId SiteId,
    Power MaxPower,
    Money Hold)
    : JourneyEvent(JourneyId);
```

`SessionId` is the journey's own Guid, so the session's events reach it without lookup (section 15.4).

Tests compare events, state and effects. The journey refuses nothing, so it is not an `IDecider`, but the same law holds: replaying the events gives the state `Next` returned.

> **Try it**
>
> ```bash
> git checkout ch15-s02
> git diff ch15-s01 ch15-s02 --stat
> git diff ch15-s01 ch15-s02 -- src/Charging/Ohmline.Charging.Domain/Journeys
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `23 files changed, 1002 insertions(+), 6 deletions(-)`. The solution reports `total: 1699`, `failed: 0`; 18 of the 30 new tests are in `ChargingJourneyTests`, among them `Given_a_journey_past_a_step_when_its_reply_comes_again_then_nothing_changes`.

## 15.3 The journey actor: persistent, sharded, with timers

### Store first, then act

The shell's rule is **persist before acting**. A crash after sending `LockForSession` but before storing `JourneyStarted` would leave a token locked for an unrecorded journey. With it stored first, the recovered journey asks again. The price: an effect may run twice, which section 15.6 makes harmless.

`ChargingJourneyActor` is a `ReceivePersistentActor` with `IWithTimers`, not a `DeciderActor` (section 10.10). Every message becomes a `JourneyInput`, handled by `Hear`:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/ChargingJourneyActor.cs @ ch15-s03
private void Hear(JourneyInput? input, IActorRef? replyTo = null)
{
    var step = input is { } heard
        ? ChargingJourney.Next(_state, heard, DecisionContext.From(_clock))
        : new JourneyStep(_state, [], []);
    if (step.Events.IsEmpty)
    {
        Done(step, replyTo);
        return;
    }

    PersistAll(
        step.Events,
        @event => _state = ChargingJourney.Evolve(_state, @event),
        () => Done(step, replyTo));
}

private void Done(JourneyStep step, IActorRef? replyTo)
{
    foreach (var effect in step.Effects)
    {
        CarryOut(effect);
    }

    replyTo?.Tell(new CommandAccepted(LastSequenceNr));
    PassivateIfDone();
}
```

`PersistAll` stashes incoming messages until the write completes (section 10.5). `CarryOut` tells region commands with the journey as sender, so replies come back to it; port calls return tasks, piped back with `PipeTo`, never awaited (section 2.8). The first step looks like this:

```mermaid
sequenceDiagram
    participant E as JourneyEndpoints
    participant A as ChargingJourneyActor
    participant J as Journal
    participant T as IdTokenRegion
    E->>A: StartCharging
    A->>A: Next gives JourneyStarted, LockToken
    A->>J: PersistAll(JourneyStarted)
    J-->>A: written, sequence nr 1
    A->>T: LockForSession
    A-->>E: CommandAccepted(1)
```

If the write fails (section 11.8), the actor stops and no command is sent.

### Recovery re-asks and re-arms

On `RecoveryCompleted` the actor runs `ChargingJourney.Resume(state, now)`, `Enter` again, which repeats the state's request and re-arms its timer for the original deadline (section 11.4).

### Remember-entities: on, for journeys only

Aggregates leave remember-entities off (section 12.4): they have nothing to do until a command arrives. A waiting journey must wake without a message after a shard rebalance or node loss, so its region turns it on, and sharding keeps a list of the journeys to restart:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs @ ch15-s03
/// <summary>
/// The journeys' region remembers its entities (section 15.3): a journey that waits for a
/// reply or a timer is started again after a rebalance or the loss of its node, and
/// recovers, rather than wait for a message that is not coming. That switches idle
/// passivation off, so a journey passivates itself once it is over.
/// </summary>
// ...
private static ShardOptions JourneyShardOptions()
{
    var options = EntityShardOptions.Create();
    options.RememberEntities = true;
    options.RememberEntitiesStore = RememberEntitiesStore.DData;
    return options;
}
```

A waiting journey therefore stays in memory. In `NotStarted`, `Completed` or `Abandoned` it sends its shard `Passivate(Stop.Instance)`, and the region forgets it.

> **Note:** By default the list lives in distributed data's durable store, files on each node's disk that need a volume per pod. In the journal (`RememberEntitiesStore.Eventsourced`), the sharding coordinator persists an event of its own as the region starts; when the sample tried it, that event took a place in the journal's global ordering, and thirteen existing tests that check orderings failed (`should be [1L, 2L, 3L] but was [1L, 3L, 4L]`). The sample keeps the list in distributed data in memory: it survives a shard rebalance and the loss of a node, but not the loss of every charging node at once.

> **Sidebar: Akka.Reminders, a wake-up that outlives the actor**
>
> Remember-entities keeps every waiting journey in memory so that its in-memory timer can fire. [Akka.Reminders](https://github.com/akkadotnet/akka.net/tree/dev/src/contrib/reminders/Akka.Reminders), which became an official Akka.NET module in [1.5.75](https://github.com/akkadotnet/akka.net/blob/v1.5/RELEASE_NOTES.md) (16 November 2026, after the sample was written), stores the wake-up instead. A reminder is addressed to a shard region and an entity id, not to an `IActorRef`. One scheduler, a cluster singleton on the role named in `WithReminders(role, ...)`, delivers it through the region as a `ReminderEnvelope<T>`, so the region starts the entity if it is not running. That lets a waiting journey passivate like any aggregate.
>
> The actor gets an `IReminderClient` from `Context.System.ReminderClient().CreateClient(region, entityId)`. It calls `ScheduleSingleReminderAsync` or `ScheduleRecurringReminderAsync` under a `ReminderKey`, and scheduling again under the same key replaces the reminder. Reminders live in their own table in SQL Server, PostgreSQL or SQLite, not in the journal.
>
> Delivery is at least once with an explicit `AckAsync`, and each occurrence is identified by entity, key and due time. That is the contract section 15.6 builds for every message anyway: the handler must be idempotent. A recurring reminder skips the slots it missed rather than catching up. The README recommends setting `DefaultMaxDeliveryWindow`, so that a reminder delivered hours late can be recognised as expired.
>
> By default a one-off reminder stops after the scheduler's configured number of attempts. Since [1.5.76](https://github.com/akkadotnet/akka.net/releases/tag/1.5.76), `ScheduleSingleReminderAsync` also accepts `ReminderRetryPolicy.UntilAcknowledged`, which keeps delivering until the entity acknowledges. The policy is stored in a new `retry_policy` column, and an older scheduler ignores it, so every node that can host the scheduler must be upgraded before any entity asks for it. With `autoInitialize` off, as Petabridge recommends for production, the column arrives only when you run the module's migration script; until then the scheduler rejects an explicit `UntilAcknowledged`.
>
> For the journey, the change would be small, because recovery already re-arms deadlines from state. `StartTimer` would schedule a reminder under the timer's name at `Since` plus the delay. A crash between persisting the event and scheduling the reminder would be repaired by `Resume`, which schedules under the same key again. The cost is a second store beside the journal and another singleton to watch. In exchange, journeys would no longer stay in memory just to keep their timers and would stop needing remember-entities. The sample stays on timers and remember-entities until the module has had a release or two in the field.

### The edge names the journey

`POST /journeys` takes a token UID and a connector id and sends `StartCharging` with a hold of `ChargingApiOptions.HoldAmount`, USD 50 by default. The journey's id is derived from the command's, so a repeated `Idempotency-Key` reaches the same journey, which does not restart. Until section 15.4 adds the ports, the call times out with 504.

> **Try it**
>
> ```bash
> git checkout ch15-s03
> git diff ch15-s02 ch15-s03 --stat
> git diff ch15-s02 ch15-s03 -- src/Charging/Ohmline.Charging.Actors/Journeys
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `52 files changed, 1428 insertions(+), 12 deletions(-)`, 19 of them golden JSON files for the journey's new manifests. The solution reports `total: 1830`, `failed: 0`, among them `Given_a_journal_that_fails_the_write_then_nobody_is_asked_anything` and `Given_a_journey_waiting_for_its_hold_when_it_recovers_then_it_asks_again`.

## 15.4 Ports to other contexts

### Two partners that are not shard regions

Billing, a separate service without actors (ADR 0005), and the charge points behind the Device Gateway are not shard regions in this cluster. The journey reaches them through Cockburn's [**ports and adapters**](https://alistair.cockburn.us/hexagonal-architecture/) ("The Hexagonal (Ports & Adapters) Architecture", 2005): it defines the interface it needs, in its own words, and an adapter outside the domain translates (Chapter 16).

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/Ports/IPaymentPort.cs @ ch15-s04
public interface IPaymentPort
{
    /// <summary>Hold this much on the card of the driver's account.</summary>
    Task<PaymentPortResult> PlaceHoldAsync(
        DriverRef driver, Money amount, CancellationToken cancellationToken);

    /// <summary>Take this much from the hold.</summary>
    Task<PaymentPortResult> CaptureAsync(
        string holdId, Money amount, CancellationToken cancellationToken);

    /// <summary>Release the hold, taking nothing.</summary>
    Task<PaymentPortResult> VoidAsync(string holdId, CancellationToken cancellationToken);
}
```

The answers are closed records, because they are piped back to the actor as messages. `IChargerCommandPort` has the same shape and answers `ChargerAccepted` or `ChargerRejected`.

In Development only, `AddDevelopmentJourneyPorts()` registers `InMemoryPaymentPort`, which captures at most what is held, and `LoggingChargerCommandPort`, which agrees to everything; the real adapters come in sections 16.5 and 16.7.

### The inbound side: the session's events

The session knows nothing of journeys, so a second subscriber, `JourneySessionRelay`, passes its events on, under the durable projection id `journey-session-relay-v1` (ADR 0009):

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Journeys/JourneySessionRelay.cs @ ch15-s04
public async Task<ImmutableArray<LiveUpdate>> HandleAsync(
    EventEnvelope envelope, NpgsqlTransaction transaction, CancellationToken cancellationToken)
{
    if (envelope.Event is SessionStarted or SessionEnded)
    {
        var running = system ?? throw new InvalidOperationException(
            $"{nameof(JourneySessionRelay)} tells journeys only when it runs in a node.");
        var journeys = await ActorRegistry.For(running)
            .GetAsync<ChargingJourneyRegion>(cancellationToken);
        await journeys.Ask<CommandReply>(envelope.Event, AskTimeout, cancellationToken);
    }

    return [];
}
```

The offset moves only once the journey has stored the step: at least once, and a repeat finds no row in the decision table.

On a normal end the journey only captures, because section 15.1's subscriber already releases and unlocks; it compensates only when it abandons.

### Fake contexts from test probes

A `TestProbe` with an **autopilot** can play a whole partner: it runs a function from each message to a reply and keeps every message for the test. The ports become thin classes that `Ask` a probe:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/Journeys/FakeContextTests.cs @ ch15-s04
private FakeContexts Contexts(Func<PortCall, PaymentPortResult> payments)
{
    var contexts = new FakeContexts(
        CreateTestProbe("driver-accounts"),
        CreateTestProbe("site-energy"),
        CreateTestProbe("payments"),
        CreateTestProbe("charge-points"));
    AnswerWith(contexts.Tokens, message => message switch
    {
        LockForSession lockFor =>
            new TokenLocked(lockFor.TokenUid, lockFor.SessionId, Driver, Version: 2),
        _ => new TokenCommandAccepted(Version: 3),
    });
// ...
/// <summary>The probe answers every message it gets, and keeps it for the test.</summary>
private static void AnswerWith(TestProbe probe, Func<object, object> answer) =>
    probe.SetAutoPilot(new DelegateAutoPilot((sender, message) =>
    {
        sender.Tell(answer(message));
        return AutoPilot.KeepRunning;
    }));
```

This is the happy path, with the test playing the relay:

```mermaid
sequenceDiagram
    participant A as ChargingJourneyActor
    participant T as IdTokenRegion
    participant P as IPaymentPort
    participant S as SitePowerBudgetRegion
    participant C as IChargerCommandPort
    participant R as JourneySessionRelay
    A->>T: LockForSession
    T-->>A: TokenLocked
    A->>P: PlaceHold
    P-->>A: HoldPlaced
    A->>S: RequestAllocation
    S-->>A: PowerAllocated 22 kW
    A->>C: RemoteStart, limit 22 kW
    C-->>A: ChargerAccepted
    R->>A: SessionStarted
    R->>A: SessionEnded, 30 kWh
    A->>P: Capture USD 19.60
    P-->>A: PaymentCaptured
```

USD 19.60 is 30 kWh at the tariff's highest energy rate, USD 0.62, plus a USD 1.00 session fee: the spend cap's estimate, since `Charging.Domain` cannot reach the price calculator.

> **Try it**
>
> ```bash
> git checkout ch15-s04
> git diff ch15-s03 ch15-s04 --stat
> git diff ch15-s03 ch15-s04 -- src/Charging/Ohmline.Charging.Actors/Journeys/Ports
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `14 files changed, 742 insertions(+), 12 deletions(-)`. The solution reports `total: 1838`, `failed: 0`, among them `Given_contexts_that_say_yes_then_a_journey_runs_to_a_settled_payment` and `Given_a_card_that_is_declined_then_the_token_is_unlocked_and_it_gives_up`.

## 15.5 Timeouts and compensation

### When the answer is silence

A refusal arrives as a message; silence needs a deadline.

### Compensation is a new fact, not an undo

A compensating transaction does not erase its step ([*Sagas*](https://dl.acm.org/doi/10.1145/38713.38742), section 1: it "undoes, from a semantic point of view," what its step did, without restoring the database's earlier state); it is a new step with the opposite business effect. Helland and Campbell's [*Building on Quicksand*](https://www.cidrdb.org/cidr2009/Paper_133.pdf) (CIDR 2009, section 5.7, "Memories, Guesses, and Apologies") calls such corrections apologies. Here, they are domain events decided by the same table.

### The new rows

The decision table gains rows for an elapsed energy-flow timer and for a failed capture:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/ChargingJourney.cs @ ch15-s05
(AwaitingEnergyFlow waiting, JourneyTimerElapsed { Timer: JourneyTimer.EnergyFlow }) =>
[
    Abandon(
        waiting.Terms,
        AbandonReasons.EnergyFlowTimedOut,
        $"No energy flowed within {EnergyFlowTimeout.TotalMinutes:0} minutes."),
],
// ...
(Settling settling, CaptureFailed failed)
    when settling.FailedCaptures + 1 < MaxCaptureAttempts =>
[
    new CaptureAttemptFailed(
        settling.Terms.JourneyId,
        settling.FailedCaptures + 1,
        failed.Code,
        failed.Message),
],
(Settling settling, CaptureFailed failed) =>
[
    new DebtRecorded(
        settling.Terms.JourneyId,
        settling.Amount,
        $"Capture failed {MaxCaptureAttempts} times; last: {failed.Message}"),
],
```

The energy-flow row records `JourneyAbandoned` (`energy-flow-timed-out`). Entering `Abandoned` cancels the timer, then gives back what the journey obtained, last first: allocation, hold, token. The abandonment is stored first, so a journey that crashes while compensating gives everything back again on recovery. A stale timer during charging finds no row.

A failed capture is no reason to abandon: the energy has been delivered. The journey records `CaptureAttemptFailed`, and `Enter` starts a `CaptureRetry` timer (30, 60, then 120 s). That timer records no event; a new function, `Again`, returns another capture. The fourth failure records `DebtRecorded`: the journey completes with the amount owed and nothing captured, and the actor logs a Warning.

### Consequences

The sample makes three simplifications:

- The whole amount is owed; domain story 03 in `docs/domain-stories` first captures what the hold allows (exercise 3).
- A recorded debt leaves the hold neither captured nor voided.
- After recovery, a pending capture retry waits its full pause again, not the time left.

> **Try it**
>
> ```bash
> git checkout ch15-s05
> git diff ch15-s04 ch15-s05 --stat
> git diff ch15-s04 ch15-s05 -- src/Charging/Ohmline.Charging.Domain/Journeys
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `13 files changed, 287 insertions(+), 10 deletions(-)`. The solution reports `total: 1859`, `failed: 0`, among them `Given_three_failed_captures_when_the_fourth_fails_then_the_amount_is_owed`.

## 15.6 Delivery guarantees and idempotency keys

### A message that never arrives

Akka.NET delivers a `Tell` **at most once** (["Message Delivery Reliability"](https://getakka.net/articles/concepts/message-delivery-reliability.html), "The General Rules"), and nothing reports a loss, so at `ch15-s05` a journey whose `LockForSession` is lost waits for ever. When a capture call times out, nobody knows whether money moved.

No transport delivers exactly once across failures. The substitute is at-least-once delivery to an [**idempotent receiver**](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html) (Hohpe and Woolf, *Enterprise Integration Patterns*, ch. 10 "Messaging Endpoints"), which can safely get the same message twice and must be designed for it (Helland, [*Idempotence Is Not a Medical Condition*](https://queue.acm.org/detail.cfm?id=2187821), *ACM Queue* 10(4), 2012). A repeat must look like the original, so every request gets an **idempotency key** derived from the journey and the step:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/IdempotencyKey.cs @ ch15-s06
public readonly record struct IdempotencyKey
{
    public const string Lock = "lock";
    public const string Hold = "hold";
    public const string Allocation = "allocation";
    public const string Charger = "charger";
    public const string Release = "release";
    public const string Capture = "capture";
    public const string Unlock = "unlock";

    private IdempotencyKey(JourneyId journeyId, string step) =>
        (JourneyId, Step) = (journeyId, step);

    public JourneyId JourneyId { get; }

    public string Step { get; }

    /// <summary>The key as the payment side and the charge points see it.</summary>
    public string Value => $"{JourneyId}-{Step}";

    /// <summary>
    /// The key as Driver Accounts and Site Energy see it: the id of the command, the same every
    /// time, so their shells answer a command sent again with the first answer (section 12.6).
    /// </summary>
    public CommandId CommandId => new(GuidV7.Derive(JourneyId.Value, Step));

    public static IdempotencyKey Of(JourneyId journeyId, string step) => new(journeyId, step);
```

Timers need no key, because restarting a `JourneyTimer` replaces the running one. ADR 0009 makes the key format durable.

### Asking again, and giving back what was asked for

A step that waits for an answer also starts a 10 s `Reply` timer. When it elapses, `Again` returns `Enter(state, now)`: the same request under the same key, and a fresh timer. After a minute (`StepTimeout`), the journey abandons with the reason `no-reply`. Compensation changes to match:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Journeys/ChargingJourney.cs @ ch15-s06
/// <summary>
/// The compensations: everything the journey asked for up to the step it was abandoned in,
/// given back, the last first. What it asked for, not what it was told it got: an answer
/// may have been lost, and giving back what was never given changes nothing, because every
/// receiver ignores what does not apply (section 15.6).
/// </summary>
private static ImmutableArray<JourneyEffect> GiveBack(JourneyState from) => from switch
{
    AwaitingTokenLock { Terms: var terms } => [Unlock(terms)],
    AwaitingHold { Terms: var terms } => [Void(terms), Unlock(terms)],
    AwaitingAllocation { Terms: var terms } => [Release(terms), Void(terms), Unlock(terms)],
    AwaitingEnergyFlow { Terms: var terms } =>
    [
        new JourneyEffect.CancelTimer(JourneyTimer.EnergyFlow),
        Release(terms),
        Void(terms),
        Unlock(terms),
    ],

    // A step a journey is never abandoned in.
    NotStarted or Charging or Settling or Completed or Abandoned => [],
    null => throw DefaultState(),
};
```

A hold may exist although `HoldPlaced` never arrived, so the journey voids it by the key it was placed under. Giving back what was never given is safe: every receiver ignores what does not apply.

A failed capture call is piped back as `CaptureFailed` with the code `port-failed`; section 15.5's retry reuses the key, so a capture that did happen is answered, not repeated.

> **Warning:** An idempotent receiver must remember outcomes, not transient failures. `InMemoryPaymentPort.CaptureAsync` stores whatever its first call answered, `CaptureFailed` included. Its failures are permanent (`unknown-hold`, `exceeds-hold`), so that is harmless here. An adapter that remembered "provider unavailable" under `{journeyId}-capture` would answer every retry with the same failure, and the fourth would record a debt for a payment that could have succeeded. The adapters of sections 16.4 and 16.5 must remember only captures that happened or were refused for good.

### Why not Akka.Delivery

Akka.NET's [reliable delivery](https://getakka.net/articles/actors/reliable-delivery.html) has a producer controller resend each message until a consumer controller confirms it, with [sharded](https://getakka.net/articles/clustering/cluster-sharding-delivery.html) and event-sourced variants. ADR 0011 declines it: every sender of budget commands would go through or around a consumer controller, and each journey would keep a second durable queue of what its events already describe.

> **Version note:** `ShardingProducerController`, `ShardingConsumerController` and `EventSourcedProducerQueue` are in the Akka.NET 1.5.76 assemblies; the sample never ran them.

> **Try it**
>
> ```bash
> git checkout ch15-s06
> git diff ch15-s05 ch15-s06 --stat
> git diff ch15-s05 ch15-s06 -- src/Charging/Ohmline.Charging.Domain/Journeys docs/adr
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `22 files changed, 586 insertions(+), 129 deletions(-)`. The solution reports `total: 1871`, `failed: 0`, among them `Given_a_step_without_an_answer_for_a_minute_then_it_gives_back_what_it_asked_for` and `Given_a_released_allocation_when_it_is_released_again_then_nothing_changes`.

## 15.7 Testing time-driven processes

### Time is an input

The pure machine never waits: a timer is an input, `JourneyTimerElapsed`, and the time a value in the `DecisionContext`. One table tests it:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/Journeys/JourneyTransitionTableTests.cs @ ch15-s07
public static readonly TheoryData<string, string, string, string> Transitions = new()
{
    // In this step, when this happens, then this step, doing this.
    { "not started", "start charging", "awaiting token lock", "lock token; start reply timer" },
    { "not started", "session started", "not started", "nothing" },
    { "awaiting token lock", "token locked", "awaiting hold", "place hold; start reply timer" },
    { "awaiting token lock", "token lock refused", "abandoned", "unlock token" },
    {
        "awaiting token lock", "reply timer", "awaiting token lock",
        "lock token; start reply timer"
    },
    { "awaiting token lock", "start charging", "awaiting token lock", "nothing" },
// ...
[Theory]
[MemberData(nameof(Transitions))]
public void In_a_step_when_something_happens_then_the_journey_moves_and_acts(
    string step, string happens, string then, string doing)
{
    var (state, at) = Step(step);

    var next = ChargingJourney.Next(state, Input(happens), new DecisionContext(at));

    (Name(next.State), Describe(next.Effects)).ShouldBe((then, doing));
}
```

All 28 rows are decided 10 s into their step, when a reply timer first elapses. A companion test fails if a state or kind of input has no row.

### Virtual time for the actor

The shell's timers run on Akka's scheduler, which the TestKit's `TestScheduler` replaces (`akka.scheduler.implementation = "Akka.TestKit.TestScheduler, Akka.TestKit"`, as in the TestKit's own [`TestScheduler.conf`](https://github.com/akkadotnet/akka.net/blob/dev/src/core/Akka.TestKit/Configs/TestScheduler.conf)): nothing scheduled happens until the test advances it. Decisions read a `FakeTimeProvider`:

```csharp
// File: tests/Ohmline.Charging.Actors.Tests/Journeys/ChargingJourneyActorTests.cs @ ch15-s07
[Fact]
public async Task Given_a_lock_without_an_answer_when_ten_seconds_pass_then_it_asks_again()
{
    var (tokens, scenario) = JourneyWith(new StubPaymentPort()); // Driver Accounts is silent.
    var journey = await scenario.StartAsync();
    journey.Tell(Start(), TestActor);
    await ExpectMsgAsync(new CommandAccepted(1), cancellationToken: Ct);
    var first = await tokens.ExpectMsgAsync<LockForSession>(cancellationToken: Ct);
    await journey.Ask<ActorIdentity>(new Identify(1), PortCall.Timeout, Ct); // The barrier.

    Advance(ChargingJourney.ReplyTimeout);

    (await tokens.ExpectMsgAsync<LockForSession>(cancellationToken: Ct)).ShouldBe(first);
    first.CommandId.ShouldBe(IdempotencyKey.Of(Journey, IdempotencyKey.Lock).CommandId);
}
// ...
/// <summary>Moves the decisions' clock and the actor's timers on together.</summary>
private void Advance(TimeSpan by)
{
    _clock.Advance(by);
    Scheduler.Advance(by);
}
```

The `Identify` question is the **barrier**. The journey sends `LockForSession` before starting its reply timer, so when the probe has the request the timer may not exist yet, and advancing would miss it. Once the actor answers `Identify`, the step is finished, timer included.

Three rules:

- Move the fake clock and the scheduler together, or decisions and timers disagree.
- Never move time while an `Ask` is pending: its timeout runs on the same scheduler.
- Never use the `TestScheduler` with clustering: it drives gossip and failure detection too.

> **Try it**
>
> ```bash
> git checkout ch15-s07
> git diff ch15-s06 ch15-s07 --stat
> git diff ch15-s06 ch15-s07 -- tests/Ohmline.Charging.Actors.Tests/Journeys
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `7 files changed, 468 insertions(+), 81 deletions(-)`. The solution reports `total: 1905`, `failed: 0`, among them the 28 rows of `In_a_step_when_something_happens_then_the_journey_moves_and_acts` and `Given_a_journey_waiting_for_energy_when_it_restarts_then_its_timer_runs_on`.

::: story

## The story: Three hundred buses

By Wednesday the column of small numbers in the box ended in 9, and I had been at the whiteboard since eight with a green marker, frightening myself.

It was raining, as it had been since Monday, and the rain ran down the window by Kevin's desk. I had the room to myself. The only sounds in it were the rain and the marker.

Janet had done the sum two weeks before, aloud, on the day of the second zero: ten more days would end on the Wednesday before Northgate's week. This was the Wednesday. If the yard and the pilot agreed today it would be ten, on the last day it could be. Rachel's line would come through after her shift, at two or a little after, and there was nothing I could do to it before then. I had come in early so as to do nothing to it, and had found something else to be afraid of.

Under the box was a drawing I couldn't finish. Beside it was the arithmetic that had made me start. Our depot gets forty buses back at shift change. I had imagined one far bigger: 300 buses at shift change and one budget. Every request goes through that budget's mailbox, and each is weighed against every request still open, so one and two and three and on up to 300 comes to 45,150 requests examined. Next week Northgate would send the notice that decided the probation, on a day they wouldn't name. If it came at shift change it would stand in that queue behind the buses. I could see it standing there, as plainly as I could see the board, and I could see Irene's pencil.

So I had drawn the cure, to have in place before anything switched: the budget split in two, one box for each feeder. And the drawing stopped where it met the sentence. The site never draws more than it is allowed. Owner, `SitePowerBudget`, one per site. Two budgets meant a sum between them, and I couldn't say who would own the sum.

I looked at that for some time. Linda's roll of paper was back in its corner. Then I took out my phone and found her number.

She would be in somebody else's building by now, with a new roll of paper, asking somebody else for one sentence. I knew what she would ask me. I could have written it on the board for her. What I wanted was to hear it asked, in that voice, by somebody who would then sit with her hands in her lap while I worked out the answer, because for twelve weeks that had been how I found out what I thought.

But she would ask how it was going first, because people do. I would have to tell her. And then I would hear how the twelve weeks she had spent with us sounded from the outside.

I pressed the number anyway. I ended the call before it connected, and put the phone face down on my desk, and stood there with my hand on it as if it might get up.

"Emily."

Kevin was in the doorway. He had seen the drawing. I don't think he had seen the phone.

"The three-hundred-bus test proves the numbers fit," he said. "It has no opinion about how long that took."

So I asked it myself. It came out in my voice, which is smaller than hers. "Who told us it was slow?"

He read the board again, the arithmetic and both boxes. "You did. In green."

"Has anyone measured it? What would we have to measure?"

He put his bag down and took the black marker. Well outside the box he wrote four things to time, one under another, and then put a cross by the first. "That one I can't do. How long a command stood in a mailbox isn't written anywhere we look."

"Then the budget stays whole until somebody has a number."

"That's cheap."

"It's free. That's what worries me."

I wrote "not measured" across both my boxes, in green, and left them where they were. A morning's drawing, and what it came to was two words and a cross. I felt better than I had at eight, and I was annoyed to.

At noon he ate his sandwich at his desk and I ate at mine, and the rain went on. I didn't draw anything else. I watched the clock in the corner of my screen get to one, and to half past, and thought about Rachel coming in off the yard and hanging up her jacket and reading down a list.

A little after two Rachel's line came through. Kevin read it twice. Then he went to the box and wrote 10 under the 9.

We stood and looked at it. I had wanted that number since December. I had lost it once myself and watched him lose it once, and now it was on the wall in his small figures and I believed it less than I had believed either zero. Each zero had arrived with a reason. This had a drawing next to it marked "not measured".

He was a foot away, capping the pen. He had given the middle of his day to something I was afraid of and had never once called it foolish. It was the nearest we had stood since the first Monday of January. I thought, tell him now. Tell him why. I had gotten as far as his name.

Janet's coat came through the door with Janet in it.

"Ten," she said.

"On the cluster. Three nodes, ten working days." He couldn't leave it there. "And 1,905 tests."

"I'll take the ten." She photographed the box.

I waited for "so we switch". She read the rest of the whiteboard instead, his black lines and my green ones.

"What would take it back to zero?"

"A day when Rachel says it decided wrong," Kevin said. "A charger missing from the board."

"I've paid for those. What haven't you looked at?"

I pointed at the four lines. "Three hundred buses and a notice arriving together. We have never timed it. I spent the morning fixing it anyway."

"Would the fix have taken it back to zero?"

"It would have changed the thing we counted," Kevin said. "I wouldn't have carried the ten across."

"What else?"

"The journey," I said. "It has only ever talked to a payment side and a charger that we wrote ourselves."

She did up her coat. "Then that's the list I want. Don't tell me when. Tell me what takes it to zero."

Kevin started it under his four lines, and turned the marker on its edge to write smaller.

:::

## 15.8 Hot and huge aggregates

### Measuring the depot

Every journey at a site goes through one site budget's mailbox, which makes `slc-depot` Ohmline's hot aggregate (sections 7.1 and 7.8). Each command runs the allocator over every open request, and `AllocationsRebalanced` carries the whole table. If 300 buses plug in at once, their decisions examine 1 + 2 + ... + 300 = 45,150 requests and persist up to as many entries.

Before changing the design, replay a shift change with a curtailment and measure how long a command waits behind the budget's writes (section 17.6's `stash` spans), how long `Decide` takes, the size and write latency of `AllocationsRebalanced`, and recovery time with and without a snapshot (section 11.2). The sample has no benchmark. If the journey's 10 s reply timer fires at the depot, measuring is overdue.

### Three ways out

**Split by the physics.** If a depot has several feeders and each one's limit is a true invariant, each can be its own budget aggregate, keyed `slc-depot/feeder-2`. The site's total then needs a static partition of the grid limit, which wastes an idle feeder's headroom, or a site budget that lends capacity through a process manager, which makes the total eventually consistent. Only the domain experts can accept that.

**Scope by time.** A fleet account that accumulates sessions for years is not hot but huge. If its rule is "a monthly statement balances", the aggregate is the month, `fleet-statement-{fleet}-{2026-11}`, closed when the month ends. Snapshots (section 11.2) are the alternative when a rule spans all of time.

**Relax the rule and correct it.** [Vernon's first rule](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf) ("Model True Invariants In Consistency Boundaries", Part I of "Effective Aggregate Design"; section 7.1) asks whether an invariant is true. "Fleet before public" is a preference: a few seconds' lapse harms nobody, and a policy can correct it outside the boundary. "The sum of allocations never exceeds the effective capacity" is a legal and physical limit, and stays inside one boundary however hot it gets.

## Summary

- Choreography suffices when reactions to an event are independent, keep no memory and have no deadline; a subscriber is then a projection with no table whose commands carry ids derived from their cause, so a redelivery is the same command.
- A process manager is the stateful alternative: one place that knows where a multi-context flow stands, decides the next step, owns the deadlines and decides the compensation.
- Written as a pure `Next(state, input, context)` over a union of inputs from several contexts, the journey returns its state, the events to persist and its effects as data, so its whole behaviour is tested with comparisons and read as a transition table.
- The shell persists each step before carrying out its effects; recovery carries out the current state's effects again and re-arms its timers for the time left, so a crash at any point leads to repetition, never to loss.
- Remember-entities suits a process that must wake without a message, not aggregates that wait for commands; the journey passivates itself when done.
- Delivery between actors is at most once; retries under keys derived from the journey and the step, to receivers idempotent by state, command id and key, make it effectively once.
- Compensations, retries and debts are domain events decided by the same table as the happy path, and compensation gives back everything that was asked for.
- A hot aggregate is measured before it is split, and only an invariant the business can relax is relaxed.

## DDD canon covered

Process Manager vs Saga; Process manager actor with timers; Idempotency and delivery semantics; Eventual consistency and UX; Remember-entities; Passivation; Layered / Hexagonal / Clean; Projections via Persistence Query; Domain Events; Aggregates and Vernon's 4 rules; Making implicit concepts explicit (constraints, processes, policies/strategy); Functional core / actor shell.

## Exercises

1. **Reflect.** On a normal end, the subscriber of section 15.1 releases the allocation and unlocks the token, and the journey only captures. Decide whether the journey should do both on entering `Settling` instead. Weigh one place to read the whole flow against two senders of the same release, and sessions started without a journey (Development's `POST /sessions`).
2. **Reflect.** A journey abandoned with `no-reply` sends `ReleaseAllocation`. If its earlier `RequestAllocation` was delayed rather than lost and arrives after the release, the site grants power nobody will release. Decide what, if anything, should guard against this. Weigh the ordering Akka.NET gives messages between two actors (and whether a shard region in between keeps it), an expiry on allocations whose session never starts, and a reconciliation report.
3. **Extend.** Starting from `ch15-s07`, implement domain story 03: when a capture fails with `exceeds-hold`, capture the hold's amount (`Terms.Hold`) and record only the remainder as `DebtRecorded`. Start in the `(Settling, CaptureFailed)` arms of `ChargingJourney.Decide`; it works when a new test in `TimeoutAndCompensationTests` sees a capture of the hold followed, after `PaymentCaptured`, by a debt of the difference, and the transition table still covers every state and input.
4. **Extend.** Starting from `ch15-s07`, make a recovered `Settling` journey wait only the time left of its capture pause, as the energy-flow timer does. Record when the last attempt failed and compute the delay in `Enter`; it works when a new virtual-time test in `ChargingJourneyActorTests` fails a capture, advances 20 s, restarts the journey, advances 10 s and sees the second capture.
5. **Break it.** At `ch15-s03`, change `ChargingJourneyActor.Hear` to carry out `step.Effects` before calling `PersistAll`. Run `Given_a_journal_that_fails_the_write_then_nobody_is_asked_anything`. Expect it to fail: the token probe receives a `LockForSession` for a journey whose start the journal refused, the stranded token of section 15.3.
6. **Break it.** At `ch15-s01`, replace `CommandId.Derive(cause, "release-allocation")` in `SessionEndedSubscriber.Translate` with `new CommandId(Guid.CreateVersion7())`. Run `SessionEndedSubscriberTests`. Expect `Given_the_same_event_read_twice_then_its_commands_carry_the_same_ids` and `Whenever_a_session_ends_then_site_energy_releases_and_driver_accounts_unlocks` to fail: every redelivery would be a new command to Site Energy's shell.
