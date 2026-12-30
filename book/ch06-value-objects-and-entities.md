# Chapter 6. Value Objects and Entities

> **In this chapter you will:**
>
> - replace bare decimals with `Energy`, `Power`, `Current` and `Voltage`, and watch the compiler reject power plus energy;
> - write smart constructors that return `Result<T, ValidationError>` and chain them with `Bind`, so bad input becomes a value, not an exception;
> - keep money in one currency and round it only through a named `RoundingPolicy`;
> - give every cross-context identifier its own type, and find a meter register that went backwards anywhere in a history;
> - model a connector as an entity inside its charge point, compared by identity, not as an actor;
> - translate the AssetTrack export into site configurations or explicit rejections, and test value objects with CsCheck properties.

> **Starting point:** `ch05-s09`, ADR 0006 and the responsibility layers from section 5.9.
>
> ```bash
> git checkout ch05-s09
> ```

::: story

## The story: Twenty-two

Doug wiped the rating plate with his thumb. It was riveted under the cable holster, about the size of a playing card, and when the dust came off it said 22 kW.

"Twenty-two. Same as the day we bolted it to the wall."

I was holding the other twenty-two. A driver had charged here at the west garage, and at 18:05 on Tuesday she had forwarded her receipt to support. Sam had left it on my desk that morning with a question mark on it in pen and nothing else, which from Sam is a long letter. The receipt charged her for 22 kWh at 0.42 USD per kWh. Her car, she said, had taken 11.3.

It was Wednesday afternoon, the first week with the clocks back, and the light was going already. The garage is the kind of concrete that keeps the cold in. Kevin had his laptop open on the roof of Doug's car, which is desk height if you are Kevin, and I read round his elbow.

"Here's what priced it." He had the method up, `PriceEnergy(decimal kilowattHours, decimal rate)`. "And here's the call." His finger was under the first argument, `connector.MaxPower`. "That's a `decimal`. It holds 22. The connector's rating, in kilowatts. That plate."

"So somebody mistyped," Doug said.

"I typed it. I didn't mistype anything. They're both `decimal`. The compiler had nothing to say."

"You test these things."

"I tested this one." He ran it for us, and it passed, there on the roof of the car. Its fixture used 22 for the rating and 22 for the energy. "It proves that 22 is 22. I'd still stand behind that."

I enjoyed that more than was decent. For seven weeks Kevin had been exact at me, and here was a green test of his that had been billing people for the number on a plate. I had spent Monday and Tuesday on the rule I promised Janet in the yard, the one that failed at 07:40 in September. It had gone fast. It was sitting in the repository waiting for him to be impressed.

"Is she the only one?" Doug asked.

"She's the only one who checked her car. I'll have the others for Billing in the morning." Kevin scrolled back up to the call. "Until then it's the three of us."

Nobody at the garage was thinking about the depot. At 08:15 that morning Northgate had sent it a notice, and it had stayed under its limit, and Rachel's shift sheet was somewhere between there and my desk, unread.

Since we were on numbers, Doug had two more from that week. On Monday an operator at the Ogden library had typed `22 kW` into the site settings form, and the form had refused it and not said why. And a charger had sent in a meter value of `-5`.

"What did yours do with that?"

"Kept it," Kevin said. "Minus five is a perfectly good `decimal`."

Then he turned the laptop toward me, and it was my code on the screen. Monday's and Tuesday's. I hadn't known he had it open. Every number in it was a `decimal`, and he put his finger under one of them, the way he had with his own.

"Is this kilowatts?"

The parameter was called `requestedKw`. "Kilowatts."

"How do you know?"

"It says so," I said, and heard it.

"Mine had a good name too." He tipped his head at the receipt in my hand. "`kilowattHours`."

A car came up the ramp with its headlights on, and the three of us waited for it to go by as if it might be listening. I looked down my rule. I could have said what every number in it was. So could Kevin have, about his, on the day he wrote it.

"Units first," he said. "Then the rule."

He took no pleasure in saying it, which left me nothing to resent.

Nobody talked on the way back, and I did the sum I had been putting off. On Friday, in the yard, I had told Janet that the next thing we wrote would be the rule. She had told me what that bought: Linda's last five weeks, in place of Kevin's list, the one Russ liked because everything on it had a price. That was five days before, and I had spent two of them writing decimals and being pleased with myself. By morning Billing would know, and Janet hears what Billing hears. If she heard about my rule from anybody but me, I knew which piece of paper she would pick up.

So I went straight up with my coat still on, before anyone else could. Her window was dark already. I put the receipt on her desk and said it in one breath: the old system couldn't tell 22 kW from 22 kWh, my rule couldn't either, and I wanted a week to give the numbers their units before I wrote another line of it.

Janet read the receipt before she answered, question mark and all, and I filled the quiet for her. I was partway into the difference between a kilowatt and a kilowatt-hour when she lifted one finger off the desk.

"Does Kevin agree with you?"

"He said it before I did."

It was true. I had gone over it on the stairs, looking for a version in which it wasn't.

She pulled her legal pad across and wrote two lines, then turned it round so that I could read them. "Rule: week of the 16th". Under that, "Screen: Friday the 13th". She had written the second one without a flicker, and I decided not to be the person who mentioned it.

"The week comes out of the five. Northgate's review is where it was. And on that Friday I see something on a screen, whatever state it's in."

"And Linda's weeks?"

"The condition hasn't moved." She turned the pad back to face her. "The date has. Once."

That was all of it. I had come up the stairs with a speech about Linda, and I went down with the speech unused and a week gone.

Kevin was back at his desk. He had changed one number in his fixture, so that the session delivered 11.3. The test was red, as it should have been since the day he wrote it. The build still had nothing to say about the line that called `PriceEnergy`.

:::

## 6.1 Primitive obsession in charging: kW versus kWh versus A

