# Chapter 7. Aggregates and the Decider

> **In this chapter you will:**
>
> - fill in an Aggregate Design Canvas and read its throughput as a mailbox rate and its size as a snapshot cadence;
> - write commands and events as closed hierarchies, and state and errors as unions whose cases carry only valid data;
> - express an aggregate's rules as a decision table that the compiler checks for every pair of state and command;
> - write an `Evolve` that never fails, and rebuild any state as a fold of its events;
> - implement `IDecider` for three aggregates, including one that records facts it cannot refuse;
> - explain the fair-share allocator and why the site power budget is Ohmline's hot aggregate.

> **Starting point:** `ch06-s08`, the value objects, identifiers and property tests of Chapter 6.
>
> ```bash
> git checkout ch06-s08
> ```

::: story

## The story: Three things at 08:07

Rachel's shift sheets have a space at the bottom headed Remarks, a space designed for the word "none". On the sheet for the first Wednesday of November she had written three lines in it. That sheet hung on our whiteboard long enough that I have the three lines by heart, and I have Doug, who was standing in the yard with his laptop open when they happened.

At 08:07 three things arrived inside one second.

Dispatch had put a hold on connector 1 of `OHM-SLC-0042` at 07:52, for a driver who hadn't come. A hold lasts fifteen minutes, and the only thing at the depot that counted them was Rachel's watch. The fifteenth minute came round as a van driver pushed that connector into his van.

"That one's reserved," Doug said.

Rachel looked at her watch. "Up to 08:07. Not at 08:07."

The van stayed where it was.

Two bays along, according to Doug's laptop, a fifth car was asking for 50 kW while four others shared the 190 the depot may draw. Five into 190 is thirty-eight each, and thirty-eight is what they got.

And a charge point that had dropped off the network ten minutes earlier came back, and sent in every meter value it had saved up while it was gone. One of them was lower than the one before it.

"Meters don't go down," Rachel said. "So what has the car had?"

"Count on from the last good one. And keep the low one." Doug didn't sound pleased about it. "Somebody has to go and look at that meter, and it'll be me."

None of the three was a fault, so they went under Remarks: the van may charge, all five get 38, the low reading kept for Doug. Eight minutes later Northgate's notice came in, and she wrote nothing more for an hour.

A week on, the sheet was the next paper on our board, and I had read it often enough to resent her handwriting.

"Nothing went wrong," I said. "So which code decided?"

"For the van? None. Rachel decided, by standing still." Kevin had the new code open, and he scrolled through it for me. It didn't take long. "We have a `Power` now, and a `TokenUid`, and a `MeterReading`. None of them knows where her three lines live. Or which goes first when two turn up at once."

I owed Janet the rule in a week and something on a screen in two days, and I did what I do. I drew a box on the whiteboard, well clear of Kevin's corner, and wrote `Depot` in it.

"Everything at the depot goes to this. One at a time. Then nobody ever has to ask which goes first."

I had drawn a box very like it in September. I told myself this one was different, because this time the rules were inside.

Kevin came over and drew a line into it. "Say the charger gets there first. Doug says one that's been away long enough comes back with a few hundred readings, and every one of them is a decision." Behind the charger he wrote the van, then the fifth car, then dispatch's hold for the next bus. "So the van driver is standing there with a cable in his hand while your depot reads a meter he has never been near."

"And the next bus is behind him."

I could see the whole line of them, which was the trouble. I wiped `Depot` out with the side of my hand.

"All right. If it isn't one box, which rule would each of them own?"

It was out before I knew whose question it was. Linda wasn't in the room. Kevin looked at me a moment longer than the question needed. Then he got up and stood in front of Rachel's sheet, and we went down her three lines with it.

By lunch there were four names where the box had been, the same four that had hung on the wall in October, and I wanted a page under each before anybody wrote any code.

On Thursday the board had a grid on it. A connector can be in five states and can be asked nine things, which makes forty-five pairs, and by four o'clock I had answered most of them, one row of a table each. What was left were the pairs nobody would ever send. Janet was owed her screen in the morning. I wrote one last row for anything else: nothing changes.

Kevin read it over my shoulder. "I'm not reviewing that."

"It's one row."

"I've met that row. It was green."

He meant the depot's board in September, and the bus. He didn't say whose label had been under the paint.

"Which of those pairs can't happen?"

"A cable comes out of a connector that's been taken out of use. Then nothing changes."

"That's an answer. Give it a row of its own. This one answers pairs you haven't read. The day the Gateway team gets the sixth state it's been asking for since October, this row answers for that too, and the build doesn't say a word."

"It's Thursday afternoon, Kevin."

"It was a Wednesday morning when the bus left."

I deleted the row. The build stopped and named a pair. I answered it, and it named another. For one of them I had to phone Doug, who told me that nobody closes a bay while a car is charging in it, in the voice of a man asked whether buses have wheels. So that pair was a refusal. It got dark outside at some point and I missed it.

The last square was filled in a little after seven. Kevin stayed and read every row, all forty-five, and his whole review was one word: "fine".

I printed the table and drove home with it on the passenger seat. I was sure of it.

:::

## 7.1 Finding the true invariants: the Aggregate Design Canvas

### The idea: a boundary exists for the rules that cannot lapse

An **aggregate** ([Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), 2003, ch. 6 "The Life Cycle of a Domain Object", section "Aggregates") is a cluster of associated objects changed as a unit and entered only through its root. Its boundary exists for **invariants**: rules that must hold whenever a change completes. Vaughn Vernon's ["Effective Aggregate Design"](https://www.dddcommunity.org/library/vernon_2011/) (2011) and [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (2013, ch. 10 "Aggregates") give four design rules:

1. Model true invariants in consistency boundaries.
2. Design small aggregates.
3. Reference other aggregates by identity.
4. Use eventual consistency outside the boundary.

