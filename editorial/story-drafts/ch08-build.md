# Chapter 8. Domain Events, Services, Policies and Supple Design

> **In this chapter you will:**
>
> - stamp every event with the command that caused it and the time it was decided, in one place per decider;
> - model tariffs as versioned data, a Knowledge Level, and lock a snapshot of one version into each session;
> - price a session with a pure domain service whose breakdown always adds up to its total;
> - write one business rule as a C# pattern and as a composable specification, and say which fits where;
> - turn "whenever X, then Y" policies into pure functions that return intents in Charging's own words;
> - split a state during a refactoring, let the compiler find what it touches, and price charges correctly through daylight-saving changes.

> **Starting point:** `ch07-s08`, the three deciders and the fair-share allocator of Chapter 7.
>
> ```bash
> git checkout ch07-s08
> ```

## 8.1 Domain events as facts experts care about

### The idea: a fact, its inputs, its cause and its time

Evans's [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=20) (2015, "Domain Events", p. 13) defines **domain events**: "Something happened that domain experts care about." Its name is past tense and in the ubiquitous language (`ChargingSuspended`, never `SessionUpdated`): a fact cannot be refused.

An event carries the *inputs of the decision*, not the resulting state, which would make consumers diff states and couple them to the aggregate's private shape. Granularity follows the experts' sentences: "the car stopped charging" is a fact, "the spend-cap check passed" interests nobody, "the session changed" is too coarse to act on.

