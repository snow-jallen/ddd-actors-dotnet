# Chapter 9. Unit Testing the Domain

> **In this chapter you will:**
>
> - place every kind of Ohmline test on a layer of the pyramid and run the fast loop with xUnit v3 on Microsoft.Testing.Platform;
> - test any decider as Given events, When a command, Then events or a refusal, with a failure message that prints the whole scenario;
> - turn an expert's examples into a `TheoryData` table and a CSV file that the tests read;
> - check an aggregate's invariant after every decision of a thousand random command scripts, and read a shrunk counterexample;
> - test expiry, grace periods and time-of-use boundaries across midnight and daylight-saving changes with a `FakeTimeProvider`;
> - test a translator and every policy as tables, and recognize three DDD test smells.

> **Starting point:** `ch08-s07`, the three deciders, the price calculator and the policies of Chapters 7 and 8.
>
> ```bash
> git checkout ch08-s07
> ```

::: story

## The story: Nothing changed

Rachel had said come at two, which was when her shift ended, so on the Wednesday before Thanksgiving I drove Kevin and Linda out to the depot through what was left of Tuesday's snow and parked on the street side of the fence.

The depot office was warm and smelled of the kettle. Tomorrow's shift sheet was already pinned up by the door. Tomorrow was the holiday, and the early shift had one name on it.

Linda took the chair by the kettle and laid her roll of brown paper across her knees without opening it. "This one's yours," she said to me. "My twelve weeks end a week on Friday. Rachel's rules don't."

I had watched her do this since September, in one room after another, and would have said I knew how it went: she asked for something small, and then she waited, and people told her things they hadn't known they knew. I sat down across the desk from Rachel, opened my laptop, and typed "Rules" at the top of a page. In October I had put two pages headed "Requirements" on that same desk, and Linda had turned them face down in front of Doug.

I deleted the word. "Give me a morning," I said. "One morning."

"One that happened?"

"One you'd expect."

Rachel thought about it with her reading glasses in her hand. It took her a while, and I let it, which is harder than it looks from the chair by the kettle.

"Your new system lets a driver hold a connector from her own phone," she said. "Today dispatch does it, so this one hasn't happened yet." She nodded at the laptop. "A driver reserves connector 1 here at 07:52."

I typed it into a scratch test and ran it. "Accepted. Held until 08:07."

"Traffic's bad. Ten past eight she's still on the road, and she taps Reserve again."

I ran that. "Nothing changed."

"So she drives on, sure it's hers. Who told her it ran out?"

"Nobody," Kevin said.

"On a switch she'd have heard the line drop," Linda said, from beside the kettle.

"She's driving a bus," Rachel said. "She hears the bus. 08:11. A public driver reserves the same connector."

I ran it. The charge point looked at a reservation that had run out, and gave the connector to him.

"Quarter past, there's a car on connector 1 and two people whose phones say they're right. And I tell her the system did what it was built to do."

Kevin ran the tests. I think he wanted something to stand on. "662. All passing."

"Is her morning in there?" I asked.

He searched, and I could have saved him the trouble, because the row was mine. No test had the driver ask again once her own reservation had run out. None had failed, because none had asked.

"I wrote that row," I said. "Asking twice for something you already have ought to be harmless."

"While it's held, yes. At ten past she has nothing. A lapsed reservation is gone, whoever asks." Rachel put the glasses on. "Where is that tested?"

I turned the laptop round. She went down the screen slowly and read one line twice: `Decide(With("reserved"), ...)`.

"With what reserved? By whom? Until when?"

"It's a helper," Kevin said. "We type in what the charge point would remember."

"Nobody reserved it. Somebody typed that it was." She slid the laptop back across the desk. "If I want to know whether my sentence is in your 662, I have to ask one of you."

She said it the way she would tell a driver which bay was free. Neither of us had an answer. Kevin went looking for the place her sentence would go, and found two helpers that did the same typing, in two test projects. He had written one of them. He had never seen the other.

It was after four by then. The yard lights had come on over the snow, and Rachel had been off shift for two hours. I asked her for more mornings, as many as she would give a new duty officer.

"I'm in tomorrow," she said. "Holidays are quiet."

"Whatever you write, you'll be able to read it when it comes back."

I had no idea how. Linda picked up her roll of paper, which nobody had needed, and didn't tell me whether that had been the right thing to promise.

The building turns the heating off for Thanksgiving. I hadn't known that, never having been in it on one. I had told my mother I had to work, so I went to work, and by ten on Thursday I was alone on the second floor in my coat. The lights on our side go out if nobody moves for a while. I found that out as well. I was trying to type Rachel's morning as a table: a time, what happens, what the answer should be. Twenty minutes west of me she had a depot to herself. By noon I had three rows that I would have been willing to show her, and nothing on my machine that could read them.

At noon I phoned Vernal, because that was when they would be sitting down. It rang for a long time. I could see him getting up, and going round the table to the wall.

"It's me," I said.

"It's Thursday," my father said.

"It's Thanksgiving."

"That too."

Behind him I could hear the table: chairs, a serving spoon against a dish, my mother telling somebody where to put something down. He didn't say a word about my not being at it. He asked if I was at that outfit, and I said I was, and he asked if they had the heat on.

"No."

He let that sit. At the table somebody laughed, at something I hadn't heard. "Who's got the depot today."

"Rachel."

"The one with the cone."

"Yes."

"She got people?"

I looked at my three rows. I knew what Rachel did when a van and a hold arrived in the same minute. I knew she kept her glasses on a cord.

"I don't know," I said. I had sat in that woman's office for two hours the day before.

:::

## 9.1 The test pyramid for a functional core and an actor shell

### The idea: the shape of the test suite follows the shape of the code

In Mike Cohn's **test pyramid** ([*Succeeding with Agile*](https://www.informit.com/store/succeeding-with-agile-software-development-using-scrum-9780321579362), 2009, ch. 16 "Quality", section "Automate at Different Levels", pp. 311–313), many fast, isolated tests sit below fewer slow, integrated ones. A domain model suits it because its rules can be tested in isolation; a transaction script pushes tests upwards (Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/), 2021, ch. 10 "Design Heuristics", section "Testing Strategy").