At `ch05-s09` every quantity is a `decimal`, which cannot tell 22 kW from 22 kWh. This is **Primitive Obsession** (Fowler and Beck, [*Refactoring*](https://www.informit.com/store/refactoring-improving-the-design-of-existing-code-9780201485677), 1999, ch. 3 "Bad Smells in Code"): domain concepts carried as primitives, with their rules spread over every caller. NASA lost the Mars Climate Orbiter in 1999 to pound-force seconds read as newton-seconds ([Mishap Investigation Board, Phase I Report](https://llis.nasa.gov/llis_lib/pdf/1009464main1_0641-mr.pdf), section 4 "MCO Root Cause").

### The idea: whole values that know their dimension

A **value object** ([Evans 2003](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 5 "A Model Expressed in Software", section "Value Objects") is defined entirely by its attributes: it has no identity, equal ones are interchangeable, and it never changes. Cunningham's [*Whole Value* pattern](http://c2.com/ppr/checks.html#1) (1994) makes a number and its unit one value.

Two of the patterns for supple design, one that is easy to change (Evans 2003, ch. 10 "Supple Design"; [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)) shape the operations:

- **Closure of Operations.** The result has the arguments' type: energy plus energy is energy.
- **Standalone Classes.** A class with no dependencies in the model can be understood and tested alone.

**Dimensional analysis** combines different dimensions only where a physical law gives the result:

```mermaid
flowchart LR
    V["Voltage (V)"] -- "× Current" --> P["Power (kW)"]
    P -- "× TimeSpan" --> E["Energy (kWh)"]
    E -- "÷ TimeSpan" --> P
    P -- "± Power" --> P
    E -- "± Energy" --> E
```

The loops are Closure of Operations (current and voltage have them too). An operation without an arrow, such as power plus energy, should not compile.

### The code: units as readonly record structs

Tag `ch06-s01` adds `Energy`, `Power`, `Current` and `Voltage`. `Energy` shows the shape they share:

```csharp
// File: src/Ohmline.SharedKernel/Units/Energy.cs @ ch06-s01
public readonly record struct Energy :
    IAdditionOperators<Energy, Energy, Energy>,
    ISubtractionOperators<Energy, Energy, Energy>,
    IComparisonOperators<Energy, Energy, bool>,
    IAdditiveIdentity<Energy, Energy>
{
    public Energy(decimal kilowattHours) => KilowattHours = kilowattHours;

    public decimal KilowattHours
    {
        get;
        init => field = value >= 0m
            ? value
            : throw new ArgumentOutOfRangeException(
                nameof(KilowattHours), value, "Energy is never negative.");
    }
    // ...
    public static Energy Zero => default;

    static Energy IAdditiveIdentity<Energy, Energy>.AdditiveIdentity => Zero;
    // ...
    public static Energy operator +(Energy left, Energy right) =>
        new(left.KilowattHours + right.KilowattHours);
// ...
}
```

The `field`-backed `init` (section 3.2) guards the constructor and every `with`; the generic-math interfaces (section 3.6) let generic code sum quantities. The default is a meaningful zero.

One static class holds the laws, so each unit stays standalone:

```csharp
// File: src/Ohmline.SharedKernel/Units/Dimensions.cs @ ch06-s01
public static class Dimensions
{
    extension(Power)
    {
        /// <summary>
        /// Energy delivered at a constant power. Counting in ticks keeps the arithmetic exact.
        /// </summary>
        public static Energy operator *(Power power, TimeSpan duration) =>
            new(power.Kilowatts * duration.Ticks / TimeSpan.TicksPerHour);

        public static Energy operator *(TimeSpan duration, Power power) => power * duration;
    }

    extension(Energy)
    {
        /// <summary>The average power over a duration. Over no time at all, it throws.</summary>
        public static Power operator /(Energy energy, TimeSpan duration) =>
            new(energy.KilowattHours * TimeSpan.TicksPerHour / duration.Ticks);
    }

    extension(Voltage)
    {
        /// <summary>Single-phase power, with a power factor of one.</summary>
        public static Power operator *(Voltage voltage, Current current) =>
            new(voltage.Volts * current.Amperes / 1000m);
    }
}
```

C# 14 extension operators let callers write `power * duration`; an `extension(Power)` block, which names a type but no parameter, declares static members. Ticks avoid `TotalHours`, a `double`, so 7.4 kW for 90 s is exactly 185 Wh.

Passing a `Power` where an `Energy` belongs, the receipt's mistake, no longer compiles. `UnitCompileErrors.cs` keeps three similar mistakes inside `#if DEMO_COMPILE_ERRORS`:

```text
$ dotnet build tests/Ohmline.SharedKernel.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
...(11,73): error CS0019: Operator '+' cannot be applied to operands of type 'Power' and 'Energy'
...(14,75): error CS0029: Cannot implicitly convert type '...Units.Energy' to '...Units.Power'
...(17,57): error CS0019: Operator '+' cannot be applied to operands of type 'Energy' and 'decimal'
```

### Consequences

The guards throw because a negative quantity is a caller's bug; section 6.2 handles expected bad input. `decimal` sums are exact at Ohmline's resolution (section 6.8 finds the limit). The cost is conversion at the edges, such as watt-hours from chargers.

> **Try it**
>
> ```bash
> git checkout ch06-s01
> git diff ch05-s09 ch06-s01 --stat
> dotnet test --solution Ohmline.slnx
> dotnet build tests/Ohmline.SharedKernel.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
> ```
>
> The diff shows `9 files changed, 399 insertions(+)`. The test run reports `total: 201`, `failed: 0`, with 17 new tests in `UnitTests` and `DimensionTests`. The last build fails with the three errors above, next to the two demos from Chapter 3 in the same project.

## 6.2 Smart constructors that return unions

### The idea: parse once, into a type that cannot be wrong

A **smart constructor** is the only way to get a constrained type from raw input. It returns the value or a reason (Wlaschin [2018](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/), ch. 6 "Integrity and Consistency in the Domain"), where a `catch` would hide which rule failed. A validator answers yes or no and forgets what it learned; a parser returns a more precise type that later steps can rely on (King, ["Parse, don't validate"](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/#the-power-of-parsing), 2019).

Bad input is expected, not a bug, and its errors never leave the process, so by ADR 0003 they form a union.

### The code: `ValidationError` and `TryCreate`

Tag `ch06-s02` replaces the placeholder error of section 3.6's `IValueObject<TSelf, TValue>`:

```csharp
// File: src/Ohmline.SharedKernel/ValidationError.cs @ ch06-s02
namespace Ohmline.SharedKernel;

/// <summary>
/// Why a raw value is not a valid value object. Invalid input is expected, so a smart constructor
/// returns this inside a <see cref="Result{T, E}"/>; it never throws it.
/// </summary>
public union ValidationError(OutOfRange, Malformed, Missing)
{
    /// <summary>A sentence for logs and people. Code decides by the case, never by this.</summary>
    public string Message => this switch
    {
        OutOfRange error => FormattableString.Invariant(
            $"{error.Name} must be {error.Allowed}, not {error.Actual}."),
        Malformed error => $"{error.Name} must be {error.Expected}, not '{error.Input}'.",
        Missing error => $"{error.Name} is missing.",
        null => "This ValidationError is default: it holds no case.",
    };
}

/// <summary>A number outside the values the concept allows.</summary>
public sealed record OutOfRange(string Name, decimal Actual, string Allowed);

/// <summary>Text that does not have the concept's shape.</summary>
public sealed record Malformed(string Name, string Input, string Expected);

/// <summary>No value where one is required: null, empty or only white space.</summary>
public sealed record Missing(string Name);
```

The union may have a body because it declares no instance fields (section 3.4); every switch over a union needs the `null` arm.

Each unit implements that interface, as `Energy` does here:

```csharp
// File: src/Ohmline.SharedKernel/Units/Energy.cs @ ch06-s02
decimal IValueObject<Energy, decimal>.Value => KilowattHours;
// ...
public static Result<Energy, ValidationError> TryCreate(decimal kilowattHours) =>
    kilowattHours >= 0m
        ? Result.Ok(new Energy(kilowattHours))
        : Result.Fail<ValidationError>(
            new OutOfRange(nameof(Energy), kilowattHours, "0 kWh or more"));
```

`Result.Fail<ValidationError>` names its type because union conversions do not chain (section 3.5).

### Chaining with `Bind`

Parsing a power typed into a form takes three steps:

```csharp
// File: tests/Ohmline.SharedKernel.Tests/Units/SmartConstructorTests.cs @ ch06-s02
private static Result<Power, ValidationError> ParseKilowatts(string? text) =>
    Present("Power", text).Bind(ParseNumber).Bind(Power.TryCreate);

private static Result<string, ValidationError> Present(string name, string? text) =>
    string.IsNullOrWhiteSpace(text)
        ? Result.Fail<ValidationError>(new Missing(name))
        : Result.Ok(text.Trim());

private static Result<decimal, ValidationError> ParseNumber(string text) =>
    decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var number)
        ? Result.Ok(number)
        : Result.Fail<ValidationError>(new Malformed("Power", text, "a number of kilowatts"));
```

`Bind` runs the next step only on an `Ok` and passes an `Err` through untouched (Wlaschin's [railway-oriented programming](https://fsharpforfunandprofit.com/rop/), ch. 10 "Implementation: Working with Errors"):

```mermaid
flowchart LR
    T(["text"]) --> Present
    Present -- Ok --> ParseNumber
    ParseNumber -- Ok --> TryCreate["Power.TryCreate"]
    TryCreate -- Ok --> Done(["Ok: Power"])
    Present -- "Err: Missing" --> Fail(["Err: ValidationError"])
    ParseNumber -- "Err: Malformed" --> Fail
    TryCreate -- "Err: OutOfRange" --> Fail
```

Only the first failure is reported: `null` is `Missing`, `"22 kW"` is `Malformed`, `"-5"` is `OutOfRange`.

### Consequences

Use the throwing constructor (or `Create`) for values valid by construction, such as constants and test data, and `TryCreate` for outside input. Returned errors carry no stack trace. Removing `ValidationError`'s constructor makes this kernel version 2.0.0, safe only because the type never reached the wire or the journal.

> **Try it**
>
> ```bash
> git checkout ch06-s02
> git diff ch06-s01 ch06-s02 --stat
> git diff ch06-s01 ch06-s02 -- src/Ohmline.SharedKernel/Units/Energy.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `10 files changed, 217 insertions(+), 9 deletions(-)`. The test run reports `total: 216`, `failed: 0`: 5 new tests in `ValidationErrorTests` and 10 cases in `SmartConstructorTests`.

## 6.3 Money, currency and rounding

`Math.Round(8.285m, 2)` returns 8.28, because [.NET rounds midpoints to the even neighbour](https://learn.microsoft.com/en-us/dotnet/api/system.math.round#midpoint-values-and-rounding-conventions) by default, so whoever writes the call chooses a business rule without noticing.

### The idea: no amount without its currency, no rounding without a policy

The [*Money* pattern](https://martinfowler.com/eaaCatalog/money.html) (Fowler, [*Patterns of Enterprise Application Architecture*](https://www.informit.com/store/patterns-of-enterprise-application-architecture-9780321127426), 2002, ch. 18 "Base Patterns") is an amount and a currency, with Closure of Operations only inside one currency. In a price calculation, a second currency is a bug and throws; where two can legitimately meet, such as a statement across tariffs, the mismatch belongs in a `Result`.

Rounding needs Evans's **making implicit concepts explicit** (2003, ch. 9 "Making Implicit Concepts Explicit"): a rule hidden in scattered calls gets a named type.

### The code: `Money` and `RoundingPolicy`

Tag `ch06-s03` adds `Currency`, `Money`, `CurrencyMismatch` and `RoundingPolicy`:

```csharp
// File: src/Ohmline.SharedKernel/Monetary/Money.cs @ ch06-s03
public readonly record struct Money :
    IAdditionOperators<Money, Money, Money>,
    ISubtractionOperators<Money, Money, Money>,
    IMultiplyOperators<Money, decimal, Money>,
    IComparisonOperators<Money, Money, bool>
{
    // ...
    public static Money Zero(Currency currency) => new(0m, currency);
    // Snow College students: the first three to submit "flywheel" to Hidden Messages get 2 points.

    public Result<Money, CurrencyMismatch> TryAdd(Money other) =>
        Currency == other.Currency
            ? Result.Ok(this with { Amount = Amount + other.Amount })
            : Result.Fail(new CurrencyMismatch(Currency, other.Currency));

    public static Money operator +(Money left, Money right) =>
        new(left.Amount + right.Amount, CommonCurrency(left, right));

    public static Money operator -(Money left, Money right) =>
        new(left.Amount - right.Amount, CommonCurrency(left, right));

    /// <summary>Scales an amount, such as a price per kWh by the energy. Never rounds.</summary>
    public static Money operator *(Money money, decimal factor) =>
        money with { Amount = money.Amount * factor };
// ...
}
```

On mixed currencies the operators throw `InvalidOperationException`, from the private `CommonCurrency`. `CurrencyMismatch` is not a `ValidationError` case, because neither raw value is invalid. A zero needs a currency, so `Money` has no `IAdditiveIdentity`, and a generic sum cannot add up money by accident.

Rounding gets its own type:

```csharp
// File: src/Ohmline.SharedKernel/Monetary/RoundingPolicy.cs @ ch06-s03
/// <summary>
/// How amounts are rounded: to how many decimals, and which way. An implicit concept made
/// explicit: a tariff names its policy for its currency, and nothing else in Ohmline calls
/// <c>Math.Round</c> on money. Calculations stay unrounded until a policy rounds the result.
/// </summary>
public readonly record struct RoundingPolicy
{
    // ...
    /// <summary>Whole cents, halves away from zero, as on a receipt in dollars or euros.</summary>
    public static RoundingPolicy Cents { get; } = new(2, MidpointRounding.AwayFromZero);
    // ...
    public Money Round(Money money) =>
        money with { Amount = decimal.Round(money.Amount, Decimals, Mode) };
// ...
}
```

8.285 USD is 8.29 under `Cents` but 8.28 under `MidpointRounding.ToEven`. Section 8.3's price calculator rounds each line once and sums the rounded lines.

### Consequences

Text value objects follow `Currency`'s rule: the constructor takes only the canonical form (`USD`), while `TryCreate` also accepts what people type (`" usd "`) and returns the canonical form. `Money` and `RoundingPolicy` wrap two raw values, so neither implements the one-value `IValueObject`. The folder is `Monetary` because a type `Money` in a namespace `Money` breaks callers inside `Ohmline.SharedKernel.*` (error CS0118).

> **Note:** attribute arguments cannot be `decimal`. `[InlineData(8.285, 8.29)]` passes the nearest `double`s, which arrive as 8.285000000000000142… and 8.289999999999999147…, and rounding tests fail for reasons unrelated to the model. The money theories use `TheoryData<decimal, decimal>` with `[MemberData]`.

> **Try it**
>
> ```bash
> git checkout ch06-s03
> git diff ch06-s02 ch06-s03 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 371 insertions(+)`. The test run reports `total: 243`, `failed: 0`, with 27 new tests in `CurrencyTests`, `MoneyTests` and `RoundingPolicyTests`.

## 6.4 Identity: strongly typed identifiers

A method `ReserveConnector(string chargePointId, int connector, string token)` accepts its arguments in the wrong order without complaint, as does any method that receives a site code where a charge point id belongs.

### The idea: identity is a value too

An **entity** (Evans 2003, ch. 5 "A Model Expressed in Software", section "Entities"; "a thread of continuity and identity" in the [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)) is defined by identity, not attributes: a charge point stays the same through every change of state. The identity never changes, so it is a value object, with its own type so that a token cannot pass as a charge point id.

Choosing it is a modeling decision:

| Identifier | Kind | Why |
|---|---|---|
| `ChargePointId`, `SiteId` | Natural key | People read it off the device or the site plan |
| `ConnectorId` | Composite | Connector 1 means nothing without its charge point |
| `SessionId`, `JourneyId` | Generated (Guid v7) | Unique without coordination, in creation order |
| `TokenUid` | External | The card's UID, as the reader reports it |

All cross context boundaries, so they belong in the Shared Kernel (section 5.5).

### The code: six identifiers

Tag `ch06-s04` adds them. `ChargePointId` is the clearest:

```csharp
// File: src/Ohmline.SharedKernel/Identity/ChargePointId.cs @ ch06-s04
public readonly partial record struct ChargePointId : IValueObject<ChargePointId, string>
{
    private const string Shape = "OHM-, an area code, a hyphen and four digits, like OHM-SLC-0042";

    public ChargePointId(string value) => Value = value;
    // ...
    public static Result<ChargePointId, ValidationError> TryCreate(string value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return Result.Fail<ValidationError>(new Missing(nameof(ChargePointId)));
        }

        var canonical = value.Trim().ToUpperInvariant();
        return Format().IsMatch(canonical)
            ? Result.Ok(new ChargePointId(canonical))
            : Result.Fail<ValidationError>(new Malformed(nameof(ChargePointId), value, Shape));
    }

    public override string ToString() => Value;

    [GeneratedRegex("^OHM-[A-Z]{3}-[0-9]{4}$")]
    private static partial Regex Format();
}
```

The source-generated (hence `partial`) regular expression uses `[0-9]` because .NET's `\d` matches any Unicode digit, such as the Arabic-Indic four in `OHM-SLC-00٤2`.

`ConnectorId` pairs a `ChargePointId` with a `Number` of at least 1; `TryCreate` reads back its printed form, `OHM-SLC-0042/1`:

```csharp
// File: src/Ohmline.SharedKernel/Identity/ConnectorId.cs @ ch06-s04
public static Result<ConnectorId, ValidationError> TryCreate(string value)
{
    if (string.IsNullOrWhiteSpace(value))
    {
        return Result.Fail<ValidationError>(new Missing(nameof(ConnectorId)));
    }

    return value.Split('/') is [var chargePoint, var number]
        && int.TryParse(number, out var parsed)
        ? ChargePointId.TryCreate(chargePoint).Bind(id => TryCreate(id, parsed))
        : Result.Fail<ValidationError>(
            new Malformed(nameof(ConnectorId), value, "a charge point id, /, a number"));
}
```

`OHM-42/1` reports the `ChargePointId` error.

`SessionId` and `JourneyId` take their time from a clock that is passed in, as in `SessionId.New(TimeProvider clock)`, and accept only version 7: `Guid.Empty` is `Missing`, anything else `Malformed`. `SiteId` is kebab case starting with a three-letter area code (`slc-depot`), stricter than section 4.5's naming rules. `TokenUid` is 4 to 10 bytes of upper-case hexadecimal, so `04a2b3c4` and `04A2B3C4` are one card.

### Consequences

Allocation-free structs have a price: `default(ChargePointId).Value` is `null`, and no warning points at an uninitialized field.

An identity that names an aggregate in the journal must never change (section 4.5), yet relabelling a charge point changes its natural key. Generated keys avoid that, but nobody can read a Guid out on the phone.

> **Try it**
>
> ```bash
> git checkout ch06-s04
> git diff ch06-s03 ch06-s04 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `14 files changed, 519 insertions(+), 1 deletion(-)`. The test run reports `total: 292`, `failed: 0`, with 49 new tests under `tests/Ohmline.SharedKernel.Tests/Identity`.

## 6.5 Meter readings: monotonic registers and time

A charge point reports its register, a cumulative watt-hour counter: 1,200,000 Wh at 07:52 and 1,219,753 Wh at 08:31 mean 19.753 kWh delivered. A swapped meter may send 50 Wh, and a reconnecting gateway an older reading.

### The idea: a rule over a sequence

A register never decreases: an invariant over every adjacent pair of readings. A broken pair really came from the meter, and rejecting it would discard evidence, so the operation returns a union of the two faults, and the caller decides (section 7.7).

### The code: `MeterReading`, `MeterError` and `MeterHistory`

Tag `ch06-s05` adds the first behaviour in a context's domain:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Metering/MeterReading.cs @ ch06-s05
public sealed record MeterReading(Energy Register, DateTimeOffset At)
{
    // ...
    /// <summary>
    /// The energy delivered since an earlier reading. A reading taken before it, or a register
    /// lower than it, is not an exception: meters do this, and the caller decides what it means.
    /// </summary>
    public Result<Energy, MeterError> EnergySince(MeterReading previous)
    {
        if (At < previous.At)
        {
            return Result.Fail<MeterError>(new ReadingOutOfOrder(previous, this));
        }

        if (Register < previous.Register)
        {
            return Result.Fail<MeterError>(new RegisterWentBackwards(previous, this));
        }

        return Result.Ok(Register - previous.Register);
    }
}
```

`MeterReading` is a `sealed record`, not a struct, because no default reading makes sense. Each error carries both readings:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Metering/MeterError.cs @ ch06-s05
public union MeterError(RegisterWentBackwards, ReadingOutOfOrder);

/// <summary>The later register is lower: a meter reset, a meter swap or a firmware fault.</summary>
public sealed record RegisterWentBackwards(MeterReading Previous, MeterReading Current);

/// <summary>The reading was taken before the one it should follow.</summary>
public sealed record ReadingOutOfOrder(MeterReading Previous, MeterReading Current);
```

List patterns check every step of a history:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Metering/MeterHistory.cs @ ch06-s05
/// <summary>Rules over a session's meter readings, oldest first.</summary>
public static class MeterHistory
{
    /// <summary>
    /// Checks every step of the history and reports the first that breaks the rules. Comparing
    /// only the first and last readings would miss a register that went down and back up.
    /// </summary>
    public static Result<Unit, MeterError> Check(ReadOnlySpan<MeterReading> history)
    {
        while (history is [var previous, var current, ..])
        {
            if (current.EnergySince(previous) is Err<MeterError> error)
            {
                return error;
            }

            history = history[1..];
        }

        return Result.Ok();
    }

    /// <summary>The energy delivered over the whole history, if every step is sound.</summary>
    public static Result<Energy, MeterError> EnergyDelivered(ReadOnlySpan<MeterReading> history) =>
        history switch
        {
            [] or [_] => Result.Ok(Energy.Zero),
            [var first, .., var last] => Check(history).Bind(_ => last.EnergySince(first)),
        };
}
```

`return error;` compiles because a case converts implicitly to its union. The patterns in `EnergyDelivered` cover every length, so it needs no discard. For 1,200,000 Wh, 50 Wh, 1,201,230 Wh, last minus first gives a plausible 1.23 kWh; only `Check` reports `RegisterWentBackwards`.

### Consequences

A `ReadOnlySpan<MeterReading>` takes arrays, collection expressions and, through `AsSpan()`, an `ImmutableArray` without a copy.

> **Try it**
>
> ```bash
> git checkout ch06-s05
> git diff ch06-s04 ch06-s05 --stat
> git diff ch06-s04 ch06-s05 -- src/Charging/Ohmline.Charging.Domain
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `7 files changed, 203 insertions(+)`. The test run reports `total: 302`, `failed: 0`, with 10 tests in the new `Ohmline.Charging.Domain.Tests`.

## 6.6 Entities inside an aggregate: a connector is a record, not an actor

Connector 1 on `OHM-SLC-0042` becomes occupied at 07:52. A week later, after a cable fault, a technician derates it from 22 kW to 11 kW. It is the same plug throughout, but a record compares every member, so to a record the occupied, derated connector is a different value. Chapter 2 suggests another shape: its `ConnectorActor` gave each connector a mailbox of its own.

### The idea: local identity inside a boundary

A connector is an entity inside the `ChargePoint` aggregate (section 4.4). Outside objects may reference only the root (Evans 2003, ch. 6 "The Life Cycle of a Domain Object", section "Aggregates"; [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)), so an inner entity needs only a *local* identity, reached through the root.

Tests compare whole aggregate states, so `Connector` keeps record equality, which calls a connector derated from 22 kW to 11 kW different; a comparer answers identity questions.

### The code

Tag `ch06-s06` adds the entity:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/Connector.cs @ ch06-s06
/// <summary>
/// A connector as its charge point sees it. An entity: it stays the same connector while its
/// state changes. Not an actor: it lives inside the charge point's state and only the charge
/// point changes it, so a rule such as "one session per connector" is checked in one place.
/// As a record it compares every member; to compare identities, use
/// <see cref="ConnectorComparer.ById"/>.
/// </summary>
public sealed record Connector(ConnectorId Id, Power MaxPower, ConnectorState State);
```

`ConnectorState` is a placeholder until section 7.3. The comparer is one expression:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ConnectorComparer.cs @ ch06-s06
/// <summary>Entity equality for connectors: one id is one connector, whatever its state.</summary>
public static class ConnectorComparer
{
    // The key selector is also called for null, so a missing connector has a null key.
    public static EqualityComparer<Connector> ById { get; } =
        EqualityComparer<Connector>.Create(connector => connector?.Id);
}
```

A test passes it as a collection-expression argument (section 3.8). The derated connector is the same connector, so the set keeps only the first:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ConnectorTests.cs @ ch06-s06
var derated = Available with { MaxPower = new Power(11m) };

HashSet<Connector> connectors = [with(ConnectorComparer.ById), Available, derated];

connectors.Count.ShouldBe(1);
connectors.Single().MaxPower.ShouldBe(new Power(22m));
```

> **Version note:** the key-selector overload `EqualityComparer<T>.Create(Func<T, TKey>, IEqualityComparer<TKey>?)` sits beside .NET 8's `Create(Func<T?, T?, bool>, Func<T, int>?)`; the sample builds against it on the released SDK, 11.0.100. The selector is also called with `null`, hence `connector?.Id`.

> **Anti-pattern: one actor per database row.** An actor per connector turns the charge point's rules into a conversation: each check becomes an `Ask`, two commands interleave between the asks, and no single mailbox owns the rule. Inside the charge point's state, the same rule is a pattern match. Section 7.9 returns to this.

### Consequences

Chapter 2's mailbox per connector becomes one per charge point; section 7.1 weighs its throughput on the [Aggregate Design Canvas](https://github.com/ddd-crew/aggregate-design-canvas).

> **Try it**
>
> ```bash
> git checkout ch06-s06
> git diff ch06-s05 ch06-s06 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 83 insertions(+)`. The test run reports `total: 306`, `failed: 0`, with 4 tests in `ConnectorTests`.

::: story

## The story: Sixteen rows

By Monday there were three pieces of paper pinned to the whiteboard in the Sessions room: the west garage receipt, a shift sheet of Rachel's and a ticket from Sam. I had put them up in the order they reached me and meant to take them in the same order, and we were still on the first.

Under them, that morning, I ran our translator over Doug's forty rows from AssetTrack. It took one row of the export and gave back a connector's settings in our own words, or else a sentence saying why it wouldn't. Doug stood behind my chair. The Energy engineer had come down for the result and stayed by the door with his laptop shut under his arm. It was a gray morning, and we had the lights on.

"Nineteen translated," I read out. "Five skipped. Sixteen rejected."

"I need the depot in today," the engineer said. "Your rule wants a real limit to run against next week."

It was my rule he meant, and my week he was trying to save.

Doug leaned past my shoulder and read from the rejected list, the depot's own row first. "Priority 'Pubic' is neither Fleet nor Public." He didn't pause for it. He didn't pause for `Flet` either, or for a row that gave its time zone as `America/Denvr`.

"That's Denver." The engineer had come over to read it for himself. "And the first one is Public. What else could it be? You've already taken a blank as Public."

"The blank is Doug's rule. He told us to put down that he said so, and we put it down."

"Fine. This one isn't blank. It's one letter short."

I wanted to give it to him. Two weeks before, at Doug's second screen, I had wanted to mend every one of those typos on the way in, and Kevin had talked me out of it, and I had stayed talked out of it without ever feeling it. Now there was a man at my elbow offering me the depot by lunch for the price of a missing letter.

"Read it your way and it's right for months," Kevin said from his desk. "Then one day somebody goes looking for who decided a car went ahead of a bus, and it was a spelling."

"I have a site to configure today. You have a principle."

I looked at Doug. Since September that had been Doug's line, near enough, and "you" had always meant Kevin and me.

"You have a site with one row missing." Doug was talking to the engineer. "You know which row. You know why. That's more than I usually get."

The engineer looked from Doug to Kevin and back, and let it go.

The sixteen had been Doug's since October. What was new was the sentence beside each one. He read the first of them again, to himself this time, and asked me whether it did that for all of them. All sixteen, I said. He went down the list slowly. One row had a power written `3,7 kW`, and the translator declined to say what the comma meant.

"Three point seven. I asked AssetTrack for a point in that two weeks ago."

"And?" Kevin said.

"And it has a comma in it."

In six years the old system had never told Doug anything in a sentence. It wrote "status changed to 2", and he phoned Rachel to find out what had happened. He had me print the sixteen, and he stood at the printer and read the page to the bottom.

"I'll forward it as it is. I've never had anything to forward."

He folded it in three and put it in his shirt pocket. That was where he had kept Northgate's notice in September.

The engineer left with the depot's configuration, one row short.

Tuesday was the last day of the week Janet had given me, and Kevin spent it distrusting his own tests. He had thought of 22 and 22 once, he said, so what did an example prove about the cases he hadn't thought of? The night before he had installed a library that makes the cases up for you, and he hadn't trusted that since either. He gave it a law to check: run any power for any length of time, divide the energy by the same time, and the power comes back.

It failed on the first run. At 41.03 kW over 23 hours, 58 minutes and 27 seconds, what came back was 41.02 and a long row of nines.

"That's the generator. Nothing of ours does that."

I typed the same sum by hand into a test with no library in it. I wanted him to be right. The same nines came back.

Kevin looked at them for some time. "All right. It found that in one run. 393 tests. 392 pass, and one is out by a hair I can't see."

"How far out?"

It was Doug, in the doorway. He was holding a sticky note with one AssetTrack ticket number on it, for all sixteen rows.

"The twenty-seventh decimal place of a kilowatt."

"Is that wrong?"

Kevin gave it real thought. "It isn't equal."

"That's not what I asked."

:::

## 6.7 Value objects at the boundary: parsing a Big Ball of Mud

In AssetTrack's export (section 5.6), power is `200 kW`, `200000W` or `0.4 MW`, and a priority may be `F`, blank or `Pubic`. Parsing that in a `SiteConfiguration` constructor would teach the model AssetTrack's words; guessing would one day serve a public driver before a fleet.

### The idea: a pure translator that ends in value objects

An **Anticorruption Layer** (ACL; Evans 2003, ch. 14 "Maintaining Model Integrity", section "Anticorruption Layer") translates an upstream model into the downstream's terms. Here it is a pure function from rows to outcomes, and what cannot become a value object does not cross: ["parse, don't validate"](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/) at the scale of a file. The contract, `docs/acl/assettrack.md`, sets eleven ordered rules, no guessing, and exactly one outcome per row, hence a union. The diagram shows the pipeline:

```mermaid
flowchart LR
    CSV[("assettrack-export.csv")] --> Reader["AssetTrackCsvReader"]
    Reader -- "AssetTrackRow" --> Row["TranslateRow: rules 1-8"]
    Row --> Cross["Overrule: rules 9-11"]
    Cross --> Import["AssetTrackImport"]
    Import -- "Rows" --> Report["Translated / Skipped / Rejected"]
    Import -- "Sites" --> Model["SiteConfiguration"]
```

`TranslateRow` applies the rules one row decides alone; three `Overrule` passes catch duplicates, sites whose rows disagree, and connectors that need more than their site can give. Only `SiteConfiguration` values reach the model; the row outcomes are a report.

### The code: the Site Energy model and the ACL

Tag `ch06-s07` adds `SiteConfiguration`, `ConnectorConfiguration` and `PriorityClass` to the Site Energy domain. `PriorityClass` (`Fleet` or `Public`) is a `closed record`, because section 7.8 writes it into events. The configurations have private constructors and get-only properties, so `with` cannot bypass a rule. `SiteConfiguration` compares its `ImmutableArray` of connectors element by element, which a record alone would not (section 3.1).

The ACL project references only the Shared Kernel and the Site Energy domain. Its outcome type:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Acl.AssetRegistry/AssetRowTranslation.cs @ ch06-s07
public union AssetRowTranslation(Translated, Skipped, Rejected)
{
    public AssetTrackRow Row => this switch
    {
        Translated translated => translated.Row,
        Skipped skipped => skipped.Row,
        Rejected rejected => rejected.Row,
        null => throw new InvalidOperationException("This AssetRowTranslation is default."),
    };
}

/// <summary>An active connector, every field read with certainty.</summary>
public sealed record Translated(
    AssetTrackRow Row, SiteSettings Site, ConnectorConfiguration Connector);

/// <summary>A row not meant for Site Energy: retired, a test record, an exact duplicate.</summary>
public sealed record Skipped(AssetTrackRow Row, AssetTrackRule Rule, string Reason);

/// <summary>A row meant for Site Energy that cannot be trusted; a person has to fix it.</summary>
public sealed record Rejected(AssetTrackRow Row, AssetTrackRule Rule, string Reason);
```

For an active row, rules 2 to 8 are one `Bind` chain, nested because the last step needs every earlier value:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Acl.AssetRegistry/AssetTrackTranslator.cs @ ch06-s07
private static Result<Translated, Rejection> ReadActiveRow(AssetTrackRow row) =>
    ReadSiteId(row.SiteCode).Bind(siteId =>
        ReadPowers(row).Bind(CheckPlausibility).Bind(powers =>
            ReadTimeZone(row.TimeZone).Bind(timeZone =>
                ReadConnectorId(row.ChargerSerial, row.PlugNumber).Bind(connectorId =>
                    ReadPriority(row.Priority).Map(priority => new Translated(
                        row,
                        new SiteSettings(
                            siteId, powers.GridLimit, powers.SafetyMargin, timeZone),
                        ConnectorConfiguration.Create(
                            connectorId, powers.MinPower, powers.MaxPower, priority)))))));
```

A `Rejection` is a private record of a rule number and a reason. The throwing `ConnectorConfiguration.Create` is safe because `CheckPlausibility` ran first. A private extension member, `Under(rule)`, relabels a kernel `ValidationError` as a rejection and keeps its message. The power reader takes `0.4 MW` as 400 kW but rejects `3,7 kW` rather than guess what the comma means.

### Consequences

The committed CSV yields 19 rows translated, 5 skipped, 16 rejected, and four sites. Rejections say what to fix (`Priority 'Pubic' is neither Fleet nor Public`); the cost is 16 rows waiting for a person.

Purity has one exception: the translator reads the operating system's time zones. It searches `GetSystemTimeZones()` case-insensitively first, because `TimeZoneInfo.TryFindSystemTimeZoneById` proved case-sensitive on Linux in a fresh process. A wrong header throws `FormatException`. `SiteConfiguration` exposes `ConfiguredCapacity`, grid limit minus margin; effective capacity also subtracts curtailment (section 7.8).

> **Try it**
>
> ```bash
> git checkout ch06-s07
> git diff ch06-s06 ch06-s07 --stat
> git diff ch06-s06 ch06-s07 -- src/SiteEnergy/Ohmline.SiteEnergy.Domain
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `19 files changed, 1046 insertions(+)`. The test run reports `total: 381`, `failed: 0`: 11 tests in the new `Ohmline.SiteEnergy.Domain.Tests`, 63 in `Ohmline.SiteEnergy.Acl.AssetRegistry.Tests`, and one more architecture test for the ACL project's references.

## 6.8 Property-based tests for value objects

### The idea: state the law, let the machine search

**Property-based testing** (Claessen and Hughes, [QuickCheck](https://doi.org/10.1145/351240.351266), ICFP 2000) states a property that must hold for every input. A library generates inputs and shrinks a failing one toward a small counterexample. It only samples, so a passing property is evidence, not proof, and the example tests stay. Value objects have natural laws: associativity, commutativity, an identity element, monotonicity, bounded error, idempotence. These are Evans's **Assertions** (2003, ch. 10 "Supple Design", section "Assertions"): where a language cannot state them directly, the [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) says to "write automated unit tests for them". The book uses [CsCheck 5.0.2](https://www.nuget.org/packages/CsCheck/5.0.2) inside an ordinary `[Fact]`.

### The code: generators and properties

Tag `ch06-s08` adds generators at the resolution of real data:

```csharp
// File: tests/Ohmline.SharedKernel.Tests/Generators.cs @ ch06-s08
// Pins Gen to CsCheck's. Other property libraries have a Gen too (FsCheck's clashes with CS0104),
// and with the alias this file never depends on which namespaces happen to be imported.
using Gen = CsCheck.Gen;
// ...
internal static class Generators
{
    /// <summary>0 to 1 GWh, in watt-hours.</summary>
    public static readonly Gen<Energy> Energies =
        Gen.Long[0, 1_000_000_000].Select(wattHours => Energy.FromWattHours(wattHours));

    /// <summary>0 to 1 MW, in watts.</summary>
    public static readonly Gen<Power> Powers =
        Gen.Int[0, 1_000_000].Select(watts => Power.FromWatts(watts));
    // ...
    /// <summary>Amounts from -1,000 to 1,000 in one currency, to four decimal places.</summary>
    public static Gen<Money> AmountsIn(Currency currency) =>
        Gen.Long[-10_000_000, 10_000_000].Select(units => new Money(units / 10_000m, currency));

    public static readonly Gen<Money> Amounts = Currencies.SelectMany(AmountsIn);
}
```

At these resolutions `decimal` sums are exact, so a failure points at the model. Two unit properties:

```csharp
// File: tests/Ohmline.SharedKernel.Tests/Units/UnitPropertyTests.cs @ ch06-s08
[Fact]
public void Adding_energy_is_associative()
{
    Gen.Select(Energies, Energies, Energies)
        .Sample((a, b, c) => ((a + b) + c).ShouldBe(a + (b + c)));
}
// ...
[Fact]
public void Energy_over_its_duration_gives_back_the_power_to_a_milliwatt()
{
    Gen.Select(Powers, Durations.Where(duration => duration > TimeSpan.Zero))
        .Sample((power, duration) =>
        {
            var average = power * duration / duration;
            Math.Abs(average.Kilowatts - power.Kilowatts).ShouldBeLessThan(0.000_001m);
        });
}
```

With exact equality, the second fails, and CsCheck reports a counterexample and a seed that replays it:

```text
$ dotnet test --solution Ohmline.slnx
...
CsCheck.CsCheckException : Set seed: "4tjsd61cRvP6" ... (0 shrinks, 97 skipped, 100 total).
(41.03 kW, 23:58:27)
---- Shouldly.ShouldAssertException : average
    should be
41.03 kW
    but was
41.029999999999999999999999999 kW
```

`P × t` divides by `TimeSpan.TicksPerHour`, and `decimal` keeps 28 to 29 significant digits, so dividing back can be off in the 27th decimal; the committed property allows a milliwatt. The rounding bound depends on the policy:

```csharp
// File: tests/Ohmline.SharedKernel.Tests/Monetary/MoneyPropertyTests.cs @ ch06-s08
Gen.Select(Amounts, RoundingPolicies).Sample((money, policy) =>
{
    var step = new decimal(1, 0, 0, false, (byte)policy.Decimals);
    var limit = policy.Mode is MidpointRounding.ToEven or MidpointRounding.AwayFromZero
        ? step / 2
        : step;

    var error = Math.Abs(policy.Round(money).Amount - money.Amount);

    error.ShouldBeLessThanOrEqualTo(limit);
});
```

Rounding to the nearest moves an amount by at most half a step (one unit in the last kept decimal); directed modes, such as `ToZero`, by less than a whole step.

### Consequences

A property has no command, so its name is a sentence, not `Given…When…Then`. The units lack the `IComparable<T>` that Shouldly's ordering assertions need, so properties compare raw amounts. CsCheck also suggests a replay through `CsCheck_Seed`, which the sample has not exercised.

> **Try it**
>
> ```bash
> git checkout ch06-s08
> git diff ch06-s07 ch06-s08 --stat
> git diff ch06-s07 ch06-s08 -- Directory.Packages.props
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `6 files changed, 190 insertions(+)`. The test run reports `total: 393`, `failed: 0`, with 12 property tests in `UnitPropertyTests` and `MoneyPropertyTests`.

## Summary

- A number without its unit is Primitive Obsession; unit types make the receipt bug a compile error, and dimensional analysis lives in one place as extension operators.
- A smart constructor parses raw input once into a type that cannot be wrong, returning a union of error cases; constructors throw only for bugs.
- Money is an amount in one currency, and rounding is a named policy chosen by the tariff, not a side effect of whoever calls `Math.Round`.
- Identities are value objects too; natural, composite and generated keys answer different questions, and cross-context ones live in the governed Shared Kernel.
- A meter history is checked step by step, and a broken step is a reported fact, not an exception.
- An entity inside an aggregate is a record with local identity, compared by a key comparer; making it an actor scatters the aggregate's rules.
- An Anticorruption Layer can be a pure function that ends in value objects or explicit rejections, and property tests check the laws value objects promise for every input.

## DDD canon covered

Value Objects (smart constructors, unions); Entities; Supple design: Standalone Classes; Supple design: Closure of Operations; Supple design: Assertions; Making implicit concepts explicit; Shared Kernel; ACL; Big Ball of Mud; Anti-pattern catalog.

## Exercises

1. **Reflect.** Bidirectional charging lets a car feed energy back to the depot, but `Energy` is never negative. Allow negative `Energy`, add a type for flows, or keep one non-negative amount per direction? Weigh Closure of Operations, registers that never decrease, and what a receipt must show.
2. **Reflect.** Ohmline moves a charge point from the West Garage to the depot, and operations want a new label. Weigh the natural `ChargePointId` against a generated id with a separate label: support calls, persistence ids that never change (section 4.5), and AssetTrack rows that use the old label.
3. **Extend.** Starting from `ch06-s05`, add `MeterHistory.Anomalies`, which returns every broken step, not only the first. It worked when the history 1,200,000 Wh, 50 Wh, 1,201,230 Wh, 1,200,900 Wh reports two `RegisterWentBackwards` errors.
4. **Extend.** Starting from `ch06-s08`, write a generator for `ConnectorId` and the property that `ConnectorId.TryCreate(id.ToString())` returns `Result.Ok(id)` for every generated id; it worked when the property passes and fails as soon as `ToString` drops the slash.
5. **Break it.** At `ch06-s08`, change the milliwatt property in `UnitPropertyTests` to `average.ShouldBe(power)` and run the tests. Expect a `CsCheckException` with a seed and a counterexample, as in section 6.8. Then set `CsCheck_Seed` to that seed, as the message suggests, and check whether the same counterexample comes back.
6. **Break it.** At `ch06-s06`, change `connector?.Id` to `connector.Id` in `ConnectorComparer.cs` and build. Expect `error CS8602: Dereference of a possibly null reference`, because the key selector also receives `null`.
