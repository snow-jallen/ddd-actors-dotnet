# Chapter 5. Bounded Contexts, Context Maps and Distillation

> **In this chapter you will:**
>
> - fill in a Bounded Context Canvas and name the messages on it that are serializer-stable public contracts;
> - lay out each context as Domain, Contracts, Actors, ReadModels and Api projects whose references point inwards, and watch the build reject a domain project that asks for Akka.NET;
> - draw a context map that names a team relationship and an integration pattern for every line, and tie each line to an artifact a test can see;
> - write governance rules for a Shared Kernel, versioning rules for a Published Language and translation rules for an Anticorruption Layer;
> - justify one Akka.NET cluster with two roles plus one ordinary service, and name the distributed Big Ball of Mud that topology must guard against;
> - distill the core into a vision statement and a highlighted core, and map responsibility layers onto the actor hierarchy.

> **Starting point:** `ch04-s08`, ADR 0004 and the implementation style per subdomain from section 4.8.
>
> ```bash
> git checkout ch04-s08
> ```

::: story

## The story: 09:41 or 10:05

On the third Monday of October Paula read out, on her call, a session that was still open, and Doug told her it had closed on Friday. "Mine isn't finished until the money has moved," she said.

Two weeks earlier it had been "transaction". I had a page with three meanings on it from that morning, and I was not going to sit through forty minutes of the same thing about a second word. For five years I had been the person at Ohmline who says what a field means. So when the call was over I went to the whiteboard and started a class called `Session`, in black, with the three things I was sure of: a connector, a tariff snapshot and a list of meter readings. There had been snow on the peaks overnight, the first of the season, and you could see it from the window by Kevin's desk. It felt like a morning for getting something settled.

Before lunch Hannah came over from Finance IT, because I had asked her to. I had never worked with her. I offered her a chair, and she said she wouldn't be long. She heard out my explanation, asked who else would be writing on the board, and asked when. Then she copied three lines off an index card, in green: a hold reference, a receipt number and a captured amount. She put the cap back on the marker between each.

After lunch it was Tony. He had come straight off a call with the roaming hub, and he was delighted to find a whiteboard with room on it. The hub has its own session id, he told us, and something called a charge detail record, and its own status values, and he said "charge detail record" as if we had all been saying it for years. He wrote the lot up in red. He ran out of board and turned the last of it sideways up the margin, and stopped a finger's width below the corner Kevin had boxed off in September.

While he wrote, I counted. Janet had said seven weeks on Friday. Thanksgiving came out of those, and so now did however long it took three teams to agree on what a session was. I had come in that morning meaning to have it done by lunch.

"Nine fields," Kevin said from his desk. "Three colors."

Hannah had come back to see what had become of her three lines. She was standing inside the door, no further.

"Try it on a real one," I said. "A car stops drawing power at 09:41 and stays plugged in until 10:05. When did the session end?"

"09:41," Tony said. "The energy stopped. For the hub that's the end of it."

"10:05." Kevin had stayed where he was. "The grace period for the idle fee was running, and the connector was still occupied."

"Billing doesn't care about either time," Hannah said. "For us a session exists once it has a price."

Nobody seemed embarrassed except me. I stood there in front of my class, which that morning I had thought of as the place where the answer would go.

Kevin came over then and took the black marker. Above all of it he drew a base `Session`, for whatever the three had in common, and under it a smaller one each for Charging, Billing and the hub. It was what I would have drawn, about a minute later.

"When one of us wants the top box changed," Hannah said, "who approves it?"

"We'd review it together," Kevin said.

"The hub has hundreds of members," Tony said, quite kindly. "I don't think they come to reviews."

Kevin put the marker down. He lined it up with the others in the tray.

For a moment the only thing happening in the room was Tony, with his head on one side, reading his own margin.

Linda had been at the back of the room the whole time. "Hannah. Could you write one page on what a session is in Finance IT, and nothing about anywhere else? By Thursday."

"It'll be a short page. A reference and an amount." Hannah nodded toward my three lines. "I don't want her meter readings."

"Emily, the same for Charging. Yours can say 10:05."

Kevin looked up at that.

"And mine?" Tony said.

"Is roaming something Ohmline has built?"

"It's something I've had four calls about."

"The hub's page belongs to the hub."

Tony took it well. He takes most things well. He went off to his next call, and Hannah went back to Finance IT with her card.

So I had a page to write by Thursday. Another was coming from Finance IT that was not going to match it, and there was a whiteboard in three colors, which I could at least do something about. When only Kevin was left I picked up the eraser.

"Leave it up."

"It's wrong."

"It's why you're writing a page." He had gone back to his desk and was looking at the board over the top of his screen. "Your page will have rules on it. Where does everything else go?"

I hadn't thought about everything else. I had one hand on the eraser still.

"Pick a place before I need one. Or I pick, and you know where I'll put it."

:::

## 5.1 Bounded contexts and the Bounded Context Canvas

### The idea: one model per boundary

A **bounded context** is the boundary inside which one model, and one ubiquitous language, applies without ambiguity ([Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), 2003, ch. 14 "Maintaining Model Integrity", section "Bounded Context"). Make it explicit in team organization, application parts, code bases and database schemas (*[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)*, 2015, "Bounded Context", p. 2).

A subdomain is part of the problem (section 4.7), a bounded context part of the solution; they often, not always, line up. Nor is a bounded context a microservice: section 5.7 puts four in one cluster.

A context's own types stay inside it. What crosses the boundary is plain data, in this book a message, checked at an input or output gate (Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/), 2018, ch. 3 "A Functional Architecture", section "Communicating Between Bounded Contexts").

### The canvas

The ddd-crew's **[Bounded Context Canvas](https://github.com/ddd-crew/bounded-context-canvas#section-definitions)** (version 5) has eleven fields: name, purpose, strategic classification (section 4.7), domain roles, inbound communication, outbound communication, ubiquitous language, business decisions, assumptions, verification metrics and open questions. Domain roles are archetypes such as *gateway* or *enforcer* ([model traits worksheet](https://github.com/ddd-crew/bounded-context-canvas/blob/master/resources/model-traits-worksheet.md)).

### The code: six canvases

Tag `ch05-s01` adds a canvas for every context except Roaming, which is only planned. Charging's says:

*File: docs/canvases/bc-charging.md @ ch05-s01*