Every event also records its time and its cause. [Vernon](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (*Implementing Domain-Driven Design*, 2013, ch. 8 "Domain Events") gives each event an occurrence time, the `occurredOn()` of the [`DomainEvent` interface](https://github.com/VaughnVernon/IDDD_Samples/blob/master/iddd_common/src/main/java/com/saasovation/common/domain/model/DomainEvent.java) in his samples; here it comes from the `DecisionContext`, never a clock read. The **causation** is the id of the command that caused the event. The *sender* creates this **command id**, a version 7 Guid, so a retry carries the same id and can be recognized (section 12.6).

### The code: stamp once, after the table

Tag `ch08-s01` adds `CommandId` to the shared kernel as the first positional member of every command base. Event bases get a body:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/SessionEvent.cs @ ch08-s01
public closed record SessionEvent(SessionId SessionId)
{
    /// <summary>The command that caused this event: its causation.</summary>
    public CommandId CommandId { get; init; }

    /// <summary>When it happened: the time of the decision, from its context.</summary>
    public DateTimeOffset OccurredAt { get; init; }
}
```

So that no row can forget them, each public `Decide` wraps the old table, now `DecisionTable`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch08-s01
public static Result<ImmutableArray<SessionEvent>, SessionError> Decide(
    SessionState state, SessionCommand command, DecisionContext context) =>
    DecisionTable(state, command, context).Map(events => Stamp(events, command, context));
// ...
private static ImmutableArray<SessionEvent> Stamp(
    ImmutableArray<SessionEvent> events, SessionCommand command, DecisionContext context) =>
    [.. events.Select(@event =>
        @event with { CommandId = command.CommandId, OccurredAt = context.Now })];
```

`with` on the closed base keeps the leaf type. `OccurredAt` replaces every per-event time except `MeterValueRecorded.MeasuredAt`, when the *charge point* measured, and `ConnectorReserved.ExpiresAt`, a decision about the future.

### Consequences

`Given_the_same_command_in_the_same_state_and_context_then_the_events_are_equal` tests determinism by deciding twice.

> **Note:** this section changed the shape of every event. That is free only because nothing has been written to a journal yet; from Chapter 10 on, such a change is a schema evolution (Chapter 20).

> **Try it**
>
> ```bash
> git checkout ch08-s01
> git diff ch07-s08 ch08-s01 --stat
> git diff ch07-s08 ch08-s01 -- src/Charging/Ohmline.Charging.Domain/Sessions
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `21 files changed, 525 insertions(+), 208 deletions(-)`. The test run reports `total: 573`, `failed: 0`; the new `DomainEventTests` include `Given_a_decision_with_two_events_then_each_records_the_command_and_the_time`.

## 8.2 Tariffs as a Knowledge Level

Prices must change without a release, yet a driver keeps the price that applied at plug-in (hotspot H9).

### The idea: rules as data, one level up

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 16 "Large-Scale Structure", section "Knowledge Level") borrows the **Knowledge Level** from Martin Fowler's [*Analysis Patterns*](https://martinfowler.com/books/ap.html) (1997; see ch. 2 "Accountability", section "Accountability Knowledge Level"). The [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=58) (p. 51) defines it as "A group of objects that describe how another group of objects should behave." The *operational level* is what happens; the *knowledge level* is editable data about how it may behave. A new band is new data; a new *kind* of rule is a code change.

A tariff is a versioned list of **tariff components**: a published version never changes, a revision makes the next one, and a session copies the version in force when it starts, its **tariff snapshot**. The components form a closed record hierarchy, not a union: a tariff is persisted inside `SessionStarted`, and ADR 0003 keeps unions out of anything persisted. A switch over the hierarchy is just as exhaustive.

### The code: components, versions and the snapshot

Tag `ch08-s02` adds the component types:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Contracts/TariffComponent.cs @ ch08-s02
public closed record TariffComponent;

/// <summary>
/// A price per kWh delivered. With a band it applies only inside the band; without one it
/// applies whenever no band of an energy rate does.
/// </summary>
public sealed record EnergyRate(Money PricePerKwh, TimeOfUseBand? Band = null) : TariffComponent;

/// <summary>A price per minute of charging, with or without a band, like an energy rate.</summary>
public sealed record TimeRate(Money PricePerMinute, TimeOfUseBand? Band = null) : TariffComponent;

/// <summary>A fixed amount for starting a session.</summary>
public sealed record SessionFee(Money Amount) : TariffComponent;

/// <summary>
/// A price per minute that the car stays plugged in after it has stopped charging, once the
/// grace period is over.
/// </summary>
public sealed record IdleFee(Money PricePerMinute, TimeSpan GracePeriod) : TariffComponent;
```

A **time-of-use (TOU) band** is a named window of the site's wall-clock time. A band that ends before it starts, such as 22:00 to 06:00, runs past midnight.

`Tariff.TryCreate` requires non-negative amounts in the tariff's currency, at most one session fee and one idle fee, a time zone that exists, and no overlapping bands for one kind of rate. Two members make versions and snapshots:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Domain/Tariff.cs @ ch08-s02
/// <summary>The next version, with new rules. This version stays as it was.</summary>
public Result<Tariff, ValidationError> Revise(
    IEnumerable<TariffComponent> components, Money? priceCap) =>
    TryCreate(TariffId, Version + 1, Currency, components, priceCap, Rounding, TimeZoneId);

/// <summary>The copy a session keeps: this version, as it is now, for good.</summary>
public TariffSnapshot Snapshot() =>
    new(TariffId, Version, Currency, Components, PriceCap, Rounding, TimeZoneId);
```

`StartSession` and `SessionStarted` now carry a snapshot:

```mermaid
flowchart LR
    subgraph Knowledge["Knowledge level (Tariffs)"]
        V2["Tariff slc-standard v2"] -- Revise --> V3["Tariff slc-standard v3"]
    end
    V3 -- "Snapshot()" --> Snap["TariffSnapshot v3"]
    subgraph Operational["Operational level (Charging)"]
        Start["StartSession"] --> Started["SessionStarted"]
    end
    Snap --> Start
    Started -- "at the end" --> Price["PriceCalculator (8.3)"]
```

The session holds a copy, not a reference, so no later version reaches it.

### Where the types live

The component types and the snapshot live in `Ohmline.Tariffs.Contracts`, because a context reaches another only through its contracts. A contracts project may therefore reference another context's contracts.

So Charging cannot call the price calculator of section 8.3, which lives in `Tariffs.Domain`. For the spend cap, `SessionTerms.CostOf` estimates high instead: every kWh at the snapshot's highest energy rate, plus the session fee. It omits time rates and idle fees, so a session can still cost more than its hold; policy P6 of the settle-session board (section 4.3) then records a debt.

### Consequences

`SessionStarted` is now large; in return, a session can be priced and audited years later without asking Tariffs for the old version.

> **Try it**
>
> ```bash
> git checkout ch08-s02
> git diff ch08-s01 ch08-s02 --stat
> git diff ch08-s01 ch08-s02 -- src/Tariffs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `21 files changed, 651 insertions(+), 36 deletions(-)`. The test run reports `total: 601`, `failed: 0`, including 27 tests in the new `Ohmline.Tariffs.Domain.Tests`, among them `Given_a_snapshot_taken_before_a_revision_then_the_revision_does_not_touch_it`.

## 8.3 Domain services: the price calculator

The domain primer's charge costs USD 16.59: 27.6 kWh at USD 0.42 (USD 11.59 rounded), a USD 1.00 session fee and ten idle minutes at USD 0.40. The session lacks the rules, and the tariff lacks the readings, so pricing belongs to neither.

### The idea: an operation that belongs to no object

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 5 "A Model Expressed in Software", section "Services") calls such an operation a **domain service**: it is a domain concept that is "not a natural responsibility of an entity or value object" ([*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=21), "Services", p. 14), its interface is defined in terms of other model elements, and it is stateless. Pricing is also a Cohesive Mechanism (section 5.8).

In a functional core it is a pure function that *decides with the data it was given*. Anything that does I/O, such as a TallyPay card check, is not a domain service: it belongs in the shell as a port (section 15.4), and its result enters as a command or event. An aggregate actor with an injected HTTP client waits on the network mid-decision; a "service actor" that every aggregate asks becomes a god object.

### The code: one line per component

At tag `ch08-s03`, `SessionUsage` holds the idle time and the metered intervals between readings. The entry point is `Price`:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Domain/Pricing/PriceCalculator.cs @ ch08-s03
/// <summary>
/// Prices a session: a domain service, because pricing is an operation of the domain that
/// belongs to no entity. It is a pure function of the data it is given. It reads no clock, asks
/// no tariff book and calls no service: whoever needs a price brings the tariff snapshot and the
/// usage (section 8.3).
/// </summary>
public static class PriceCalculator
{
    /// <summary>
    /// One line per component of the tariff that applies, in the tariff's order: energy and
    /// time are split across the time-of-use bands in site-local time, minute by minute. Each
    /// line is rounded once with the tariff's rounding policy, then the price cap applies.
    /// </summary>
    public static PriceBreakdown Price(TariffSnapshot tariff, SessionUsage usage)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(tariff.TimeZoneId);
        var portions = usage.Intervals
            .SelectMany(interval => Portions(interval, tariff, zone))
            .ToList();

        var lines = tariff.Components
            .SelectMany(component => Lines(component, portions, usage))
            .Select(line => line with { Amount = tariff.Rounding.Round(line.Amount) });

        return Capped(new PriceBreakdown(tariff.Currency, [.. lines]), tariff.PriceCap);
    }
```

`Portions` cuts intervals at whole UTC minutes, assigns each piece to the bands of its local time, and shares energy in proportion to time. Each component yields at most one line:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Domain/Pricing/PriceCalculator.cs @ ch08-s03
private static IEnumerable<PriceLine> Lines(
    TariffComponent component, IReadOnlyList<Portion> portions, SessionUsage usage) =>
    component switch
    {
        EnergyRate rate => portions.Where(portion => portion.EnergyRate == rate)
            .Sum(portion => portion.KilowattHours) is var kWh and > 0m
            ? [new EnergyCharge(rate.Band, new Energy(kWh), rate.PricePerKwh,
                rate.PricePerKwh * kWh)]
            : [],
        TimeRate rate => portions.Where(portion => portion.TimeRate == rate)
            .Aggregate(TimeSpan.Zero, (time, portion) => time + portion.Length) is var time
            && time > TimeSpan.Zero
            ? [new TimeCharge(rate.Band, time, rate.PricePerMinute,
                rate.PricePerMinute * Minutes(time))]
            : [],
        SessionFee fee => [new SessionFeeCharge(fee.Amount)],
        IdleFee fee => WholeMinutes(usage.Idle - fee.GracePeriod) is var minutes and > 0
            ? [new IdleFeeCharge(minutes, fee.PricePerMinute, fee.PricePerMinute * minutes)]
            : [],
    };
```

The switch has no discard, so a new kind of component stops compilation. Only whole idle minutes after the grace period count: with 15 minutes' grace, 15.9 minutes cost nothing and 16 cost one minute's fee. Each line is rounded, not the total; a cap that takes effect is a negative `PriceCapApplied` line. `PriceBreakdown.Total` is computed from the lines, so receipts always add up.

### Consequences

CsCheck properties confirm that band splitting conserves energy within 10⁻⁹ kWh, lines are whole cents, and the total never passes the cap.

> **Try it**
>
> ```bash
> git checkout ch08-s03
> git diff ch08-s02 ch08-s03 --stat
> git diff ch08-s02 ch08-s03 -- src/Tariffs/Ohmline.Tariffs.Domain/Pricing
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `10 files changed, 441 insertions(+), 8 deletions(-)`. The test run reports `total: 616`, `failed: 0`; `Given_the_primers_charge_then_it_costs_16_dollars_59` is among the new tests.

## 8.4 Specifications: as classes and as patterns

Take the rule "A session needs a hold on the driver's card unless its tariff charges nothing." Copied as an `if` wherever it is needed, it drifts.

### The idea: a predicate with a name

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 9 "Making Implicit Concepts Explicit", section "Specification") introduces the **Specification**, developed with Martin Fowler in their [1997 paper *Specifications*](https://martinfowler.com/apsupp/spec.pdf): a predicate object that says whether a candidate satisfies a business rule. Its uses are *selection*, *validation* and *building to order*; Ohmline needs the first two. Specifications combine with `And`, `Or` and `Not` (the paper's Composite Specification; Evans, ch. 10, "Extending Specifications in a Declarative Style").

In C#, a pattern in a static method is already a named, type-checked predicate. Add an `ISpecification<T>` object only when the rule must be a *value*: passed along, combined at run time, logged or compared.

### The code: the rule once, two forms

Tag `ch08-s04` adds `ISpecification<in T>`, with one member, `IsSatisfiedBy`, and three combinators, records that compare by value and print readably:

```csharp
// File: src/Ohmline.SharedKernel/Specifications/Specification.cs @ ch08-s04
public static class Specification
{
    extension<T>(ISpecification<T> specification)
    {
        public ISpecification<T> And(ISpecification<T> other) =>
            new AndSpecification<T>(specification, other);

        public ISpecification<T> Or(ISpecification<T> other) =>
            new OrSpecification<T>(specification, other);

        public ISpecification<T> Not() => new NotSpecification<T>(specification);
    }
}
```

Each rule is written once, as a pattern:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/Specifications.cs @ ch08-s04
public static class SessionPredicates
{
    // ...
    public static bool IdleFeeApplies(SessionState session, DateTimeOffset at) =>
        session is Suspended { Since: var since, Terms.Tariff.Components: var components }
        && components.OfType<IdleFee>().SingleOrDefault() is { GracePeriod: var grace }
        && at >= since + grace;

    // ...
    public static bool RequiresPreAuthorization(StartSession start) =>
        start.Tariff.Components.Any(component => component is not (
            EnergyRate { PricePerKwh.Amount: 0m }
            or TimeRate { PricePerMinute.Amount: 0m }
            or SessionFee { Amount.Amount: 0m }
            or IdleFee { PricePerMinute.Amount: 0m }));

    // ...
    public static bool EndedWithoutEnergy(IReadOnlyList<SessionEvent> history) =>
        history is [SessionStarted, .., SessionEnded { EnergyDelivered.KilowattHours: 0m }];
}
```

`EndedWithoutEnergy` serves policy P7: a session that delivered nothing has its hold voided, not captured. A list pattern allows one slice (`CS8980` otherwise), so it tests a history's ends, not its middle.

The specification records `IdleFeeApplies(DateTimeOffset At)` and `RequiresPreAuthorization` wrap these predicates and combine at run time, here to find idle fees that start within five minutes:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/Sessions/SpecificationTests.cs @ ch08-s04
[Fact]
public void Given_sessions_at_the_depot_then_a_router_finds_those_whose_idle_fee_starts_soon()
{
    var now = Full.AddMinutes(12);
    ISpecification<SessionState> startsWithinFiveMinutes =
        new IdleFeeApplies(now.AddMinutes(5)).And(new IdleFeeApplies(now).Not());
    SessionState[] depot =
    [
        Session("active", WithIdleFee),
        Session("suspended", WithIdleFee),
        Session("suspended", WithIdleFee, suspendedAt: Full.AddMinutes(-10)),
        Session("suspended", WithIdleFee, suspendedAt: Full.AddMinutes(10)),
    ];

    depot.Where(startsWithinFiveMinutes.IsSatisfiedBy).ShouldBe([depot[1]]);
}
```

### Where each form fits

| Need | Pattern predicate | Specification object |
|---|---|---|
| A guard inside `Decide` or `Evolve` | Yes, a plain call | Rarely |
| A filter in a projection or router | Through a lambda | Yes |
| Rules combined at run time | No | Yes |
| Logging or comparing the rule | No | Yes |
| Exhaustiveness checking | Only in a switch expression | No |

An `is` pattern is not checked for exhaustiveness: if the state union gains a case, `session is Suspended {...}` still compiles and answers `false` for it.

### Consequences

`ISpecification<in T>` is contravariant, so a rule about every `SessionEvent` applies to each kind of event.

> **Try it**
>
> ```bash
> git checkout ch08-s04
> git diff ch08-s03 ch08-s04 --stat
> git diff ch08-s03 ch08-s04 -- src/Charging/Ohmline.Charging.Domain/Sessions/Specifications.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 320 insertions(+)`. The test run reports `total: 636`, `failed: 0`, among them `Given_sessions_at_the_depot_then_a_router_finds_those_whose_idle_fee_starts_soon`.

## 8.5 Policies: 'whenever X then Y' as pure reactions

Some reactions belong to no aggregate: when a session ends, release its power (P1) and unlock its token (P5).

### The idea: an event in, intents out

Brandolini's EventStorming writes a **policy** as ["Whenever \[Event\] then \[Command\]"](https://speakerdeck.com/ziobrando/1-million-orange-stickies-later-devoxx-poland-2024?slide=62) (talk *1 Million Orange Stickies Later*, Devoxx Poland 2024, slide 62; see also [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming), ch. 14 "Process Modeling Building Blocks", "Policies"). A policy is not an invariant: an ended session and its unreleased allocation can briefly coexist, which is [Vernon's test](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_2.pdf#page=3) for keeping a rule outside the boundary ("Effective Aggregate Design", Part II, "Ask Whose Job It Is"). [Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 12 "Relating Design Patterns to the Model", section "Strategy (A.K.A. Policy)") also names the Strategy pattern **Policy**: interchangeable rules behind one interface, here `ISessionPolicy`. Both meanings fit a pure function `React(event) -> intents`.

Another context's commands may need fields Charging lacks, and change with that team's contract. So policies return **intents**, records in Charging's own words that the shell translates into commands (section 15.1). Intents are never persisted, so they can form a union.

### The code: four intents, three policies

Tag `ch08-s05` adds `Charging.Domain/Policies`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Policies/ChargingIntent.cs @ ch08-s05
public union ChargingIntent(
    ChargingIntent.ReleaseSiteAllocation,
    ChargingIntent.UnlockToken,
    ChargingIntent.StopCharging,
    ChargingIntent.WarnOfIdleFee)
{
    /// <summary>The site's power budget can give this connector's power to the others.</summary>
    public sealed record ReleaseSiteAllocation(
        SiteId SiteId, ConnectorId ConnectorId, SessionId SessionId);

    /// <summary>The token may start another session.</summary>
    public sealed record UnlockToken(TokenUid TokenUid, SessionId SessionId);

    /// <summary>The charge point should stop delivering energy to this session.</summary>
    public sealed record StopCharging(SessionId SessionId);

    /// <summary>Tell the driver when the idle fee will start and what it costs a minute.</summary>
    public sealed record WarnOfIdleFee(
        SessionId SessionId, DateTimeOffset StartsAt, Money PricePerMinute);
}
```

The simplest policy needs only the event:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Policies/ReleaseOnSessionEnded.cs @ ch08-s05
public sealed class ReleaseOnSessionEnded : ISessionPolicy
{
    public ImmutableArray<ChargingIntent> React(SessionEvent @event) => @event switch
    {
        SessionEnded ended =>
        [
            new ChargingIntent.ReleaseSiteAllocation(
                ended.SiteId, ended.ConnectorId, ended.SessionId),
            new ChargingIntent.UnlockToken(ended.TokenUid, ended.SessionId),
        ],
        _ => [],
    };
}
```

`SpendCapPolicy` turns `SpendCapReached` into `StopCharging`. On `ChargingSuspended`, `IdleFeePolicy(IdleFee Fee)`, configured by the tariff, warns that the fee starts at `OccurredAt` plus the grace period. `SessionPolicies` is a policy made of policies:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Policies/SessionPolicies.cs @ ch08-s05
public static SessionPolicies For(SessionTerms terms) => new(
[
    new ReleaseOnSessionEnded(),
    new SpendCapPolicy(),
    .. terms.Tariff.Components.OfType<IdleFee>().Select(fee => new IdleFeePolicy(fee)),
]);

public ImmutableArray<ChargingIntent> React(SessionEvent @event) =>
    [.. policies.SelectMany(policy => policy.React(@event))];
```

This is where each part runs:

```mermaid
flowchart LR
    Decide["ChargingSession.Decide"] --> Events["SessionEnded, SpendCapReached, ChargingSuspended"]
    Events --> React["SessionPolicies.React"]
    React --> Intents["ChargingIntent values"]
    Intents -. "shell (15.1)" .-> SE["Site Energy: ReleaseAllocation"]
    Intents -. "shell (15.1)" .-> DA["Driver Accounts: unlock the token"]
    Intents -. "shell (15, 16)" .-> GW["Device Gateway: remote stop"]
```

Solid arrows are pure functions; dotted ones, the shell's work. Policies react to persisted events, never inside `Decide`, so a failed release cannot undo a session's end.

### Consequences

A one-event policy can run in a journal subscriber: choreography. A chain with memory and deadlines needs a process manager (Chapter 15). A restarted subscriber may see an event twice, so receivers must be idempotent, using each intent's session id.

> **Try it**
>
> ```bash
> git checkout ch08-s05
> git diff ch08-s04 ch08-s05 --stat
> git diff ch08-s04 ch08-s05 -- src/Charging/Ohmline.Charging.Domain/Policies
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 244 insertions(+)`. The test run reports `total: 643`, `failed: 0`; `Given_the_policies_of_a_session_then_its_history_causes_the_intents_in_order` replays the primer's charge and gets `WarnOfIdleFee`, `ReleaseSiteAllocation` and `UnlockToken`, in that order.

## 8.6 Refactoring toward deeper insight: who suspended the charge?

At `ch08-s05` a curtailment pause wrongly starts the idle fee (hotspot H2).

### The idea: a split along the domain's contour

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) devotes Part III to **Refactoring Toward Deeper Insight**: refactorings driven by better understanding of the domain, not code smells (in the [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=15)'s words, p. 8, "Refactoring can also be motivated by an insight into the domain"), often triggered by an expert's phrase that the model cannot say (ch. 9, "Listen to Language"). Here it is "suspended by the EV" versus "suspended by the charger", which charge points already report, in the style of OCPP 1.6J, as the statuses `SuspendedEV` and `SuspendedEVSE` of a [`StatusNotification`](https://github.com/mobilityhouse/ocpp/blob/master/ocpp/v16/schemas/StatusNotification.json).

With a flag inside `Suspended`, every rule must remember to read it. The pauses differ in what is billable, so they are different states. [Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) calls this following the **Conceptual Contours** (2003, ch. 10 "Supple Design", section "Conceptual Contours"): the model divides where the domain divides, so a business change touches one part.

### The code: the diff is the lesson

`SuspendCharging` gains a `SuspendedBy By` field, a closed hierarchy of `ByEv` and `ByCharger`. The event `ChargingSuspended` and the state each split in two:

```diff
# git diff ch08-s05 ch08-s06 -- src/Charging/Ohmline.Charging.Domain/Sessions/SessionState.cs
@@ -7,7 +7,7 @@ namespace Ohmline.Charging.Domain.Sessions;
 /// <c>Charging</c>: a type named Charging would collide with the namespace <c>Ohmline.Charging</c>
 /// in every other namespace.
 /// </summary>
-public union SessionState(NoSession, Active, Suspended, Ended)
+public union SessionState(NoSession, Active, SuspendedByEv, SuspendedByCharger, Ended)
 {
     public static SessionState Initial { get; } = new NoSession();
 }
@@ -18,8 +18,18 @@ public sealed record NoSession;
 /// <summary>The session is running, and energy may flow.</summary>
 public sealed record Active(SessionTerms Terms, SessionMeter Meter);
 
-/// <summary>Charging is paused; the car is still plugged in.</summary>
-public sealed record Suspended(SessionTerms Terms, SessionMeter Meter, DateTimeOffset Since);
+/// <summary>
+/// The car has stopped charging and is still plugged in. Since then the driver has been idle:
+/// once the grace period is over, the idle fee applies.
+/// </summary>
+public sealed record SuspendedByEv(SessionTerms Terms, SessionMeter Meter, DateTimeOffset Since);
+
+/// <summary>
+/// The charge point has stopped charging at Ohmline's request, such as during a curtailment.
+/// The driver is waiting for Ohmline, not idle, so no idle fee applies.
+/// </summary>
+public sealed record SuspendedByCharger(
+    SessionTerms Terms, SessionMeter Meter, DateTimeOffset Since);
 
 /// <summary>Over. Only the terms and the outcome remain.</summary>
 public sealed record Ended(SessionTerms Terms, Energy EnergyDelivered, DateTimeOffset EndedAt);
```

The suspension rows of the decision table become:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch08-s06
(Active or SuspendedByCharger, SuspendCharging { By: ByEv } suspend) =>
    Accept(new ChargingSuspendedByEv(suspend.SessionId)),
(SuspendedByEv, SuspendCharging { By: ByEv }) => NoChange,
(Active or SuspendedByEv, SuspendCharging { By: ByCharger } suspend) =>
    Accept(new ChargingSuspendedByCharger(suspend.SessionId)),
(SuspendedByCharger, SuspendCharging { By: ByCharger }) => NoChange,
(SuspendedByEv or SuspendedByCharger, ResumeCharging resume) =>
    Accept(new ChargingResumed(resume.SessionId)),
```

The latest report wins: a car found full when a curtailment ends becomes `SuspendedByEv`, and its grace period starts, at that moment. Nested property patterns over the closed `SuspendedBy` count as exhaustive. The state machine is now:

```mermaid
stateDiagram-v2
    [*] --> NoSession
    NoSession --> Active: SessionStarted
    Active --> SuspendedByEv: ChargingSuspendedByEv
    Active --> SuspendedByCharger: ChargingSuspendedByCharger
    SuspendedByCharger --> SuspendedByEv: ChargingSuspendedByEv
    SuspendedByEv --> SuspendedByCharger: ChargingSuspendedByCharger
    SuspendedByEv --> Active: ChargingResumed
    SuspendedByCharger --> Active: ChargingResumed
    Active --> Ended: SessionEnded
    SuspendedByEv --> Ended: SessionEnded
    SuspendedByCharger --> Ended: SessionEnded
```

`IdleFeeApplies` and `IdleFeePolicy` now concern EV suspension only.

### How the compiler guided the change

First, adding the two cases beside `Suspended` produced two `CS8509` compiler errors, at the decision table and `Evolve`. The compiler ignored `IdleFeeApplies`, an `is` pattern, and `IdleFeePolicy`, which ends in `_ => []`.

Second, deleting `Suspended` and `ChargingSuspended` gave 19 errors (`CS0246`, `CS8121`) covering every remaining use. Exhaustiveness finds the switches; *deleting* the old case, not keeping it "for compatibility", finds the rest. `#if DEMO_COMPILE_ERRORS` reproduces the first kind of error:

```text
$ dotnet build tests/Ohmline.Charging.Domain.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
...
...(14,64): error CS8509: ... the pattern '...SuspendedByCharger' is not covered.
```

The compiler cannot help with `Evolve`'s catch-all row: a new event without its own row changes nothing. `Given_a_curtailment_and_then_a_full_car_then_the_driver_is_idle_from_when_full` guards it.

### Consequences

> **Warning:** `ChargingSuspended` could be deleted only because no journal exists yet. Once events are persisted (Chapter 10), an event type is never deleted: old `ChargingSuspended` events must stay readable and be upcast to one of the new events, a business decision about what old pauses meant, or replay of every old session fails. Chapter 20 shows how.

> **Try it**
>
> ```bash
> git checkout ch08-s06
> git diff ch08-s05 ch08-s06 --stat
> git diff ch08-s05 ch08-s06 -- src/Charging
> dotnet test --solution Ohmline.slnx
> dotnet build tests/Ohmline.Charging.Domain.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
> ```
>
> The diff shows `17 files changed, 209 insertions(+), 66 deletions(-)`. The test run reports `total: 654`, `failed: 0`, including the new case `("suspended by charger", 25, false)` in `SpecificationTests`. The last command fails with the `CS8509` above, next to Chapter 7's demonstration.

## 8.7 Time in the domain: site-local time, time-of-use and DST

In `America/Denver`, the depot's time zone, the clocks jump from 02:00 to 03:00 on 2026-03-08 and fall back from 02:00 to 01:00 on 2026-11-01.

### The idea: the instant is the truth

**Site-local time** is the wall-clock time in a site's IANA time zone. Every *instant* has exactly one local time; the reverse is not true: in spring 02:30 never happens, and in fall 01:30 happens twice. So durations are measured between instants, real minutes are charged, and the wall clock decides only which band an instant falls in.

`Decide` reads `DecisionContext.Now` and `Evolve` reads `OccurredAt`, never a clock, so replay is repeatable.

### The code: one conversion, in the kernel

Tag `ch08-s07` adds `SiteLocalTime` to the shared kernel:

```csharp
// File: src/Ohmline.SharedKernel/Time/SiteLocalTime.cs @ ch08-s07
/// <summary>
/// An instant as the clock on the wall at a site shows it, in the site's time zone (an IANA id
/// such as <c>America/Denver</c>). The instant stays the truth: durations are measured between
/// instants, and the wall-clock time is derived from one. That direction is always safe. The
/// other, from a wall-clock time to an instant, is not: on the night the clocks go forward an
/// hour of wall-clock time never happens, and on the night they go back an hour happens twice.
/// </summary>
public readonly record struct SiteLocalTime
{
    private SiteLocalTime(DateTimeOffset instant, TimeZoneInfo zone)
    {
        Instant = instant.ToUniversalTime();
        TimeZoneId = zone.Id;
        Local = TimeZoneInfo.ConvertTime(instant, zone);
        IsDaylightSavingTime = zone.IsDaylightSavingTime(instant);
    }
    // ...
    public DateOnly Date => DateOnly.FromDateTime(Local.DateTime);

    public TimeOnly TimeOfDay => TimeOnly.FromDateTime(Local.DateTime);
    // ...
}
```

`TryCreate(instant, timeZoneId)` returns a `ValidationError` for a missing or unknown zone; `Of` throws, for zones a valid tariff already checked. There is no API for the reverse direction. `Portions` now uses this type; its prices were already right, because it only converted instants.

The tests use `FakeTimeProvider` as the charge point's clock, reading 0.5 kWh every minute, and as an independent oracle for `SiteLocalTime`. This one covers the March night:

```csharp
// File: tests/Ohmline.Tariffs.Domain.Tests/Pricing/DaylightSavingTests.cs @ ch08-s07
[Fact]
public void Given_a_charge_through_the_spring_forward_then_the_missing_hour_is_never_charged()
{
    // 00:00 MST to 04:00 MDT on 8 March: four hours on the wall clock, three in real time.
    var usage = ChargeEveryMinute(
        from: new DateTimeOffset(2026, 3, 8, 7, 0, 0, TimeSpan.Zero), hours: 3);

    var price = PriceCalculator.Price(Overnight, usage);

    price.Lines.ShouldBe(
    [
        new EnergyCharge(null, new Energy(60m), Usd(0.42m), Usd(25.20m)),
        new EnergyCharge(SmallHours, new Energy(30m), Usd(0.10m), Usd(3.00m)),
        new TimeCharge(null, TimeSpan.FromHours(3), Usd(0.01m), Usd(1.80m)),
    ]);
}
```

The two nights, with a base rate of USD 0.42, the 01:00 to 03:00 band at USD 0.10 and a time rate of USD 0.01 a minute:

| Night (2026) | Wall clock | Real time | Base rate | Band | Time charged |
|---|---|---|---|---|---|
| 8 March | 00:00 to 04:00 | 3 h | 60 kWh | 30 kWh | USD 1.80 |
| 1 November | 00:00 to 03:00 | 4 h | 30 kWh | 90 kWh | USD 2.40 |

In March the band loses 02:00 to 03:00, which never happens; in November it holds 01:00 to 02:00 twice.

### Consequences

`TimeZoneInfo.TryFindSystemTimeZoneById` finds IANA ids on Linux, where the sample runs; the [.NET documentation for `FindSystemTimeZoneById`](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo.findsystemtimezonebyid#:~:text=Starting%20with%20.NET%206%2C%20Windows%20systems%20also%20support%20IANA%20time%20zone%20identifiers) states that Windows accepts them from .NET 6 on, unless NLS or globalization-invariant mode is enabled (not tested here). Keep the server's time zone data current, or band boundaries move to the wrong instant.

> **Try it**
>
> ```bash
> git checkout ch08-s07
> git diff ch08-s06 ch08-s07 --stat
> git diff ch08-s06 ch08-s07 -- src/Ohmline.SharedKernel/Time src/Tariffs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 246 insertions(+), 10 deletions(-)`. The test run reports `total: 662`, `failed: 0`; `Given_the_night_the_clocks_go_forward_then_two_oclock_never_shows_on_the_wall` and `Given_a_charge_through_the_fall_back_then_the_repeated_hour_is_charged_twice` are among the new tests.

## 8.8 The supple design checklist

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 10 "Supple Design") calls a design **supple** when it is, in the [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=26)'s words (p. 19), "a pleasure to work with, inviting to change". Its patterns, as they appear at `ch08-s07`:

| Pattern | What it asks | Where it is in Ohmline |
|---|---|---|
| Intention-Revealing Interfaces | Name by effect and purpose, not mechanism | `PriceCalculator.Price`, `Tariff.Revise`, `ISessionPolicy.React`, `ChargingSuspendedByEv` |
| Side-Effect-Free Functions | Return results; change nothing | Every `Decide` and `Evolve`, `PriceCalculator`, the policies, `FairShareAllocator` |
| Assertions | State what must hold after an operation | `Tariff`'s construction rules, `PriceBreakdown.Total`, the CsCheck properties |
| Conceptual Contours | Divide where the domain divides | `SuspendedByEv` and `SuspendedByCharger`; `PriceLine` cases that follow the receipt |
| Standalone Classes | Drop every dependency that is not essential | `Money`, `RoundingPolicy`, `TimeOfUseBand`, `SiteLocalTime`, `CommandId` |
| Closure of Operations | Return the type the operation takes | `Money + Money`, `ISpecification.And`, `SessionPolicies` |
| Declarative Design | Say what, not how | Decision tables, a tariff as a list of components, composed specifications |
| Drawing on Established Formalisms | Reuse proven mathematics | State machines over unions, Boolean algebra of specifications, water-filling, IANA time zones |

**Side-Effect-Free Functions** are tested by running the same input twice, as in `Given_the_same_snapshot_and_usage_then_the_price_is_the_same_every_time`.

**Assertions**, in [Evans's sense](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=29) (*DDD Reference*, p. 22), state "post-conditions of operations and invariants of classes and aggregates." Some are structural: a breakdown stores no total to disagree with its lines, and an invalid `Tariff` cannot exist. The rest become property tests.

The cost of supple design is refactoring whenever the domain teaches you something, which event sourcing makes more expensive (Chapter 20).

## Summary

- A domain event is a past-tense fact that carries the inputs of its decision; every event also records the command that caused it and the time it was decided, stamped once after the decision table.
- Tariffs are a Knowledge Level: versioned data built from a closed set of components, of which each session keeps a snapshot that later versions never touch.
- A domain service is a stateless domain operation; in a functional core it is a pure function of the data it is given, and anything that needs I/O belongs to the shell.
- A rule written once as a pattern predicate serves guards inside the core; wrapped in a specification object, it can be passed, combined and logged.
- Policies turn "whenever X, then Y" into pure reactions that return intents in the context's own words, for the shell to translate and deliver.
- Deeper insight is a split along the domain's contour: exhaustive switches find the decision tables, deleting the old case finds the rest, and once events are persisted the old event must stay readable.
- Supple design is already in the code; when a change feels harder than the business change behind it, look for the pattern that is missing.
- Instants are the truth and the wall clock is derived from them: bands come from local time, minutes are counted between instants, and no decider reads a clock.

## DDD canon covered

Domain Events; Large-scale structure (Knowledge Level); Domain Services; Distillation (Cohesive Mechanisms); Specifications; Making implicit concepts explicit (constraints, processes, policies/strategy); Refactoring Toward Deeper Insight; Supple design: Intention-Revealing Interfaces; Supple design: Side-Effect-Free Functions; Supple design: Assertions; Supple design: Standalone Classes; Supple design: Closure of Operations; Supple design: Declarative Design; Supple design: Conceptual Contours; Supple design: Established Formalisms; Idempotency and delivery semantics.

## Exercises

1. **Reflect.** `SessionTerms.CostOf` checks the spend cap against a high estimate, every kWh at the highest energy rate. The alternative is to let Charging run the real price calculation after every reading. Weigh how early a driver on a cheap night band is stopped, the risk of a hold running out, which context owns pricing, and the cost of pricing after every meter value.
2. **Reflect.** Section 8.6 gave `SuspendCharging` a `SuspendedBy` field instead of splitting it into two commands. Weigh the gateway's translation, the number of decision-table rows, exhaustiveness over the closed `SuspendedBy`, and what a third reason, such as a driver pausing from the app, would cost in each design.
3. **Extend.** Starting from `ch08-s03`, add `Given_a_charge_across_midnight_then_the_night_band_applies_on_both_sides` to `PriceCalculatorTests`: 18 kWh from `Local(21, 30)` to `Local(6, 30).AddDays(1)` under `BaseRate` and an energy rate in the `Night` band. Expect 16 kWh in the night band and 2 kWh at the base rate, which shows that `TimeOfUseBand.Contains` handles a band past midnight.
4. **Break it.** At `ch08-s03`, add `public sealed record ParkingFee(Money PricePerHour) : TariffComponent;` to `TariffComponent.cs` and build. Expect `error CS8509` in `Tariff.cs` and in `PriceCalculator.cs`, each naming `ParkingFee` as not covered. Repeat at `ch08-s04` and build `src/Charging/Ohmline.Charging.Domain` on its own: it compiles, because `RequiresPreAuthorization` uses an `is not` pattern, and it treats every parking fee as a charge, even a free one.
5. **Break it.** At `ch08-s01`, make `ChargingSession.Decide` return `DecisionTable(state, command, context)` without the `Map`, and run the tests. Expect `Given_a_session_that_ends_then_the_event_carries_what_its_reactions_need` and most of `ChargingSessionTests` to fail, because their expected events carry a command id and a time that nothing sets any more.

## Further reading

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003), with resources at [domainlanguage.com](https://www.domainlanguage.com/ddd/). Chapters 5 "A Model Expressed in Software" (services), 9 "Making Implicit Concepts Explicit" (specifications), 10 "Supple Design", 12 "Relating Design Patterns to the Model" (Strategy as Policy) and 16 "Large-Scale Structure" (Knowledge Level), and Part III, "Refactoring Toward Deeper Insight".
- Eric Evans, [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Short definitions, including domain events (p. 13), marked as new since the original book.
- Eric Evans and Martin Fowler, [*Specifications*](https://martinfowler.com/apsupp/spec.pdf) (PLoP 1997). The paper behind section 8.4, including composite specifications.
- Martin Fowler, [*Analysis Patterns: Reusable Object Models*](https://martinfowler.com/books/ap.html) (Addison-Wesley, 1997). Where the knowledge and operational levels come from; see ch. 2 "Accountability", section "Accountability Knowledge Level".
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 8, "Domain Events": names, time and consumers.
- Alberto Brandolini, [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming) (Leanpub), ch. 14 "Process Modeling Building Blocks", "Policies", with [eventstorming.com](https://www.eventstorming.com/) and his talk [*1 Million Orange Stickies Later*](https://speakerdeck.com/ziobrando/1-million-orange-stickies-later-devoxx-poland-2024?slide=62) (Devoxx Poland 2024), whose slide 62 gives the lilac policy sticky its "Whenever \[Event\] then \[Command\]" grammar.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). Workflows as pure functions with I/O at the edges, the stance behind sections 8.3 and 8.5; see the chapters "Modeling Workflows as Pipelines" and "Persistence" ("Pushing Persistence to the Edges").
- IANA, [*Time Zone Database*](https://www.iana.org/time-zones). The source of `America/Denver` and its daylight-saving rules.