Tag `ch09-s01` adds `docs/testing-strategy.md`, condensed here, bottom layer first:

| Layer | What it proves | Tools | From |
|---|---|---|---|
| Domain | The rules: decisions, evolution, policies, translations, prices | xUnit v3, Shouldly, CsCheck, `FakeTimeProvider` | Chapter 6 |
| Actor | The shell's protocol: replies, timers, supervision | Akka.TestKit.Xunit | Chapter 10 |
| Persistence | Recovery, failed writes, snapshots | Akka.Persistence.TestKit.Xunit | Chapter 10 |
| Hosted | Registration and sharding on one node | Akka.Hosting.TestKit | Chapter 12 |
| Integration | HTTP, Akka.NET and a real PostgreSQL journal | Testcontainers | Chapter 12 |
| System | The whole application, end to end | Aspire.Hosting.Testing | Chapter 16 |

This chapter fills the bottom layer; the sample omits multi-process cluster tests (`Akka.MultiNode.TestAdapter`). Three rules choose the layer:

*File: docs/testing-strategy.md @ ch09-s01*

> 1. **Test a rule where it lives.** A rule in `Decide` is tested by calling `Decide`. Testing it
>    through an actor proves the same rule more slowly, and a failure no longer says whether the
>    rule or the shell is wrong.
> 2. **Go one layer up only for what the lower layer cannot show.** An actor test that a rejected
>    command writes nothing is worth having; an actor test for every row of a decision table is not.
> 3. **A bug found in a higher layer gets a test in the lowest layer that can show it**, and the
>    higher test stays only if it proves something else as well.

### xUnit v3 on Microsoft.Testing.Platform

The test projects use xUnit v3 4.0.3 on Microsoft.Testing.Platform (MTP):

- **A test project is a program** (`OutputType` `Exe`): xUnit generates `Main`. Top-level statements replace it (CS7022), and no test runs.
- **`global.json` selects the runner** in its `test` section (section 1.7).
- **`dotnet test` needs `--solution` or `--project`**; options after `--` go to the test programs.
- **`dotnet new xunit` creates an xUnit v2 project for VSTest by default**, or v3 3.2.2 with `--xunit-version v3`. Run `dotnet new install xunit.v3.templates`, or copy an existing test project.

> **Version note:** These points hold for SDK 11.0.100 and xUnit v3 4.0.3. Without the `global.json` setting, the build fails with "[Testing with VSTest target is no longer supported by Microsoft.Testing.Platform on .NET 10 SDK and later](https://github.com/microsoft/testfx/blob/df9b675dd7b49b6bbd18775d013e05bc5af8a89a/src/Platform/Microsoft.Testing.Platform.MSBuild/buildMultiTargeting/Microsoft.Testing.Platform.MSBuild.targets#L395)", an error defined in Microsoft.Testing.Platform's MSBuild targets. The released SDK [adds](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/sdk) a `DOTNET_TEST_RUNNER` environment variable, which overrides `global.json` for one session, and two options that apply to the whole run, `--timeout` and `--maximum-failed-tests`.

Tests that need containers carry a trait, a label the runner can filter on. The fast loop skips them:

```bash
dotnet test --solution Ohmline.slnx -- --filter-not-trait "Category=Integration" \
                                       --filter-not-trait "Category=System"
```

A test program that runs no test fails with exit code 8:

```text
$ dotnet test --project tests/Ohmline.Tariffs.Domain.Tests -- --filter-trait "Category=Integration"
Test run summary: Zero tests ran
  total: 0
...
Test run completed with non-success exit code: 8. No tests ran. ...
```

A solution run passes if any test ran; for one project, pass `--ignore-exit-code 8`. Domain tests never wait. Tests that do must pass `TestContext.Current.CancellationToken` to every API that takes a token, so that a cancelled run stops at once; the xUnit analyzers flag omissions.

### Names and the things not to test

Name tests in glossary words: `Given_<state>_when_<command>_then_<outcome>` for deciders and services, `Whenever_<event>_then_<intents>` for policies, a plain sentence for a property. A test you cannot name this way probably tests the implementation. Do not test the framework, private helpers or the wall clock.

> **Try it**
>
> ```bash
> git checkout ch09-s01
> git diff ch08-s07 ch09-s01 --stat
> dotnet test --solution Ohmline.slnx -- --filter-not-trait "Category=Integration" \
>                                        --filter-not-trait "Category=System"
> dotnet test --project tests/Ohmline.Tariffs.Domain.Tests -- --filter-trait "Category=Integration"
> ```
>
> The diff shows `1 file changed, 114 insertions(+)`. The fast loop reports `total: 662`, `failed: 0`; the second run reports `Zero tests ran` and exit code 8.

## 9.2 A Given-When-Then harness for deciders

### The idea: the history is the arrangement