> The word "session" means something different next door. In Billing it is only the thing an
> invoice refers to: a `SessionId`, an amount and a receipt line, with no meter readings at all. At
> the roaming hub it is the hub's own record of a charge, with its own identifier and statuses,
> which Ohmline does not control. Three models, three meanings, one word: that is why there are
> three boundaries.

Its communication tables give each message's collaborator, kind (command, query, event, or event as a reply) and the project carrying its type, under one rule:

*File: docs/canvases/bc-charging.md @ ch05-s01*

> Every message in these tables is a public contract. Its type lives in a `Contracts` project (or,
> for the charge point's own words, in the Device Gateway's protocol), it crosses a serializer, and
> it changes only by adding a new version next to the old one (sections 10.3 and 20.2).

So each message needs a manifest (section 4.5), a versioning rule and a golden file: a stored copy of its exact JSON that a test compares against (section 10.3).

### Consequences

A canvas is a hypothesis: check its assumptions against production and its tables against the `Contracts` projects. Avoid a context per entity: it splits one consistency rule across two models.

> **Try it**
>
> ```bash
> git checkout ch05-s01
> git diff ch04-s08 ch05-s01 --stat
> git show ch05-s01:docs/canvases/bc-billing.md
> ```
>
> The diff shows `6 files changed, 533 insertions(+)`. In Billing's canvas, the Ubiquitous language table defines "Session" as only a reference, and ends its "Payment" row with `Never a "transaction"`.

## 5.2 Modules made physical: architecture styles and the solution layout

### The idea: four styles, one rule

| Style | Source | What sits in the centre | Direction of dependencies |
|---|---|---|---|
| Layered | [Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 4 "Isolating the Domain") | Nothing: UI, application, domain and infrastructure are stacked | Downwards, so the domain depends on infrastructure |
| Hexagonal (ports and adapters) | [Alistair Cockburn (2005)](https://alistair.cockburn.us/hexagonal-architecture/) | The application, behind ports | Adapters depend on ports; the application knows no adapter |
| Onion | [Jeffrey Palermo (2008)](https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/) | The domain model, wrapped in layers with more behaviour | Inwards only ("all coupling is toward the center") |
| Clean | [Robert C. Martin (2012)](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html#:~:text=The%20Dependency%20Rule) | Entities, then use cases | Inwards only ("The Dependency Rule") |

The last three share the inward rule: the model depends on nothing, and everything touching the outside world is an adapter depending on it. So **actors are adapters, not domain.** A persistent actor receives messages (a driving adapter) and writes to the journal through a plugin (a driven adapter); the decider knows neither. The actor does what Evans keeps out of domain objects, such as storage and managing application tasks (*[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)*, "Layered Architecture", p. 10).

### Modules you can compile

**Modules** are packages named from the ubiquitous language, with high cohesion and low coupling (Evans 2003, ch. 5 "A Model Expressed in Software", section "Modules (a.k.a. Packages)"; *DDD Reference*, "Modules", p. 15). In .NET the strongest module is a project, whose edges the compiler enforces. Ohmline has a folder per context and a project per role:

| Project | Role | References |
|---|---|---|
| `*.Domain` | The pure model: events, state, deciders | Shared kernel, own `Contracts` |
| `*.Contracts` | Messages that other contexts or the edge send or receive | Shared kernel |
| `*.Actors` | The actor shell and serializers | Own `Domain` and `Contracts`, `Ohmline.ActorShell` |
| `*.ReadModels` | Projections from the journal | Own `Domain` and `Contracts`, `Ohmline.ActorShell` |
| `*.Api` | HTTP endpoints that turn requests into commands | Own `Contracts`, `Ohmline.ActorShell` |

A C# 15 `closed` type cannot be extended from another assembly (CS9382, section 3.4), so only `Ohmline.Charging.Domain` can add a charge point event, and switches over those events stay exhaustive.

### The code: the empty skeleton

Tag `ch05-s02` adds the projects, web hosts for Billing and the Device Gateway, and `Ohmline.ActorShell` for shared shell code. Charging's `Actors` project references only what the table allows:

```xml
<!-- File: src/Charging/Ohmline.Charging.Actors/Ohmline.Charging.Actors.csproj @ ch05-s02 -->
<Project Sdk="Microsoft.NET.Sdk">

  <!--
    Charging's actor shell: the actors that host Charging's deciders, its serializer and
    AddChargingContext(). Adapters around the pure model, not part of it.
  -->

  <ItemGroup>
    <ProjectReference Include="../Ohmline.Charging.Domain/Ohmline.Charging.Domain.csproj" />
    <ProjectReference Include="../Ohmline.Charging.Contracts/Ohmline.Charging.Contracts.csproj" />
    <ProjectReference Include="../../Ohmline.ActorShell/Ohmline.ActorShell.csproj" />
  </ItemGroup>

</Project>
```

Nothing references an `Actors`, `ReadModels` or `Api` project, so they stay replaceable.

### Consequences

Going from 11 projects to 30 costs restore time and a layout to learn. A smaller system could fold `Actors`, `ReadModels` and `Api` together, but never the model.

> **Try it**
>
> ```bash
> git checkout ch05-s02
> git diff ch05-s01 ch05-s02 --stat
> dotnet build Ohmline.slnx -warnaserror
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `22 files changed, 306 insertions(+)`. The build of the 30 projects in `Ohmline.slnx` reports 0 warnings and 0 errors, and the test run still reports `total: 137`.

## 5.3 Keeping the core pure, enforced

### The idea: an isolated core the build defends

A decider that takes an `IActorRef` cannot be tested without an `ActorSystem`. Two checks defend the inward rule, the strictest form of [Evans's isolated domain (2003, ch. 4 "Isolating the Domain")](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217); each sees what the other cannot:

- **A build target** reads the project file before compilation, so it catches a forbidden `PackageReference` no code uses yet.
- **A reflection test** reads the compiled assembly's references. It sees every package the code uses, even one that arrives through another project, but not unused ones, which the compiler drops.

### The code: `build/DomainPurity.targets`

At tag `ch05-s03`, `Directory.Build.targets`, which MSBuild imports after each project file, imports this target:

```xml
<!-- File: build/DomainPurity.targets @ ch05-s03 -->
  <PropertyGroup>
    <IsOhmlineDomainProject>$(MSBuildProjectName.EndsWith('.Domain'))</IsOhmlineDomainProject>
  </PropertyGroup>

  <ItemGroup>
    <ForbiddenDomainPackagePrefix Include="Akka" />
    <ForbiddenDomainPackagePrefix Include="OpenTelemetry" />
    <ForbiddenDomainPackagePrefix Include="Npgsql" />
    <ForbiddenDomainPackagePrefix Include="Microsoft.AspNetCore" />
  </ItemGroup>

  <Target Name="CheckDomainPurity"
          BeforeTargets="CoreCompile"
          Condition="'$(IsOhmlineDomainProject)' == 'true'">
    <PropertyGroup>
      <_Forbidden>(?i)^(@(ForbiddenDomainPackagePrefix->'%(Identity)', '|'))</_Forbidden>
      <_Rule>A domain project must stay pure (section 5.3).</_Rule>
      <_Advice>Move the code that needs it to an Actors, ReadModels or Api project.</_Advice>
    </PropertyGroup>

    <ItemGroup>
      <_ImpureReference Include="@(PackageReference)"
          Condition="$([System.Text.RegularExpressions.Regex]::IsMatch(
                        '%(Identity)', '$(_Forbidden)'))" />
      <_ImpureReference Include="@(FrameworkReference)"
          Condition="'%(Identity)' == 'Microsoft.AspNetCore.App'" />
    </ItemGroup>

    <Error Condition="'@(_ImpureReference)' != ''"
           Code="OHM0001"
           Text="$(MSBuildProjectName) references @(_ImpureReference, ', '). $(_Rule) $(_Advice)" />
  </Target>
