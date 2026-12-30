# Chapter 3. The C# 15 Modeling Toolkit

> **In this chapter you will:**
>
> - pin down language behaviour with learning tests that fail first when a new SDK changes it;
> - write a value object whose guard runs for constructors and with-expressions, and explain why `default` still escapes it;
> - declare unions and closed record hierarchies, and make a forgotten case a build error;
> - return expected failures as a `Result<T, E>` union, chain them with `Map`, `Bind` and `Match`, and give every value object one `TryCreate` contract through static abstract members;
> - make quantities add and compare through generic math, and take time and Guid v7 identities from an injected `TimeProvider` that a test controls;
> - show, with tests, why a union must never be told to an actor or written to a journal, and which closed-record settings keep JSON from losing data.

> **Starting point:** `ch02-s09`, the hosted actor from section 2.9.
>
> ```bash
> git checkout ch02-s09
> ```

::: story

## The story: Green

I had Rachel's number in my phone, and a note on a page to ask her something, and by the last Wednesday of September I had used neither. She used mine.

"Forty-two, connector one." No hello. "It was held for the 07:52 bus. A van took it at 07:40."

I was at my desk in the Sessions room with a coffee still too hot to drink. I asked what I'd have asked anybody. "Was anything down?"

"No. Everything worked. That's why I'm calling."

She gave me the rest in order, which I have learned since is how she gives everything. At 07:40 the live board in the depot office showed `OHM-SLC-0042/1` in green, so she had no reason to look at it twice, and out in the yard a delivery firm's van plugged into it. At 07:52 the bus that was due on that connector came in and found the van. The bus went out on its route twenty minutes late, with a third of a battery.

The board got its colors from the prototype, and the prototype was Kevin's. I put Rachel on speaker and carried the phone across the room to his desk, and there was some spring in the walk.

"Held how?" Kevin said.

"Dispatch sets it. They have for a month. On the box in my electrical room with TEMPORARY on it." She stopped. I think she was deciding whether to say the next part. "The cleaners dust it now."

Kevin took that without moving. I had stopped watching him anyway. A month. For a month dispatch had been holding connectors with a word of mine. On Friday Linda had asked what that word did when somebody else's card tapped the connector. The answer was that it did nothing, and I had written myself a note to ask Rachel what it ought to do. The note was for Thursday. This was Wednesday.

"That's mine," I said. "I added it."

It was the one-line ticket. The prototype stored a connector's status as a string, so I had given it one more, `"Reserved"`, and the driver app a color to go with it, and closed the ticket feeling useful. I never went near the part that decides who may start a charge. I never asked one person at the depot what a held connector was supposed to refuse, and for five days I had known that I hadn't.

"And I approved it," Kevin said. "Four minutes. It was one string."

I would have preferred him to leave it all with me. He had the board's code open already. He scrolled to the bottom of a switch on the status and turned the screen my way. The last branch was `default:`, and it painted anything it didn't recognize as available.

"So the board was handed a word it had never heard," he said, "and painted it green."

That part was new. On Friday we had known that my label stopped nobody. Neither of us had thought to ask what it looked like on Rachel's wall.

"And the start check asks whether the connector's occupied," I said.

"And it wasn't." He opened a search box. "I'll find every place that reads the status and fix each one. It's an afternoon."

"And the next word somebody adds?"

That was Rachel. For a second I had forgotten she was there, on the desk between us.

"Then we search again."

"Did anybody search this time?"

Kevin looked at `default:` for a while. "No. Nobody knew there was anything to look for."

"I don't want an afternoon," I said, louder than I meant to. "I want a type where the compiler knows every case. Somebody adds a word, and nothing builds until every switch has said what it does about it."

"C# 15 has those. I've read four posts about them, and two say things the other two don't." He leaned toward the phone. "Rachel, I'm not putting your depot on something I've only read about."

"I'd rather you didn't. Emily, you're on my shift tomorrow. Come before the buses do."

She hung up. I had been working up to an apology, and I stood there holding the phone with most of it still in me.

Thursday was the first cold morning of the fall. I had only seen the depot in the afternoon, when it is a parking lot with cables. Before sunrise the yard lamps were on and the bays were mostly empty, and the chargers stood in their row with the screens lit. I left the hatchback on the street side of the fence and walked in with my breath going ahead of me. Halfway along the row, in front of connector one of `OHM-SLC-0042`, stood an orange traffic cone. Beside the cone stood a woman a good deal shorter than her voice.

I had practiced in the car. It came out the way those things do regardless: that I was sorry about the bus, that the ticket had only been one line, that I'd had a note to ask her about it and had been saving it for my shift, which was today, so in a way.

I stopped there. Rachel had let me get to the end.

"Dispatch held it again last night," she said. "A van driver can't see my board. A cone they can see." She squared it up with the side of her shoe. "It has worked every day so far."

"How many days is that?"

"One."

At 07:40 the night buses began coming back, and for a while there was nothing for me to do except stay out of the way. I stood by the office door with my hands up my sleeves and watched her work the row. Nobody had told the drivers who I was. One of them nodded to me anyway, on the chance that I mattered.

At 07:52 the bus came in. Rachel walked out in front of it, picked the cone up, and stood with it on her hip while the driver backed into the bay.

Between arrivals we sat in the depot office. She made tea, and put a second mug in front of me without asking how I took it. I turned over one of her shift sheets and drew a connector the way the prototype kept one. A status, which is a string. A session id, which may be empty. An error code, which may be empty. Then I asked what she had seen out there with her own eyes.

She gave it to me on her fingers. Free. Occupied, with a session. Faulted, with a code.

"Free, with a session," I said.

"Then it isn't free."

"Faulted, with a session and no code."

"No." She pulled the sheet round and studied my drawing. "Can my board show me that?"

"Nothing stops it."

She looked up at the wall screen, where that morning every connector was the color it ought to be. I looked at the top of my page for the day. "Reserved: ask Rachel" had been sitting there since Friday.

"A connector that's held," I said. "What should it refuse?"

"They're the fleet's buses. Ask me with the fleet manager in the room and you'll get an answer you can keep."

:::

## 3.1 Learning tests: pinning down a language

C# 15 shipped with .NET 11 (SDK `11.0.100`) in November 2026. Preview-era posts can be wrong: Andrew Lock's Preview 7 post ["The pain of serializing unions and closed class hierarchies with System.Text.Json"](https://andrewlock.net/exploring-the-dotnet-11-preview-7-the-pain-of-serializing-unions-and-closed-class-hierarchies-with-system-text-json/) (section "InferClosedTypePolymorphism is great…sometimes") reported that System.Text.Json failed on nested closed hierarchies, which works on the released SDK.

