# Chapter 4. Discovering the Domain: Storytelling and EventStorming

> **In this chapter you will:**
>
> - record a business scenario as a numbered domain story with a sequence diagram;
> - read Big Picture, process-level and design-level EventStorming boards, and map every sticky colour to the code it becomes;
> - write per-context glossary entries and naming rules, and name the identifiers that can never change once stored;
> - compile the charge point's commands and events as closed hierarchies in two new projects;
> - classify Ohmline's subdomains and justify a business-logic pattern, and an amount of Akka.NET, for each context.

> **Starting point:** `ch03-s09`, the serialization tests and house style from section 3.9.
>
> ```bash
> git checkout ch03-s09
> ```

## 4.1 Domain Storytelling with Ohmline's people

### The idea: stories in a pictographic language

In [*Domain Storytelling*](https://www.informit.com/store/domain-storytelling-a-collaborative-visual-and-agile-9780137458912) (Hofer and Schwentner, 2021), a domain expert tells one concrete example while a moderator draws **story actors** (people and systems that act), **work objects** (what they act on or pass along) and **activities** (arrows labelled with verbs). The numbered arrows are read back as sentences for the expert to correct (ch. 2; [quick-start guide](https://domainstorytelling.org/quick-start-guide)).

A story's scope has three axes (ch. 4): *granularity* (coarse or fine), *point in time* (as-is or to-be) and *domain purity* (pure, with only people and paper, or digitalized, with existing systems). Ohmline's stories are fine-grained, as-is and digitalized.

> **Note:** a story actor is a person or a system role that does something in a story. It is not an Akka.NET actor. Some story actors will later be served by Akka.NET actors and many will not; the story does not decide that.

### The code: three stories in `docs/domain-stories/`

In the first of three stories at tag `ch04-s01`, each arrow matches a numbered sentence:

*File: docs/domain-stories/01-rfid-charge.md @ ch04-s01*

```mermaid
sequenceDiagram
    autonumber
    actor Driver
    participant CP as Charge point
    participant Ohm as Ohmline
    participant Pay as TallyPay
    Driver->>CP: plugs cable into connector OHM-SLC-0042/1
    CP->>Ohm: reports connector occupied
    Driver->>CP: taps RFID card
    CP->>Ohm: sends id token, asks to charge
    Ohm->>Ohm: checks id token (not blocked, no other session)
    Ohm->>Ohm: copies site tariff into a tariff snapshot
    Ohm->>Pay: asks for a hold of USD 40.00
    Pay-->>Ohm: confirms hold (also the spend cap)
    Ohm->>Ohm: asks site for up to 50 kW, gets a 38 kW power allocation
    Ohm->>CP: start charging, charging profile 38 kW
    CP->>Ohm: session started, meter reading every minute
    Driver->>CP: unplugs cable
    Ohm->>Ohm: prices session from tariff snapshot (USD 16.59)
    Ohm->>Pay: capture USD 16.59 from the hold
    Ohm->>Driver: sends receipt
```

In arrows 5, 6, 9 and 13 Ohmline talks to itself, a hint that the one box hides several models.

Story 02 is a curtailment in which fleet sessions are served first, and it fixes two words: Northgate Grid *requests* a curtailment and Ohmline *applies* it; "rebalance" means recomputing allocations, not moving shards. In story 03, TallyPay declines a capture:

*File: docs/domain-stories/03-failed-capture.md @ ch04-s01*

> 4. **Ohmline** prices the *session* from its *tariff snapshot*: USD 36.79 for energy, USD 1.00
>    session fee and USD 8.00 *idle fee*, USD 45.79 in total.
> 5. **Ohmline** asks **TallyPay** to *capture* USD 45.79 from the *hold*.
> 6. **TallyPay** declines: the amount is larger than the *hold*.
> 7. **Ohmline** asks **TallyPay** to *capture* USD 40.00, the whole *hold*.
> 8. **TallyPay** confirms the *capture*.
> 9. **Ohmline** records a *debt* of USD 5.79 against the driver's account.

The outcome is a debt, not an error. For the case where TallyPay does not answer, the story adds: "a capture that is asked for twice must never take the money twice."

### Consequences

Each story follows one path, so stories cannot show that you have heard every event that matters, or who was missing.

> **Try it**
>
> ```bash
> git checkout ch04-s01
> git diff ch03-s09 ch04-s01 --stat
> git show ch04-s01:docs/domain-stories/03-failed-capture.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends with `3 files changed, 247 insertions(+)`. The section adds documents only, so the run still reports `total: 137` and `failed: 0`.


## 4.2 Big Picture EventStorming

### The idea: one wall, orange stickies, past tense

Alberto Brandolini's EventStorming ([*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming), Leanpub) puts the whole business on one long roll of paper. These *Big Picture* steps condense his chapter 4 and add pivotal events from the ddd-crew [EventStorming Glossary & Cheat sheet](https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet), which lists terms and colours:

1. **Chaotic exploration.** Without discussion, everyone writes *domain events* on orange stickies, in the past tense ("Hold placed"), which forces facts.
2. **Enforcing the timeline.** Merge duplicates, order events left to right and keep the disagreements.
3. **Pivotal events.** Mark "the few most significant events in the flow".
4. **People and external systems.** Small yellow stickies for people, large pink ones for systems outside Ohmline's control.
5. **Hotspots.** Put questions, conflicts and risks on magenta stickies turned on their corners, and choose which to tackle first.

### The code: `docs/eventstorming/big-picture.md`

Tag `ch04-s02` records a four-hour session of eight people:

*File: docs/eventstorming/big-picture.md @ ch04-s02*

```mermaid
timeline
    title Ohmline enforced timeline
    Onboarding : Site configured : Charge point registered : Tariff published
    Arrival : Connector reserved : Reservation expired : Car plugged in : Id token authorized
    Starting : Tariff snapshot taken : Hold placed : Power allocated
             : Session started (pivotal)
    Charging : Meter value recorded : Curtailment requested (pivotal)
             : Allocations rebalanced : Charging suspended : Spend cap reached
    Ending : Session ended (pivotal) : Idle fee started : Car unplugged
    Settling : Session priced : Payment captured (pivotal) : Debt recorded : Receipt sent
```

Pivotal events cut the wall into phases. Three become types: `SessionStarted`, `SessionEnded` and `PaymentCaptured`. "Curtailment requested" does not: it is Northgate Grid's fact. An event possible in any phase, such as "Connector faulted", sits below the wall and usually belongs to something that outlives one process.

The file lists ten hotspots. H2, which got the most votes, asks who suspended the charge, because no idle fee is due when Ohmline did (section 8.6).

### Consequences

The stickies cluster around five vocabularies, the bounded contexts of Chapter 5. Move technical events ("Row inserted") and states ("Charging") off the wall: an expert would recognize neither as a fact.

> **Try it**
>
> ```bash
> git checkout ch04-s02
> git diff ch04-s01 ch04-s02 --stat
> git show ch04-s02:docs/eventstorming/big-picture.md
> ```
>
> The diff shows `1 file changed, 151 insertions(+)`. The file has a second diagram, a flowchart that gives the four pivotal events a thick black border and hangs hotspots H2, H3 and H5 off them.


## 4.3 Process-Level EventStorming

### The idea: the grammar of a process

A process-level board says *why* each event happens (Brandolini, ch. 14). An event follows a **command** (blue, imperative: "Place hold") or a report from an **external system** (pink). A command comes from a person, informed by a **read model** (green, the information needed to decide), or from a **policy** (lilac) reacting to an event: "whenever *X*, then *Y*" (ddd-crew's [policy entry](https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet#:~:text=whenever%20X%20happens)). An event with no cause is an open question.

Pink stickies now receive commands too, and can refuse them, so every arrow into one needs an answer to "and if it says no, or nothing?"

### The code: two process boards

Tag `ch04-s03` adds two boards. The happy path for starting a charge:

*File: docs/eventstorming/process-start-charging.md @ ch04-s03*

```mermaid
flowchart LR
    Driver["Driver"]:::person
    CP["Charge point"]:::external
    Pay["TallyPay"]:::external
    Occupied["Connector occupied"]:::event
    Lock["Lock token for session"]:::command
    Locked["Token locked for session"]:::event
    P1["Whenever a token is locked, then place a hold"]:::policy
    Hold["Place hold"]:::command
    Held["Hold placed"]:::event
    P2["Whenever a hold is placed, then request power"]:::policy
    Request["Request allocation"]:::command
    Allocated["Power allocated"]:::event
    P3["Whenever power is allocated, then start the charger"]:::policy
    Start["Remote start"]:::command
    Started["Session started"]:::event
    CP --> Occupied
    Driver -- taps card --> CP --> Lock --> Locked --> P1 --> Hold --> Pay --> Held
    Held --> P2 --> Request --> Allocated --> P3 --> Start --> CP
    CP --> Started
    classDef event fill:#ffa94d,stroke:#d9480f,color:#000
    classDef command fill:#74c0fc,stroke:#1864ab,color:#000
    classDef policy fill:#d0bfff,stroke:#6741d9,color:#000
    classDef external fill:#fcc2d7,stroke:#c2255c,color:#000
    classDef person fill:#ffec99,stroke:#e67700,color:#000
```

In the file's policy table, P4 and P5 handle a refused token and a declined hold. P6 is a *time-triggered policy*: if the session has not started 60 s after the remote start, Ohmline releases the allocation, voids the hold and unlocks the token. Each undo step is a business decision: the driver's bank shows even a voided hold.

The order of P1 and P2 is a business decision too: Ohmline holds the money before it commits power, so a declined card never takes power from other cars.

On the settle-session board, P8 retries an unanswered capture after 1, 5 and 30 minutes with the same idempotency key, an id by which TallyPay recognizes a repeat, so it cannot take the money twice (section 15.6). Releasing power, pricing and unlocking the token are independent; the capture chain must count its attempts.

### Consequences

Independent reactions become subscribers (sections 8.5 and 15.1); a chain with memory and deadlines becomes a process manager (section 15.2). One accepted compromise: the tariff snapshot that locks a session's price is copied from a read model that may be seconds old.

> **Try it**
>
> ```bash
> git checkout ch04-s03
> git diff ch04-s02 ch04-s03 --stat
> git show ch04-s03:docs/eventstorming/process-settle-session.md
> ```
>
> The diff shows `2 files changed, 190 insertions(+)`. The settle-session file lists nine policies, P1 to P9, and three read models: Receipt, Session history and Open debts.


## 4.4 Design-Level EventStorming and the sticky-to-code map

### The idea: who decides, and what must it remember?

The sample states the design-level question (Brandolini, ch. 17):

*File: docs/eventstorming/design-level.md @ ch04-s04*

> The process boards say *what* happens. The design-level board asks, for every blue command:
> **who decides whether it is allowed, and what must that decider remember to decide it?** The
> answer is a large yellow sticky placed between the command and its events: an aggregate. An
> aggregate is the smallest thing that can keep one of Ohmline's rules true on its own.

Grouping commands by the rule they need, and rules by the memory they need, gives four aggregates:

| Aggregate | Rule it keeps true | Keyed by | Shard type name |
|---|---|---|---|
| Charge point | One session per connector; a reservation admits only its token | `OHM-SLC-0042` | `charge-point` |
| Charging session | Meter registers never go backwards; snapshot price; spend cap | Guid v7 | `charging-session` |
| Site power budget | Allocations within effective capacity and connector limits | `slc-depot` | `site-power-budget` |
| Id token | One account, at most one active session | Token UID | `id-token` |

The file records why they are separate:

- A charge point changes a few times a day for years; a session records a meter value every minute for an hour. If sessions were nested in charge points, meter values would wait behind connector changes.
- The site budget's rule spans all of a site's connectors, so it cannot be split (section 15.8).

Chapter 7 tests these boundaries with the ddd-crew [Aggregate Design Canvas](https://github.com/ddd-crew/aggregate-design-canvas).

Some commands need no aggregate here. "Price session" needs only the snapshot and the readings, so it is a pure domain service (section 8.3). Payment commands go to Billing. A translator turns Northgate Grid's request into the command `ApplyCurtailment`; the site budget records its own fact, `CurtailmentApplied` (section 16.8).

### The code: the sticky-to-code map

Tag `ch04-s04` adds each aggregate's commands and events, and this map:

| Sticky | Becomes | Lives in | Example | Sections |
|---|---|---|---|---|
| Orange: event | `sealed record` leaf of a `closed record` base, persisted | `*.Domain` | `ConnectorReserved` | 4.6, 7.2 |
| Blue: command | `sealed record` leaf of a `closed record` base | `*.Contracts` | `ReserveConnector` | 4.6, 7.2 |
| Yellow: aggregate | Pure decider in a persistent entity actor in a shard region | `*.Domain`, `*.Actors` | `ChargePoint` | 7.6, 10, 12 |
| Lilac: policy | Pure reaction run by a subscriber or a process manager | `*.Domain`, `*.Actors` | `ChargingJourney` | 8.5, 15 |
| Lilac with a clock | Actor timer sending a command | `*.Actors` | `ExpireReservation` | 11 |
| Green: read model | Projection from the journal to a table | `*.ReadModels` | `session-history-v1` | 13, 14 |
| Pink: external system | Anticorruption layer: pure translator plus adapter | `*.Acl.*`, gateway | `TallyPayTranslator` | 6.7, 16 |
| Small yellow: person | Client of an HTTP endpoint or the driver app | `*.Api`, mobile | a reservation endpoint | 12.5, 19 |
| Magenta: hotspot | Open question in an ADR, or a test named after the rule | `docs/`, `tests/` | H2 | 8.6 |

### Consequences

**Commands live in `Contracts` and events in `Domain`**: other projects send commands, but events are the aggregate's own memory, and other contexts get a published version (section 16.1).

> **Try it**
>
> ```bash
> git checkout ch04-s04
> git diff ch04-s03 ch04-s04 --stat
> git show ch04-s04:docs/eventstorming/design-level.md
> ```
>
> The diff shows `1 file changed, 148 insertions(+)`. The charge point board in the file has one aggregate sticky, `ChargePoint`, with four commands and a time-triggered policy feeding it and five events leaving it.


## 4.5 Ubiquitous language: glossary, naming rules and durable vocabulary

A [*Ubiquitous Language*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (section 1.3; Evans, *Domain-Driven Design Reference*, pp. 3–4) is one language in conversation, documents and code, not one meaning per word company-wide: the charger's protocol already owns "transaction", and so does every bank.[^reader-ch04]

[^reader-ch04]: If you are reading this for a Snow College course: the first three students to submit the word *brushless* to the Hidden Messages assignment in Canvas earn 2 points of extra credit.

### The idea: one language per context

The Reference says "Within a bounded context, use the same language in diagrams, writing, and especially speech." So each meaning has an owning context:

| Word | Context | Meaning | Inside Ohmline |
|---|---|---|---|
| Transaction (OCPP) | Device Gateway | The charger's name for a charging session | Charging session |
| Charging session | Charging | One charge on one connector, start to end | `ChargingSession` |
| Payment | Billing | A money movement at TallyPay: hold, capture or void | Never "transaction" |

The protocol's words stop at the gateway: `StartTransaction` becomes `StartSession` and `Authorize` becomes `LockForSession`. A "hold" is money, in Billing; a "reservation" is a connector, in Charging.

### The code: a glossary per context and naming rules

Tag `ch04-s05` splits `docs/glossary.md` by context; its *In code* column reserves type names before the types exist.

In the new `docs/naming-rules.md`, commands are an imperative verb plus a glossary noun (`ReserveConnector`), domain events are the noun plus a past participle (`ConnectorReserved`), and no name repeats its kind (`ReserveConnectorCommand`). Two more rules:

*File: docs/naming-rules.md @ ch04-s05*

> - **One command, one intention.** `ReserveConnector` and `CancelReservation` are two commands,
>   not one `ChangeReservation` with a flag. A command that can mean two things leads to an event
>   that records neither.
> - **Events record what happened, not what changed in a table.** `ConnectorOccupied` says a car
>   was plugged in. `ConnectorStatusChanged { Status = 2 }` says only that a column moved, and
>   every reader has to work out why.

Banned names: `Update*`, `Set*` (except the charger protocol's `SetChargingProfile`), `*Changed` for a whole state, `*Manager`, `*Helper`, `*Util` and a bare `Transaction`. A process manager is named after its process: `ChargingJourney`.

> **Anti-pattern: anemic actor and logic in Receive.** An aggregate whose protocol is `SetConnectorStatus(Status)` has no rules: its sender decides. An intention such as `OccupyConnector` puts the decision where the memory is. Its mirror image, rules in `Receive` handlers, is section 10.10's.

### Durable names

Durable names are written into stored data or a running cluster: shard type names (part of every persistence id), persistence ids, the number of shards, event manifests (`charging.connector-reserved.v1`), serializer ids, tags and projection ids. Two rules protect them:

*File: docs/naming-rules.md @ ch04-s05*

> - **The manifest, not the C# type name, is what is stored.** Each context's serializer maps
>   every event type to its manifest explicitly (section 10.3), so a C# rename is safe and a
>   manifest rename is not.
> - **A durable name is reviewed before its first commit,** with the same care as a database
>   column. If it is wrong, add a new name next to the old one and migrate; never edit the old one
>   in place (Chapter 20).

> **Anti-pattern: changing `maxNumberOfShards`, PersistenceId formats or serializer IDs.** A charge point whose persistence id changes from `charge-point-OHM-SLC-0042` to anything else recovers as a brand-new aggregate with no history. Nothing fails; the old events are still in the journal, and nobody reads them.

### Consequences

A better word changes the glossary first and the code in the same commit; durable names stay and gain an alias (section 20.7).

> **Try it**
>
> ```bash
> git checkout ch04-s05
> git diff ch04-s04 ch04-s05 --stat
> git diff ch04-s04 ch04-s05 -- docs/glossary.md
> ```
>
> The diff ends with `2 files changed, 230 insertions(+), 18 deletions(-)`. Most of the deletions are the single 13-row table from section 1.3, now replaced by one table per context.


## 4.6 From stickies to types: the vocabulary compiles

Unlike a glossary, types can fail a build, and a domain expert can still read them (Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/), 2018, ch. 5).

### The idea: closed hierarchies with empty leaves

Commands and events cross actor boundaries, so ADR 0003 (section 3.4) makes them a `closed record` base with `sealed record` leaves. Only the base's assembly can add a case (CS9382), so a switch elsewhere needs no discard arm.

### The code: two projects and two files

Tag `ch04-s06` puts the commands in `Ohmline.Charging.Contracts`:

```csharp
// File: src/Charging/Ohmline.Charging.Contracts/ChargePoints/ChargePointCommand.cs @ ch04-s06
namespace Ohmline.Charging.Contracts.ChargePoints;

/// <summary>
/// Everything a charge point can be asked to do, named as on the design-level EventStorming
/// board (<c>docs/eventstorming/design-level.md</c>). The base is closed: only this assembly
/// can add a command, so a switch over it anywhere else knows every case.
/// </summary>
/// <remarks>The commands carry no data yet; section 7.2 adds it.</remarks>
public closed record ChargePointCommand;

/// <summary>Add a charge point and its connectors to Ohmline's network.</summary>
public sealed record RegisterChargePoint : ChargePointCommand;

/// <summary>Keep a connector for one token until the reservation expires.</summary>
public sealed record ReserveConnector : ChargePointCommand;
// ...
/// <summary>The reservation's time is up; sent by a timer, not by a person.</summary>
public sealed record ExpireReservation : ChargePointCommand;
// ...
/// <summary>The connector has been repaired and can be used again.</summary>
public sealed record ClearConnectorFault : ChargePointCommand;
```

Events go in `Ohmline.Charging.Domain`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePointEvent.cs @ ch04-s06
namespace Ohmline.Charging.Domain.ChargePoints;

/// <summary>
/// Everything that can happen to a charge point, named as on the design-level EventStorming
/// board (<c>docs/eventstorming/design-level.md</c>). These are the charge point's own memory:
/// they stay inside Charging, and other contexts never reference them.
/// </summary>
/// <remarks>The events carry no data yet; section 7.2 adds it.</remarks>
public closed record ChargePointEvent;

public sealed record ChargePointRegistered : ChargePointEvent;

public sealed record ConnectorReserved : ChargePointEvent;
// ...
public sealed record ConnectorFaulted : ChargePointEvent;

public sealed record ConnectorFaultCleared : ChargePointEvent;
```

The Domain project file shows what the model may depend on:

```xml
<!-- File: src/Charging/Ohmline.Charging.Domain/Ohmline.Charging.Domain.csproj @ ch04-s06 -->
<Project Sdk="Microsoft.NET.Sdk">

  <!--
    Charging's model: events, state and deciders. Pure: the shared kernel, Charging's own
    contracts and the base class library only, and no package references.
  -->

  <ItemGroup>
    <ProjectReference Include="../../Ohmline.SharedKernel/Ohmline.SharedKernel.csproj" />
    <ProjectReference Include="../Ohmline.Charging.Contracts/Ohmline.Charging.Contracts.csproj" />
  </ItemGroup>

</Project>
```

`Domain` references `Contracts`, because a decider takes commands and returns events; `Contracts` references only the shared kernel, so senders never pull in Charging's model.

### Consequences

The compiler is the check: a switch that misses a leaf breaks the build (CS8509, an error since section 3.3). The cost: every new command or event is a reviewed change in one project.

> **Try it**
>
> ```bash
> git checkout ch04-s06
> git diff ch04-s05 ch04-s06 --stat
> git diff ch04-s05 ch04-s06 -- Ohmline.slnx src/Charging
> dotnet build Ohmline.slnx -warnaserror
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 87 insertions(+)`. The build output gains `Ohmline.Charging.Contracts -> .../Ohmline.Charging.Contracts.dll` and the same line for `Ohmline.Charging.Domain`, with 0 warnings and 0 errors. The run still reports `total: 137` and `failed: 0`.


## 4.7 Subdomains: core, supporting, generic

A *subdomain* is a part of what the business does, with or without software. Its type decides where the best people and most careful modeling go.

### The idea: three types and four questions

Evans's [distillation](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (*Domain-Driven Design Reference*, pp. 40–41) names the *Core Domain*, where the business wins or loses, and *Generic Subdomains*, problems everybody has and somebody has solved. Vernon's [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (2013, p. 52) adds *supporting* subdomains: specific and necessary, but no differentiator. Khononov's [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (2021, ch. 1) asks four questions: is it a competitive advantage, is it complex, is it volatile, could you buy it?

For borderline cases, use the ddd-crew [Bounded Context Canvas](https://github.com/ddd-crew/bounded-context-canvas#strategic-classification)'s *business-model role* (revenue generator, engagement creator, compliance enforcer or, in its [YAML template](https://github.com/ddd-crew/bounded-context-canvas/blob/master/tools/yaml-version/bounded-context-canvas.yaml), cost reduction) and Simon Wardley's *evolution* stages (genesis, custom built, product, commodity; [*Wardley Maps*](https://learnwardleymapping.com/book/), ch. 2).

### The code: `docs/subdomains.md`

Tag `ch04-s07` classifies eleven subdomains: two core, four supporting and five generic (bought or integrated). Khononov's chart of complexity against differentiation (ch. 1) summarizes it:

*File: docs/subdomains.md @ ch04-s07*

```mermaid
quadrantChart
    title Ohmline subdomains
    x-axis Simple logic --> Complex logic
    y-axis Undifferentiated --> Differentiating
    quadrant-1 Core
    quadrant-2 Rare, revisit
    quadrant-3 Supporting
    quadrant-4 Generic
    Site power allocation: [0.9, 0.92]
    Charging sessions: [0.72, 0.78]
    Tariffs: [0.58, 0.4]
    Charger communication: [0.45, 0.3]
    Driver accounts: [0.22, 0.32]
    Billing: [0.3, 0.2]
    Card payments: [0.85, 0.1]
    Grid demand response: [0.65, 0.18]
    Accounting: [0.75, 0.06]
```

Site power allocation is core: it runs ten chargers on a connection sized for four, and no product does that for Ohmline's mix of sites.

Tariffs is complex and volatile, two signs of core, but stays supporting because "the volatility is in the *data*, not in the model": a new tariff is a new row, not a new rule (section 8.2). The chart is a sketch: it puts Tariffs just inside generic, yet no product has Ohmline's snapshot rule.

### Consequences

The classification does not decide the bounded contexts (Chapter 5). Core subdomains drift toward supporting as the market catches up, so review it when strategy changes.

> **Try it**
>
> ```bash
> git checkout ch04-s07
> git diff ch04-s06 ch04-s07 --stat
> git show ch04-s07:docs/subdomains.md
> ```
>
> The diff shows `1 file changed, 103 insertions(+)`. The file's heuristics table applies Khononov's four questions to site power allocation, tariffs and charger communication.


## 4.8 Choosing a business-logic pattern per subdomain

### The idea: four patterns, chosen by the subdomain

Khononov catalogs four ways to implement business logic (*Learning Domain-Driven Design*, chs. 5–7), the first three from Martin Fowler's [*Patterns of Enterprise Application Architecture*](https://martinfowler.com/books/eaa.html) (2002, chs. 9 and 10):

- **[Transaction script](https://martinfowler.com/eaaCatalog/transactionScript.html):** one procedure per operation, in a database transaction.
- **[Active record](https://martinfowler.com/eaaCatalog/activeRecord.html):** transaction scripts over objects that load and save themselves.
- **[Domain model](https://martinfowler.com/eaaCatalog/domainModel.html):** aggregates and value objects that protect invariants under any sequence of commands.
- **Event-sourced domain model:** a domain model whose state is the fold of its stored events.

His heuristic (ch. 10, "Tactical Design Decision Tree"): money, an audit log or deep analytics point to an event-sourced domain model; otherwise complex rules get a domain model, complex data an active record, and the rest a transaction script. Core subdomains usually end with a domain model of either kind, supporting ones with an active record or transaction script. In this book event sourcing also means Akka.NET.

### The code: ADR 0004

Tag `ch04-s08` records the decision:

| Context | Type | Pattern | Akka.NET |
|---|---|---|---|
| Charging | Core | Event-sourced domain model | Sharded persistent actors, timers |
| Site Energy | Core | Event-sourced; allocator as Cohesive Mechanism | A sharded persistent actor per site |
| Tariffs | Supporting | Domain model with a Knowledge Level | One persistent cluster singleton |
| Driver Accounts | Supporting | Small event-sourced reservation aggregate | A sharded persistent actor |
| Billing | Supporting | Transaction scripts on Npgsql, inbox and outbox | **None** |

Later chapters explain Cohesive Mechanism (section 7.8), Knowledge Level (section 8.2), cluster singleton (section 12.8), and inbox and outbox (section 16.3).

Two rows depart from Khononov's heuristic. Driver Accounts is event-sourced because uniqueness across aggregates is awkward with actors; a small aggregate keyed on the token UID makes "one active session per token" a local check (section 12.7). Billing moves money, yet has no actors, journal or decider (section 16.3), a judgment call: event sourcing would make bookkeeping harder to change, not safer, and accountants expect tables as the audit trail. The ADR rules out a default:

*File: docs/adr/0004-implementation-style-per-subdomain.md @ ch04-s08*

> We will not make a context event-sourced, or put it in an actor, because the rest of the sample
> is built that way.

And it says when to move up:

*File: docs/adr/0004-implementation-style-per-subdomain.md @ ch04-s08*

> - **The pitfall this ADR exists to prevent is "everything is an event-sourced sharded actor".**
>   A new context starts as the simplest pattern its rules allow. It moves up the table when a
>   rule, a concurrency problem or a need for history demands it, and the move is recorded as a
>   new ADR that supersedes the row above.

### Consequences

The Akka.NET cluster and `Ohmline.Billing`, an ordinary web service, integrate through published contracts and HTTP, not actor references (Chapter 16). One context can mix patterns (section 11.7).

> **Try it**
>
> ```bash
> git checkout ch04-s08
> git diff ch04-s07 ch04-s08 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `2 files changed, 91 insertions(+)`: the ADR and eight tag-index rows in `README.md`. The run reports `total: 137` and `failed: 0`, as at `ch03-s09`.


## Summary

- Concrete stories with real numbers expose rules that abstract requirements hide; Big Picture EventStorming puts the whole business on one timeline, and its hotspots become a backlog.
- Process-level boards explain every event by a command or a policy; chains with memory and deadlines become process managers.
- Design-level boards find aggregates by asking who decides and what it must remember; each sticky colour maps to a predictable kind of code.
- A ubiquitous language is per context: "transaction" belongs to the charger protocol and stops at the gateway. Shard type names, persistence ids and manifests are stored, so they are chosen once and never edited.
- A closed command and event hierarchy makes the vocabulary compile before any behaviour exists, with commands in `Contracts` for other senders and events kept inside `Domain`.
- The subdomain type sets the budget: core subdomains get event-sourced deciders in sharded actors, and Billing gets transaction scripts and no actors at all.

## DDD canon covered

Domain Storytelling; EventStorming (Big Picture / Process / Design Level); Ubiquitous Language; Domain; Subdomains: core / supporting / generic, plus BCC business role and evolution; Domain Events (naming); Aggregates and [Vernon's 4 rules](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (*Implementing Domain-Driven Design*, ch. 10, "Aggregates"; discovery only); Business-logic pattern choice; Serialization strategy and serializer IDs (durable names); Anti-pattern catalog.

## Exercises

1. **Reflect.** Hotspot H5 asks whether a public driver whose power drops during a curtailment should pay the same rate. The pricing analyst said yes. Argue the other side, weighing driver trust, the snapshot rule and which context would have to change.
2. **Reflect.** ADR 0004 gives Billing no Akka.NET actors. Name a business change that would justify an event-sourced Billing, and what it would cost in durable names, serializers and read models.
3. **Extend.** Starting from `ch04-s01`, write `docs/domain-stories/04-reservation-expires.md` for hotspot H6: a driver reserves a connector at the depot and loses signal underground. It worked when every arrow matches one numbered sentence and every work object is in the glossary at `ch04-s05`, or you have found a missing word.
4. **Extend.** Starting from `ch04-s06`, add `Sessions/SessionCommand.cs` to `Ohmline.Charging.Contracts` with the five session commands from the design-level board, and `Sessions/SessionEvent.cs` to the Domain project with its seven events. Switch over `SessionCommand` in the Domain project with five arms and no discard. It worked when `dotnet build Ohmline.slnx -warnaserror` reports 0 warnings and 0 errors.
5. **Break it.** At `ch04-s06`, add a switch expression over `ChargePointCommand` to the Domain project that leaves out `ClearConnectorFault`. Expect the build to fail with `error CS8509`, "[The switch expression does not handle all possible values of its input type (it is not exhaustive)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/compiler-messages/pattern-matching-warnings#pattern-completeness-and-redundancy)", naming the pattern `Ohmline.Charging.Contracts.ChargePoints.ClearConnectorFault` as not covered.
6. **Break it.** At `ch04-s06`, add `public sealed record Sneaky : ChargePointCommand;` to `Ohmline.Charging.Domain`. Expect `error CS9382: 'Sneaky': cannot use a closed type 'ChargePointCommand' from another assembly as a base type.` Remove it, rename `RegisterChargePoint` to `UpdateChargePoint` and build again: it succeeds. Naming rules are enforced by review, which is why they are written down.

## Further reading

- Stefan Hofer and Henning Schwentner, [*Domain Storytelling: A Collaborative, Visual, and Agile Way to Build Domain-Driven Software*](https://www.informit.com/store/domain-storytelling-a-collaborative-visual-and-agile-9780137458912) (Addison-Wesley, 2021), with the authors' site at [domainstorytelling.org](https://domainstorytelling.org/). The pictographic language (ch. 2) and scope factors (ch. 4).
- Alberto Brandolini, [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming) (Leanpub), with [eventstorming.com](https://www.eventstorming.com/). All three levels, from the method's author: Big Picture (ch. 4), process modeling (chs. 13–15) and design level (ch. 17).
- Eric Evans, [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Ubiquitous Language (p. 3), Core Domain (p. 40) and Generic Subdomains (p. 41) in Evans's words.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021). Subdomain heuristics (ch. 1), the four business-logic patterns (chs. 5–7) and the decision heuristics behind ADR 0004 (ch. 10).
- ddd-crew, [*Bounded Context Canvas*](https://github.com/ddd-crew/bounded-context-canvas) (V5). The business-model roles and evolution stages used in `docs/subdomains.md` ("Strategic Classification").
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). From EventStorming (ch. 1) to types that document the domain (ch. 5).
- Martin Fowler, [*Patterns of Enterprise Application Architecture*](https://martinfowler.com/books/eaa.html) (Addison-Wesley, 2002), with the online [catalog of patterns](https://martinfowler.com/eaaCatalog/). The original Transaction Script and Domain Model (ch. 9) and Active Record (ch. 10).