```

Matching ignores case, and one `OHM0001` error names every offender. `Shouldly` would pass: only infrastructure is blocked.

### The code: `tests/Ohmline.ArchitectureTests`

The tests read the project list from `Ohmline.slnx`, so a new context is covered from its first commit. The rules are predicates over assembly names:

```csharp
// File: tests/Ohmline.ArchitectureTests/DependencyRules.cs @ ch05-s03
    extension(Assembly assembly)
    {
        public IEnumerable<string> ReferencedNames =>
            assembly.GetReferencedAssemblies().Select(reference => reference.Name!);
    }
// ...
    /// <summary>Part of the base class library that ships with .NET itself.</summary>
    public static bool IsRuntime(string assembly) =>
        File.Exists(Path.Combine(RuntimeFolder, assembly + ".dll"));
```

`RuntimeFolder` is the shared framework's folder, which never holds a NuGet package. This test is stricter than the build target, because it allows a domain project no packages at all:

```csharp
// File: tests/Ohmline.ArchitectureTests/DomainPurityTests.cs @ ch05-s03
    [Theory]
    [MemberData(nameof(DomainProjects))]
    public void A_domain_assembly_references_only_kernel_contracts_and_runtime(string project)
    {
        var references = Repository.Load(project).ReferencedNames;

        references
            .Where(name => !IsSharedKernel(name) && !IsContracts(name) && !IsRuntime(name))
            .ShouldBeEmpty();
    }
```

`ContractsPurityTests` allows `Contracts` projects only the shared kernel and the runtime.

These checks pass trivially on nearly empty projects, so `DependencyRulesTests` feeds the predicates known bad and good names, and `DomainPurityTargetTests` builds a throwaway project with the real targets file:

```csharp
// File: tests/Ohmline.ArchitectureTests/DomainPurityTargetTests.cs @ ch05-s03
    [Fact]
    public async Task A_domain_project_that_references_Akka_fails_to_build()
    {
        var (exitCode, output) = await PurityProbe.BuildAsync(
            "Ohmline.Probe.Domain", """<PackageReference Include="Akka.Cluster.Hosting" />""");

        exitCode.ShouldNotBe(0);
        output.ShouldContain("OHM0001: Ohmline.Probe.Domain references Akka.Cluster.Hosting.");
    }
```

### Consequences

The checks see only references, not `DateTime.UtcNow` or a static mutable field in a decider; the decider's shape (section 7.6) and Chapter 9's tests keep those out.

> **Try it**
>
> ```bash
> git checkout ch05-s03
> git diff ch05-s02 ch05-s03 --stat
> git diff ch05-s02 ch05-s03 -- Directory.Build.targets build
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `11 files changed, 347 insertions(+), 2 deletions(-)`. The test run reports `total: 165`: 28 new tests in `Ohmline.ArchitectureTests`.

## 5.4 Context mapping I: teams and flows

A line between two contexts is also a line between two teams, because organizations produce designs that copy their communication structures (Melvin Conway, "[How Do Committees Invent?](https://www.melconway.com/Home/Committees_Paper.html)", 1968).

### The idea: map what is, then name it