Dan North ("[Introducing BDD](https://dannorth.net/blog/introducing-bdd/#atm-example)", 2006, section "BDD provides a 'ubiquitous language' for analysis") gave tests the shape Given, When, Then. For an event-sourced aggregate, *Given* is the recorded events, *When* one command, and *Then* the new events or the refusal, as in [Greg Young's event-sourcing tests](https://gist.github.com/gregoryyoung/adcf117cbd809ffe08c365f1043b5c69). The state is a fold of the events ([Chassaing's Decider](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider#:~:text=rebuilding%20the%20current%20State), 2021, section "Fold"), so a test never names a state and survives a change to the state's shape. One harness serves every `IDecider` (section 7.6).

### The code: `DeciderSpec`

Tag `ch09-s02` adds a shared class library, `tests/Ohmline.Testing`, which undoes the test-program settings of `tests/Directory.Build.props`:

```xml
<!-- File: tests/Ohmline.Testing/Ohmline.Testing.csproj @ ch09-s02 -->
  <PropertyGroup>
    <OutputType>Library</OutputType>
    <IsTestProject>false</IsTestProject>
  </PropertyGroup>

  <ItemGroup>
    <PackageReference Remove="xunit.v3" />
    <Using Remove="Xunit" />
  </ItemGroup>

  <ItemGroup>
    <ProjectReference Include="../../src/Ohmline.SharedKernel/Ohmline.SharedKernel.csproj" />
  </ItemGroup>
```

The harness folds the history into a state with section 7.6's `Decider.Fold`, then calls `Decide`:

```csharp
// File: tests/Ohmline.Testing/DeciderSpec.cs @ ch09-s02
public sealed class DeciderSpec<TDecider, TState, TCommand, TEvent, TError>
    where TDecider : IDecider<TState, TCommand, TEvent, TError>
{
    // ...
    /// <summary>The events recorded so far, oldest first; none for a new aggregate.</summary>
    public static DeciderSpec<TDecider, TState, TCommand, TEvent, TError> Given(
        params IEnumerable<TEvent> history) => new([.. history], null);

    /// <summary>When the decision is made. There is no default time.</summary>
    public DeciderSpec<TDecider, TState, TCommand, TEvent, TError> At(DateTimeOffset now) =>
        With(new DecisionContext(now));

    /// <summary>Everything the decider is told about the world: a fake clock's reading.</summary>
    public DeciderSpec<TDecider, TState, TCommand, TEvent, TError> With(
        DecisionContext decisionContext) => new(history, decisionContext);

    public Decision When(TCommand command)
    {
        var decisionContext = context ?? throw new InvalidOperationException(
            "Say when the decision is made: call At(...) or With(...) before When(...).");
        var state = Decider.Fold<TDecider, TState, TCommand, TEvent, TError>(history);

        return new Decision(
            history, command, decisionContext, TDecider.Decide(state, command, decisionContext));
    }
```

`At` sets the decision's moment, which stamps events (section 8.1) and expires reservations. It has no default, which could let a test pass by accident.

The nested `Decision` holds the assertions:

```csharp
// File: tests/Ohmline.Testing/DeciderSpec.cs @ ch09-s02
        public ImmutableArray<TEvent> Then(params TEvent[] expected)
        {
            if (result is Ok<ImmutableArray<TEvent>> accepted
                && accepted.Value.SequenceEqual(expected))
            {
                return accepted.Value;
            }

            throw Failure(
                "Then it should record", Show.Events(expected), FirstDifference(expected));
        }

        /// <summary>Accepted with no events: the command asked for what is already true.</summary>
        public void ThenNothingChanges() => Then();
        // ...
        public TReason ThenRejects<TReason>()
        {
            if (result is Err<TError> refused && Show.CaseOf(refused.Error) is TReason reason)
            {
                return reason;
            }

            throw Failure("Then it should refuse", $"    with a {typeof(TReason).Name}");
        }
```

`Then` demands exactly these events in this order. `ThenRejects(TError)` compares a whole error; `ThenRejects<TReason>()` accepts any refusal of one case and returns it for further checks. `Show` prints the case inside a union, whose own `ToString` prints only the union's name.

### Closing the harness over each decider

Each test project closes the five type arguments once, with global using aliases, which must be fully qualified:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/Specs.cs @ ch09-s02
// The Given-When-Then harness, closed over each of Charging's deciders once for every test.
global using ChargePointSpec = Ohmline.Testing.DeciderSpec<
    Ohmline.Charging.Domain.ChargePoints.ChargePoint,
    Ohmline.Charging.Domain.ChargePoints.ChargePointState,
    Ohmline.Charging.Contracts.ChargePoints.ChargePointCommand,
    Ohmline.Charging.Domain.ChargePoints.ChargePointEvent,
    Ohmline.Charging.Domain.ChargePoints.ChargePointError>;
// ...
```

The charge point tests arrange connector 1 with events:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ChargePointDecideTests.cs @ ch09-s02
    [Fact]
    public void Given_someone_elses_reservation_when_reserved_then_the_driver_learns_until_when()
    {
        Given("reserved")
            .When(new ReserveConnector(Command, Charger, 1, SomeoneElsesCard))
            .ThenRejects<ChargePointError.ReservedForAnotherToken>()
            .Until.ShouldBe(Expiry);
    }
    // ...
    /// <summary>A registered charge point whose connector 1 is in the named state.</summary>
    private static ChargePointSpec Given(string connectorState)
    {
        ChargePointEvent[] connector = connectorState switch
        {
            "available" => [],
            "reserved" => [new ConnectorReserved(Charger, 1, DriversCard, Expiry)],
            "occupied" => [new ConnectorOccupied(Charger, 1, Session, DriversCard)],
            "faulted" => [new ConnectorFaulted(Charger, 1, "GroundFailure")],
            "unavailable" => [new ConnectorMadeUnavailable(Charger, 1)],
            _ => throw new ArgumentOutOfRangeException(nameof(connectorState)),
        };

        return Given([Registration, .. connector]);
    }
```

A second private `Given` adds `.At(Morning)`. A failure, here deliberate, prints the whole scenario:

```text
Shouldly.ShouldAssertException :
Given
    ChargePointRegistered { ChargePointId = OHM-SLC-0042, CommandId = 00000000-..., ... }
    ConnectorReserved { ..., TokenUid = 04A2B3C4D5E6F7, ExpiresAt = 2026-11-04T08:07:00... }
When, at 2026-11-04T07:52:00.0000000+00:00
    OccupyConnector { CommandId = 01a1a58b-..., ..., TokenUid = 04FFEEDDCC }
Then it should record
    ConnectorOccupied { ..., OccurredAt = 2026-11-04T07:52:00.0000000+00:00, ... }
But it refused
    ReservedForAnotherToken { ConnectorNumber = 1, Until = 2026-11-04T08:07:00.0000000+00:00 }
```

Given events need no stamp: the charge point's `Evolve` never reads it. Expected events do (`.At(Morning)`, from `Stamps.cs`), as part of the fact.

Site Energy's private `Given` decides commands into events, because a handwritten `AllocationsRebalanced` would repeat the allocator's arithmetic.

### Consequences

Tests of `Evolve` and `Fold` still assert state, because state is what they produce. The harness costs one more project and a signature that only the aliases make readable.

> **Try it**
>
> ```bash
> git checkout ch09-s02
> git diff ch09-s01 ch09-s02 --stat
> git diff ch09-s01 ch09-s02 -- tests/Ohmline.Charging.Domain.Tests/ChargePoints
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `15 files changed, 679 insertions(+), 297 deletions(-)`. The test run reports `total: 668`, `failed: 0`; the six new tests are in `DeciderSpecTests`.

::: story

## The story: Nineteen lines

On Monday morning there was a shift sheet face down on my desk. It had come over from the depot with the weekend's paper, and I took the way it was lying for carelessness until I had turned it over and then back.

The front was Thanksgiving, and nothing had happened on the front. The back had nineteen numbered lines in blue ballpoint, each with a time, what happens at it, and what the answer should be. Someone else asks at 08:06, they're told it's held until 08:07. They ask at 08:07, it's theirs until 08:22. Rachel had written nineteen of those on a holiday shift, twenty minutes from where I had sat in my coat and managed three.

I typed her lines as the rows of a table, in her words, and Kevin wrote the code that reads them. I left my own row alone. I thought I knew what her line about the driver in the traffic would say about it, and I wanted her line to be the one that said so.

Rachel came over after her shift, with snow still on her shoes, and sat beside me. At ten past four I ran it. One row failed, and before I could read it to her she had read it to me.

"Driver reserves at 08:10. Should be 'expired; reserved for driver until 08:25'. But was 'nothing changes'." She didn't sound surprised. "That's my driver in the traffic."

A test had failed on my screen, and the woman who runs the yard had said what was wrong with it, without help, because the words were hers. I had promised her that on Wednesday with no idea how. I hadn't thought about what she would be reading out.

"That's my row," I said. "It needs a condition."

I opened `ChargePoint.Decide` to write one, and the condition was already there. I had written a row for a reservation that has run out, on the same Thursday as the rest, and it was right, and it was the second of two. At 08:10 her driver fit both: it was her own token, and her hold had expired. The table took the first row that fit.

"Which is first?" Rachel asked.

"Same token."

"Since when?"

"Since the Thursday I wrote all forty-five."

"And I read all forty-five." Kevin had come to stand behind us. "I checked each one was right. I never checked which came first."

It had been in that order for two and a half weeks, under every test we had. Until ten past four I would have shown Northgate that table as the part that was finished, give or take one row. I swapped the two myself. It was four lines. I ran it again, and nineteen passed.

I would have liked her to be sharp about it. Kevin would have been, and I'd have known where to stand.

"Then it's found on a Monday," Rachel said, and turned back to the screen to watch her own nineteen lines go by. She didn't say which other day she had in mind.

She stopped at the door on her way out. "Is anything else in the wrong order?"

"Nothing you gave us a line for," Kevin said.

"And the things I didn't?"

He looked across at his own screen, where the site's power rule had its tests. "Those nobody has asked about."

So on Tuesday we wrote something that writes mornings, a thousand of them, longer and stranger than anyone at the depot would think to write down, and ran the rule through every one. None failed. Kevin doesn't trust a thing that has never failed, so he broke the rule on purpose, and one test stopped and handed him back a morning of five commands. By then twelve more tests carried Amy's names, from a file of charges priced by hand that she keeps herself. "I am not learning C#," she had told him. "I didn't say you should." "You were about to." He was.

On Wednesday Janet booked a meeting room and sat where a visitor would, on the far side of the table with her back to the window. I put Rachel's table in front of her and explained nothing. She read all nineteen rows, and it took her about as long as it takes to read nineteen lines.

"Who wrote this?"

"Rachel. On the back of a shift sheet, on Thanksgiving."

"I can read it."

"So can she. That was what she asked us for."

"How many tests?"

"809," Kevin said.

"How many can Rachel read?"

"Nineteen."

Janet wrote on her legal pad and turned it round so that he could see which number she had kept. "Nineteen is the number I'll use. And the thousand mornings. Can I say it has never failed?"

"Say it held in a thousand mornings we generated. And that when I broke it on purpose, the test showed me in five commands."

"I'll say both. The second is the half I'd believe." She turned the pad back. "Now the one I expect. Where does it run?"

"On a laptop," I said. I had made sure it would be me who said it.

"On a laptop," Janet said. She didn't write that down. Kevin looked at the table. He had said what he had to say about that two weeks before, and he left it said.

Doug had stood by the door through all of it. She asked him whether the sites' numbers could be trusted.

"AssetTrack has corrected five of the sixteen. Eleven left. One still has its priority as `Flet`."

"It obviously means Fleet."

"It obviously meant Fleet three weeks ago. It's still `Flet`. They correct it. We don't guess."

"It's a row in the tests now," Kevin said. "`Flet`, rejected."

"Good. Don't teach it to spell."

Linda had sat through the hour at the end of the table with her hands in her lap, and said nothing. I had gotten used to that, and thought I had stopped looking over. She waited until the others had gone and the door had shut.

"Who runs the next workshop?" she said. "After Friday I won't be here to ask."

I opened my notebook to write down the answer. When I looked at the page I had written the question. The review was at ten the next morning.

:::

## 9.3 Specification by example: scenario tables in the ubiquitous language

### The idea: the expert's examples are the specification

In **specification by example** (Gojko Adzic, [*Specification by Example*](https://www.manning.com/books/specification-by-example), 2011; ch. 3 "Living documentation"), the team and the experts agree on examples that, automated, become both tests and documentation. Ward Cunningham's [FIT framework](http://fit.c2.com/wiki.cgi?IntroductionToFit) (2002) ran them as tables. One row per situation, in the glossary's words, shows a missing case that a list of methods hides.

### The code: a reservation table

Tag `ch09-s03` adds `ReservationScenarioTests`:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ReservationScenarioTests.cs @ ch09-s03
    public static readonly TheoryData<string, string, string> Reservations = new()
    {
        // Connector      What happens                Outcome
        { "available",   "driver reserves at 07:52", "reserved for driver until 08:07" },
        { "reserved",    "driver reserves at 07:55", "nothing changes" },
        { "reserved",    "other reserves at 07:55",  "refused: reserved until 08:07" },
        { "reserved",    "other reserves at 08:06",  "refused: reserved until 08:07" },
        { "reserved",    "other reserves at 08:07",  "expired; reserved for other until 08:22" },
        { "reserved",    "driver reserves at 08:10", "expired; reserved for driver until 08:25" },
        // ...
        { "reserved",    "timer fires at 08:06",     "nothing changes" },
        { "reserved",    "timer fires at 08:07",     "expired" },
        // ...
        { "reserved",    "driver plugs in at 08:10", "occupied by driver" },
        { "reserved",    "other plugs in at 08:00",  "refused: reserved until 08:07" },
        { "reserved",    "other plugs in at 08:10",  "expired; occupied by other" },
        // ...
    };

    [Theory]
    [MemberData(nameof(Reservations))]
    public void A_reservation_holds_a_connector_for_one_token_until_it_expires(
        string connector, string happening, string outcome)
    {
        var (command, at) = Happening(happening);

        var decision = ChargePointSpec.Given(History(connector)).At(at).When(command);

        Describe(decision.Result).ShouldBe(outcome);
    }
```

Private helpers parse the strings and describe the decision.

### The table finds a rule in the wrong order

The row "driver reserves at 08:10" (a lapsed reservation is gone; asking again starts a new one) first failed:

```text
failed ...A_reservation_holds_a_connector_for_one_token_until_it_expires(...)
  Shouldly.ShouldAssertException : Describe(decision.Result)
      should be
  "expired; reserved for driver until 08:25"
      but was
  "nothing changes"
```

The decision table checked "same token" before "expired". Only the `when` guards differ, so an example, not the compiler, finds the wrong order. The fix:

```diff
# git diff ch09-s02 ch09-s03 -- src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs
@@ -57,10 +57,10 @@ public sealed class ChargePoint
         (state, command) switch
         {
             (Available, ReserveConnector reserve) => Accept(Reservation(reserve, context)),
-            (Reserved held, ReserveConnector reserve) when held.TokenUid == reserve.TokenUid =>
-                NoChange,
             (Reserved held, ReserveConnector reserve) when held.HasExpiredAt(context.Now) =>
                 Accept(Expiry(reserve, held), Reservation(reserve, context)),
+            (Reserved held, ReserveConnector reserve) when held.TokenUid == reserve.TokenUid =>
+                NoChange,
             (Reserved held, ReserveConnector) => Reject(HeldForAnother(command, held)),
             (Occupied or Unavailable, ReserveConnector) => Reject(Unusable(command)),
             (Faulted fault, ReserveConnector) => Reject(Broken(command, fault)),
```

Section 7.4 shows the old order. Plugging in differs: a driver whose reservation lapsed may still plug in while nobody else has the connector. A second table, `SessionStopScenarioTests`, says a session ends once, with the energy it delivered.

### The pricing analyst's file

The pricing analyst's twelve examples stay in a CSV file:

*File: tests/Ohmline.Tariffs.Domain.Tests/pricing-examples.csv @ ch09-s03*

```text
example,tariff,plugged_in,charging_stopped,energy_kwh,unplugged,price_usd,breakdown
...
Unplugged within the grace period,standard,09:00,09:30,10,09:44,5.20,energy 4.20; session fee 1.00
Unplugged as the grace period ends,standard,09:00,09:30,10,09:45,5.20,energy 4.20; session fee 1.00
...
Fractions of a cent,standard,09:00,09:20,7.123,09:20,3.99,energy 2.99; session fee 1.00
...
A charge inside the peak,peak,17:00,18:00,30,18:10,19.00,energy (peak) 18.00; session fee 1.00
...
```

Times are the depot's wall clock on 2026-11-04; one earlier than its predecessor is on the next day. `PriceCalculatorExampleTests` reads the file:

```csharp
// File: tests/Ohmline.Tariffs.Domain.Tests/Pricing/PriceCalculatorExampleTests.cs @ ch09-s03
    public static TheoryData<string> Names => new(Examples.Select(example => example.Name));

    [Theory]
    [MemberData(nameof(Names))]
    public void Given_an_example_from_the_pricing_analyst_then_the_calculator_agrees(string name)
    {
        var example = Examples.Single(example => example.Name == name);

        var price = PriceCalculator.Price(Tariffs[example.Tariff], example.Usage);

        Describe(price).ShouldBe(example.Breakdown);
        price.Total.ShouldBe(Usd(example.PriceUsd));
    }
```

The theory's data is the example's name, so the runner lists each example by name. The calculator must match every line of the breakdown, not only the total. A second test checks that every tariff named is defined.

### Consequences

An expert can review string tables, but a typo fails the test, not the build, and the parsers need maintaining. Each serializable `TheoryData` row reports as its own test case. The analyst can extend the CSV without C#.

> **Try it**
>
> ```bash
> git checkout ch09-s03
> git diff ch09-s02 ch09-s03 --stat
> git diff ch09-s02 ch09-s03 -- src
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 381 insertions(+), 3 deletions(-)`, and the `src` diff is the four-line swap above. The full run reports `total: 708`, `failed: 0`: 19 reservation rows, 7 stop rows, 12 pricing examples and two new facts.

## 9.4 Model-based property tests for invariants

### The idea: generate the history, check the rule after every step

A CsCheck 5.0.2 generator (section 6.8) writes a random **script** of commands; the test runs it through `Decide` and `Evolve`, checking a property after every decision. This is QuickCheck's stateful, or model-based, style, [extended "with state machine formalisms"](https://www.cs.utexas.edu/~hunt/FMCAD/fmcad11/papers/inv8.pdf) (Hughes, "Specification Based Testing with QuickCheck", FMCAD 2011). In full, a small model predicts every outcome; here the model is only the aggregate's invariants. When a script breaks a property, the library **shrinks** it, removing and simplifying commands while it still fails, until a person can read it.

Every decider gets four properties:

- **Evolve is total**: it accepts every event `Decide` produces, in every state a script reaches (section 7.5).
- **Decide never records an event that Evolve ignores**, unless the fact is kept only for the journal.
- **The invariant holds** after every decision.
- **A measure is monotonic**: a session's delivered energy never goes down.

The third is Evans's **Assertions** pattern ([*DDD Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), 2015, Part III "Supple Design", "Assertions", p. 22): "State post-conditions of operations and invariants of classes and aggregates. If assertions cannot be coded directly in your programming language, write automated unit tests for them." Ohmline does both.

### The code: the shell's loop without the actor

Tag `ch09-s04` adds `DeciderProperties`, built on `Run`, the loop that Chapter 10's actor shell will perform:

```csharp
// File: tests/Ohmline.Testing/DeciderProperties.cs @ ch09-s04
    public static ImmutableArray<Step> Run(DateTimeOffset start, IEnumerable<Timed> script)
    {
        var steps = ImmutableArray.CreateBuilder<Step>();
        var state = TDecider.Initial;
        var now = start;

        foreach (var (wait, command) in script)
        {
            now += wait;
            var decision = TDecider.Decide(state, command, new DecisionContext(now));
            var after = decision is Ok<ImmutableArray<TEvent>> accepted
                ? Decider.Fold<TDecider, TState, TCommand, TEvent, TError>(state, accepted.Value)
                : state;

            steps.Add(new Step(state, command, now, decision, after));
            state = after;
        }

        return steps.ToImmutable();
    }
```

Each `Timed` pairs a command with the wait before it, so reservations can expire mid-script. Every property uses one method:

```csharp
// File: tests/Ohmline.Testing/DeciderProperties.cs @ ch09-s04
    private const long ScriptsPerProperty = 1_000;
    // ...
    public static void AfterEveryDecision(
        Gen<ImmutableArray<Timed>> scripts, DateTimeOffset start, Action<Step> property) =>
        scripts.Sample(
            script =>
            {
                var steps = Run(start, script);
                foreach (var (index, step) in steps.Index())
                {
                    try
                    {
                        property(step);
                    }
                    catch (Exception broken)
                    {
                        throw new ShouldAssertException(
                            $"After decision {index + 1} of {steps.Length}, "
                            + $"{Show.Value(step.Command)}: {broken.Message}",
                            broken);
                    }
                }
            },
            iter: ScriptsPerProperty,
            print: Print);
```

`EvolveIsTotal` passes an empty property: running the script is the test. `EveryEventChangesTheState` fails if `Equals(next, state)`, which compares the cases the unions hold. `Invariant` takes a predicate and a sentence to print, `Monotonic` any comparable measure.

CsCheck keeps sampling while it shrinks, so more scripts give a shorter counterexample: a planted bug shrank to 15 decisions with the [default of 100 iterations](https://github.com/AnthonyLloyd/CsCheck#:~:text=The%20default%20sample%20size%20is%20100%20iterations), to 5 with 1,000.

### The invariant as an assertion

The budget's invariant becomes a member of the `Configured` state:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Domain/Budgets/SitePowerBudgetState.cs @ ch09-s04
    /// <summary>
    /// The budget's invariant, stated once as an assertion: the allocations add up to no more
    /// than the effective capacity, and each belongs to one open request and lies between its
    /// connector's minimum and what the request may draw. Every decision keeps it true, and the
    /// property tests check it after every decision of many random scripts (section 9.4).
    /// </summary>
    public bool AllocationsFit =>
        Allocated <= EffectiveCapacity
        && Allocations.Select(allocation => allocation.ConnectorId).Distinct().Count()
            == Allocations.Length
        && Allocations.All(allocation =>
            AllocationRequests.SingleOrDefault(
                    request => request.ConnectorId == allocation.ConnectorId) is { } request
            && allocation.Power >= request.MinPower
            && allocation.Power <= request.MaxPower);
```

The `Commands` generator picks requests of 0 to 60 kW (some for a held connector), releases, and curtailments of 0 to 200 kW and their end:

```csharp
// File: tests/Ohmline.SiteEnergy.Domain.Tests/Budgets/SitePowerBudgetProperties.cs @ ch09-s04
    /// <summary>The depot, with 0 to 6 fleet connectors, then 60 commands at most.</summary>
    private static readonly Gen<ImmutableArray<SitePowerBudgetChecks.Timed>> Scripts =
        Gen.Int[0, 6].SelectMany(fleet => SitePowerBudgetChecks.Scripts(
            Commands, Gen.Const(TimeSpan.FromMinutes(1)), 60, Configure(fleet)));

    [Fact]
    public void Allocations_never_exceed_the_effective_capacity()
    {
        SitePowerBudgetChecks.Invariant(
            Scripts,
            Morning,
            "The allocations fit the capacity and the connectors",
            state => state.Value is not Configured site || site.AllocationsFit);
    }
```

With `Evolve` made to ignore `AllocationsRebalanced`, the second property failed, and CsCheck shrank the script to five commands (`SitePowerBudgetChecks` is an alias in `Specs.cs`):

```text
CsCheck.CsCheckException : Set seed: "bxNWyR17oznb" ... (7 shrinks, 946 skipped, 1,000 total).

    after 0:00:00: ConfigureSite { ... }
    after 0:01:00: ReleaseAllocation { ... ConnectorId = OHM-SLC-0042/1, ... }
    after 0:01:00: ApplyCurtailment { ... Reduction = 159 kW }
    after 0:01:00: RequestAllocation { ... ConnectorId = OHM-SLC-0042/1, ... Requested = 16.176 kW }
    after 0:01:00: RequestAllocation { ... ConnectorId = OHM-SLC-0042/2, ... Requested = 58.974 kW }
---- Shouldly.ShouldAssertException : After decision 5 of 5, RequestAllocation { ... }: ...
```

The message ends `AllocationsRebalanced { ... } changed nothing in Configured { ... }`: the second request forced a rebalance, and the state never heard of it. The seed is for replaying the run, which the sample has not tried under MTP.

### Consequences

`ChargingSessionProperties` generates backward and late readings, and exempts the journal-only `MeterAnomalyDetected` and `SpendCapReached` from the second property. `ChargePointProperties` checks that no reservation outlasts `ChargePoint.ReservationHold`.

A property is only as good as its generator: check that the scripts reach every event type. An always-true assertion makes every property pass, so `Given_allocations_that_break_the_rules_then_the_assertion_is_false` feeds `AllocationsFit` four wrong states and one right one. Value objects assert too: a planted bug that rounded shares up hit `Power`'s guard (section 6.2) first. The eight Charging properties take about 2 s, using every core.

> **Try it**
>
> ```bash
> git checkout ch09-s04
> git diff ch09-s03 ch09-s04 --stat
> git diff ch09-s03 ch09-s04 -- src
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `11 files changed, 548 insertions(+), 4 deletions(-)`; the `src` diff is `AllocationsFit`. The test run reports `total: 723`, `failed: 0`, with four new tests in each decider's `...Properties` class and three for `DeciderProperties` itself.

## 9.5 Testing time

### The idea: the test plays the shell's clock

A test that reads `DateTime.UtcNow` can pass at 10:00 and fail at 23:55. The shell reads its `TimeProvider` once per command into a `DecisionContext` (section 7.4); a test does so from a `FakeTimeProvider` (`Microsoft.Extensions.TimeProvider.Testing`). Test the boundaries: the last second before a deadline, the deadline, midnight, and the hour that happens twice or never.

### The code: fifteen real minutes

Tag `ch09-s05` adds `ReservationExpiryTests`:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/ChargePoints/ReservationExpiryTests.cs @ ch09-s05
    [Fact]
    public void Given_a_reservation_as_the_clocks_go_back_then_it_lasts_fifteen_real_minutes()
    {
        // 01:50 MDT on 1 November 2026 at the depot; ten minutes later it is 01:00 MST.
        clock = new FakeTimeProvider(new DateTimeOffset(2026, 11, 1, 7, 50, 0, TimeSpan.Zero));
        var reserved = Reserve(DriversCard);
        var expiry = reserved.OfType<ConnectorReserved>().Single().ExpiresAt;

        var wallClock = SiteLocalTime.Of(expiry, "America/Denver");
        (wallClock.TimeOfDay, wallClock.IsDaylightSavingTime).ShouldBe((new TimeOnly(1, 5), false));

        clock.Advance(TimeSpan.FromMinutes(15));
        Given(reserved)
            .When(new ExpireReservation(Command, Charger, 1))
            .Then(new ReservationExpired(Charger, 1, DriversCard).At(expiry));
    }
    // ...
    private ChargePointSpec Given(params IEnumerable<ChargePointEvent> history) =>
        ChargePointSpec.Given([Registration, .. history]).With(DecisionContext.From(clock));
```

The decider works in instants (section 8.7), so the reservation lasts fifteen real minutes, to 01:05 standard time. In other tests another driver is refused at 14 minutes 59 seconds and succeeds at 15 minutes.

The test starts a new clock because `FakeTimeProvider.SetUtcNow` [refuses to go backwards](https://github.com/dotnet/extensions/blob/5635a6ed7499739e2411f8288e1bd2b340c2c0e2/src/Libraries/Microsoft.Extensions.TimeProvider.Testing/FakeTimeProvider.cs#L104) (`ArgumentOutOfRangeException`).

`IdleFeeGraceTests` checks the same boundary for `IdleFeeApplies` (section 8.4), which is never true when the charge point paused the charge.

### Time-of-use boundaries

Pricing has no decider: in `TouBoundaryTests` the fake clock times readings from a 60 kW charge point, 1 kWh a minute. The tests check single minutes either side of 16:00, 21:00, 22:00, midnight and 06:00, and whole nights of the 22:00 to 06:00 night band:

```csharp
// File: tests/Ohmline.Tariffs.Domain.Tests/Pricing/TouBoundaryTests.cs @ ch09-s05
    [Fact]
    public void Given_the_night_the_clocks_go_back_then_the_night_band_lasts_nine_real_hours()
    {
        // 21:00 MDT on 31 October to 07:00 MST on 1 November: eleven real hours.
        var price = PriceCalculator.Price(
            DayAndNight,
            Charge(
                new DateTimeOffset(2026, 11, 1, 3, 0, 0, TimeSpan.Zero), TimeSpan.FromHours(11)));

        EnergyIn(price, band: null).ShouldBe(new Energy(120m));
        EnergyIn(price, Night).ShouldBe(new Energy(540m));
    }
```

When the clocks go forward, the night band lasts seven real hours, 420 kWh.

### Consequences

Work out expected numbers by hand. Fixed instants miss bugs on dates nobody named, so name the daylight-saving nights. These tests depend on the machine's time zone data.

> **Try it**
>
> ```bash
> git checkout ch09-s05
> git diff ch09-s04 ch09-s05 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 344 insertions(+)`. The test run reports `total: 746`, `failed: 0`, among them `Given_the_night_the_clocks_go_forward_then_the_night_band_lasts_seven_real_hours`.

## 9.6 Testing translators and policies; DDD test smells

### The idea: a mapping is best tested as a mapping

The specification of the AssetTrack translator, an Anticorruption Layer (ACL, section 6.7), is a dictionary from the foreign system's words to the model's. A policy (section 8.5) maps an event to intents, so its specification is a grid of policies against events.

### The code: the ACL as a table

Tag `ch09-s06` adds `AssetTrackTranslationTableTests`:

```csharp
// File: tests/Ohmline.SiteEnergy.Acl.AssetRegistry.Tests/AssetTrackTranslationTableTests.cs @ ch09-s06
    public static readonly TheoryData<string, string, string> Values = new()
    {
        // Column            AssetTrack says            Site Energy reads
        { "STATUS",         " active ",                "a connector in use" },
        { "STATUS",         "Retired",                 "skipped by Status" },
        // ...
        { "GRID_CONN",      "0.2MW",                   "200 kW" },
        { "GRID_CONN",      "1,000 kW",                "rejected by PowerValue" },
        // ...
        { "MIN_PWR",        "11000",                   "11 kW" },
        { "MIN_PWR",        "11",                      "rejected by Plausibility" },
        // ...
        { "TZ",             "US/Mountain",             "America/Denver" },
        { "TZ",             "Mountain Standard Time",  "rejected by TimeZone" },
        // ...
        { "PRIO",           "Flet",                    "rejected by PriorityClass" },
    };
```

Each row changes one column of a clean row: a bare `11` is 11 W, too small for a connector's minimum; a Windows time zone id is not an IANA one; a misspelt priority is refused, not guessed.

`PolicyTableTests` crosses every policy with every kind of session event; each policy reacts only to its own. A guard test finds the policies and events by reflection, and fails until a new one has rows:

```csharp
// File: tests/Ohmline.Charging.Domain.Tests/Policies/PolicyTableTests.cs @ ch09-s06
    [Fact]
    public void Given_the_table_then_it_has_every_policy_and_every_kind_of_session_event()
    {
        var policies = typeof(ISessionPolicy).Assembly.GetTypes()
            .Where(type => type.IsAssignableTo(typeof(ISessionPolicy)) && !type.IsInterface
                           && type != typeof(SessionPolicies));
        var events = typeof(SessionEvent).Assembly.GetTypes()
            .Where(type => type.IsSubclassOf(typeof(SessionEvent)) && !type.IsAbstract);
        var rows = Reactions.Select(row => (Policy: row.Data.Item1, Event: row.Data.Item2))
            .ToList();

        rows.Select(row => Policy(row.Policy).GetType()).Distinct()
            .ShouldBe(policies, ignoreOrder: true);
        rows.Select(row => Event(row.Event).GetType()).Distinct()
            .ShouldBe(events, ignoreOrder: true);
        rows.Count.ShouldBe(policies.Count() * events.Count());
    }
```

An xUnit v3 `TheoryData` yields `TheoryDataRow` values whose `Data` is a tuple, hence `row.Data.Item1`.

### Smells

Gerard Meszaros [cataloged **test smells**](http://xunitpatterns.com/Test%20Smells.html) in [*xUnit Test Patterns*](https://www.informit.com/store/xunit-test-patterns-refactoring-test-code-9780131495050) (2007, Part II "The Test Smells", chapters 15 to 17): tests that break when nothing is wrong ([Fragile Test](http://xunitpatterns.com/Fragile%20Test.html), ch. 16 "Behavior Smells", p. 239) or let bugs through ([Production Bugs](http://xunitpatterns.com/Production%20Bugs.html), ch. 17 "Project Smells", p. 268). Three threaten this design:

- **Asserting state instead of events.** Such a test misses a wrong event from `Decide` when `Evolve` lands in the same place, and breaks when the state is refactored. Assert state only in tests of `Evolve`.
- **Mocking a repository that does not exist.** Give the history as events; the shard region (Chapter 12) plays the repository's role.
- **Testing through actors what belongs in the core.** Test the rule by calling the decider (rule 1, section 9.1).

Also avoid expected values computed with the production formula (write `16.59`, not `27.6m * 0.42m + ...`), the wall clock, names in the code's language, and properties that cannot fail.

> **Try it**
>
> ```bash
> git checkout ch09-s06
> git diff ch09-s05 ch09-s06 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `6 files changed, 319 insertions(+), 1 deletion(-)`. The test run reports `total: 809`, `failed: 0`: 37 translation rows and 24 policy rows, each with its guard.

## Summary

- A functional core puts most tests at the bottom of the pyramid: rules are tested where they live, as function calls on values, and each layer above tests only what the layer below cannot show.
- A decider test gives a history of events, one command and a moment, and expects events or a refusal; it never writes a state down, so it survives any refactoring that keeps the events.
- An expert's examples, kept as a table or a data file in the glossary's words, are tests the expert can review, and they find gaps that method-per-case tests hide, such as two guarded rows in the wrong order.
- An invariant written once as an assertion on the state can be checked after every decision of a thousand random scripts; shrinking turns a failure into a short story, and the assertion needs a test that makes it false.
- Time is an input: a fake clock read once per command reaches every boundary, including the hour that happens twice, and the expected numbers are worked out by hand.
- Translators and policies read best as tables, guarded by tests that fail when the model grows a case the table lacks.

## DDD canon covered

Ubiquitous Language; Invariants; Supple design: Assertions; Supple design: Side-Effect-Free Functions; Repositories; ACL; Making implicit concepts explicit (constraints, processes, policies/strategy); Functional core / actor shell.

## Exercises

1. **Reflect.** `ReservationScenarioTests` writes its rows as strings and parses them, while `ChargePointDecideTests` builds commands and events in C#. Weigh who can review each, what a typo costs, how much parsing code each needs, and which you would hand to the operations lead.
2. **Extend.** Starting from `ch09-s04`, add `An_ended_session_records_nothing_more` to `ChargingSessionProperties`: use `SessionChecks.AfterEveryDecision`, and when `step.Before` holds an `Ended` state, require `step.Events` to be empty. Expect it to pass and the total to rise to 724; then explain from section 7.7 why it passes.
3. **Extend.** Starting from `ch09-s03`, add a row to `pricing-examples.csv` for a car unplugged two minutes after the grace period: standard tariff, 09:00 to 09:30, 10 kWh, unplugged at 09:47. Work out the breakdown by hand first. Expect `energy 4.20; session fee 1.00; idle fee 0.80` and USD 6.00, and one more test case in the runner.
4. **Break it.** At `ch09-s03`, swap the two `ReserveConnector` rows of `ChargePoint.Decide` back to their Chapter 7 order and run the Charging tests. Expect the reservation row "driver reserves at 08:10" to fail with `"nothing changes"`, together with `Given_the_drivers_expired_reservation_when_reserved_again_then_a_new_one_starts`.
5. **Break it.** At `ch09-s04`, make `AllocationsFit` return `true` and run the Site Energy tests. Expect `Allocations_never_exceed_the_effective_capacity` to stay green and `Given_allocations_that_break_the_rules_then_the_assertion_is_false` to fail.