So write Kent Beck's *learning test* ([*Test-Driven Development: By Example*](https://www.informit.com/store/test-driven-development-by-example-9780321146533), 2002; ch. 26, "Red Bar Patterns", "Learning Test", pp. 136–137): a test that checks your understanding of an external API before you rely on it. James Grenning, in Robert C. Martin's [*Clean Code*](https://www.pearson.com/en-us/subject-catalog/p/clean-code/P200000009088/9780132350884) (2008; ch. 8, "Boundaries", section "Learning Tests Are Better Than Free", p. 118), adds that they cost no more than exploring and, when the package changes, fail before production code does.

### The LanguageLab project

Tag `ch03-s01` adds `learn/Ch03.LanguageLab.Tests`, whose one package reference is `Microsoft.Extensions.TimeProvider.Testing` 11.0.1 (section 3.8). By the end of the chapter it holds:

| Test class | Section | Pins down |
|---|---|---|
| `RecordEqualityTests` | 3.1 | value equality, `with`, record struct versus record class |
| `FieldKeywordTests` | 3.2 | a `field`-validated `init` and the `default` bypass |
| `UnionTests` | 3.3 | lowering, conversions, the `default` trap |
| `ClosedHierarchyTests` | 3.4 | exhaustiveness across assemblies |
| `GenericMathTests`, `ExtensionMemberTests` | 3.6, 3.7 | operator interfaces, extension blocks and indexers |
| `PatternTests`, `TimeTests` | 3.8 | list and property patterns, `FakeTimeProvider`, Guid v7 |
| `SerializationRealityTests`, `AkkaUnionTests` | 3.9 | unions and closed records in JSON and in a mailbox |

### Records, the starting point

Records (C# 9) and record structs (C# 10) generate a constructor, init-only properties, value equality, a readable `ToString()` and a `with` copy that leaves the original untouched.

Assigning a record class such as `ChargerInfo` copies a reference, but `==` compares members; assigning a record struct such as `ConnectorKey` copies the value. A struct can exist without running any constructor: `default(ConnectorKey).ChargePointId` is `null`, although its type is non-nullable.

Value equality stops at the members' own `Equals`:

```csharp
// File: learn/Ch03.LanguageLab.Tests/RecordEqualityTests.cs @ ch03-s01
[Fact]
public void Given_records_with_equal_immutable_arrays_then_they_are_not_equal()
{
    var first = new TariffRates("standard", [0.42m, 0.30m]);
    var second = new TariffRates("standard", [0.42m, 0.30m]);

    // ImmutableArray<T> compares by reference, so the generated Equals does too.
    first.ShouldNotBe(second);
    first.PricePerKwh.SequenceEqual(second.PricePerKwh).ShouldBeTrue();
}
```

This book's events and state hold `ImmutableArray`s: compare them with `SequenceEqual` or Shouldly's collection assertions, not `ShouldBe` on the whole record.

> **Try it**
>
> ```bash
> git checkout ch03-s01
> git diff ch02-s09 ch03-s01 --stat
> git diff ch02-s09 ch03-s01 -- learn/Ch03.LanguageLab.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends with `7 files changed, 115 insertions(+)`. The run reports `total: 54` and `failed: 0`: the 46 tests from Chapter 2 plus 8 in `Ch03.LanguageLab.Tests`.

## 3.2 Records, with, and validation with the field keyword

`Kilowatts` must refuse negative values, which would free nonexistent capacity in a sum of allocations. `Kilowatts` is what Evans calls a *value object* ([*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 5 "A Model Expressed in Software", section "Value Objects"; summarized in the [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), p. 12): it has no identity and is immutable, so equal instances are interchangeable. Wlaschin's [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (2018; chapter "Integrity and Consistency in the Domain", section "The Integrity of Simple Values") adds the *constrained type*, which cannot hold an invalid value, so its receivers need not check.

A with-expression skips the constructor: it assigns the changed properties of a copy through their `init` accessors. A guard there covers both paths; the `field` keyword (C# 14) names the compiler-generated backing field:

```csharp
// File: learn/Ch03.LanguageLab.Tests/Kilowatts.cs @ ch03-s02
/// <summary>
/// Power in kW. The guard lives in the init accessor, so the constructor and every
/// with-expression go through it.
/// </summary>
public readonly record struct Kilowatts
{
    public Kilowatts(decimal value) => Value = value;

    public decimal Value
    {
        get;
        init => field = value >= 0
            ? value
            : throw new ArgumentOutOfRangeException(nameof(Value), value, "Negative power.");
    }

    public override string ToString() => $"{Value} kW";
}
```

The constructor assigns through the property, so both paths throw:

```csharp
// File: learn/Ch03.LanguageLab.Tests/FieldKeywordTests.cs @ ch03-s02
[Fact]
public void Given_a_valid_value_when_copied_with_a_negative_change_then_the_guard_throws()
{
    var power = new Kilowatts(22m);

    Should.Throw<ArgumentOutOfRangeException>(() => power with { Value = -5m });
}
```

### The guard most people write first

A common first attempt guards a positional record's property initializer:

```csharp
// File: learn/Ch03.LanguageLab.Tests/InitializerGuardedKilowatts.cs @ ch03-s02
public readonly record struct InitializerGuardedKilowatts(decimal Value)
{
    public decimal Value { get; init; } = Value >= 0
        ? Value
        : throw new ArgumentOutOfRangeException(nameof(Value), Value, "Power cannot be negative.");
}
```

An initializer runs only in the constructor: `new InitializerGuardedKilowatts(-1m)` throws, but `power with { Value = -5m }` yields -5, and no constructor test catches it.

### What no accessor can guard

`default(Kilowatts)`, `new Kilowatts()` and each slot of `new Kilowatts[2]` are zero: neither your constructor nor the `init` accessor ran. Zero is valid for power, but not for `ConnectorNumber`, guarded by `value >= 1`, whose default is still 0.

The rule: use a `readonly record struct` with a `field`-validated `init` where `default` is valid or checked at the boundary, as for units of measure. Where a default must never exist, use a `sealed record` with a private constructor: its only default is `null`, which nullable reference types track.

> **Try it**
>
> ```bash
> git checkout ch03-s02
> git diff ch03-s01 ch03-s02 --stat
> git diff ch03-s01 ch03-s02 -- learn/Ch03.LanguageLab.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 118 insertions(+), 1 deletion(-)`; the deletion is a shortened doc comment in `ConnectorKey.cs`. The run reports `total: 61`, `failed: 0`, with 7 new tests in `FieldKeywordTests`.

## 3.3 Union types: closed sets of existing types

A connector is available, occupied (with a session id) or faulted (with an error code). A `Status` string and two nullable fields also allow an available connector with a session id and an error code. To [*make illegal states unrepresentable*](https://blog.janestreet.com/effective-ml-revisited/) (Yaron Minsky, "Effective ML Revisited", Jane Street blog, 2011), use a type with exactly those shapes: a sum type, or Wlaschin's *choice type* (*Domain Modeling Made Functional*, chapter "Understanding Types", section "Composition of Types").

A C# 15 `union` value holds one of a list of existing types, its *cases*:

```csharp
// File: learn/Ch03.LanguageLab.Tests/ConnectorStatus.cs @ ch03-s03
/// <summary>A connector is in exactly one of three states. Each case is a record.</summary>
public union ConnectorStatus(Available, Occupied, Faulted);

public sealed record Available;

public sealed record Occupied(string SessionId);

public sealed record Faulted(string ErrorCode);
```

Cases are ordinary types, usually `sealed record`s, declared outside the union, and need not be related: `int`, another module's record and another union all qualify. The sample keeps a union and its cases in one file named after the union.

### What the compiler generates

A union is a struct marked `[Union]` that implements `System.Runtime.CompilerServices.IUnion`. Its single `object? Value` property boxes a value-type case. Each case has a constructor that doubles as an implicit conversion: `ConnectorStatus status = new Occupied("session-a");` compiles. Equality compares `Value`. `ToString()` prints only the type name, so log `status.Value`.

### Exhaustive switches and the default trap

Patterns on a union test its contents. A switch expression with one arm per case is *exhaustive*:

```csharp
// File: learn/Ch03.LanguageLab.Tests/UnionTests.cs @ ch03-s03
private static string Describe(ConnectorStatus status) => status switch
{
    Available => "available",
    Occupied occupied => $"occupied by {occupied.SessionId}",
    Faulted faulted => $"faulted: {faulted.ErrorCode}",
    null => "unknown",
};

// No warning: every case type is non-nullable, so the compiler does not expect null here.
private static string DescribeWithoutNullArm(ConnectorStatus status) => status switch
{
    Available => "available",
    Occupied occupied => $"occupied by {occupied.SessionId}",
    Faulted faulted => $"faulted: {faulted.ErrorCode}",
};
```

Because a union is a struct, `default(ConnectorStatus)` holds no case: `Value` is `null`, `status is null` is `true`, and `DescribeWithoutNullArm` throws `SwitchExpressionException`, with no compiler warning. Default unions come from uninitialized fields, array slots and deserialization (section 3.9). Put a `null =>` arm on every switch a default can reach, never a `_ =>` discard: it matches everything, so when the union gains a case the compiler no longer reports the switch, and the new case falls into the discard.

### Unions inside unions

`StatusReport` is a union of `ConnectorStatus` and `ChargerOffline`. The compiler applies only one user-defined conversion, so `Occupied` needs an explicit hop through `ConnectorStatus`, as does the pattern:

```csharp
// File: learn/Ch03.LanguageLab.Tests/UnionTests.cs @ ch03-s03
StatusReport report = (ConnectorStatus)new Occupied("session-a");

(report is ConnectorStatus and Occupied { SessionId: "session-a" }).ShouldBeTrue();
```

`report is Occupied` does not compile, nor does `status is ConnectorStatus`: no case *is* a `ConnectorStatus`. `UnionCompileErrors.cs` keeps these inside `#if DEMO_COMPILE_ERRORS`, with one switch that forgets `Faulted` and one over a `Faulted?` that forgets `null`. The build reports all five:

```text
$ dotnet build learn/Ch03.LanguageLab.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
...(9,59): error CS0029: Cannot implicitly convert type '...Occupied' to '...StatusReport'
...(12,89): error CS8121: ... 'StatusReport' cannot be handled by a pattern of type 'Occupied'.
...(15,83): error CS8121: ...type 'ConnectorStatus' ... by a pattern of type 'ConnectorStatus'.
...(18,72): error CS8509: ... For example, the pattern '...Faulted' is not covered.
...(26,71): error CS8655: ... For example, the pattern 'null' is not covered.
```

### Making exhaustiveness a build error

CS8509 and CS8655 are warnings by default; tag `ch03-s03` makes them errors even with `TreatWarningsAsErrors` off:

```diff
# git diff ch03-s02 ch03-s03 -- Directory.Build.props
     <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
+    <!-- Exhaustiveness is not negotiable, even when someone turns TreatWarningsAsErrors off
+         locally. CS8509: a switch expression misses a case. CS8655: it misses null. -->
+    <WarningsAsErrors>$(WarningsAsErrors);CS8509;CS8655;nullable</WarningsAsErrors>
     <IsPackable>false</IsPackable>
```

`nullable` adds every nullable-reference warning. Only switch *expressions* are checked, so never write a decision table as a `switch` statement.

> **Try it**
>
> ```bash
> git checkout ch03-s03
> git diff ch03-s02 ch03-s03 --stat
> git diff ch03-s02 ch03-s03 -- Directory.Build.props learn/Ch03.LanguageLab.Tests
> dotnet test --solution Ohmline.slnx
> dotnet build learn/Ch03.LanguageLab.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
> ```
>
> The diff shows `5 files changed, 159 insertions(+)`. The tests report `total: 71`, `failed: 0`, with 10 in `UnionTests`. The last build fails with the five errors above.

## 3.4 Closed hierarchies and the union-versus-closed decision

The commands Ohmline sends to a charge point share data (the charge point id), go to actors, whose handlers match by type, and are declared in one assembly and handled in another.

An abstract base record carries shared data and works with `Receive<TBase>`, but any assembly may derive another case, so a switch needs a `_ =>` arm, which hides the next addition. With C# 15's `closed` modifier, only the declaring assembly may derive directly from the type, so the compiler knows every case:

```csharp
// File: learn/Ch03.ClosedLib/ChargerCommand.cs @ ch03-s04
/// <summary>
/// Commands Ohmline sends to a charge point, in the style of OCPP 1.6J. The base is closed, so
/// only this assembly can add a command, and every switch over it knows all of them.
/// </summary>
public closed record ChargerCommand(string ChargePointId);

public sealed record RemoteStart(string ChargePointId, int ConnectorNumber, string TokenUid)
    : ChargerCommand(ChargePointId);

public sealed record RemoteStop(string ChargePointId, string SessionId)
    : ChargerCommand(ChargePointId);

/// <summary>An intermediate level is closed too, so its leaves stay known as well.</summary>
public closed record ChargingProfileCommand(string ChargePointId, int ConnectorNumber)
    : ChargerCommand(ChargePointId);

public sealed record SetChargingProfile(string ChargePointId, int ConnectorNumber, decimal LimitKw)
    : ChargingProfileCommand(ChargePointId, ConnectorNumber);

public sealed record ClearChargingProfile(string ChargePointId, int ConnectorNumber)
    : ChargingProfileCommand(ChargePointId, ConnectorNumber);
```

A closed record lowers to an abstract class marked with `System.Runtime.CompilerServices.IsClosedTypeAttribute`.

A switch in another assembly, here the test project, needs only one arm per *leaf*, a record at the bottom of the hierarchy. A pattern on an intermediate closed level covers all its leaves:

```csharp
// File: learn/Ch03.LanguageLab.Tests/ClosedHierarchyTests.cs @ ch03-s04
// Exhaustive across assemblies: no discard arm, and no null arm for a non-nullable reference.
private static string Describe(ChargerCommand command) => command switch
{
    RemoteStart start => $"start on {start.ConnectorNumber} for {start.TokenUid}",
    RemoteStop stop => $"stop {stop.SessionId}",
    SetChargingProfile profile => $"limit {profile.ConnectorNumber} to {profile.LimitKw} kW",
    ClearChargingProfile clear => $"clear the limit on {clear.ConnectorNumber}",
};

private static bool IsSafeToRetry(ChargerCommand command) => command switch
{
    ChargingProfileCommand => true,
    RemoteStart or RemoteStop => false,
};
```

Deriving from the closed base in another assembly, or misusing the modifier, fails:

```text
$ dotnet build learn/Ch03.LanguageLab.Tests \
    -p:DefineConstants=DEMO_COMPILE_ERRORS%3BDECLARATION_ERRORS
...(25,22): error CS9382: 'ResetCharger': cannot use a closed type 'ChargerCommand' from another ...
...(28,29): error CS9381: 'SealedAndClosed': a closed type cannot be sealed or static
...(31,31): error CS9384: 'AbstractAndClosed': a closed type cannot be marked abstract ...
```

These need a second symbol (`%3B` is an escaped `;`) because, once a type declaration is in error, the compiler reports nothing from method bodies and would hide section 3.3's errors.

Closing is not transitive: another assembly can derive from a leaf that is neither `sealed` nor `closed`, and that leaf's arm silently covers the new type. Seal every leaf and close every intermediate level.

### Choosing between the two

Both give exhaustive switches; they differ once a value leaves the function that made it, as section 3.9 tests:

| Concern | `union` | `closed record` |
|---|---|---|
| Cases unrelated, primitive or from other modules | yes | no: cases derive from the base |
| Data shared by every case | no instance fields | base parameters |
| Akka.NET `Receive<TBase>` | only for the boxed union | yes, for any leaf |
| Akka.NET 1.5 default serializer | loses the case | round-trips |
| System.Text.Json discriminator | none | `[JsonDerivedType]` or inferred |
| Memory | struct plus a boxed case | one reference |

ADR 0003 records the decision:

*File: docs/adr/0003-unions-vs-closed-records.md @ ch03-s04*

> We will use a `closed record` base with `sealed record` leaves for anything that is sent between
> actors, persisted or put on a wire: commands, replies, queries, domain events, snapshot DTOs and
> integration events. Every intermediate level of such a hierarchy is `closed` as well.
>
> We will use a `union` for values that stay in process: aggregate state, decisions, error sets,
> `Result<T, E>`, effects, parse and translation results, actor-side protocol unions, and the
> inputs of a process manager that listens to several contexts.

Having two constructs adds one question to every review: where do the set's values travel?

```mermaid
flowchart TD
    start["A closed set of cases"] --> leaves{"Is a value told, asked, replied, persisted or sent?"}
    leaves -->|yes| closedRecord["closed record base, sealed leaves"]
    leaves -->|no| union["union over sealed record cases"]
    union --> edge["The shell sends or persists .Value, a case record"]
    closedRecord --> wire["Explicit manifests from section 10.3"]
```

The shell unwraps the union a decider returns, persists the events, which are closed records, and maps the error union to a closed-record reply (sections 7.4 and 10.2).

> **Try it**
>
> ```bash
> git checkout ch03-s04
> git diff ch03-s03 ch03-s04 --stat
> git diff ch03-s03 ch03-s04 -- learn docs/adr
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 234 insertions(+)`. The run reports `total: 75`, `failed: 0`, with 4 tests in `ClosedHierarchyTests`.

## 3.5 Errors as values: a Result union

Asking for connector 3 of a charge point that has two is an expected failure, not a bug. Exceptions do not appear in a method's signature, and no `catch` is checked for completeness. Wlaschin returns success or failure as a value and chains steps so the first failure skips the rest: [railway-oriented programming](https://fsharpforfunandprofit.com/rop/) (*Domain Modeling Made Functional*, chapter "Implementation: Working with Errors"). Libraries such as [OneOf](https://github.com/mcintyre321/OneOf) or [ErrorOr](https://github.com/error-or/error-or) do this in .NET; with unions it takes about fifty lines.

Tag `ch03-s05` creates `src/Ohmline.SharedKernel`, for types every context will use, with no package references (section 5.5):

```csharp
// File: src/Ohmline.SharedKernel/Result.cs @ ch03-s05
public union Result<T, E>(Ok<T>, Err<E>);

public sealed record Ok<T>(T Value);

public sealed record Err<E>(E Error);

public static class Result
{
    public static Ok<T> Ok<T>(T value) => new(value);

    public static Ok<Unit> Ok() => new(Unit.Value);

    /// <summary>
    /// Wraps an error. When E is itself a union, name it (<c>Fail&lt;StartError&gt;(...)</c>):
    /// union conversions do not chain, so the case needs one explicit hop.
    /// </summary>
    public static Err<E> Fail<E>(E error) => new(error);
// ...
```

Without the wrappers, a `Result<string, string>` could not tell success from failure. `Result.Ok(...)` and `Result.Fail(...)` return the case, which converts implicitly. The operations live in an *extension block* (section 3.7), whose members appear on every `Result<T, E>`:

```csharp
// File: src/Ohmline.SharedKernel/Result.cs @ ch03-s05
    extension<T, E>(Result<T, E> result)
    {
        public bool IsOk => result is Ok<T>;

        public Result<TNext, E> Map<TNext>(Func<T, TNext> map) => result switch
        {
            Ok<T> ok => new Ok<TNext>(map(ok.Value)),
            Err<E> err => err,
            null => throw DefaultResult(),
        };

        public Result<TNext, E> Bind<TNext>(Func<T, Result<TNext, E>> next) => result switch
        {
            Ok<T> ok => next(ok.Value),
            Err<E> err => err,
            null => throw DefaultResult(),
        };

        public TOut Match<TOut>(Func<T, TOut> ok, Func<E, TOut> err) => result switch
        {
            Ok<T> success => ok(success.Value),
            Err<E> failure => err(failure.Error),
            null => throw DefaultResult(),
        };
    }
    // ...
```

`Map` transforms a success and passes an error through. `Bind` runs a next step that can itself fail. `Match` turns either outcome into one value. A default `Result` is a bug, so the `null` arms throw.

### One explicit hop

When the error set is itself a union, such as `StartError(ConnectorBusy, TokenRejected)`, returning `new ConnectorBusy(1)` as a `Result<string, StartError>` would chain conversions, which the compiler refuses. Name the error type once:

```csharp
// File: tests/Ohmline.SharedKernel.Tests/ResultTests.cs @ ch03-s05
private static Result<string, StartError> Start(bool connectorBusy) =>
    connectorBusy
        ? Result.Fail<StartError>(new ConnectorBusy(1))
        : Result.Ok("session-a");
```

The bare case and `Result.Fail(new ConnectorBusy(1))`, which infers `E` as `ConnectorBusy`, both give CS0029. `Unit` has one value, so `Result<Unit, E>`, made by `Result.Ok()`, is an operation with nothing to return.

> **Version note:** on the .NET 11 compiler (SDK 11.0.100), an explicit type argument for a method in a generic extension block must name the block's type parameters as well. `r.Map<string>(x => x.ToString())` fails with CS1061, while `r.Map<int, string, string>(...)` and the inferred `r.Map(x => x.ToString())` compile. The sample always lets the compiler infer.

> **Try it**
>
> ```bash
> git checkout ch03-s05
> git diff ch03-s04 ch03-s05 --stat
> git diff ch03-s04 ch03-s05 -- src/Ohmline.SharedKernel tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 237 insertions(+)`. The run reports `total: 84`, `failed: 0`, with 9 tests in the new `Ohmline.SharedKernel.Tests`.

## 3.6 Static abstract members and generic math

Every value object needs the same two factories: a `TryCreate` that returns a `Result` for outside input, and a `Create` that throws, for constants and test data. A static abstract member (C# 11) lets an interface require a static method; a static virtual member also supplies a default body:

```csharp
// File: src/Ohmline.SharedKernel/IValueObject.cs @ ch03-s06
public interface IValueObject<TSelf, TValue>
    where TSelf : IValueObject<TSelf, TValue>
{
    TValue Value { get; }

    static abstract Result<TSelf, ValidationError> TryCreate(TValue value);

    /// <summary>
    /// For values that are valid by construction, such as constants and test data. An invalid
    /// value here is a bug, so it throws.
    /// </summary>
    static virtual TSelf Create(TValue value) => TSelf.TryCreate(value) switch
    {
        Ok<TSelf> ok => ok.Value,
        Err<ValidationError> err => throw new ArgumentException(err.Error.Message, nameof(value)),
        null => throw new InvalidOperationException($"{typeof(TSelf)}.TryCreate returned default."),
    };
}
```

The self-referencing constraint lets the interface name the implementing type. `ValidationError` is a placeholder record until section 6.2. The tests implement the contract with `StateOfCharge` (0 to 100 %).

`StateOfCharge.Create(80)` does not compile (CS1929, with a misleading message), because the default body of `Create` is not a member of the implementing type. Reach a static virtual member through a type parameter constrained to the interface:

```csharp
// File: tests/Ohmline.SharedKernel.Tests/ValueObjectTests.cs @ ch03-s06
private static TSelf Create<TSelf, TValue>(TValue value)
    where TSelf : IValueObject<TSelf, TValue> => TSelf.Create(value);
```

### Generic math for quantities

`System.Numerics` (.NET 7) describes arithmetic with the same mechanism. A quantity that implements its interfaces works with algorithms written once for any number:

```diff
# git diff ch03-s05 ch03-s06 -- learn/Ch03.LanguageLab.Tests/Kilowatts.cs
@@ -1,3 +1,5 @@
+using System.Numerics;
+
 namespace Ch03.LanguageLab.Tests;
 
 /// <summary>
@@ -5,6 +7,9 @@ namespace Ch03.LanguageLab.Tests;
 /// with-expression go through it.
 /// </summary>
 public readonly record struct Kilowatts
+    : IAdditionOperators<Kilowatts, Kilowatts, Kilowatts>,
+      IAdditiveIdentity<Kilowatts, Kilowatts>,
+      IComparisonOperators<Kilowatts, Kilowatts, bool>
 {
     public Kilowatts(decimal value) => Value = value;
 
@@ -16,5 +21,18 @@ public readonly record struct Kilowatts
             : throw new ArgumentOutOfRangeException(nameof(Value), value, "Negative power.");
     }
 
+    public static Kilowatts AdditiveIdentity => new(0m);
+
+    public static Kilowatts operator +(Kilowatts left, Kilowatts right) =>
+        new(left.Value + right.Value);
+
+    public static bool operator <(Kilowatts left, Kilowatts right) => left.Value < right.Value;
+
+    public static bool operator >(Kilowatts left, Kilowatts right) => left.Value > right.Value;
+
+    public static bool operator <=(Kilowatts left, Kilowatts right) => left.Value <= right.Value;
+
+    public static bool operator >=(Kilowatts left, Kilowatts right) => left.Value >= right.Value;
+
     public override string ToString() => $"{Value} kW";
 }
```

`IComparisonOperators` also requires `==` and `!=`, which the record struct already generates. `GenericMath.Sum<T>`, which starts at `T.AdditiveIdentity`, sums `Kilowatts`, `decimal`s and `int`s; `GenericMath.Clamp<T>` uses only `<` and `>`. `Kilowatts` plus `Kilowatts` giving `Kilowatts` is Evans's [*Closure of Operations*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (*Domain-Driven Design*, ch. 10 "Supple Design"; *Domain-Driven Design Reference*, p. 24).

> **Try it**
>
> ```bash
> git checkout ch03-s06
> git diff ch03-s05 ch03-s06 --stat
> git diff ch03-s05 ch03-s06 -- src/Ohmline.SharedKernel learn/Ch03.LanguageLab.Tests/Kilowatts.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 191 insertions(+)`. The run reports `total: 96`, `failed: 0`: 5 new tests in `ValueObjectTests` and 7 in `GenericMathTests`.

::: story

## The story: Fifteen minutes

Kevin spent what was left of that week writing down what he believed about the language, one belief to a test, in a new project beside the old ones in `learn`. His second belief was wrong. He copied a perfectly good power value with `with { Value = -5m }`, and the copy came back holding minus five, having gone nowhere near the check he had written to stop it. He ran it twice before he told me. By then the margin of Rachel's shift sheet was a type, `ConnectorStatus`, with her three cases in it under the prototype's names.

On Friday I came back from lunch and found him sitting very still. A test was running on one screen. His phone was propped against the other, showing a stopwatch.

"Is it stuck?"

"It's waiting. A hold runs out after fifteen minutes. I'm testing that it does."

"So the test takes..."

"Fifteen minutes. Then I change a line and run it again."

I watched the stopwatch with him for a few seconds. It is hard not to. "Who said fifteen?"

"I did. I needed a number."

So nobody at the depot had been asked about that either. I added it to the things I had to ask Rachel, and fixed the part I could reach from where I stood, which was the waiting. I handed the code a clock that a test can set. Kevin moved it on 14 minutes, and the hold had not run out. He moved it one minute more, and it had. Both answers were back before he could lift his hand from the keys. He reached over and stopped the stopwatch at 14:31.

"I was nearly there," he said, and canceled the run. He had been sitting like that since before I went to lunch. I didn't ask how many times.

By half past three we had 121 tests and none failing, and I had begun to think about my weekend. I had been right about the type on Wednesday, and I wanted to finish the week the same way. "That's it, then. Unions for the status, the errors, every command. ADR 0003 gets one sentence and we're gone by five."

"ADR 0003 is a question, and it's mine. Does a thing arrive as what I sent? Nothing in those tests has been sent anywhere."

He turned on the setting that pushes every message through the serializer, as though each one had crossed a network, and told a small actor that a connector was occupied by `session-a`. Then he asked the actor what it had been told.

The status came back empty. No session, no case. No error either.

"The board would paint that green," I said.

"It left as occupied and arrived as nothing. And no exception."

Two days after the bus, I had been about to write a second way of doing that into a decision record and go home. I looked at the clock over the door and let five o'clock go.

"You were right not to take my word for it."

"I didn't take mine either."

He said it to the screen and went on typing. I fetched my chair and brought it round to his side of the desk.

Sixteen tests later we had the answer, and it ran to more than a sentence. A union for a value that stays inside the process. A closed record for anything that gets sent.

Linda looked in a little before five, read the ADR standing up, and asked what we had.

"137 tests," Kevin said. "Last Friday it was 46."

I pointed out the one small project that sat outside `learn`, the first code either of us had written that was meant to stay. I wanted her to like it.

"So you have tools. And a runtime, from last week. Whose words are in them?"

I opened the status type to show her and ended up reading it myself, top to bottom, with her question in my head. `Available`, `Occupied` and `Faulted` had come over from the prototype, which made them Kevin's. Rachel says "free". `"Reserved"` was mine, and Rachel says "held". Fifteen minutes was Kevin, needing a number.

"Ours," I said.

Linda didn't say whether that was a good answer or a bad one. "Where do the people who would know talk to each other?"

"The operations call. Mondays at 09:00. Paula runs it from a list."

"Could I listen?"

"You'd have to ask Paula. It's her call."

"Then I'll ask Paula."

On Sunday at six the phone rang, as it does.

"It's your dad."

I gave him the week, or a version of it. A bus had gone out late on Wednesday on account of a label in the software. A connector that was being kept for the bus had shown up as free, and a van took it. The woman who runs the early shift had phoned to tell us. Told that way it had nobody's name in it.

"Anybody hurt."

"No. It left twenty minutes late, on a third of a battery."

"It make its run on that."

I didn't know. It had not crossed my mind to ask anybody. "I think so."

The phone cord slapped the wall at his end, which is him sitting down. "What'd the woman at the depot do."

"She put out a traffic cone."

Nothing came down the line. The last of the sun was on the neighbor's carport. I moved the pens around in the insulator on the sill, one at a time, and kept my mouth shut, which with my father takes some effort.

"I'd like her," he said.

I didn't tell him whose label it was. Then there was a click and my mother was on the bedroom extension, wanting to know whether I'd be home for Thanksgiving, because she was ordering the bird that week and it made a difference to the size.

"Yes," I said.

"I'll let you two talk," she said, and the line stayed open.

:::

## 3.7 Extension members and extension indexers

Extension methods could only add instance methods. C# 14's *extension blocks* also add properties, static members and operators, and C# 15 adds indexers:

```csharp
// File: learn/Ch03.LanguageLab.Tests/ChargingExtensions.cs @ ch03-s07
public static class ChargingExtensions
{
    extension(decimal value)
    {
        /// <summary>Reads like a unit: <c>22m.kW</c>.</summary>
        public Kilowatts kW => new(value);
    }

    extension(Kilowatts)
    {
        public static Kilowatts FromWatts(decimal watts) => new(watts / 1000m);

        public static KilowattHours operator *(Kilowatts power, TimeSpan duration) =>
            new(power.Value * duration.Ticks / TimeSpan.TicksPerHour);
    }

    extension(ImmutableArray<MeterSample> history)
    {
        /// <summary>The last sample taken at or before a time (the history is in order).</summary>
        public MeterSample? this[DateTimeOffset at] =>
            history.LastOrDefault(sample => sample.TakenAt <= at);
    }

    // Preview of section 10.2: once Akka.NET is referenced, one block gives every IActorRef a
    // Send that accepts only the protocol union, and tells the case inside it, never the union.
    //
    // extension(IActorRef self)
    // {
    //     public void Send(ChargerProtocol msg) => self.Tell(msg.Value);
    // }
}
```

The first block names its receiver, so its members are instance members; `(-1m).kW` still throws, because it goes through the guard. The second names only a type, so its members are static: you call `Kilowatts.FromWatts(7_400m)`, and `38m.kW * TimeSpan.FromMinutes(30)` is 19 kWh. Ticks keep the arithmetic exact in `decimal`. The third is the indexer: `history[1]` is still the built-in `int` one, and `history[PluggedInAt.AddSeconds(90)]` is the extension, which returns the last sample taken by then, or `null` before the first.

Extension members cost discoverability: a reader of `power * duration` has to find the class that declared the operator, so keep them next to the types they serve.

> **Try it**
>
> ```bash
> git checkout ch03-s07
> git diff ch03-s06 ch03-s07 --stat
> git diff ch03-s06 ch03-s07 -- learn/Ch03.LanguageLab.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 96 insertions(+)`. The run reports `total: 101`, `failed: 0`, with 5 tests in `ExtensionMemberTests`.

## 3.8 Patterns that read like rules; time and identity

List patterns (C# 11) match a sequence by its elements:

```csharp
// File: learn/Ch03.LanguageLab.Tests/PatternTests.cs @ ch03-s08
private static string Classify(ImmutableArray<MeterSample> history) => history switch
{
    [] => "no readings",
    [_] => "one reading",
    [.., var previous, var last] when last.RegisterWh < previous.RegisterWh =>
        "the register went backwards",
    [var first, .., var last] => $"{last.RegisterWh - first.RegisterWh} Wh delivered",
};

private static bool IdleFeeApplies(ChargingSnapshot snapshot) =>
    snapshot is { PluggedIn: true, Power.Value: 0m, IdleFor.TotalMinutes: > 15 };
```

`Classify` needs no discard: the guarded arm does not count toward exhaustiveness, but the last arm covers two or more readings. `IdleFeeApplies` uses extended property patterns; exactly 15 idle minutes are free.

The compiler cannot see the `init` guard, so a switch on `power.Value` needs a `< 0m` arm. Throw `UnreachableException` there; a discard would hide the assumption.

C# 15's *labeled break* leaves nested loops at once, here at the first faulted connector:

```csharp
// File: learn/Ch03.LanguageLab.Tests/PatternTests.cs @ ch03-s08
chargePoints:
foreach (var (chargePointId, connectors) in site)
{
    for (var index = 0; index < connectors.Length; index++)
    {
        inspected++;
        if (connectors[index] is Faulted)
        {
            fault = new ConnectorKey(chargePointId, index + 1);
            break chargePoints;
        }
    }
}
```

C# 15's *collection expression arguments* pass constructor arguments: `HashSet<string> tokens = [with(StringComparer.OrdinalIgnoreCase), "04A1B2C3", "04a1b2c3"];` holds one token UID.

### Time and identity

Code that reads `DateTime.UtcNow` can be tested only by waiting. [`TimeProvider`](https://learn.microsoft.com/en-us/dotnet/standard/datetime/timeprovider-overview) (.NET 8) abstracts the clock, timers and delays; `FakeTimeProvider`, its test double, moves, fires timers and completes a `Task.Delay` only when a test advances it. `ReservationTimer` accepts either:

```csharp
// File: learn/Ch03.LanguageLab.Tests/ReservationTimer.cs @ ch03-s08
/// <summary>A reservation that runs out. It reads the time only through the clock.</summary>
public sealed class ReservationTimer(TimeProvider clock, TimeSpan holdFor)
{
    public DateTimeOffset ExpiresAt { get; } = clock.GetUtcNow() + holdFor;

    public bool HasExpired => clock.GetUtcNow() >= ExpiresAt;
}
```

From section 7.4, deciders receive the time as data; only the shell asks `TimeProvider`.

A version 7 GUID ([RFC 9562, section 5.7](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.7)) starts with a 48-bit Unix millisecond timestamp, so ids sort roughly in creation order, which suits journals and database indexes. [`Guid.CreateVersion7`](https://learn.microsoft.com/en-us/dotnet/api/system.guid.createversion7) (.NET 9) accepts the timestamp; the shared kernel makes the clock mandatory:

```csharp
// File: src/Ohmline.SharedKernel/Identity/GuidV7.cs @ ch03-s08
public static class GuidV7
{
    public static Guid New(TimeProvider clock) => Guid.CreateVersion7(clock.GetUtcNow());
}
```

Ids from one millisecond differ, but *never* assume their order.

> **Try it**
>
> ```bash
> git checkout ch03-s08
> git diff ch03-s07 ch03-s08 --stat
> git diff ch03-s07 ch03-s08 -- learn/Ch03.LanguageLab.Tests src/Ohmline.SharedKernel/Identity
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 274 insertions(+), 1 deletion(-)`. The run reports `total: 121`, `failed: 0`: 12 tests in `PatternTests`, 5 in `TimeTests` and 3 in `GuidV7Tests`.

## 3.9 Serialization reality check: unions and closed records on the wire and in the mailbox

Tag `ch03-s09` tests what System.Text.Json and Akka.NET 1.5.76 do with unions and closed records.

### System.Text.Json

System.Text.Json in .NET 11 writes a union as its bare case, with no discriminator: a `ConnectorStatus` holding `Occupied` becomes `{"SessionId":"session-a"}`. Reading that back throws a `JsonException`, because all three cases are JSON objects and nothing says which one this is.

Only cases that are different kinds of JSON token, as in `ConfigurationValue(int, bool, string)`, round-trip unaided. For object cases, `[JsonUnion(TypeClassifier = typeof(JsonUnionTypeStructuralClassifier))]` picks the case by property names, so each needs one the others lack. `Available` has none, so `ConnectorStatus` throws `NotSupportedException` at first use, even for writing; the source generator reports SYSLIB1227 at build time. Unions are not a wire format.

Closed records are, with one setting. Without it, leaf members are dropped:

```csharp
// File: learn/Ch03.LanguageLab.Tests/SerializationRealityTests.cs @ ch03-s09
ChargerCommand command = new RemoteStop("OHM-SLC-0042", "session-a");

var json = JsonSerializer.Serialize(command);

json.ShouldBe("""{"ChargePointId":"OHM-SLC-0042"}""");
```

> **Warning:** the session id is gone, and nothing failed. A closed record serialized through its base type without polymorphism loses every leaf field. Turn on `InferClosedTypePolymorphism` in the `JsonSerializerOptions` or on the base type, or list `[JsonDerivedType]`s.

Inferred polymorphism round-trips even a leaf two closed levels down, but its discriminator, `$type`, is the type name, so renaming the record breaks every stored document. Explicit discriminators, chosen once and kept forever, fix that:

```csharp
// File: learn/Ch03.LanguageLab.Tests/TariffEvent.cs @ ch03-s09
[JsonPolymorphic(TypeDiscriminatorPropertyName = "$event")]
[JsonDerivedType(typeof(TariffPublished), "tariffs.tariff-published.v1")]
[JsonDerivedType(typeof(TariffWithdrawn), "tariffs.tariff-withdrawn.v1")]
public closed record TariffEvent(string TariffId);

public sealed record TariffPublished(string TariffId, decimal PricePerKwh) : TariffEvent(TariffId);
```

Section 10.3 uses a manifest registry instead, so the domain types carry no attributes.

### The Akka.NET mailbox

Akka.NET picks a `Receive<T>` handler by the message's runtime type, with no union conversion:

```csharp
// File: learn/Ch03.LanguageLab.Tests/HandlerReportingActor.cs @ ch03-s09
public HandlerReportingActor()
{
    Receive<Occupied>(occupied => Sender.Tell($"Receive<Occupied>: {occupied.SessionId}"));
    Receive<ConnectorStatus>(
        status => Sender.Tell($"Receive<ConnectorStatus>: {Describe(status)}"));
    Receive<ChargerCommand>(
        command => Sender.Tell($"Receive<ChargerCommand>: {command.GetType().Name}"));
}
```

`Tell` takes an `object`, so telling a `ConnectorStatus` variable boxes the union struct, and only `Receive<ConnectorStatus>` matches. Telling `status.Value!`, an `Occupied`, reaches only `Receive<Occupied>`, and goes unhandled without it. A closed leaf such as `RemoteStop` reaches its base's handler, `Receive<ChargerCommand>`.

Akka.NET 1.5's default `NewtonSoftJsonSerializer` round-trips a closed record but reads a union back with a `null` `Value` and no exception. With `akka.actor.serialize-messages = on`, every message is serialized as if it crossed the network:

```mermaid
sequenceDiagram
    participant Test as AkkaUnionTests
    participant Json as NewtonSoftJsonSerializer
    participant Act as HandlerReportingActor
    Test->>Json: Ask with a ConnectorStatus holding Occupied
    Json->>Json: ToBinary writes the case, FromBinary drops it
    Json->>Act: ConnectorStatus with Value == null
    Act->>Act: the ConnectorStatus handler, Describe takes the null arm
    Act-->>Test: reply ending in "empty"
```

Without its `null` arm, the actor's switch would throw. Run every actor test with this setting (section 10.4), or the first cluster deployment finds the bug.

> **Anti-pattern: persisting or telling a union wrapper.** A union told, asked, replied with or persisted arrives in the wrong handler, or empty after serialization. Send `.Value`, a closed-record case, through a typed `Send` (section 10.2). Branch `wrong/ch10-s02-union-on-the-wire` shows the reply version of the failure.

`docs/house-style.md` collects this chapter's rules, each naming its test, including:

*File: docs/house-style.md @ ch03-s09*

> - **Never `Tell`, `Ask`, reply with or `Persist` a union.** `Tell` takes `object`, so the union
>   arrives boxed as the union struct: `Receive<Occupied>` does not see it, only
>   `Receive<ConnectorStatus>` does. Send the case, `.Value`, through a typed `Send` (section 10.2).

> **Version note:** these results are for Akka.NET 1.5.76 and .NET 11 (SDK 11.0.100), and Akka.NET 1.6 changes the Akka.NET half of them. Its compile-time, source-generated serializer, `Akka.Serialization.V2`, round-trips closed hierarchies (a leaf sent as its base, and a field typed as the base) and a union held *as a field*; the sample's `upgrade/akka-1.6` branch tests both on 1.6.0-beta5 (section 21.10). From 1.6.0-beta6 it also accepts a union as the message itself ([akkadotnet/akka.net#8908](https://github.com/akkadotnet/akka.net/pull/8908)). The rule above holds for 1.5, and ADR 0003 names V2 as the reason to revisit it.

> **Try it**
>
> ```bash
> git checkout ch03-s09
> git diff ch03-s08 ch03-s09 --stat
> git diff ch03-s08 ch03-s09 -- learn/Ch03.LanguageLab.Tests docs/house-style.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `12 files changed, 403 insertions(+)`. The run ends with `total: 137`, `failed: 0`, `succeeded: 137`: 10 tests in `SerializationRealityTests` and 6 in `AkkaUnionTests` join the 121 from section 3.8.

## Summary

- Learning tests turn questions about a young language into executable answers that fail first when the SDK changes.
- A `field`-validated `init` accessor guards constructors and with-expressions alike; `default` still bypasses every accessor, so choose a `sealed record` where a default instance must never exist.
- A union is a struct holding one of a fixed list of existing types; switches over it are exhaustive, but a default union holds no case, so every switch a default can reach needs a `null` arm, and nested unions need one explicit hop.
- A `closed` record hierarchy is exhaustive across assemblies and works with `Receive<TBase>`; with CS8509 and CS8655 as errors, a new case breaks the build wherever it is not handled.
- Expected failures are values: `Result<T, E>` with `Map`, `Bind` and `Match` replaces exceptions and result libraries, and static abstract members give every value object the same `TryCreate`.
- Extension members and patterns let code read like the domain's rules; `TimeProvider` and Guid v7 keep time a controllable input.
- Unions stay in process: Akka.NET delivers the boxed union and its 1.5 serializer empties it, and System.Text.Json cannot read object-shaped cases back; closed records with explicit discriminators are what travel.

## DDD canon covered

Value Objects (smart constructors, unions); Invariants; Supple design: Closure of Operations; Shared Kernel (the project begins; the pattern is in section 5.5); Serialization strategy and serializer IDs (motivation); Functional core / actor shell; Anti-pattern catalog (persisting or telling a union wrapper).

## Exercises

1. **Reflect.** Decide whether the depot board's read model should hold connector status as a union or a closed record, weighing exhaustiveness, data shared by every case (a connector id) and how the board receives updates.
2. **Reflect.** `Kilowatts` is a struct with a valid default; `StateOfCharge` is a sealed record with a private constructor. For a `TokenUid` that must be eight upper-case hex digits, compare the two shapes on allocation, the `default` problem and how much code must check for an invalid instance.
3. **Extend.** Starting from `ch03-s05`, add `MapError<ENext>(Func<E, ENext> map)` to the extension block in `Result.cs`. Write a test in `ResultTests` that turns the `string` error of `ParseConnectorNumber("two")` into a `StartError` and one that shows a success passes through untouched.
4. **Break it.** At `ch03-s03`, add `public sealed record Reserved(string TokenUid);` and list it as a fourth case of `ConnectorStatus`. Build, and expect `error CS8509` at both switches in `UnionTests`, each naming the pattern `Ch03.LanguageLab.Tests.Reserved` as not covered. This is the depot board's bug, caught before it ships.
5. **Break it.** At `ch03-s09`, remove the `[JsonPolymorphic(InferClosedTypePolymorphism = true)]` attribute from `ConnectorEvent`. Expect `Given_inferred_polymorphism_on_the_type_when_written_then_the_type_name_is_used` to fail at its `ShouldStartWith` assertion, because the JSON no longer starts with a `$type` and the token UID has vanished from it.