A **context map** shows the bounded contexts and their relationships as they are, not as you want them (Evans 2003, ch. 14 "Maintaining Model Integrity", section "Context Map"; *DDD Reference*, "Context Map", p. 29). First give every line one of three [**team relationships**](https://github.com/ddd-crew/context-mapping#team-relationships), which decides the possible patterns:

- **Mutually dependent:** both teams must deliver for either to succeed.
- **Upstream/downstream:** the upstream team's decisions affect the downstream team, not the reverse. Whichever way data flows, upstream owns the model downstream must accept or translate.
- **Free:** neither side's changes affect the other.

Three patterns describe this section's relationships:

- **Partnership** (*[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=37)*, 2015, p. 30): two mutually dependent teams plan and integrate together.
- **Customer/Supplier:** the downstream team's needs go onto the upstream backlog, with an agreed contract.
- **Conformist:** the downstream team adopts the upstream model as is, because translating costs more than it saves or upstream will not listen.

### The code: `docs/context-map.md`

Tag `ch05-s04` records a workshop in four passes: contexts and external systems, an arrow per message family, a team relationship per pair, a pattern per relationship. Five teams own the six existing contexts.

*File: docs/context-map.md @ ch05-s04*

```mermaid
flowchart LR
    GW["Device Gateway"]
    CH["Charging"]
    SE["Site Energy"]
    TA["Tariffs"]
    DA["Driver Accounts"]
    BI["Billing"]
    RO["Roaming (planned)"]
    CPS(["Charge points"])
    NG(["Northgate Grid"])
    AT(["AssetTrack"])
    TP(["TallyPay"])
    HUB(["Roaming hub"])
    CRM(["Marketing CRM"])
    ACC(["Accounting package"])
    CPS -->|"ACL"| GW
    GW <-->|"Partnership"| CH
    SE -->|"Customer/Supplier"| CH
    TA -->|"Customer/Supplier"| CH
    DA -->|"Customer/Supplier"| CH
    CH -->|"Customer/Supplier, OHS/PL"| BI
    NG -->|"ACL"| SE
    AT -->|"ACL"| SE
    TP -->|"ACL"| BI
    ACC -->|"Conformist"| BI
    HUB -->|"Conformist"| RO
    CH -.-|"Separate Ways"| RO
    DA -.-|"Separate Ways"| CRM
```

Arrows point downstream, rounded boxes are systems Ohmline does not own, and dotted lines mean "no integration". The shared kernel, used everywhere, is not drawn. Sections 5.5 and 5.6 define the other labels.

**Partnership: Charging and the Device Gateway.** A new measurand (a quantity the charge point reports) changes both in one release, so they share planning and a release train.

**Customer/Supplier, both ways.** Charging is upstream of Billing for `SessionCompleted`, which it promises not to break; Billing is upstream for the hold API, through which Charging asks for a card hold. One pair can have a relationship per flow.

**Conformist: the roaming hub.** The hub will not change its protocol for one member, so Roaming will adopt its model and translate for Charging at its own boundary.

### Consequences

Partnership is the most expensive line; keep it for pairs that cannot work apart. A "customer" whose requests are never scheduled is a Conformist, and should accept that or build an Anticorruption Layer.

> **Try it**
>
> ```bash
> git checkout ch05-s04
> git diff ch05-s03 ch05-s04 --stat
> git show ch05-s04:docs/context-map.md
> ```
>
> The diff shows `1 file changed, 141 insertions(+)`. The relationship table in the file has 15 rows, and its first row is the Shared Kernel shared by all contexts.

## 5.5 Context mapping II: Shared Kernel, Open Host Service and Published Language

### The idea: what is shared, and how others are served

A **Shared Kernel** is a deliberately small subset of the model that teams agree to share, and change only after consultation (Evans 2003, ch. 14, section "Shared Kernel"; *[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)*, p. 31). Adding a type is cheap and changing one expensive, so it needs governance.

An **Open Host Service** (OHS) is one protocol for every integrator, not a translator per consumer; a **Published Language** (PL) is the documented exchange language it speaks.

### The code: governance you can review

Tag `ch05-s05` adds `src/Ohmline.SharedKernel/GOVERNANCE.md`. Only units (`Energy`, `Power`, `Current`, `Voltage`), money (`Money`, `Currency`, `RoundingPolicy`), cross-context identifiers (such as `SiteId` and `SessionId`) and building blocks such as `Result<T, E>` belong in the kernel. Actors, any context's messages or errors, serialization code, clocks, I/O and types only one context uses are never allowed. Kernel types end up in persisted events, so `Energy` is kWh forever and a written member is never renamed. The kernel has its own semantic version (1.0.0). If one team opposes a change, the team needing it copies the type into its own context.

`.github/CODEOWNERS` maps paths to teams (placeholder addresses here):

*File: .github/CODEOWNERS @ ch05-s05*

```text
# Partnership: the gateway translates straight into Charging's commands, so both teams review.
/src/DeviceGateway/                         gateway@ohmline.example sessions@ohmline.example

# Published Language and Customer/Supplier contracts: the supplier and its consumers review.
/src/Charging/Ohmline.Charging.Contracts/   charging-contracts@ohmline.example
/src/Billing/Ohmline.Billing.Contracts/     finance-it@ohmline.example sessions@ohmline.example

# Shared Kernel: every team that uses it reviews (src/Ohmline.SharedKernel/GOVERNANCE.md).
/src/Ohmline.SharedKernel/                  kernel-reviewers@ohmline.example
```

GitHub requires only one owner's approval per path, even when a line names two teams, so waiting for every kernel team is only a convention. `SharedKernelPurityTests` checks that the kernel references only the runtime.

### The code: Charging's Published Language

In Charging's `Contracts` project, commands inside the cluster carry internal manifests such as `charging.{kebab-type-name}.v{N}`. The `Integration/` folder (section 16.1) is the Published Language, with names such as `ohmline.charging.session-completed.v1`, served by the Open Host Service `GET /feeds/charging` (section 16.2). Wire names are declared with `[JsonDerivedType]`, never derived from C# names; fields carry their unit (`EnergyKwh`); no `Ohmline.Charging.Domain` type is published. The project's README sets the versioning rules:

*File: src/Charging/Ohmline.Charging.Contracts/README.md @ ch05-s05*

> - **Versions belong to messages, not to this project.** `session-completed.v1` and
>   `session-completed.v2` can live side by side; nothing else in the project changes because one
>   message got a new version.
> - **Adding an optional field is not a new version.** Consumers are tolerant readers: they ignore
>   fields they do not know, and a missing new field means "not provided".
> - **Anything else is a new version:** removing or renaming a field, changing a unit, a meaning
>   or a type, or making an optional field required. The new version is a new type
>   (`SessionCompletedV2`) with a new name (`.v2`).
> - **Expand, then contract.** Publish the new version alongside the old one, wait until every
>   consumer has moved (the context map lists them), then stop publishing the old one. A
>   published name is never reused, and consumers must be able to read every version ever
>   published, because the feed can be replayed from the start (section 20.9).

### Consequences

The cost is review: a truly shared kernel change waits for five teams.

> **Try it**
>
> ```bash
> git checkout ch05-s05
> git diff ch05-s04 ch05-s05 --stat
> git show ch05-s05:src/Ohmline.SharedKernel/GOVERNANCE.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 190 insertions(+)`. The test run reports `total: 166`, one more than at `ch05-s04`: `The_shared_kernel_references_only_the_runtime`.

## 5.6 Context mapping III: Anticorruption Layer, Separate Ways and Big Ball of Mud

### The idea: quarantine the mud

A **Big Ball of Mud** is a "haphazardly structured, sprawling, sloppy" system (Brian Foote and Joseph Yoder, "[Big Ball of Mud](http://www.laputan.org/mud/)", PLoP '97, 1997). On a context map, the advice is to "Draw a boundary around the entire mess" (Evans, *[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)*, 2015, "Big Ball of Mud", p. 38). An **Anticorruption Layer** (ACL), owned by the downstream context, translates the upstream's model into the downstream's terms (Evans 2003, ch. 14, section "Anticorruption Layer"; *DDD Reference*, p. 34). In this book it is a pure function (section 6.7).

**Separate Ways** means two contexts do not integrate, because it would cost more than it earns. It is a decision, so it goes on the map.

### The code: the export and its translation rules

Tag `ch05-s06` commits `tools/legacy-assets/assettrack-export.csv`, the nightly export of AssetTrack, a registry Ohmline can neither fix nor stop using, and the only record of each site's grid connection limit. Its 40 rows, one per connector, repeat site fields, so rows can disagree. The table shows some of the mess:

| Column | Values found |
|---|---|
| `SITE_CODE` | `SLC-DEPOT`, `slc depot`, `SLC_DEPOT`, `slc-west-garage` |
| `GRID_CONN`, `MIN_PWR`, `MAX_PWR` | `200 kW`, `200000W`, `200kw`, `0.4 MW`, `6000`, `"3,7 kW"`, `11` |
| `TZ` | `America/Denver`, `America/Denvr`, `Mountain`, `US/Mountain` |
| `PRIO` | `FLEET`, `F`, `fleet`, `P`, blank, `Pubic`, `Flet` |

`docs/acl/assettrack.md` specifies Site Energy's translator. AssetTrack's words stop at the boundary (`ASSET_ID` survives only in rejection reports), and **the translator never guesses**: every row is translated, skipped (retired, a test record or an exact duplicate) or rejected with a reason. A number without a unit is in watts, AssetTrack's own unit; `"3,7 kW"` is rejected because the comma could mark decimals or thousands. Eleven rules apply in order, including:

*File: docs/acl/assettrack.md @ ch05-s06*

> 8. **Priority class.** `FLEET` and `F` are Fleet; `PUBLIC` and `P` are Public, in any case.
>    **A blank priority is Public**: fleet precedence is a contract, so it has to be stated, and
>    leaving it out can only cost a fleet customer, never another driver. A misspelling such as
>    `Pubic` or `Flet` is rejected: a translator that corrects one typo will one day correct the
>    next one wrongly, and then a public driver is served before a fleet.

A bare `11` meant as 11 kW is read as 11 W, below a connector's 1 kW minimum, and rejected. If a site's rows disagree on the grid connection limit, all are rejected; a newer `LAST_EDIT` never wins.

### The other Big Ball of Mud, and two Separate Ways

The charge points are the second Big Ball of Mud: each vendor's firmware speaks its own dialect, and the Device Gateway is their ACL (section 16.6). The context map has two Separate Ways:

- **The marketing CRM.** Integration would send drivers' personal data to an agency for no charging benefit.
- **Roaming in the first release.** Until the Roaming context exists, other operators' drivers pay by card at the charge point.

### Consequences

A person must fix the 16 rejected rows, but a wrong limit silently fed into a power budget would cost far more.

> **Try it**
>
> ```bash
> git checkout ch05-s06
> git diff ch05-s05 ch05-s06 --stat
> git show ch05-s06:docs/acl/assettrack.md
> ```
>
> The diff shows `3 files changed, 194 insertions(+), 2 deletions(-)`. The last table in `docs/acl/assettrack.md` gives every line of the export an outcome: 19 translated, 5 skipped, 16 rejected.

## 5.7 The executable context map and deployment topology

### The idea: every line is an artifact

A context map stays honest if a build or test sees each relationship. Tag `ch05-s07` adds a table to `docs/context-map.md` naming an artifact for each, such as a contracts project; most arrive in later chapters.

### The code: `ContextBoundaryTests`

A project may reach another context only through its `Contracts`. The test reads project files, so it sees references no code uses yet:

```csharp
// File: tests/Ohmline.ArchitectureTests/ContextBoundaryTests.cs @ ch05-s07
    public static TheoryData<string> ContextProjects => new(
        Repository.ProjectFiles.Where(file => ContextOf(file) is not null && !IsHost(file)));

    [Theory]
    [MemberData(nameof(ContextProjects))]
    public void A_context_reaches_other_contexts_only_through_their_contracts(string file)
    {
        var context = ContextOf(file);

        var crossings = ProjectReferences(file)
            .Where(reference => ContextOf(reference) is { } other && other != context)
            .Where(reference => !IsContracts(ProjectName(reference)));

        crossings.ShouldBeEmpty();
    }

    /// <summary><c>Charging</c> for <c>src/Charging/Ohmline.Charging.Api/...csproj</c>.</summary>
    private static string? ContextOf(string file) =>
        file.Replace('\\', '/').Split('/') is ["src", var context, _, _] ? context : null;
```

The shared kernel and the actor shell sit outside any context. Web SDK hosts, which compose contexts, are exempt.

### The code: ADR 0005, one cluster and one service

ADR 0005 rejects a cluster per context, a common default with the best isolation, because starting a charge crosses four contexts in seconds: in one cluster each step is a message to a shard region, across clusters an HTTP call with its own retries. The price is coupled rolling updates and one failure domain.

The decision: one Akka.NET cluster, `ohmline` (also the `ActorSystem` name). Role `charging` hosts Charging, Site Energy, Tariffs and Driver Accounts; role `gateway` hosts connection actors but no entities. Billing is an ordinary web service with its own database that meets the cluster only over HTTP: it has no actors, its own team and release cycle, and a payment provider whose slowness must not reach the cluster.

*File: docs/adr/0005-deployment-topology.md @ ch05-s07*

```mermaid
flowchart LR
    CPS(["Charge points"])
    Clients(["Driver app, operators"])
    TP(["TallyPay"])
    NG(["Northgate Grid"])
    subgraph cluster["Akka.NET cluster ohmline"]
        GW["Ohmline.DeviceGateway, role gateway"]
        Node["Ohmline.Node x3, role charging"]
    end
    OhmDb[("Postgres: ohmline")]
    Billing["Ohmline.Billing"]
    BillDb[("Postgres: billing")]
    CPS -->|"WebSocket"| GW
    GW -->|"shard-region proxies"| Node
    Clients -->|"HTTP"| Node
    Node --> OhmDb
    Node -->|"hold API"| Billing
    Billing -->|"reads the charging feed"| Node
    Billing --> BillDb
    Billing --> TP
    Node --> NG
```

A role is a label a node announces when it joins (`ClusterOptions.Roles` in [Akka.Cluster.Hosting](https://github.com/akkadotnet/Akka.Hosting/blob/dev/src/Akka.Cluster.Hosting/README.md)). A shard region with `ShardOptions.Role` set to `charging` keeps its entities on those nodes; a gateway node reaches them through `WithShardRegionProxy`, which routes without hosting (sections 12.1 and 16.7).

> **Sidebar: The distributed Big Ball of Mud**
>
> A shared cluster makes every actor reachable from every other. That invites a context to `Tell` another context's internal actors, or to keep an actor path into them, and then a deploy of one context breaks another at run time: the tangle of a monolith, plus network failures. Khononov warns of the same outcome with microservices, "the even more dreaded distributed big ball of mud" ("[Untangling Microservices, or Balancing Complexity in Distributed Systems](https://vladikk.com/2020/04/09/untangling-microservices/)", 2020). ADR 0005 accepts the risk and names its guards: contexts exchange only `Contracts` types and reach each other's entities only through regions and proxies from the actor registry; each context has its own serializer id and manifest prefix; `ContextBoundaryTests` fails on a cross-context reference; and `CODEOWNERS` shows every contract change to the teams that read it.

### Consequences

Because clustered contexts share rolling updates, their messages need manifests and golden files from the first persisted event (section 10.3), and each release must read the previous one's messages (section 21.7). The ADR accepts that: the Partnership and the charging journey (a process manager, Chapter 15) already couple these teams. To split a context, first give it a role on its own nodes, then, in a new ADR, its own cluster or service.

> **Try it**
>
> ```bash
> git checkout ch05-s07
> git diff ch05-s06 ch05-s07 --stat
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 217 insertions(+), 3 deletions(-)`. The test run reports `total: 184`: 18 new rows of `A_context_reaches_other_contexts_only_through_their_contracts`, one per context project that is not a host.

::: story

## The story: What to tell the board

The depot's grid limit is 200 kW. I had been saying that number since September, and on the last Wednesday of October I found out where it was written down, which was in AssetTrack and nowhere else. Doug had the nightly export open on his second screen in charging operations: forty rows, one for each connector. He stood behind Kevin and me and read down the columns with no expression at all.

"Power. `200 kW`. `200000W`. `0.4 MW`. Priority. `Flet`. `Pubic`." He didn't slow down for it. "Time zone, `America/Denvr`."

I said what anybody would. `Flet` is Fleet. We fix the typos on the way in.

"And the typo none of us has seen?" Kevin said. "The code meets it next month, makes up its own mind, and a car charges ahead of a bus. A guess is a decision nobody made."

So nothing was going to be guessed, and we went down all forty rows on that understanding. A blank priority stopped us.

"Rejected," I said. "By your rule."

"Public," Doug said.

"That's a guess."

"It isn't. Fleet goes first because a contract says so, so somebody has to have said it. Blank is Public. Put down that I said so."

Kevin put it down. In the end nineteen rows came through, five were set aside, and sixteen were rejected. The sixteen went to Doug.

"They should," he said. "Nobody is going to run a depot on a number I never saw."

Late on Thursday Janet asked me up to her office. There was a man in the other chair, and it took me a second, because the one time I had been in a room with Russ he was leaving it. He stood up when I came in. When he sat down again he had a sheet of paper on his knee, and I knew it. It was the list Kevin printed in September, the one Janet folded and kept.

"Suppose I find you a third developer," Janet said. "What does she read first?"

I turned my laptop round on her desk. "Thirty-one projects. Most of them are empty, so she'd be quick."

Nobody smiled. Russ asked whether he might ask something. He is a very polite man. "Seven weeks. What have they bought that I could put on an asset register?"

"Six canvases," I said.

He wrote it down.

I went on, because stopping there was worse, and I heard each thing as it left my mouth.

A map of who waits for whom. We had drawn it on Tuesday afternoon, in a two-hour workshop with a chair for each of the five teams and one for Janet. Janet had asked whether this was about who reports to whom, because she had a chart for that. Who waits for whom, Linda told her. "I don't have a chart for that," Janet said, and Hannah said, "No. I looked." I was on the map myself. That same morning I had walked over to Finance IT to tell Hannah I was renaming one field, and she had turned to her wall calendar and asked which quarter I wanted it in. I said I was thinking Thursday. This was Thursday, and the field had the name it had always had.

A build that refuses the wrong reference. The first thing it ever refused, as `OHM0001`, was Kevin's own commit from ten to six the Friday before, which I had approved from the stairs with my coat on.

And the thirty-one projects, which were still on the screen between us. The piece Janet can't buy was one folder among them, `Ohmline.SiteEnergy.Domain`. I scrolled to it. It looked like the thirty others.

"The names are all accurate," I said.

Janet looked at the folder for longer than there was anything in it to look at. "They're also all the same size."

Russ smoothed the list on his knee. "This has prices on it," he said to Janet, mildly, the way you might mention that a thing came with a warranty.

Janet didn't answer him. "The page I asked you for in September. I want it written again. When Hannah wants a week of you and Doug wants the same week, I get the phone call, and I'd like a page that takes it." She stood up. "Tomorrow is my early shift at the depot. Come to me, and bring Kevin. The buses start coming back at 07:40."

Russ folded the list lengthwise and put it in his inside pocket.

Friday was the day before Halloween. There was frost on the hatchback when I came out to it, and I drove west looking through a cleared patch the size of a dinner plate. I parked in my usual place outside the fence. The sun wasn't over the mountains yet, and the yard still had its lamps on. Janet stood by the office door with a legal pad held flat against her chest, watching the night buses come back. Kevin had beaten me there. He had left about a bus length between himself and Janet.

Rachel was working down the row with her clipboard. A bus backed in, its driver climbed down with the cable, and by the time the cable was home she was at that charger, setting it by hand. Then she walked to the next. She had done it on most mornings since September. I had watched it once from an upstairs window. At ground level you could hear it, the backup alarms and then her shoes on the concrete between them. A hold lasted fifteen minutes now. She and the fleet manager had settled that the week before, on the number Kevin typed because he needed one.

"Seven weeks gone," Janet said. She didn't turn her head. "Five until Northgate reviews the depot. What do I tell the board you have?"

I gave it to her shorter than I had the afternoon before. It did not improve outdoors. "Six canvases. A context map. Thirty-one projects. A build that refuses the wrong reference."

"And 184 tests," Kevin said. "Forty-seven check that the pieces stay apart. The other 137 we had already."

"I can't put a test count in front of the board." A bus swung in past us, and she waited for the noise to go by. "If 07:40 happens again on Tuesday, what answers it?"

"The old system, with Kevin's patch from September. And Rachel."

"The patch closes one sequence," Kevin said. "The one we found."

He had moved up next to me while I was talking, with his hands under his arms against the cold. He said the next thing looking straight down the row.

"A hundred and eighty-four tests, and not one of them would have failed that morning."

I had been hunting for a gentler way to put that. He had saved me the trouble, about his own count, and I was grateful and annoyed in roughly equal parts.

I had driven out there meaning to explain the map. What I said was something else. "The next thing we write is the rule that failed at 07:40. Nothing goes ahead of it."

It stayed in the air for a moment with my breath. I had not asked myself what would have to wait behind it, or whether we knew enough yet to write it at all.

Janet turned and looked straight at me, for the first time that morning. "The page is one page. Tonight."

I nodded.

"The rest is a condition. I have money for Linda's last five weeks, or I have money for the list Kevin gave me in September. I don't have both. If anything goes ahead of that rule, I cancel her weeks and it's the list."

I knew whose arithmetic that was. I had watched him fold it and put it in his pocket. Five weeks of Linda. It had never occurred to me that she was a line somebody could cancel.

"Nothing on that list stops 07:40," Kevin said.

"No." Janet had not taken her eyes off me. "But the board can read a purchase order. They'll ask me when."

A bus backed into the last bay. Rachel was there before its door opened.

:::

## 5.8 Distillation

Distillation says which part of the system makes it worth paying for, so the best people and most careful tests go there.

### The idea: seven patterns for finding the core

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 15 "Distillation"; *[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)*, part V, pp. 39–46) gives seven **distillation** patterns; section 4.7 applied the first two.

| Pattern | Evans's idea | In Ohmline |
|---|---|---|
| Core Domain | The part that makes the software worth building gets the best people | Site power allocation and the charging session |
| Generic Subdomains | Needed but not distinctive: buy it or build it plainly | Card payments, grid demand response, the asset registry, accounting, roaming |
| Domain Vision Statement | One page on what the core is and why it matters | `docs/vision.md` |
| Highlighted Core | Make the core visible: a short distillation document, or flags on its elements | `docs/highlighted-core.md` and its flagged-core table |
| Cohesive Mechanisms | A complex algorithm behind an intention-revealing interface: the model says *what*, the mechanism computes *how* | `FairShareAllocator` (section 7.8) and `PriceCalculator` (section 8.3) |
| Segregated Core | Separate core concepts from supporting ones to strengthen the core | Pure `Domain` projects (section 5.3); the allocator kept apart from the ACLs that feed it |
| Abstract Core | Express the most fundamental concepts as abstractions the rest is written against | `IDecider`, `Result<T, E>`, `IValueObject<TSelf, TValue>`, units and identifiers |

Two rows stretch Evans's meaning. His Segregated Core separates *concepts* inside the model, not the model from infrastructure, so the allocator is the closer match. His Abstract Core abstracts the *domain*, so only the units and identifiers fit; `IDecider` and `Result` are technical.

### The code: the final vision and the highlighted core

Tag `ch05-s08` revises the vision of section 1.6, promoting the session into the core:

*File: docs/vision.md @ ch05-s08*

> The charging session is where that power becomes a driver's charge, and it is the second half
> of the core. A session must be right even when the world is not: a charge point that loses its
> connection underground and reports its readings late, a register that jumps backwards, a car
> that pauses itself while the site is curtailed. Every reading is kept, nothing reported by a
> charge point is silently thrown away, and every session ends in a state that operations,
> Billing and the driver agree on.

Prices are "data, not a competitive edge", and when a supporting context competes with the core for effort, "the core wins".

`docs/highlighted-core.md` flags the core's elements: the budget and allocator (section 7.8), the session (7.7), meter readings (6.5), who suspended the charge (8.6) and the property tests (9.4). Flagged elements get two reviewers and a test for every rule. The charge point aggregate, the journey and the read models are not flagged: they record, coordinate or show core decisions, but do not make them.

### Consequences

Two rules keep the core small: a rule enters it only if it changes how power is shared or how a session is decided, and a mechanism that gains a second user becomes its own Cohesive Mechanism rather than a branch inside a decider.

> **Try it**
>
> ```bash
> git checkout ch05-s08
> git diff ch05-s07 ch05-s08 --stat
> git diff ch05-s07 ch05-s08 -- docs/vision.md
> ```
>
> The diff shows `2 files changed, 102 insertions(+), 8 deletions(-)`. The `docs/vision.md` diff keeps the opening sentence and the site power paragraph, and adds the session paragraph.

## 5.9 Large-scale structure

In Akka.NET each parent actor supervises its children, but nothing says what the levels should mean.

### The idea: structure for the whole system, used lightly

[Evans](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003, ch. 16 "Large-Scale Structure"; *[DDD Reference](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)*, part VI, pp. 47–52) gives five **large-scale structure** patterns. **Evolving Order** lets the structure change with the system instead of fixing it up front. A **System Metaphor**, borrowed from Extreme Programming, is a shared analogy for the whole. **Responsibility Layers** cast natural strata in the domain as broad responsibilities, and fit every object, aggregate and module into one. A **Knowledge Level**, which Evans takes from Martin Fowler's *[Analysis Patterns](https://www.informit.com/store/analysis-patterns-reusable-object-models-9780201895421)* (1997, ch. 2 "Accountability", section "Accountability Knowledge Level"), holds rules as data that the operational part reads as parameters. A **Pluggable Component Framework** lets interchangeable components plug into an abstract core.

### The code: ADR 0006

Most teams skip these patterns; ADR 0006, added at tag `ch05-s09`, uses them as vocabulary and review rules, not as frameworks. It gives the actor hierarchy three layers: **operations** (supervisors), **decision** (entities and the charging journey) and **analysis** (projections):

*File: docs/adr/0006-responsibility-layers-and-supervision.md @ ch05-s09*

```mermaid
flowchart TB
    subgraph ops["Operations: supervisors operate"]
        Guard["Guardians (Akka.Hosting)"]
        Regions["Shard regions and the singleton manager"]
        Backoff["Backoff supervisors"]
    end
    subgraph decide["Decision: entities decide"]
        Entities["Entities on DeciderActor"]
        Journey["Charging journey"]
    end
    subgraph analyze["Analysis: projections analyze"]
        Projections["Projections and subscribers"]
    end
    Journal[("Journal")]
    Guard --> Regions --> Entities
    Regions --> Journey
    Guard --> Backoff --> Projections
    Entities --> Journal
    Journey --> Journal
    Journal --> Projections
```

Arrows out of the operations layer are supervision. Decisions reach the analysis layer only through the journal, never by direct message, so a projection can be stopped, rebuilt or added without any entity noticing. (Evans's layers divide the *domain model*; these divide the runtime tree.) The supervision rules: the tree stops at guardian, region, shard and entity; entities have no children; and domain errors are replies (ADR 0002), so no supervisor strategy encodes a business rule.

> **Anti-pattern: a god supervisor**
>
> A supervisor that inspects failures and decides what the business does next ("retry with less power", "move the session to another connector") is a decider hiding in the operations layer, testable only with an `ActorSystem`. ADR 0006 sends such rules back to a decider or the journey and keeps supervision strategies short and boring.

The metaphor is the grid:

*File: docs/adr/0006-responsibility-layers-and-supervision.md @ ch05-s09*

> - **System Metaphor: "the grid".** Ohmline talks about each site as a small electrical grid:
>   the grid connection is the substation's capacity, sessions are loads, allocations are
>   dispatch, a curtailment is a grid emergency and a charging profile is a setpoint. The metaphor
>   helps new people reason about Site Energy. Its limit: it never replaces a glossary word in
>   code, and power does not flow like messages.

The Knowledge Level is tariffs and site configurations: policies held as data, edited by people and read by the decision layer as parameters (sections 6.7, 8.2 and 12.8). The Pluggable Component Framework would be per-vendor translation rules in the Device Gateway; section 16.6 defers it. Evolving Order is the ADR's own status: a new ADR supersedes it when the code needs more.

### Consequences

Ask of any new actor which layer it is in and whether it only looks down.

> **Try it**
>
> ```bash
> git checkout ch05-s09
> git diff ch05-s08 ch05-s09 --stat
> git show ch05-s09:docs/adr/0006-responsibility-layers-and-supervision.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `2 files changed, 127 insertions(+)`: the ADR and nine `ch05-*` rows in the `README.md` tag index. The test run reports `total: 184`, as at `ch05-s07`.

## Summary

- A bounded context is the boundary of one model and one language; "session" means three things, so there are three boundaries, and every message on a canvas is a public, versioned contract.
- Actors are adapters around a pure model; one project per role turns the inward dependency rule into project references the compiler enforces.
- A build target and reflection tests make the pure core a property of the build, and each sees references the other cannot.
- A context map starts from team relationships. Partnership, Customer/Supplier and Conformist describe how two models meet today, and one pair of contexts can have a different relationship per flow.
- A Shared Kernel stays small only under explicit governance; a Published Language versions each message, never reuses a name, and expands before it contracts.
- An Anticorruption Layer can be specified before it is coded, and a translator that never guesses turns legacy mess into explicit rejections instead of wrong numbers.
- One Akka.NET cluster with roles suits a Partnership, a separate team on its own cycle gets a separate service, and the distributed Big Ball of Mud is kept out by tests rather than intentions.
- Distillation and large-scale structure are cheap as documents and review rules that say where the core is and what each layer of the actor tree may do.

## DDD canon covered

Bounded Context; Bounded Context Canvas V5; Modules; Layered / Hexagonal / Clean; Context Map; Context mapping workshop; Team relationships (Mutually Dependent / Upstream-Downstream / Free); Partnership; Shared Kernel; Customer/Supplier; Conformist; ACL; OHS; Published Language; Separate Ways; Big Ball of Mud; Distillation: Core Domain, Generic Subdomains, Domain Vision Statement, Highlighted Core, Cohesive Mechanisms, Segregated Core, Abstract Core; Large-scale structure: Evolving Order, System Metaphor, Responsibility Layers, Knowledge Level, Pluggable Component Framework; Anti-pattern catalog.

## Exercises

1. **Reflect.** ADR 0005 puts four contexts in one cluster. Argue for moving Site Energy into a cluster of its own, weighing the four-context journey, rolling-update coupling, failure isolation and the Energy team's release cadence. What would its Customer/Supplier relationship with Charging become on the wire?
2. **Reflect.** Billing only ever refers to a session, yet uses the kernel's `SessionId`. Should it have its own reference type? Weigh duplication, serializer stability and Billing moving to its own repository.
3. **Extend.** Starting from `ch05-s06`, write `docs/canvases/bc-roaming.md` for the planned Roaming context with every Canvas V5 field. It worked when every inbound and outbound row names a contract, and the Conformist and Separate Ways rows in `docs/context-map.md` still describe it truthfully.
4. **Extend.** Starting from `ch05-s07`, add a test to `ContextBoundaryTests` that fails when a `*.Domain` project references another context's `Contracts`, which the layout allows only on the customer side of a relationship. Decide which references are allowed today, and check that the test fails when you add `Ohmline.Tariffs.Contracts` to `Ohmline.SiteEnergy.Domain`.
5. **Break it.** At `ch05-s03`, add `<PackageReference Include="Akka" />` to `src/Charging/Ohmline.Charging.Domain/Ohmline.Charging.Domain.csproj` and run `dotnet build Ohmline.slnx`. Expect `error OHM0001: Ohmline.Charging.Domain references Akka.` followed by the rule and the advice. Replace it with `<PackageReference Include="Shouldly" />` and build again: the purity target lets it through, and the architecture tests cannot see it while no code uses the package. Only review catches it now.
6. **Break it.** At `ch05-s07`, add a `ProjectReference` from `Ohmline.Charging.Actors` to `src/SiteEnergy/Ohmline.SiteEnergy.Domain/Ohmline.SiteEnergy.Domain.csproj` and run the tests. Expect `A_context_reaches_other_contexts_only_through_their_contracts` to fail for `Ohmline.Charging.Actors`, with `should be empty but had` naming the Site Energy domain project.