A *true* invariant cannot lapse even briefly: one session per connector, a depot within its grid connection. Returning a finished session's power to the others can wait half a second, so that is not one. Vernon's test, a guideline he credits to Evans, is whose job the consistency is (["Ask Whose Job It Is"](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_2.pdf#page=3), Part II, p. 3): if it is the job of the user issuing the command, the rule belongs inside; if another user's or the system's, outside, as an eventually consistent policy (section 8.5).

One aggregate becomes one entity actor that handles one message at a time, so the boundary is also the unit of concurrency. Too wide, it queues unrelated work behind one mailbox; too narrow, it splits a true invariant over two, where no single decision can check it.

The **Aggregate Design Canvas** from the [ddd-crew collection](https://github.com/ddd-crew/aggregate-design-canvas) records name, description, state transitions, enforced invariants, corrective policies, handled commands, created events, throughput and size. *Throughput* is the rate of commands into one instance, its actor's mailbox rate. *Size* is the events one instance accumulates; recovery replays them, so size sets the snapshot cadence, how often the actor saves its state so that recovery can start from there (section 11.2).

### The code: four canvases

Tag `ch07-s01` adds one canvas per aggregate. The charge point's invariants:

*File: docs/canvases/aggregate-charge-point.md @ ch07-s01*

> 1. A connector hosts at most one session at a time.
> 2. A reserved connector accepts only the token that holds the reservation, until the reservation
>    expires. An expired reservation no longer protects the connector, even before the timer that
>    expires it has fired.
> 3. A faulted connector accepts no reservation and no session until the fault is cleared.
> 4. A connector that operators took out of use accepts no reservation and no session.
> 5. A charge point is registered once.
>
> All five rules need only the charge point's own state. Rule 1 is why the charge point, not the
> connector, is the aggregate (section 6.6): a connector is an entity inside it, so "occupy" and
> "reserve" for one connector are decided one at a time by one decider.

Sessions stay outside the charge point, because each receives a meter value a minute, and a reconnecting charger can send a few hundred at once:

*File: docs/canvases/aggregate-charging-session.md @ ch07-s01*

> The mailbox rate is low and steady. Keeping sessions out of the charge point is what keeps it
> that way: inside the charge point, every meter value would queue behind reservations and plug-ins
> for the other connectors.

The four canvases:

| Aggregate | Keyed by | Peak throughput | Size | Snapshot |
|---|---|---|---|---|
| Charge point | `ChargePointId` | A few commands a minute | About 10,000 events a year | Every 100 events |
| Charging session | `SessionId` | A burst of buffered meter values | 60 to 600 events, then none | Every 100 events |
| Site power budget | `SiteId` | Tens of requests a minute at shift change | Tens of thousands a year | 100, smaller at the depot |
| Id token | `TokenUid` | Two taps within a minute | A few hundred a year | Every 100 events |

The id token (section 12.7) enforces "a token has at most one active session"; keyed by the token's UID, that is a local check.

### Consequences

The numbers are estimates. The site power budget's capacity rule spans every connector at a site, so it cannot be split and every request goes through one mailbox: it is Ohmline's **hot aggregate** (section 7.8).

> **Try it**
>
> ```bash
> git checkout ch07-s01
> git diff ch06-s08 ch07-s01 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 403 insertions(+)`, all under `docs/canvases/`. The test run reports `total: 393`, `failed: 0`: a canvas changes no code.

## 7.2 Commands and events as closed hierarchies

### The idea: requests in, facts out

A **command** is an imperative request the aggregate may refuse: `ReserveConnector`. An **event** is a past-tense fact the aggregate decided, which nothing can refuse: `ConnectorReserved`.

Both are closed hierarchies (section 3.4): a `closed record` base with `sealed` leaves, exhaustive across assemblies, each case a subtype Akka.NET can dispatch on and a serializer can tag. They can nest, as `ConnectorCommand` does.

### The code: the charge point's protocol

Tag `ch07-s02` puts the commands in `Ohmline.Charging.Contracts`, because other contexts send them:

```csharp
// File: src/Charging/Ohmline.Charging.Contracts/ChargePoints/ChargePointCommand.cs @ ch07-s02
public closed record ChargePointCommand(ChargePointId ChargePointId);

/// <summary>
/// Add a charge point and its connectors to Ohmline's network. Connectors are numbered from 1
/// without gaps, as the charge point itself numbers them, so connector n is the nth entry.
/// </summary>
public sealed record RegisterChargePoint(
    ChargePointId ChargePointId, SiteId SiteId, ImmutableArray<Power> ConnectorMaxPowers)
    : ChargePointCommand(ChargePointId);

/// <summary>A command about one connector of the charge point.</summary>
public closed record ConnectorCommand(ChargePointId ChargePointId, int ConnectorNumber)
    : ChargePointCommand(ChargePointId);

/// <summary>Keep a connector for one token until the reservation expires.</summary>
public sealed record ReserveConnector(
    ChargePointId ChargePointId, int ConnectorNumber, TokenUid TokenUid)
    : ConnectorCommand(ChargePointId, ConnectorNumber);

// ...

/// <summary>The reservation's time is up; sent by a timer, not by a person.</summary>
public sealed record ExpireReservation(ChargePointId ChargePointId, int ConnectorNumber)
    : ConnectorCommand(ChargePointId, ConnectorNumber);

// ...

/// <summary>Operators take a working connector out of use: maintenance, a closed bay.</summary>
public sealed record MakeConnectorUnavailable(ChargePointId ChargePointId, int ConnectorNumber)
    : ConnectorCommand(ChargePointId, ConnectorNumber);
```

Connectors are addressed by number, because a `ConnectorId` would let a command for `OHM-SLC-0042` name a connector of `OHM-SLC-0041`.

The events, in `Ohmline.Charging.Domain`, go to the journal, so they hold plain data: value objects and closed records, never a union.

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePointEvent.cs @ ch07-s02
public closed record ChargePointEvent(ChargePointId ChargePointId);

/// <summary>
/// The charge point joined the network with its connectors, numbered from 1 in order. Equal
/// when the values are equal: a record alone would compare the array by reference.
/// </summary>
public sealed record ChargePointRegistered(
    ChargePointId ChargePointId, SiteId SiteId, ImmutableArray<Power> ConnectorMaxPowers)
    : ChargePointEvent(ChargePointId)
{
    public bool Equals(ChargePointRegistered? other) =>
        other is not null
        && base.Equals(other)
        && SiteId == other.SiteId
        && ConnectorMaxPowers.SequenceEqual(other.ConnectorMaxPowers);

    public override int GetHashCode() =>
        HashCode.Combine(base.GetHashCode(), SiteId, ConnectorMaxPowers.Length);
}

/// <summary>Something happened to one connector of the charge point.</summary>
public closed record ConnectorEvent(ChargePointId ChargePointId, int ConnectorNumber)
    : ChargePointEvent(ChargePointId);

/// <summary>
/// The connector is held for one token until <paramref name="ExpiresAt"/>. The expiry time is
/// computed when the reservation is accepted and recorded here, so replaying the event later
/// gives the same expiry, whatever the clock says then.
/// </summary>
public sealed record ConnectorReserved(
    ChargePointId ChargePointId, int ConnectorNumber, TokenUid TokenUid, DateTimeOffset ExpiresAt)
    : ConnectorEvent(ChargePointId, ConnectorNumber);
```

`ConnectorReserved` adds `ExpiresAt`: an event also records what was computed while deciding.

### Why a persisted shape never holds a union

A persisted union fails in two ways (section 3.9): Akka.NET 1.5's default Newtonsoft serializer round-trips it with `Value == null` and no exception, and System.Text.Json writes the bare case with no discriminator. Unions suit state and errors, which never leave the process. A test enforces this rule, ADR 0003:

```csharp
// File: tests/Ohmline.ArchitectureTests/PersistedShapeTests.cs @ ch07-s02
/// <summary>
/// ADR 0003 as a test. A closed record hierarchy is what Ohmline tells, persists and puts on the
/// wire: commands, events, replies. A union cannot survive that trip (section 3.9), so no closed
/// hierarchy in a Contracts or Domain assembly may hold a union, however deep in its properties.
/// </summary>
public sealed class PersistedShapeTests
{
    public static TheoryData<string> Projects =>
        new(Repository.ContractsProjects.Concat(Repository.DomainProjects));

    [Theory]
    [MemberData(nameof(Projects))]
    public void A_closed_hierarchy_never_holds_a_union(string project)
    {
        var shapes = Repository.Load(project).GetTypes().Where(IsInClosedHierarchy);

        shapes.SelectMany(shape => UnionsIn(shape, shape.Name, [])).ShouldBeEmpty();
    }

    // ...
    private closed record Contraband;

    private sealed record Smuggler(IReadOnlyList<ValidationError> Errors) : Contraband;
}
```

`UnionsIn` walks properties, collection elements and nested Ohmline types; a second test proves it finds the union in `Smuggler`.

### Consequences

Renaming an event field later is a schema migration (Chapter 20), so use glossary names and only fields that later decisions need.

> **Try it**
>
> ```bash
> git checkout ch07-s02
> git diff ch07-s01 ch07-s02 --stat
> git diff ch07-s01 ch07-s02 -- src/Charging/Ohmline.Charging.Contracts
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 278 insertions(+), 27 deletions(-)`. The test run reports `total: 407`, `failed: 0`: 10 new tests in `PersistedShapeTests` (nine assemblies and the planted `Smuggler`) and 4 in `ChargePointProtocolTests`.

## 7.3 State as a union: making illegal states unrepresentable

A record with one status plus every field any status might need allows dozens of combinations, of which five make sense, so every rule must first check that the fields agree with the status:

```csharp
// Illustration (not in the sample)
public enum ConnectorStatus { Available, Reserved, Occupied, Faulted, Unavailable }

public sealed record ConnectorRow(
    ConnectorStatus Status, TokenUid? ReservedFor, DateTimeOffset? ReservedUntil,
    SessionId? SessionId, string? ErrorCode);
```

### The idea: one case per state, each with only its own data

Model a lifecycle as a choice between cases, each with only the data that is true in it. Yaron Minsky's advice was to ["make illegal states unrepresentable"](https://blog.janestreet.com/effective-ml-revisited/) ("Effective ML Revisited", 2011); Scott Wlaschin's [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (2018, the chapters "Integrity and Consistency in the Domain" and "Modeling Workflows as Pipelines") made it a DDD habit.

### The code: `ConnectorState` and `ChargePointState`

Tag `ch07-s03` adds the union:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ConnectorState.cs @ ch07-s03
/// <summary>
/// What a connector is doing now. Each case carries only the data that is true in it: only a
/// reserved connector has a token and an expiry, and only an occupied one has a session. A
/// connector that is available and still has a session cannot be written down.
/// </summary>
public union ConnectorState(Available, Reserved, Occupied, Faulted, Unavailable);

/// <summary>Free for the next driver.</summary>
public sealed record Available;

/// <summary>Held for one token until the expiry time.</summary>
public sealed record Reserved(TokenUid TokenUid, DateTimeOffset ExpiresAt)
{
    /// <summary>A reservation protects the connector up to its expiry time, not at it.</summary>
    public bool HasExpiredAt(DateTimeOffset now) => now >= ExpiresAt;
}

/// <summary>A car is plugged in, and this session is using the connector.</summary>
public sealed record Occupied(SessionId SessionId);

/// <summary>The charge point reported a fault; the code is the charge point's own.</summary>
public sealed record Faulted(string ErrorCode);

/// <summary>Operators took the connector out of use.</summary>
public sealed record Unavailable;
```

In the canvas's diagram each box is a case and each arrow an event:

*File: docs/canvases/aggregate-charge-point.md @ ch07-s01*

```mermaid
stateDiagram-v2
    [*] --> Available: ChargePointRegistered
    Available --> Reserved: ConnectorReserved
    Reserved --> Available: ReservationCancelled / ReservationExpired
    Available --> Occupied: ConnectorOccupied
    Reserved --> Occupied: ConnectorOccupied
    Occupied --> Available: ConnectorReleased
    Available --> Unavailable: ConnectorMadeUnavailable
    Reserved --> Unavailable: ConnectorMadeUnavailable
    Unavailable --> Available: ConnectorMadeAvailable
    Available --> Faulted: ConnectorFaulted
    Reserved --> Faulted: ConnectorFaulted
    Occupied --> Faulted: ConnectorFaulted
    Unavailable --> Faulted: ConnectorFaulted
    Faulted --> Available: ConnectorFaultCleared
```

Evans advises drawing on established formalisms such as state machines ([2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 10 "Supple Design", section "Draw on Established Formalisms, When You Can"). Missing arrows are deliberate: operators cannot close a bay while a car charges, and only a repair leaves `Faulted`.

The charge point itself has two states:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePointState.cs @ ch07-s03
public union ChargePointState(Unregistered, Registered)
{
    /// <summary>Where every charge point starts, and where recovery starts its fold.</summary>
    public static ChargePointState Initial { get; } = new Unregistered();
}

/// <summary>Not yet known to Ohmline.</summary>
public sealed record Unregistered;

/// <summary>
/// A charge point on the network: its site, by identity, and its connectors by number. Equal
/// when the values are equal: a record alone would compare the dictionary by reference.
/// </summary>
public sealed record Registered(
    ChargePointId ChargePointId, SiteId SiteId, ImmutableDictionary<int, Connector> Connectors)
// ...
```

A union body may declare a static property but not instance fields (`CS9373`).

### The null-arm discipline

A union is a struct, so a `default` one (an uninitialized field, an empty array slot) holds no case: its `Value` is `null`. A switch without a `null` arm then throws `SwitchExpressionException` at run time, with no compile-time warning (section 3.3). Give any switch a default can reach a `null` arm, never a discard, which would also catch a sixth state and silence the `CS8509` error:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ChargePointStateTests.cs @ ch07-s03
private static string Describe(ConnectorState state) => state switch
{
    Available => "available",
    Reserved reserved => $"reserved for {reserved.TokenUid} until {reserved.ExpiresAt:HH:mm}",
    Occupied occupied => $"occupied by session {occupied.SessionId}",
    Faulted faulted => $"faulted: {faulted.ErrorCode}",
    Unavailable => "unavailable",
    null => "unknown",
};
```

### Consequences

Rules need no consistency checks. The cost: only matching `Reserved` gives you the token.

> **Try it**
>
> ```bash
> git checkout ch07-s03
> git diff ch07-s02 ch07-s03 --stat
> git diff ch07-s02 ch07-s03 -- src/Charging/Ohmline.Charging.Domain/ChargePoints/ConnectorState.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 162 insertions(+), 15 deletions(-)`. The test run reports `total: 413`, `failed: 0`, with 6 new tests in `ChargePointStateTests`, among them `Given_a_default_state_then_it_holds_no_case_and_only_a_null_arm_catches_it`.

## 7.4 Decide: business rules as an exhaustive decision table

### The idea: a decision table the compiler can check

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 10 "Supple Design", section "Declarative Design") calls it **Declarative Design** when part of a program is written "as a kind of executable specification" ([*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=32), "Declarative Design", p. 25). For an aggregate that is a decision table: one row per pair of state and command (here five states by nine commands: forty-five pairs). A C# switch expression over `(state, command)` *is* that table, and with `CS8509` an error, the compiler names any missing pair.

Guards (`when ...`) do not count toward exhaustiveness, so an unguarded row must close each case's guarded rows. No row discards the state, so a sixth state breaks the build at every row that should consider it.

The answer is a value, not an exception: a `Result` of zero or more events or one reason for refusal. The clock is an input, in a `sealed record` rather than a struct, so no `default` context with a `Now` of `DateTimeOffset.MinValue` can exist:

```csharp
// File: src/Ohmline.SharedKernel/Deciders/DecisionContext.cs @ ch07-s04
/// <summary>
/// What a decider is told about the world when it decides: for now, only the time. The shell
/// reads its clock once per command and passes the reading in, so a decider never reads a clock
/// itself, and a test decides what time it is.
/// </summary>
public sealed record DecisionContext(DateTimeOffset Now)
{
    public static DecisionContext From(TimeProvider clock) => new(clock.GetUtcNow());
}
```

### The code: two tables

Tag `ch07-s04` adds `ChargePoint.Decide`, which hands connector commands to a second table:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs @ ch07-s04
/// <summary>
/// The charge point's rules as a decision table: one row per (state, command) pair. The
/// first row is the factory: the only way a charge point comes into being.
/// </summary>
public static Result<ImmutableArray<ChargePointEvent>, ChargePointError> Decide(
    ChargePointState state, ChargePointCommand command, DecisionContext context) =>
    (state, command) switch
    {
        (Unregistered, RegisterChargePoint register) => Accept(new ChargePointRegistered(
            register.ChargePointId, register.SiteId, register.ConnectorMaxPowers)),
        (Unregistered, ConnectorCommand) =>
            Reject(new ChargePointError.NotRegistered(command.ChargePointId)),
        (Registered, RegisterChargePoint) =>
            Reject(new ChargePointError.AlreadyRegistered(command.ChargePointId)),
        (Registered chargePoint, ConnectorCommand onConnector) =>
            chargePoint.Connectors.TryGetValue(onConnector.ConnectorNumber, out var connector)
                ? Decide(connector.State, onConnector, context)
                : Reject(new ChargePointError.UnknownConnector(onConnector.ConnectorNumber)),
        (null, _) => throw DefaultState(),
    };
```

The first row is Evans's **Factory** ([2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 6 "The Life Cycle of a Domain Object", section "Factories") in event-sourced form.

Three groups of the connector table's 32 rows:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs @ ch07-s04
private static Result<ImmutableArray<ChargePointEvent>, ChargePointError> Decide(
    ConnectorState state, ConnectorCommand command, DecisionContext context) =>
    (state, command) switch
    {
        (Available, ReserveConnector reserve) => Accept(Reservation(reserve, context)),
        (Reserved held, ReserveConnector reserve) when held.TokenUid == reserve.TokenUid =>
            NoChange,
        (Reserved held, ReserveConnector reserve) when held.HasExpiredAt(context.Now) =>
            Accept(Expiry(reserve, held), Reservation(reserve, context)),
        (Reserved held, ReserveConnector) => Reject(HeldForAnother(command, held)),
        (Occupied or Unavailable, ReserveConnector) => Reject(Unusable(command)),
        (Faulted fault, ReserveConnector) => Reject(Broken(command, fault)),
        // ...
        (Available, OccupyConnector occupy) => Accept(Occupation(occupy)),
        (Reserved held, OccupyConnector occupy) when held.TokenUid == occupy.TokenUid =>
            Accept(Occupation(occupy)),
        (Reserved held, OccupyConnector occupy) when held.HasExpiredAt(context.Now) =>
            Accept(Expiry(occupy, held), Occupation(occupy)),
        (Reserved held, OccupyConnector) => Reject(HeldForAnother(command, held)),
        (Occupied current, OccupyConnector occupy) when current.SessionId == occupy.SessionId =>
            NoChange,
        (Occupied or Unavailable, OccupyConnector) => Reject(Unusable(command)),
        (Faulted fault, OccupyConnector) => Reject(Broken(command, fault)),

        (Occupied current, ReleaseConnector release) => Accept(new ConnectorReleased(
            release.ChargePointId, release.ConnectorNumber, current.SessionId)),
        (Available or Reserved or Faulted or Unavailable, ReleaseConnector) => NoChange,
        // ...
        (null, _) => throw DefaultState(),
    };
```

The reservation holder may plug in. Once the reservation has expired, so may anyone, whether or not the timer has fired: one decision records `ReservationExpired`, then `ConnectorOccupied`. A repeated message for the same session changes nothing. `ConnectorReleased` takes its `SessionId` from the state, because the charger only knows the cable came out.

Helpers keep the rows short:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs @ ch07-s04
/// <summary>The expiry is decided here, from the context's time, and recorded.</summary>
private static ConnectorReserved Reservation(
    ReserveConnector reserve, DecisionContext context) =>
    new(reserve.ChargePointId, reserve.ConnectorNumber, reserve.TokenUid,
        context.Now + ReservationHold);
// ...
private static Result<ImmutableArray<ChargePointEvent>, ChargePointError> NoChange { get; } =
    Accept();

private static Result<ImmutableArray<ChargePointEvent>, ChargePointError> Accept(
    params ImmutableArray<ChargePointEvent> events) => Result.Ok(events);
```

`union ChargePointError` nests its six cases, because some share a name with an event: `ConnectorFaulted` is a recorded fact, `ChargePointError.ConnectorFaulted` a reason to refuse. `ReservedForAnotherToken` carries `Until`, so the driver learns when the other reservation ends.

### What the compiler catches

A test file behind `#if DEMO_COMPILE_ERRORS`, added one tag later at `ch07-s05`, leaves one pair out, and the build stops:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/DecisionTableCompileErrors.cs @ ch07-s05
public static string OnRelease(ConnectorState state, ConnectorCommand command) =>
    (state, command) switch
    {
        (Occupied, ReleaseConnector) => "the session leaves the connector",
        (Available or Reserved or Faulted, ReleaseConnector) => "nothing changes",
        (_, not ReleaseConnector) => "another table",
        (null, _) => "a bug",
    };
```

```text
$ dotnet build tests/Ohmline.Charging.Domain.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
...(14,26): error CS8509: ... the pattern '(...Unavailable, ...ReleaseConnector)' is not covered.
```

### Testing every row

The tests have one method per row, 57 cases in all. `With("reserved")` builds a registered charge point with connector 1 in that state:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ChargePointDecideTests.cs @ ch07-s04
public void Given_an_expired_reservation_when_another_driver_plugs_in_then_they_may_charge()
{
    var occupy = new OccupyConnector(Charger, 1, NextSession, SomeoneElsesCard);

    Decide(With("reserved"), occupy, at: Expiry.AddMinutes(3)).ShouldAccept(
        new ReservationExpired(Charger, 1, DriversCard),
        new ConnectorOccupied(Charger, 1, NextSession, SomeoneElsesCard));
}
```

### Consequences

Rows are tried from the top, so order among guarded rows encodes policy, and the compiler does not check it: "same token" comes before "expired", so the holder reserving again changes nothing, even after expiry (Exercise 1).

> **Try it**
>
> ```bash
> git checkout ch07-s04
> git diff ch07-s03 ch07-s04 --stat
> git diff ch07-s03 ch07-s04 -- src/Charging/Ohmline.Charging.Domain
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 601 insertions(+), 13 deletions(-)`. The test run reports `total: 470`, `failed: 0`, with 57 new cases from the 37 methods of `ChargePointDecideTests`.

## 7.5 Evolve: total, deterministic, never failing

### The idea: apply facts, check nothing

`Evolve(state, event)` returns the state after one event. Three properties make it safe to replay:

- **Total.** Every pair of state and event gives a state. An event that `Decide` would never have produced in that state changes nothing and does not throw.
- **Deterministic.** The same state and event always give the same result: no clock, random numbers or I/O.
- **Never validating.** The rules ran in `Decide`. Run again on replay, they would reject old events the day a rule is tightened.

`Decide` and `Evolve` are Evans's **Side-Effect-Free Functions** ([2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 10 "Supple Design", section "Side-Effect-Free Functions"): each returns a value and changes nothing. Recovery after a restart is a **fold** of the events, `events.Aggregate(Initial, Evolve)`, as in [Chassaing's Decider](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) (2021). Anything non-deterministic must therefore be decided once, in `Decide`, and recorded in the event, as `ExpiresAt` is.

### The code: `Evolve`, `Next` and `Fold`

Tag `ch07-s05` adds them to `ChargePoint`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs @ ch07-s05
public static ChargePointState Evolve(ChargePointState state, ChargePointEvent @event) =>
    (state, @event) switch
    {
        (Unregistered, ChargePointRegistered registered) => Register(registered),
        (Registered chargePoint, ConnectorEvent happened) =>
            chargePoint.Connectors.TryGetValue(happened.ConnectorNumber, out var connector)
                ? chargePoint with
                {
                    Connectors = chargePoint.Connectors.SetItem(
                        happened.ConnectorNumber, connector with { State = Next(happened) }),
                }
                : chargePoint,
        (Registered, ChargePointRegistered) or (Unregistered, ConnectorEvent) => state,
        (null, _) => throw DefaultState(),
    };

/// <summary>
/// Recovery: the state is the fold of the history over <see cref="Evolve"/>, starting from
/// the initial state. The same history always gives the same state.
/// </summary>
public static ChargePointState Fold(IEnumerable<ChargePointEvent> events) =>
    events.Aggregate(ChargePointState.Initial, Evolve);
// ...
/// <summary>A connector's next state follows from the event alone.</summary>
private static ConnectorState Next(ConnectorEvent happened) => happened switch
{
    ConnectorReserved reserved => new Reserved(reserved.TokenUid, reserved.ExpiresAt),
    ConnectorOccupied occupied => new Occupied(occupied.SessionId),
    ConnectorFaulted faulted => new Faulted(faulted.ErrorCode),
    ConnectorMadeUnavailable => new Unavailable(),
    ReservationCancelled or ReservationExpired or ConnectorReleased
        or ConnectorFaultCleared or ConnectorMadeAvailable => new Available(),
};
```

`Next` needs no previous state, because every connector event fully determines what follows. It has no discard, so a tenth connector event will not compile until handled. The only throw, the `null` arm, reports a caller's bug, never a problem with history.

> **Warning:** an `Evolve` that validates, throws on an unexpected pair or reads the clock turns one awkward event into an aggregate that can never recover. Every restart replays the same event and fails at the same place; section 11.3 calls it a poison event.

### Tests that pin the fold

`ChargePointEvolveTests` keeps a history of every event type; a reflection test fails when one is missing. In another, a reservation made at 07:52 still expires at 08:07:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ChargePointEvolveTests.cs @ ch07-s05
public void Given_a_reservation_made_this_morning_when_replayed_later_then_its_expiry_is_kept()
{
    var decided = ChargePoint.Decide(
        ChargePoint.Fold([Registration]),
        new ReserveConnector(Charger, 1, DriversCard),
        new DecisionContext(Morning));
    var events = decided.Value.ShouldBeOfType<Ok<ImmutableArray<ChargePointEvent>>>().Value;

    ChargePoint.Fold([Registration, .. events]).ShouldBe(Registered(
        Connector(1, 50m, new Reserved(DriversCard, Expiry)),
        Connector(2, 22m, new Available())));
}
```

A third plays six commands through `Decide` and `Evolve`, one refused, and checks that folding the five recorded events gives the same state as handling the commands one by one.

### Consequences

Every computed value that a later decision needs must be in an event.

> **Try it**
>
> ```bash
> git checkout ch07-s05
> git diff ch07-s04 ch07-s05 --stat
> dotnet test --solution Ohmline.slnx
> dotnet build tests/Ohmline.Charging.Domain.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
> ```
>
> The diff shows `3 files changed, 235 insertions(+)`. The test run reports `total: 486`, `failed: 0`, with 16 new cases in `ChargePointEvolveTests`. The last build fails with the `CS8509` error from section 7.4, naming `(Unavailable, ReleaseConnector)`.

## 7.6 The Decider abstraction

### The idea: one shape, static members

[Chassaing's Decider](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) is an initial state, `decide` and `evolve`, plus an `isTerminal` function that `IDecider` leaves out. C# 11's static abstract interface members (section 3.6) let an interface require them without an instance:

```csharp
// File: src/Ohmline.SharedKernel/Deciders/IDecider.cs @ ch07-s06
/// <summary>
/// The shape of every aggregate in Ohmline: where it starts, how it decides and how it changes.
/// The members are static: a decider has no instance and no fields, so nothing can hide between
/// two calls, and everything it knows arrives as arguments. One shape means one actor shell
/// (section 10.10) and one test harness (section 9.2) for every aggregate.
/// </summary>
public interface IDecider<TState, TCommand, TEvent, TError>
{
    /// <summary>The state before the first event.</summary>
    static abstract TState Initial { get; }

    /// <summary>The rules: the events a command causes in a state, or why it is refused.</summary>
    static abstract Result<ImmutableArray<TEvent>, TError> Decide(
        TState state, TCommand command, DecisionContext context);

    /// <summary>The memory: total, deterministic, and never checking anything again.</summary>
    static abstract TState Evolve(TState state, TEvent @event);
}
```

### The code: a generic fold and a sealed class

One fold serves every decider:

```csharp
// File: src/Ohmline.SharedKernel/Deciders/Decider.cs @ ch07-s06
/// <summary>
/// Recovery from a state that is already known, such as a snapshot, and the events written
/// after it. Folding the tail onto the snapshot gives what folding everything would give.
/// </summary>
public static TState Fold<TDecider, TState, TCommand, TEvent, TError>(
    TState state, IEnumerable<TEvent> events)
    where TDecider : IDecider<TState, TCommand, TEvent, TError> =>
    events.Aggregate(state, TDecider.Evolve);
```

Another overload starts from `TDecider.Initial`. The charge point changes little to fit the interface:

```diff
# git diff ch07-s05 ch07-s06 -- src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs
-public static class ChargePoint
+public sealed class ChargePoint
+    : IDecider<ChargePointState, ChargePointCommand, ChargePointEvent, ChargePointError>
 {
+    private ChargePoint()
+    {
+    }
+
+    public static ChargePointState Initial => ChargePointState.Initial;
+
```

A static class cannot be a type argument, so `ChargePoint` becomes a sealed class with a private constructor, never instantiated.

`DeciderTests` runs the shell's loop without the actor: decide each command against the current state, keep the accepted events, fold them in. Its test-only decider, `EnergyTally`, counts energy up to 100 kWh: fed 60, 50 and 40 kWh, it refuses 50.

### Consequences

C# cannot infer the five type arguments from a constraint, so each aggregate wraps `Decider.Fold` once in its own `Fold`.

> **Try it**
>
> ```bash
> git checkout ch07-s06
> git diff ch07-s05 ch07-s06 --stat
> git diff ch07-s05 ch07-s06 -- src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `7 files changed, 208 insertions(+), 3 deletions(-)`. The test run reports `total: 493`, `failed: 0`, with 5 new tests in `DeciderTests` and 2 in `ChargePointDeciderTests`.

## 7.7 The ChargingSession aggregate

### The idea: facts cannot be refused, and repeats change nothing

Most of what a session hears has already happened, so it is recorded, not refused. A reading that breaks the rule that registers never decrease (hotspot H4, section 4.2) becomes `MeterAnomalyDetected`, for someone to investigate; counting continues from the last good reading. `SpendCapReached` is recorded next to the reading that crossed the cap; stopping the charger is a policy's job (section 8.5).

State makes repeats idempotent: a second `StopSession`, the latest reading sent twice and a reading after the end all change nothing. Section 12.6 handles the repeats state cannot.

The cap cannot be checked without a price, so the tariff is locked at the start: `SessionStarted` carries its id, version and energy price, a placeholder until section 8.2 records the whole tariff.

### The code: state, table and the meter

Tag `ch07-s07` adds the state union:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/SessionState.cs @ ch07-s07
public union SessionState(NoSession, Active, Suspended, Ended)
{
    public static SessionState Initial { get; } = new NoSession();
}

/// <summary>Nothing has started yet.</summary>
public sealed record NoSession;

/// <summary>The session is running, and energy may flow.</summary>
public sealed record Active(SessionTerms Terms, SessionMeter Meter);

/// <summary>Charging is paused; the car is still plugged in.</summary>
public sealed record Suspended(SessionTerms Terms, SessionMeter Meter, DateTimeOffset Since);

/// <summary>Over. Only the terms and the outcome remain.</summary>
public sealed record Ended(SessionTerms Terms, Energy EnergyDelivered, DateTimeOffset EndedAt);
```

The running state is `Active` because a type named `Charging` would clash with the namespace (`CS0118`). `SessionTerms` holds what was fixed at the start, such as the price and the spend cap. `SessionMeter` holds only the start and latest accepted readings; the rest live in the journal.

The decision table:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch07-s07
public static Result<ImmutableArray<SessionEvent>, SessionError> Decide(
    SessionState state, SessionCommand command, DecisionContext context) =>
    (state, command) switch
    {
        (NoSession, StartSession start) => Start(start, context),
        (NoSession, RecordMeterValue or SuspendCharging or ResumeCharging or StopSession) =>
            Reject(new SessionError.NotStarted(command.SessionId)),
        (Active or Suspended or Ended, StartSession) =>
            Reject(new SessionError.AlreadyStarted(command.SessionId)),

        (Active active, RecordMeterValue value) => Record(active.Terms, active.Meter, value),
        (Suspended paused, RecordMeterValue value) => Record(paused.Terms, paused.Meter, value),
        (Ended, RecordMeterValue) => NoChange,

        (Active, SuspendCharging suspend) =>
            Accept(new ChargingSuspended(suspend.SessionId, context.Now)),
        (Suspended, SuspendCharging) => NoChange,
        (Suspended, ResumeCharging resume) =>
            Accept(new ChargingResumed(resume.SessionId, context.Now)),
        (Active, ResumeCharging) => NoChange,
        (Ended, SuspendCharging or ResumeCharging) =>
            Reject(new SessionError.AlreadyEnded(command.SessionId)),

        (Active active, StopSession) => Accept(End(active.Terms, active.Meter, context)),
        (Suspended paused, StopSession) => Accept(End(paused.Terms, paused.Meter, context)),
        (Ended, StopSession) => NoChange,

        (null, _) => throw DefaultState(),
    };
```

The factory, `Start`, refuses a spend cap of zero or less or in a currency other than the price's.

`Record` handles a reading:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch07-s07
private static Result<ImmutableArray<SessionEvent>, SessionError> Record(
    SessionTerms terms, SessionMeter meter, RecordMeterValue value)
{
    var reading = MeterReading.FromWattHours(value.RegisterWh, value.MeasuredAt);
    if (reading == meter.Latest)
    {
        return NoChange;
    }

    return reading.EnergySince(meter.Latest) switch
    {
        Ok<Energy> => SpendCapCrossed(terms, meter, meter.Advance(reading)) is { } reached
            ? Accept(Recorded(value), reached)
            : Accept(Recorded(value)),
        Err<MeterError> => Accept(new MeterAnomalyDetected(
            value.SessionId,
            value.RegisterWh,
            value.MeasuredAt,
            (long)meter.Latest.Register.WattHours,
            meter.Latest.At)),
        null => throw new InvalidOperationException("EnergySince returned a default Result."),
    };
}
// ...
/// <summary>The cap is reached by the reading that crosses it, and by no later one.</summary>
private static SpendCapReached? SpendCapCrossed(
    SessionTerms terms, SessionMeter before, SessionMeter after)
{
    var cost = terms.CostOf(after.Delivered);
    return terms.CostOf(before.Delivered) < terms.SpendCap && cost >= terms.SpendCap
        ? new SpendCapReached(terms.SessionId, cost, terms.SpendCap)
        : null;
}
```

`EnergySince` returns a `Result` (section 6.5), so a register that went backwards, or a reading older than the latest, becomes an event: both arms *accept*. `SpendCapCrossed` compares the cost before and after the reading, so the cap is recorded exactly once without a flag in state.

Unlike the charge point's `Next`, `Evolve` has a catch-all:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch07-s07
public static SessionState Evolve(SessionState state, SessionEvent @event) =>
    (state, @event) switch
    {
        // ...
        // Anomalies and the spend cap are facts to remember in the journal, not in memory,
        // and an event that meets a state Decide would not have produced it in changes
        // nothing. Evolve never refuses.
        (NoSession or Active or Suspended or Ended, SessionEvent) => state,
        (null, _) => throw DefaultState(),
    };
```

A new state breaks the build here. A new *event* changes nothing, a deliberate trade for a short `Evolve`.

### Consequences

A test folds an anomaly between two good readings and finds 15 kWh delivered, the 50 Wh register ignored.

Anomalies and the spend cap live only in the journal, so finding the chargers that sent backwards registers needs a read model (Chapter 13).

> **Try it**
>
> ```bash
> git checkout ch07-s07
> git diff ch07-s06 ch07-s07 --stat
> git diff ch07-s06 ch07-s07 -- src/Charging/Ohmline.Charging.Domain/Sessions
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 671 insertions(+)`. The test run reports `total: 524`, `failed: 0`, with 31 new cases in `ChargingSessionTests`, among them `Given_a_reading_that_crosses_the_spend_cap_then_the_same_decision_records_the_cap` and `Given_an_ended_session_when_stopped_again_then_nothing_changes`.

::: story

## The story: Owner

Janet got her screen on Friday the thirteenth. It was a table, and she read the row about the van twice.

Kevin and I spent the rest of that afternoon on an argument of his. When a charge point restarted, he wanted it to run everything that had ever happened to it past the rules again on its way back up, because he didn't trust whoever had written it down. I put Rachel's sheet on his desk. Suppose we tightened a rule one Friday, I said, so that a hold covered its last minute. On the Monday a restart would refuse a van that she had stood and watched charge. He gave it up without any more help from me. Going in he could be as hard as he liked, he said, and coming back he only got to read.

On Tuesday Rachel came over after her shift to watch her own Wednesday on Kevin's laptop. I had never seen her in our building. She found her shift sheet on our whiteboard before she found a chair, put on the reading glasses she wears on a cord, and read it through as if somebody else had filled it in. Then she stood behind Kevin, though he had pulled a chair out for her.

The box was in its corner above us. It still held the sentence, and "Owner:" with Linda's empty line after it, and under those Kevin's note about a restart. People had been writing round that blank for two months.

Kevin played the morning and read the numbers out as they changed. "Four cars at 47.5. A fifth asks for 50, and all five get 38. At 08:15 Northgate asks for 40 back, and each of them drops to 30."

Rachel said nothing, and I took that for admiration.

"That's not what I did."

"Then it's wrong." He already had a hand on the keyboard.

"Leave it." She took the glasses off. "I paused cars. Off, not down. I have two hands. To turn five cars down I have to get to every one of them. If nobody has to walk, they all come down in the same second, and that's the right answer. Don't copy me."

I wrote that down. I don't know why. Nobody in the room was going to forget it.

"Buses first, though," she said. "That's the contract."

"It's in. Fleet, then public."

"Show me with the yard full."

She told him what to put in it, bay by bay, as if she could see it from where she stood. A bus came in, and its charger wouldn't run on as little as was left, so it waited. Then a car pulled into a public bay, wanting less. Kevin ran it. On the screen the car was charging and the bus was waiting.

"He's gone ahead of my bus. The bus has a route to run. The car has a driver who can go and find a coffee."

"It did what I wrote," Kevin said. "That isn't a defense."

She had been in the room twenty minutes. He changed the loop while she watched, and kept her yard as a test.

I was at the box by then, with a finger on his line about a restart. "It doesn't have to keep who got what. After a restart it can work the shares out again. Arithmetic doesn't change."

"I changed it four minutes ago. And on Friday you told me a replay doesn't get to check anything. If the rule told five chargers 30, write down 30. Record what was granted."

"That was my argument."

"It was a good one. I kept it."

I had waited since September for Kevin to tell me I'd been right about something. I hadn't pictured it arriving as a correction, and I stood there with my finger on the board, absurdly pleased.

Then I picked up a marker and looked at Kevin, since it was his box. He was typing. So after "Owner:" I wrote `SitePowerBudget`, and beside it, smaller, "one per site". I erased nothing. That made three people's handwriting in the corner, and mine was the worst.

Rachel came round Kevin's desk to read it. "So that's not me any more."

"Tomorrow morning it's you," Kevin said. "This runs on my laptop."

She nodded as if he had told her the time, and went home.

On Wednesday Janet came down before I had my coat off and walked straight to the corner. "There's a name in it. So it's done."

I had imagined her saying the first half of that.

"It's written," I said. "It runs when Kevin presses a key."

Kevin pressed it. "566."

"566 what?"

"Tests."

"I couldn't put 184 in front of the board either." She kept her eyes on the box. "What would it take to have that running at the depot before the review?"

I answered before Kevin could. "More than the two weeks we have. And then there's nothing left to prove it right with. Rachel found a car getting ahead of a bus in twenty minutes. I want to know what else is in there before a charger does what it says."

"So I stand in front of Northgate with a rule that has never touched a charger."

"With a rule you can show them is right."

She looked at the sentence, and at the name after it. "Then prove it."

"For the record," Kevin said, "Northgate will ask where it runs."

"I'll tell them whose choice it was."

She went back up without saying whose. Kevin pressed the key again. It still said 566.

On Sunday at six the phone rang, and I let it ring twice.

"It's your dad."

He said there was snow on the pass, and that the plows had been over it twice since Friday. I knew why he was keeping count, and I told him about the rule instead.

It had an owner now, I said. One for each site, one thing that decides what every charger gets, and nothing else is allowed to. I had been saving it for him since Tuesday. It sounded smaller in my kitchen than it had on the whiteboard.

"Where's it live."

"On Kevin's laptop."

"That the fellow who built the old one."

"Yes."

He didn't say anything to that. I had started on why it was all right when he went on.

"We hung tags," he said. "You open a switch to work a line, you hang your tag on it. The man who hung it is the only man who takes it off. I had mine on a switch one time and a fellow walked up to close it, because the board at dispatch said that line was clear. He got to within a few feet."

I waited for the rest. In all the suppers I ate in that house I had never heard this one, and I wanted to know what had stopped the man. He didn't say. That was the story, and he had told it.

"So this Kevin's got the tag," he said.

I started to say that nobody had it, and then that Rachel did, and I was no further than "Well" when the bedroom extension clicked.

"Emily, what time on Thursday?"

I had meant to tell them on Tuesday. Then on Friday. I looked at the insulator on the windowsill.

"I'm not coming. The review is a week from Thursday."

Nobody said anything. I could hear the cord of the wall phone stretch.

"I'll let you two talk," my mother said, and for once she hung up.

:::

## 7.8 The SitePowerBudget aggregate and the fair-share allocator

The depot's 200 kW grid connection, less a 10 kW safety margin, leaves 190 kW. Four cars get 47.5 kW each; when a fifth asks for 50 kW, all five get 38 kW. When the grid operator asks the site to shed 40 kW, each drops to 30 kW. Fleet vehicles come before public drivers by contract.

### The idea: an invariant, and a mechanism to keep it

The true invariant: the sum of allocations never exceeds the **effective capacity**, the grid connection limit minus the active curtailment minus the safety margin. Each allocation also stays within its connector's minimum and maximum; a request below the minimum is raised to it.

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Domain/Budgets/SitePowerBudgetState.cs @ ch07-s08
/// <summary>
/// Grid connection limit minus active curtailment minus safety margin; never below zero,
/// however deep the curtailment.
/// </summary>
public Power EffectiveCapacity =>
    Site.ConfiguredCapacity > Curtailment ? Site.ConfiguredCapacity - Curtailment : Power.Zero;
```

*Max-min fairness* gives every request as much as possible without taking from one that has less. Bertsekas and Gallager's [*Data Networks*](https://web.mit.edu/dimitrib/www/datanets.html) (2nd ed., 1992, ch. 6 "Flow Control", section 6.5.2 "Max-Min Flow Control", pp. 524–527) [computes it](https://web.mit.edu/dimitrib/www/Flow_Control_Data_Nets.pdf) by raising every rate together from zero until some are saturated, then raising the rest. [Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 15 "Distillation", section "Cohesive Mechanisms") calls this a **Cohesive Mechanism**: an algorithm that serves the model but can be stated, tested and replaced on its own. So the allocator is a separate class that knows nothing about sessions, events or actors.

### The code: admission with a labeled break, then water-filling

`FairShareAllocator` has two steps. **Admission** takes fleet requests, then public ones, each class in arrival order, and admits each at its minimum while that fits:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Domain/Budgets/FairShareAllocator.cs @ ch07-s08
public static ImmutableArray<PowerAllocation> Allocate(
    Power capacity, IReadOnlyList<AllocationRequest> requests)
{
    var levels = new Power?[requests.Count];
    var unallocated = capacity;
    var classes = Enumerable.Range(0, requests.Count)
        .GroupBy(index => Rank(requests[index].Priority))
        .OrderBy(priorityClass => priorityClass.Key)
        .Select(priorityClass => priorityClass.ToArray())
        .ToArray();

    admission:
    foreach (var priorityClass in classes)
    {
        foreach (var index in priorityClass)
        {
            if (requests[index].MinPower > unallocated)
            {
                break admission;
            }

            levels[index] = requests[index].MinPower;
            unallocated -= requests[index].MinPower;
        }
    }

    foreach (var priorityClass in classes)
    {
        unallocated = Fill(requests, levels, priorityClass, unallocated);
    }
    // ...
}
```

The first request whose minimum does not fit stops admission for everyone behind it, in its class *and* every lower one, so no request overtakes an earlier one. C# 15's labeled `break` does this; a plain `break` would leave only the inner loop and let a small public request overtake a waiting fleet bus.

**Water-filling** then pours what is left into the admitted requests, fleet first. Within a class everyone rises by the smaller of an even share and the smallest remaining headroom, until each request is full or the power runs out:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Domain/Budgets/FairShareAllocator.cs @ ch07-s08
while (rising.Count > 0)
{
    var share = Power.FromWatts(decimal.Floor(unallocated.Watts / rising.Count));
    var raise = rising
        .Select(index => requests[index].MaxPower - levels[index]!.Value)
        .Append(share)
        .MinBy(power => power.Kilowatts);
    if (raise == Power.Zero)
    {
        break;
    }

    foreach (var index in rising)
    {
        levels[index] += raise;
    }

    unallocated -= Power.FromWatts(raise.Watts * rising.Count);
    rising.RemoveAll(index => levels[index] >= requests[index].MaxPower);
}
```

With 100 kW and requests capped at 10, 50 and 50 kW, everyone rises to 10, then the other two to 45. Shares are rounded down to whole watts, so rounding cannot break the invariant: three requests sharing 200 kW get 66.666 kW each, 199.998 kW in all. The code uses `MinBy` because `Min()` would throw: the unit types do not implement `IComparable`.

```mermaid
flowchart LR
    Cmd["RequestAllocation"] --> Req["AllocationRequests: clamped to min and max"]
    Req --> Adm["Admission: fleet, then public, stop at first misfit"]
    Adm --> Fill["Water-filling per class, whole watts"]
    Fill --> Table["Allocation table"]
    Table --> Dec["AllocationDecision.Of"]
    Dec --> Ev1["AllocationGranted or AllocationQueued"]
    Table --> Ev2["AllocationsRebalanced, if others moved"]
```

The diagram follows one request. An in-process union, `AllocationDecision(Granted, Reduced, Queued)`, reads the new request's row: `Granted` at its maximum, `Reduced` below it, `Queued` with no allocation. The first two become `AllocationGranted`, the last `AllocationQueued`. If any other allocation moved, `AllocationsRebalanced` records the whole table, as for the fifth car.

A curtailment is a fact from the grid: recorded, never refused, then followed by a rebalance:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Domain/Budgets/SitePowerBudget.cs @ ch07-s08
(Configured site, ApplyCurtailment same) when site.Curtailment == same.Reduction =>
    NoChange,
(Configured site, ApplyCurtailment curtail) => Accept(
    [
        new CurtailmentApplied(curtail.SiteId, curtail.Reduction),
        .. Rebalance(site with { Curtailment = curtail.Reduction }),
    ]),
```

When the admitted minimums no longer fit, the rebalance leaves the last sessions out of the table, which queues them again.

### Recorded, never recomputed

A new allocator version must not change what the chargers were already told, so every allocation is recorded, never recomputed on replay: `Evolve` applies `AllocationsRebalanced` by replacing the table.

### Consequences: the hot aggregate

Every request, release and curtailment runs the allocator over every open request at the site, and `AllocationsRebalanced` carries one entry per admitted request. That is nothing for a dozen connectors, but a large depot's shift change brings 300 buses, with every command queued behind one mailbox. A test shows the invariant holds at that scale; whether the mailbox keeps up must be measured (section 15.8).

> **Try it**
>
> ```bash
> git checkout ch07-s08
> git diff ch07-s07 ch07-s08 --stat
> git diff ch07-s07 ch07-s08 -- src/SiteEnergy/Ohmline.SiteEnergy.Domain/Budgets/FairShareAllocator.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `24 files changed, 1187 insertions(+), 5 deletions(-)`. The test run reports `total: 566`, `failed: 0`, with 42 new tests in `Ohmline.SiteEnergy.Domain.Tests`: 13 in `FairShareAllocatorTests` and 29 cases in `SitePowerBudgetTests`.

## 7.9 Vernon's four rules in Ohmline

**Model true invariants in consistency boundaries.** Each invariant needs only one aggregate's state; no decider asks another anything.

**Design small aggregates.** The charge point holds one state per connector, the session two readings, the site budget its open requests and one table, as small as its invariant allows; history lives in the journal.

**Reference other aggregates by identity.** States and events hold ids such as `SiteId` and `SessionId`, never an `IActorRef`, which names one incarnation of an actor and is meaningless after a restart or a shard rebalance (Chapter 12).

**Use eventual consistency outside the boundary.** A session and its power allocation sit in separate aggregates:

```mermaid
flowchart LR
    CP["ChargePoint OHM-SLC-0042"] -- "SessionId, TokenUid" --> CS["ChargingSession"]
    CS -- "SiteId, ConnectorId" --> SPB["SitePowerBudget slc-depot"]
    CS -- "TokenUid" --> IT["IdToken"]
    CS -. "SessionEnded" .-> POL["ReleaseOnSessionEnded"]
    POL -. "ReleaseAllocation" .-> SPB
    POL -. "UnlockFromSession" .-> IT
```

Solid arrows are identities held in state or events; dotted arrows are later reactions. When a session ends, a policy (section 8.5) releases its allocation moments later. Until then the budget may hold power for a departed car. That is safe and the business accepts it, so it is not a true invariant.

> **Anti-pattern: anemic actor and logic in Receive.** Section 4.5 showed the anemic half: an actor that stores `SetConnectorStatus` has no rules, because its sender decided. The mirror image writes rules inside `Receive<T>` lambdas, between `Persist`, `Sender.Tell` and logging, where only an actor system can test them and the next handler forgets a check. The deciders here receive intentions such as `OccupyConnector`, and each has one table to read and test without Akka.NET; section 10.10 shows the branch that breaks this.

> **Anti-pattern: one actor per database row.** An actor per connector would spread rule 1 of the charge point over several mailboxes. Section 6.6 kept the connector a record; the decision table of section 7.4 is why that matters.

Before adding a field to a state, name the invariant that needs it. If none does, it belongs in a read model (Chapter 13) or another aggregate's events.

## Summary

- An aggregate is a boundary around invariants that must hold after every decision; on the Aggregate Design Canvas, throughput is a mailbox rate and size a snapshot cadence.
- Commands are refusable requests and events are facts that include what the decision computed; both are closed hierarchies, and a test keeps unions out of them.
- A state union whose cases carry only valid data removes whole classes of checks; a `null` arm, never a discard, guards against the default.
- `Decide` is a decision table over pairs of state and command; the compiler names any missing pair, and time arrives in a `DecisionContext`.
- `Evolve` is total, deterministic and never validates, so recovery is a fold; anything non-deterministic, from an expiry to an allocation table, is decided once and recorded.
- One static-member interface, `IDecider`, gives every aggregate one shape; facts a device reports are recorded rather than refused, and repeats are absorbed by state.
- The fair-share allocator is a pure Cohesive Mechanism whose results are recorded, never rerun, and whose cost makes the site budget the hot aggregate to measure.

## DDD canon covered

Aggregates and Vernon's 4 rules; Invariants; Aggregate Design Canvas; Factories; Domain Events; Entities; Supple design: Declarative Design; Supple design: Side-Effect-Free Functions; Supple design: Established Formalisms; Distillation (Cohesive Mechanisms); Event Sourcing; Idempotency and delivery semantics; Functional core / actor shell; Anti-pattern catalog.

## Exercises

1. **Reflect.** In `ChargePoint.Decide`, the "same token" row comes before the "expired" row, so a driver who reserves again after their reservation has expired gets `NoChange` and an expired reservation. Should that renew the hold instead? Weigh what the driver expects, drivers waiting for the connector, the `ExpireReservation` timer that may not have fired yet, and the extra event in the journal.
2. **Reflect.** The session's `Evolve` ends in a catch-all row over every state, while the charge point's `Next` lists every event. Which would you choose for the site power budget, and why? Weigh a short `Evolve`, the build errors a new event should cause, and what happens each time the aggregate gains an event type.
3. **Extend.** Starting from `ch07-s07`, write a test in `ChargingSessionTests` in which the first meter value has a higher register but is measured 30 s before the session's `StartedAt`. Expect `MeterAnomalyDetected`: the start reading is stamped with the context's time, later readings with the charger's clock. Then propose a change to `StartSession` that removes the anomaly, and make the test describe the behaviour you want.
4. **Break it.** At `ch07-s08`, add `public sealed record Emergency : PriorityClass;` to `PriorityClass.cs` and build. Expect `error CS8509` in `FairShareAllocator.Rank`, naming `Emergency` as not covered: a new priority class does not compile until it is ranked.
5. **Break it.** At `ch07-s08`, replace `break admission;` with `break;` in `FairShareAllocator.cs` and build. Expect `error CS0164: This label has not been referenced`. Remove the label too and run the tests: exactly one fails, `Given_a_fleet_request_that_does_not_fit_then_no_public_request_overtakes_it`, because a public request now overtakes a waiting fleet one.
