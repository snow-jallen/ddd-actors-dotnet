# Further reading

The sources each chapter and interlude recommends, in the order of the book.

## Chapter 1. Taming Complexity: Why Domain-Driven Design Meets the Actor Model

- Frederick P. Brooks, Jr., [*No Silver Bullet: Essence and Accidents of Software Engineering*](https://doi.org/10.1109/MC.1987.1663532), *IEEE Computer* 20(4): 10–19 (1987); the 1986 version is free as [UNC technical report TR86-020](https://www.cs.unc.edu/techreports/86-020.pdf). The source of section 1.1's distinction.
- Eric Evans, [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Free and short; part I, "Putting the Model to Work" (pp. 1–8), defines every pattern in section 1.3.
- Pat Helland, [*Life Beyond Distributed Transactions: An Apostate's Opinion*](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007); updated in [*ACM Queue* 14(5), 2016](https://doi.org/10.1145/3012426.3025012). Entities, activities and idempotence: the theory behind ADR 0001.
- Carl Hewitt, Peter Bishop and Richard Steiger, [*A Universal Modular ACTOR Formalism for Artificial Intelligence*](https://www.ijcai.org/Proceedings/73/Papers/027B.pdf) (IJCAI 1973). Where actors began.
- Jérémie Chassaing, [*Functional Event Sourcing Decider*](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) (2021). The Decide/Evolve shape of this book's core.
- Gary Bernhardt, [*Functional Core, Imperative Shell*](https://www.destroyallsoftware.com/screencasts/catalog/functional-core-imperative-shell) (2012). The screencast that names the split.
- Microsoft, [*Testing with `dotnet test`*](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test#mtp-mode-of-dotnet-test) (2026), section "MTP mode of `dotnet test`". Why `global.json` needs the `test` section.

## Interlude A. Your First .NET MAUI App

- Microsoft, [*App lifecycle*](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/app-lifecycle?view=net-maui-11.0) (.NET MAUI, 2026). The six `Window` events, their mapping to Android, iOS and Windows, and what to do in each.
- Android Developers, [*The activity lifecycle*](https://developer.android.com/guide/components/activities/activity-lifecycle) (2026). Android's account of `onPause`, `onStop` and process death.
- Microsoft, [*Install .NET for Android dependencies*](https://learn.microsoft.com/en-us/dotnet/android/getting-started/installation/dependencies) (2026). `InstallAndroidDependencies`, its properties, and installing the SDK and JDK by hand.
- Microsoft, [*Build accessible apps with semantic properties*](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/accessibility?view=net-maui-11.0) (.NET MAUI, 2026). Semantic properties, the Android `Entry` warning and a checklist.
- Android Developers, [*Make apps more accessible*](https://developer.android.com/guide/topics/ui/accessibility/apps) (2026). Touch target size, contrast and testing with TalkBack and Accessibility Scanner.
- W3C, [*Web Content Accessibility Guidelines (WCAG) 2.2*](https://www.w3.org/TR/WCAG22/) (2023), success criterion 1.4.3 "Contrast (Minimum)". The 4.5:1 rule and the relative luminance formula the tests implement.
- Jakob Nielsen, ["Paper Prototyping: Getting User Data Before You Code"](https://www.nngroup.com/articles/paper-prototyping/) (Nielsen Norman Group, 2003). Why testing a paper mock-up with users finds problems while changing them is still cheap.

## Chapter 2. Actors from First Principles

- Carl Hewitt, Peter Bishop and Richard Steiger, [*A Universal Modular ACTOR Formalism for Artificial Intelligence*](https://www.ijcai.org/Proceedings/73/Papers/027B.pdf) (IJCAI, 1973). The paper that introduced actors; its section "Sending Messages and Creating Actors" holds the two operations this chapter builds first.
- Gul Agha, [*Actors: A Model of Concurrent Computation in Distributed Systems*](https://dspace.mit.edu/handle/1721.1/6952) (MIT AI Lab Technical Report 844, 1985). Send, create and *become*: chapter 3 "Computation in Actor Systems" defines the replacement behavior and the `become` command.
- Joe Armstrong, [*Making reliable distributed systems in the presence of software errors*](https://erlang.org/download/armstrong_thesis_2003.pdf) (doctoral dissertation, Royal Institute of Technology, Stockholm, 2003). The argument for letting processes crash under supervision; chapter 4 "Programming Techniques", sections 4.3 and 4.4.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015). Request-Reply, Return Address and many more patterns, with actors; chapter 6 "Message Construction" for the reply patterns.
- Gregor Hohpe and Bobby Woolf, [*Return Address*](https://www.enterpriseintegrationpatterns.com/patterns/messaging/ReturnAddress.html), from [*Enterprise Integration Patterns*](https://www.informit.com/store/enterprise-integration-patterns-designing-building-9780321200686) (Addison-Wesley, 2003), chapter 5 "Message Construction". The pattern behind `ReplyTo<T>` and `Sender`.
- Akka.NET, [*ReceiveActor API*](https://getakka.net/articles/actors/receive-actor-api.html) (2026). `Receive`, `Become` and `IWithStash` from the source.
- Akka.NET, [*Coordinated Shutdown*](https://getakka.net/articles/actors/coordinated-shutdown.html) (2026). The phases and how to add tasks.
- Akka.NET, [*Testing Actor Systems*](https://getakka.net/articles/actors/testing-actor-systems.html) (2026). The TestKit, probes and why to test through messages.
- Petabridge, [*Akka.NET Bootcamp*](https://petabridge.com/bootcamp/) (undated; site © 2015–2026). The Akka.NET team's free course, built, like this chapter, on Akka.Hosting; Unit 1, lesson 7 "Akka.Hosting, Routers, and Dependency Injection".
- Microsoft, [*Channels*](https://learn.microsoft.com/en-us/dotnet/core/extensions/channels) (2026). The `System.Threading.Channels` options behind `Mailbox<TMessage>`.

## Interlude B. Telemetry from Day One

- Microsoft, *Compile-time logging source generation* (2026), https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/source-generation. The rules for `[LoggerMessage]`, including event ids, templates and dynamic levels.
- Microsoft, *Creating Metrics* (2026), https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-instrumentation. `IMeterFactory`, the instrument kinds, tags, and testing with `MetricCollector<T>`.
- Aspire, *Health checks* (2026), https://aspire.dev/fundamentals/health-checks/. The `/alive` and `/health` endpoints, and the advice for non-development environments.
- Aspire, *OpenTelemetry and distributed tracing in Aspire* (2026), https://aspire.dev/fundamentals/telemetry/. The OpenTelemetry environment variables the AppHost sets and how the dashboard receives OTLP.
- OpenTelemetry, *Signals* (2026), https://opentelemetry.io/docs/concepts/signals/. The standard's own definitions of traces, metrics and logs.
- Kubernetes, *Configure Liveness, Readiness and Startup Probes* (2026), https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/. What each probe does when it fails, which Interlude D relies on.
- DORA, *DORA's software delivery performance metrics* (2026), https://dora.dev/guides/dora-metrics/. The delivery metrics, including failed deployment recovery time, and the research behind them.

## Chapter 3. The C# 15 Modeling Toolkit

- Microsoft, [*What's new in C# 15*](https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-15) (2026). The official list of the features this chapter tests.
- Microsoft, [*Union types (C# reference)*](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/union) (2026). Declaration, conversions and pattern rules.
- .NET team, [*Unions* feature specification](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/proposals/csharp-15.0/unions) (2026). The lowering and the exact conversion and pattern rules; the [*Closed hierarchies* specification](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/proposals/csharp-15.0/closed-hierarchies) sits beside it.
- Microsoft, [*Serialize union types with System.Text.Json*](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/union-types) (2026). Type classifiers and their limits.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018), chapters "Understanding Types", "Integrity and Consistency in the Domain" and "Implementation: Working with Errors". Choice types, constrained types and errors as values, the ideas C# 15 makes idiomatic.
- Eric Evans, [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015), "Value Objects" (p. 12) and "Closure of Operations" (p. 24). Value objects and Closure of Operations in Evans's own words.
- Kent Beck, [*Test-Driven Development: By Example*](https://www.informit.com/store/test-driven-development-by-example-9780321146533) (Addison-Wesley, 2002), ch. 26 "Red Bar Patterns", pp. 136–137. The Learning Test pattern.
- Andrew Lock, [*The pain of serializing unions and closed class hierarchies with System.Text.Json*](https://andrewlock.net/exploring-the-dotnet-11-preview-7-the-pain-of-serializing-unions-and-closed-class-hierarchies-with-system-text-json/) (2026). Preview-era problems to compare with the released .NET 11.

## Chapter 4. Discovering the Domain: Storytelling and EventStorming

- Stefan Hofer and Henning Schwentner, [*Domain Storytelling: A Collaborative, Visual, and Agile Way to Build Domain-Driven Software*](https://www.informit.com/store/domain-storytelling-a-collaborative-visual-and-agile-9780137458912) (Addison-Wesley, 2021), with the authors' site at [domainstorytelling.org](https://domainstorytelling.org/). The pictographic language (ch. 2) and scope factors (ch. 4).
- Alberto Brandolini, [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming) (Leanpub), with [eventstorming.com](https://www.eventstorming.com/). All three levels, from the method's author: Big Picture (ch. 4), process modeling (chs. 13–15) and design level (ch. 17).
- Eric Evans, [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Ubiquitous Language (p. 3), Core Domain (p. 40) and Generic Subdomains (p. 41) in Evans's words.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021). Subdomain heuristics (ch. 1), the four business-logic patterns (chs. 5–7) and the decision heuristics behind ADR 0004 (ch. 10).
- ddd-crew, [*Bounded Context Canvas*](https://github.com/ddd-crew/bounded-context-canvas) (V5). The business-model roles and evolution stages used in `docs/subdomains.md` ("Strategic Classification").
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). From EventStorming (ch. 1) to types that document the domain (ch. 5).
- Martin Fowler, [*Patterns of Enterprise Application Architecture*](https://martinfowler.com/books/eaa.html) (Addison-Wesley, 2002), with the online [catalog of patterns](https://martinfowler.com/eaaCatalog/). The original Transaction Script and Domain Model (ch. 9) and Active Record (ch. 10).

## Interlude C. MVVM, Binding and Navigation

- Microsoft, *Data binding and MVVM* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/xaml/fundamentals/mvvm. The pattern in MAUI's own terms, with commands and binding contexts.
- Microsoft, *Compiled bindings* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/data-binding/compiled-bindings. `x:DataType`, the XC0022 to XC0025 warnings, compiled `RelativeSource` bindings in MAUI 11, and performance figures.
- Microsoft, *Binding mode* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/data-binding/binding-mode. Which properties default to two-way, one-way-to-source and one-time.
- Microsoft, *.NET MAUI Shell navigation* (2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/shell/navigation. Routes, retained versus single-use parameters, and `IQueryAttributable`.
- Microsoft, *Dependency injection* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/dependency-injection. How Shell resolves routed pages and which lifetimes to choose.
- Microsoft, *ObservableProperty attribute* (CommunityToolkit.Mvvm, 2024), https://learn.microsoft.com/en-us/dotnet/communitytoolkit/mvvm/generators/observableproperty, and *RelayCommand attribute*, https://learn.microsoft.com/en-us/dotnet/communitytoolkit/mvvm/generators/relaycommand. Every option of the two generators.
- Microsoft, *Model-View-ViewModel*, in *Enterprise Application Patterns Using .NET MAUI* (2024), https://learn.microsoft.com/en-us/dotnet/architecture/maui/mvvm. Navigation services and view-model location in a larger app.

## Chapter 5. Bounded Contexts, Context Maps and Distillation

- Eric Evans, [*Domain-Driven Design Reference: Definitions and Pattern Summaries*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (Domain Language, 2015). The context-mapping, distillation and large-scale structure patterns in Evans's words (parts IV to VI), including Partnership and Big Ball of Mud, which it marks as new since the book.
- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Chapters 14 to 16: "Maintaining Model Integrity", "Distillation" and "Large-Scale Structure".
- ddd-crew, [*The Bounded Context Canvas*](https://github.com/ddd-crew/bounded-context-canvas) (V5). The template, its section definitions and the domain-role examples in its model traits worksheet.
- ddd-crew, [*Context Mapping*](https://github.com/ddd-crew/context-mapping). The patterns, the three team relationships, best practices for drawing maps and a starter kit for remote context-mapping sessions.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021). Chapter 4, "Integrating Bounded Contexts", for the integration patterns, and chapter 8, "Architectural Patterns", for layered architecture, ports and adapters and CQRS compared.
- Alistair Cockburn, ["Hexagonal (Ports & Adapters) Architecture"](https://alistair.cockburn.us/hexagonal-architecture/) (2005). Ports and adapters from their author.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). Chapter 3, "A Functional Architecture", for bounded contexts with gates at their edges, and chapter 11, "Serialization", for DTOs.
- Brian Foote and Joseph Yoder, ["Big Ball of Mud"](http://www.laputan.org/mud/) (PLoP '97, 1997). Why such systems exist, and seven patterns for living with them, from Big Ball of Mud itself to Sweeping It Under the Rug and Reconstruction.

## Interlude D. Containers and the Cloud

- Microsoft Learn, *Shared responsibility in the cloud* (2026), https://learn.microsoft.com/en-us/azure/security/fundamentals/shared-responsibility. The responsibility matrix behind D.2, row by row.
- Microsoft Learn, *Deploy and configure an AKS cluster with Microsoft Entra Workload ID* (2026), https://learn.microsoft.com/en-us/azure/aks/workload-identity-deploy-cluster. Every step of D.6, with a verification pod you can run before your own.
- Microsoft Learn, *Azure Key Vault configuration provider in ASP.NET Core* (2026), https://learn.microsoft.com/en-us/aspnet/core/security/key-vault-configuration. Naming, prefixes, reload and the credential choice behind D.7.
- Microsoft Learn, *Use the Azure Key Vault provider for Secrets Store CSI Driver in an AKS cluster* (2026), https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver. The approach D.7 did not choose, for comparison.
- Kubernetes, *Configure Liveness, Readiness and Startup Probes* (2026), https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/. What the kubelet does with each probe, and startup probes for slow starters.
- Microsoft Learn, *Enable monitoring for Kubernetes clusters* (2026), https://learn.microsoft.com/en-us/azure/azure-monitor/containers/kubernetes-monitoring-enable. Container Insights, managed Prometheus and their data collection settings.

## Chapter 6. Value Objects and Entities

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Chapter 5, "A Model Expressed in Software", for entities and value objects; chapters 9, "Making Implicit Concepts Explicit", and 10, "Supple Design", for implicit concepts and supple design; chapter 14, "Maintaining Model Integrity", for the Anticorruption Layer. His free [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015) summarizes each pattern.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 5, "Entities", whose "Unique Identity" section compares identity strategies, and chapter 6, "Value Objects", a long case for values over what Vernon calls "entity-think".
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). Chapter 6, "Integrity and Consistency in the Domain", for constrained types and smart constructors; chapter 10, "Implementation: Working with Errors", for [railway-oriented](https://fsharpforfunandprofit.com/rop/) error handling.
- Ward Cunningham, [*The CHECKS Pattern Language of Information Integrity*](http://c2.com/ppr/checks.html) (1994). [Whole Value](http://c2.com/ppr/checks.html#1) and its companions, the origin of section 6.1's point that a number and its unit belong in one value.
- Alexis King, [*Parse, don't validate*](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/) (2019). Why a check should return a more precise type.
- Martin Fowler, [*Money*](https://martinfowler.com/eaaCatalog/money.html), from [*Patterns of Enterprise Application Architecture*](https://www.informit.com/store/patterns-of-enterprise-application-architecture-9780321127426) (2002), ch. 18 "Base Patterns". The pattern behind section 6.3.
- Koen Claessen and John Hughes, [*QuickCheck: A Lightweight Tool for Random Testing of Haskell Programs*](https://doi.org/10.1145/351240.351266) (ICFP 2000). Where property-based testing began; CsCheck is at [github.com/AnthonyLloyd/CsCheck](https://github.com/AnthonyLloyd/CsCheck).

## Chapter 7. Aggregates and the Decider

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Chapter 6 "The Life Cycle of a Domain Object" for aggregates and factories, chapter 10 "Supple Design" for Side-Effect-Free Functions, Declarative Design and established formalisms, chapter 15 "Distillation" for Cohesive Mechanisms. His free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015) summarizes each pattern.
- Vaughn Vernon, [*Effective Aggregate Design*, Parts I to III](https://www.dddcommunity.org/library/vernon_2011/) (2011). The four rules, with the reasoning behind small aggregates; Part II has "Ask Whose Job It Is".
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 10 "Aggregates" extends the essays, down to "Reasons to Break the Rules"; chapter 11 "Factories" covers factories.
- ddd-crew, [*Aggregate Design Canvas*](https://github.com/ddd-crew/aggregate-design-canvas). The canvas used in section 7.1, with guidance on each field.
- Jérémie Chassaing, ["Functional Event Sourcing Decider"](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) (2021). The `Decide`, `Evolve` and initial-state triple behind `IDecider`.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). Choice types and making illegal states unrepresentable, especially the chapters "Integrity and Consistency in the Domain" and "Modeling Workflows as Pipelines".
- Dimitri Bertsekas and Robert Gallager, [*Data Networks*](https://web.mit.edu/dimitrib/www/datanets.html) (2nd ed., Prentice Hall, 1992), free from the author's site. Section 6.5.2 "Max-Min Flow Control" is the standard treatment of max-min fairness, the idea behind the water-filling allocator.

## Chapter 8. Domain Events, Services, Policies and Supple Design

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003), with resources at [domainlanguage.com](https://www.domainlanguage.com/ddd/). Chapters 5 "A Model Expressed in Software" (services), 9 "Making Implicit Concepts Explicit" (specifications), 10 "Supple Design", 12 "Relating Design Patterns to the Model" (Strategy as Policy) and 16 "Large-Scale Structure" (Knowledge Level), and Part III, "Refactoring Toward Deeper Insight".
- Eric Evans, [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Short definitions, including domain events (p. 13), marked as new since the original book.
- Eric Evans and Martin Fowler, [*Specifications*](https://martinfowler.com/apsupp/spec.pdf) (PLoP 1997). The paper behind section 8.4, including composite specifications.
- Martin Fowler, [*Analysis Patterns: Reusable Object Models*](https://martinfowler.com/books/ap.html) (Addison-Wesley, 1997). Where the knowledge and operational levels come from; see ch. 2 "Accountability", section "Accountability Knowledge Level".
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 8, "Domain Events": names, time and consumers.
- Alberto Brandolini, [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming) (Leanpub), ch. 14 "Process Modeling Building Blocks", "Policies", with [eventstorming.com](https://www.eventstorming.com/) and his talk [*1 Million Orange Stickies Later*](https://speakerdeck.com/ziobrando/1-million-orange-stickies-later-devoxx-poland-2024?slide=62) (Devoxx Poland 2024), whose slide 62 gives the lilac policy sticky its "Whenever \[Event\] then \[Command\]" grammar.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018). Workflows as pure functions with I/O at the edges, the stance behind sections 8.3 and 8.5; see the chapters "Modeling Workflows as Pipelines" and "Persistence" ("Pushing Persistence to the Edges").
- IANA, [*Time Zone Database*](https://www.iana.org/time-zones). The source of `America/Denver` and its daylight-saving rules.

## Chapter 9. Unit Testing the Domain

- Eric Evans, [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Part III "Supple Design", "Assertions" (p. 22): the definition that section 9.4 turns into code.
- Jérémie Chassaing, ["Functional Event Sourcing Decider"](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) (2021). The "Fold" section shows why a test can give events instead of a state.
- Microsoft, [*Testing with 'dotnet test'*](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test) (2026). The section "MTP mode of `dotnet test`" covers the Microsoft.Testing.Platform mode and the `global.json` runner setting.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021). Chapter 10 "Design Heuristics", section "Testing Strategy", matches the shape of the test suite to the business-logic pattern.
- Gojko Adzic, [*Specification by Example*](https://gojko.net/books/specification-by-example/) (Manning, 2011). Chapter 3 "Living documentation": how teams turn experts' examples into living documentation.
- Gerard Meszaros, [*xUnit Test Patterns*](http://xunitpatterns.com/) (Addison-Wesley, 2007). Part II "The Test Smells", chapters 15 to 17: the catalog of test smells that section 9.6 extends.
- Anthony Lloyd, [*CsCheck*](https://github.com/AnthonyLloyd/CsCheck). Generators, shrinking and seeds, in the library the sample uses.

## Chapter 10. The Aggregate as a Persistent Actor: Commands, Events and the Journal

- Akka.NET, [*Event Sourcing*](https://getakka.net/articles/persistence/event-sourcing.html) (2026). Persist, PersistAll, PersistAsync, DeferAsync, the internal stash and the failure callbacks, from the source.
- Akka.NET, [*Serialization*](https://getakka.net/articles/serialization/serialization.html) (2026). `SerializerWithStringManifest`, serializer identifiers and the bindings `WithCustomSerializer` writes.
- Akka.NET, [*Akka.Persistence.Sql*](https://github.com/akkadotnet/Akka.Persistence.Sql) (2026). Providers, tag-table mode, `autoInitialize` and the schema this chapter toured.
- Aaron Stannard (Petabridge), [*Migrating from CRUD to CQRS and Event-Sourcing with Akka.Persistence*](https://petabridge.com/blog/crud-to-cqrs-akka-persistence/) (2025). The `PersistAll` overloads with `onComplete` and async handlers.
- Pat Helland, [*Life beyond Distributed Transactions: an Apostate's Opinion*](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007), especially section 2, "Entities". Entities with one owner and no transactions between them, the theory behind section 10.9.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model: Applications and Integration in Scala and Akka*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015), ch. 6 "Message Construction". Request-Reply and the message contracts that actor protocols are built from.
- Jérémie Chassaing, [*Functional Event Sourcing Decider*](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) (2021). The decider shape that lets one `DeciderActor` serve every aggregate.

## Chapter 11. Recovery, Snapshots, Durable State and Failure

- Akka.NET, [*Event Sourcing*](https://getakka.net/articles/persistence/event-sourcing.html) (2026). Recovery, the internal stash, persist failure versus rejection, and why a persistent actor is never stopped with `PoisonPill`.
- Akka.NET, [*Snapshots*](https://getakka.net/articles/persistence/snapshots.html) (2026). `SaveSnapshot`, `SnapshotOffer`, selection criteria and deletion.
- Akka.NET, [*Persistence Testing*](https://getakka.net/articles/persistence/persistence-testing.html) (2026). The scriptable journal and snapshot store; use the `.Xunit` packages, not the `.Xunit2` ones it names.
- Akka, [*Durable State*](https://doc.akka.io/libraries/akka-core/current/typed/durable-state/persistence.html) (2026). The JVM feature section 11.7 compares against.
- Pat Helland, [*Immutability Changes Everything*](https://www.cidrdb.org/cidr2015/Papers/CIDR15_Paper16.pdf) (CIDR 2015), section 2.1 "'Append-Only' Computing". Why the log is the truth and everything derived from it, snapshots included, is a cache.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021), chs. 5-7 and ch. 10 "Design Heuristics". Business-logic patterns from active record to the event-sourced domain model, and how a subdomain chooses.
- Michael T. Nygard, [*Release It!*, 2nd ed.](https://pragprog.com/titles/mnee2/release-it-second-edition/) (Pragmatic Bookshelf, 2018), ch. 5 "Stability Patterns". Circuit breakers, timeouts and the stability patterns behind the journal's breaker and the backoff supervisor.
- Scott Wlaschin, [*Domain Modeling Made Functional*](https://pragprog.com/titles/swdddf/domain-modeling-made-functional/) (Pragmatic Bookshelf, 2018), ch. 10 "Implementation: Working with Errors". Domain errors versus infrastructure errors and panics, the distinction section 11.6 builds on.

## Chapter 12. Cluster Sharding: The Shard Region as Repository

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003); author's page: [domainlanguage.com/ddd](https://www.domainlanguage.com/ddd/). Chapter 6, "The Life Cycle of a Domain Object", for repositories and factories; chapter 4, "Isolating the Domain" (section "Layered Architecture"), for the thin application layer; chapter 16, "Large-Scale Structure" (section "Knowledge Level"), for the Knowledge Level. His free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015) summarizes the same patterns.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 12, "Repositories", and chapter 14, "Application", repositories and application services from the object-relational side this chapter departs from; chapter 10, "Aggregates", for the rules of aggregate design, first published as ["Effective Aggregate Design"](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf) (2011).
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model: Applications and Integration in Scala and Akka*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015). The Idempotent Receiver (chapter 9, "Message Endpoints", p. 382) and Guaranteed Delivery (chapter 5, "Messaging Channels", p. 175), with actors.
- Pat Helland, ["Life beyond Distributed Transactions: an Apostate's Opinion"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007). Entities keyed by a unique value (sections 1 and 2), one atomic writer each, and messages that must be idempotent (section 5, "Activities: Coping with Messy Messages").
- Akka.NET, [*Cluster Sharding*](https://getakka.net/articles/clustering/cluster-sharding.html) (2026). Regions, shards, the coordinator, passivation, remember-entities and state store modes.
- Akka.NET, [*Split Brain Resolver*](https://getakka.net/articles/clustering/split-brain-resolver.html) (2026). The strategies, `stable-after`, `down-all-when-unstable` and failover timing.
- Akka.NET, [*Akka.Hosting*](https://github.com/akkadotnet/Akka.Hosting) (2026). `WithShardRegion`, `WithSingleton`, `IRequiredActor<T>`, dependency injection into actors and the hosting test kit; the singleton methods are documented in the [Akka.Cluster.Hosting README](https://github.com/akkadotnet/Akka.Hosting/blob/dev/src/Akka.Cluster.Hosting/README.md).
- Aaron Stannard (Petabridge), [*Improving Messaging Safety with Time-to-Live Values (TTLs) and Expiring Messages*](https://petabridge.com/blog/akkadotnet-expiring-messages/) (2026). Why a request whose `Ask` timed out is still waiting in the recipient's mailbox, and a deadline on the message that lets the recipient skip work nobody waits for: the other side of section 12.5's 504.
- [Testcontainers for .NET](https://dotnet.testcontainers.org/) (2026). Containers as test fixtures, and [the settings for Ryuk](https://dotnet.testcontainers.org/custom_configuration/).

## Interlude E. The App Meets the Server

- Microsoft, *Use the IHttpClientFactory* (2026), https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory. Typed clients, handler lifetimes, and the singleton trap.
- Microsoft, *Connect to local web services from Android emulators and iOS simulators* (2025), https://learn.microsoft.com/en-us/dotnet/maui/data-cloud/local-web-services. The `10.0.2.2` alias and cleartext for local servers.
- Android Developers, *Network security configuration* (n.d.), https://developer.android.com/privacy-and-security/security-config. Cleartext and trust defaults by API level.
- Microsoft, *Connectivity* (2023), https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/communication/networking. `NetworkAccess` values and why connectivity is a hint.
- Microsoft, *Async limitations: Microsoft.Data.Sqlite* (2023), https://learn.microsoft.com/en-us/dotnet/standard/data/sqlite/async. Why async runs synchronously, and write-ahead logging instead.
- Android Developers, *Request runtime permissions* (n.d.), https://developer.android.com/training/permissions/requesting. Asking in context and handling denial.
- Microsoft, *Permissions* (2026), https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/appmodel/permissions. Checking, requesting, and platform defaults.
- Microsoft, *Geolocation* (2026), https://learn.microsoft.com/en-us/dotnet/maui/platform-integration/device/geolocation. Last known and fresh fixes, accuracy per platform, and listening.

## Chapter 13. CQRS I: From Journal to Read Model

- Greg Young, [*CQRS Documents*](https://cqrs.files.wordpress.com/2010/11/cqrs_documents.pdf) (2010), chapter "Command and Query Responsibility Segregation", section "Origins" (p. 17). CQRS from its originator: two objects where there was one, and why that alone is the pattern. His blog post ["CQRS, Task Based UIs, Event Sourcing agh!"](https://web.archive.org/web/20211124134459/http://codebetter.com/gregyoung/2010/02/16/cqrs-task-based-uis-event-sourcing-agh/) (2010) says the same in a page.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021), ch. 8 "Architectural Patterns", section "Command-Query Responsibility Segregation": one source of truth, many disposable projections.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013), ch. 4 "Architecture", section "Command-Query Responsibility Segregation, or CQRS": the query model, updated by event subscribers and eventually consistent.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015), ch. 9 "Message Endpoints" (Idempotent Receiver) and ch. 5 "Messaging Channels" (Guaranteed Delivery): the two patterns, with actors.
- Pat Helland, ["Life beyond Distributed Transactions: an Apostate's Opinion"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007), section 3 "Messaging Across Entities" and section 5 "Activities: Coping with Messy Messages". Why messages between entities arrive more than once, and why their recipients must not mind.
- Gregor Hohpe and Bobby Woolf, ["Idempotent Receiver"](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html), from [*Enterprise Integration Patterns*](https://www.informit.com/store/enterprise-integration-patterns-designing-building-9780321200686) (Addison-Wesley, 2003), ch. 10 "Messaging Endpoints". The pattern every projection handler implements.
- Akka.NET, [*Persistence Query*](https://getakka.net/articles/persistence/persistence-query.html). Read journals, the standard queries, offsets and envelopes.
- Akka.NET, [*Akka.Persistence.Sql*](https://github.com/akkadotnet/Akka.Persistence.Sql), in particular the README's section ["Tuning Akka.Persistence.Query for Low-Latency Projections"](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/README.md#tuning-akkapersistencequery-for-low-latency-projections). Tag-table mode, and the polling settings behind a projection's lag.

## Chapter 14. CQRS II: Living with Eventual Consistency

- Werner Vogels, [*Eventually Consistent*](https://www.allthingsdistributed.com/2008/12/eventually_consistent.html) (2008; on All Things Distributed as "Eventually Consistent - Revisited"), the author's revision for *ACM Queue*. The client's view of eventual consistency and its variations, read-your-writes among them.
- Douglas B. Terry, Alan J. Demers, Karin Petersen, Mike J. Spreitzer, Marvin M. Theimer and Brent B. Welch, [*Session Guarantees for Weakly Consistent Replicated Data*](https://doi.org/10.1109/PDIS.1994.331722) (PDIS 1994), pp. 140–149. Section 3.1 defines Read Your Writes.
- Pat Helland and Dave Campbell, [*Building on Quicksand*](https://arxiv.org/abs/0909.1788) (CIDR 2009; [PDF](https://www.cidrdb.org/cidr2009/Paper_133.pdf)). Section 5.7, "Memories, Guesses, and Apologies": why a system that answers before it knows for certain is normal, not broken.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch08.html) (O'Reilly, 2021). Chapter 8, "Architectural Patterns", section "Command-Query Responsibility Segregation": polyglot modeling and projecting read models.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 4, "Architecture", section "Dealing with an Eventually Consistent Query Model".
- Udi Dahan, [*Clarified CQRS*](https://udidahan.com/2009/12/09/clarified-cqrs/) (2009). Staleness as one of the two forces behind CQRS, and a UI that acknowledges a command before it has been processed.
- Akka.NET, [*Distributed Publish Subscribe in Cluster*](https://getakka.net/articles/clustering/distributed-publish-subscribe.html) (2026). The mediator, its gossiped registry, topics and the Publish and Send modes used for live updates; delivery is at most once, as in [*Message Delivery Reliability*](https://getakka.net/articles/concepts/message-delivery-reliability.html).
- Microsoft, [*ASP.NET Core SignalR .NET client*](https://learn.microsoft.com/aspnet/core/signalr/dotnet-client) (2026). Automatic reconnect and its default delays; [*Manage users and groups in SignalR*](https://learn.microsoft.com/aspnet/core/signalr/groups) explains why groups must be joined again after a reconnect.
- WHATWG, [*HTML Living Standard: Server-sent events*](https://html.spec.whatwg.org/multipage/server-sent-events.html) (2026). The event-stream format, `Last-Event-ID`, and the 204 that stops reconnection.

## Chapter 15. Process Managers and Sagas

- Hector Garcia-Molina and Kenneth Salem, [*Sagas*](https://dl.acm.org/doi/10.1145/38713.38742) (Proceedings of ACM SIGMOD 1987). The original: a long-lived database transaction as steps with compensating transactions.
- Gregor Hohpe and Bobby Woolf, [*Process Manager*](https://www.enterpriseintegrationpatterns.com/patterns/messaging/ProcessManager.html), from [*Enterprise Integration Patterns*](https://www.informit.com/store/enterprise-integration-patterns-designing-building-9780321200686) (2003), ch. 7 "Message Routing". The central unit that keeps a sequence's state and decides its next step.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (2015). Process Manager (ch. 7 "Message Routing"), Idempotent Receiver (ch. 9 "Message Endpoints") and Guaranteed Delivery (ch. 5 "Messaging Channels") implemented with actors.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (2021). [Chapter 9, "Communication Patterns"](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch09.html), on sagas, process managers and the outbox.
- Pat Helland, [*Idempotence Is Not a Medical Condition*](https://queue.acm.org/detail.cfm?id=2187821) (*ACM Queue* 10(4), 2012). Why retries are inevitable and receivers must be designed for them.
- Akka.NET, [*Reliable Akka.NET Message Delivery with Akka.Delivery*](https://getakka.net/articles/actors/reliable-delivery.html) and [*Reliable Delivery over Akka.Cluster.Sharding*](https://getakka.net/articles/clustering/cluster-sharding-delivery.html) (2026). Producer and consumer controllers, the alternative ADR 0011 declined.
- Akka.NET, [*Akka.Reminders README*](https://github.com/akkadotnet/akka.net/blob/dev/src/contrib/reminders/Akka.Reminders/README.md) and [*failure modes*](https://github.com/akkadotnet/akka.net/blob/dev/src/contrib/reminders/docs/design/failure-modes.md) (2026). Durable reminders for sharded entities, the alternative the sidebar in section 15.3 weighs, and their at-least-once contract.
- Aaron Stannard (Petabridge), [*Akka.Reminders: a Reliable, High-Speed, Durable, Distributed Scheduler for .NET*](https://petabridge.com/blog/akka-reminders-v1/) (2026). The module's launch post: the three limits of `IWithTimers` it addresses (a timer lives only as long as its actor, runs only on intervals, and delivers at most once with no retry), and why to leave `autoInitialize` off in production and apply the SQL scripts by hand.
- Akka.NET, [*Testing Actor Systems*](https://github.com/akkadotnet/akka.net/blob/dev/docs/articles/actors/testing-actor-systems.md) (2026). Test probes ("Using Multiple Probe Actors"), autopilots ("Auto-Pilot") and, through its "Configuration" section, the [`TestScheduler` reference configuration](https://github.com/akkadotnet/akka.net/blob/dev/src/core/Akka.TestKit/Configs/TestScheduler.conf).

## Chapter 16. Integrating Bounded Contexts: Anticorruption Layers, Open Host and the Outbox

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Chapter 14, "Maintaining Model Integrity": Customer/Supplier Development Teams, Anticorruption Layer, Open Host Service and Published Language.
- Eric Evans, [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015). Part IV, "Context Mapping for Strategic Design" (pp. 28-38): every context-mapping pattern, including Partnership and Big Ball of Mud.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 13, "Integrating Bounded Contexts", and chapter 8, "Domain Events", for the notification log.
- Vlad Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/) (O'Reilly, 2021). Chapter 9, "Communication Patterns": model translation and the outbox.
- Chris Richardson, [*Pattern: Transactional outbox*](https://microservices.io/patterns/data/transactional-outbox.html), described at length in [*Microservices Patterns*](https://www.manning.com/books/microservices-patterns) (Manning, 2018). The classic outbox and the dual write it prevents.
- Ian Robinson, [*Consumer-Driven Contracts: A Service Evolution Pattern*](https://martinfowler.com/articles/consumerDrivenContracts.html) (2006). Why consumers should state what a contract must keep.
- Martin Fowler, [*TolerantReader*](https://martinfowler.com/bliki/TolerantReader.html) (2011). Read only what you need, and ignore what you do not know.
- Aspire documentation, [*Write your first test*](https://aspire.dev/testing/write-your-first-test/). `DistributedApplicationTestingBuilder` and resource waits.

## Chapter 17. Tracing Through the Mailbox

- W3C, [*Trace Context*](https://www.w3.org/TR/trace-context/), W3C Recommendation (2021), sections 3.2 "Traceparent Header" and 3.3 "Tracestate Header". The `traceparent` and `tracestate` formats the envelope carries.
- OpenTelemetry, [*Semantic conventions for messaging spans*](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/) (2026). Span names, kinds, attributes, and when to link rather than parent.
- Alistair Cockburn, [*Hexagonal Architecture*](https://alistair.cockburn.us/hexagonal-architecture/) (2005). Ports and adapters, the idea behind telemetry as a port.
- Gregor Hohpe and Bobby Woolf, [*Enterprise Integration Patterns*](https://www.informit.com/store/enterprise-integration-patterns-designing-building-9780321200686) (Addison-Wesley, 2003); pattern catalog at [enterpriseintegrationpatterns.com](https://www.enterpriseintegrationpatterns.com/). Envelope Wrapper (ch. 8 "Message Transformation") and Correlation Identifier (ch. 5 "Message Construction"), the two patterns this chapter builds.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015), ch. 6 "Message Construction" (Correlation Identifier) and ch. 8 "Message Transformation" (Envelope Wrapper). The same patterns implemented with actors.
- Benjamin H. Sigelman et al., [*Dapper, a Large-Scale Distributed Systems Tracing Infrastructure*](https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/) (Google technical report, 2010), section 2.1 "Trace trees and spans" and section 4.4 on sampling. The paper behind spans, trace trees and sampling.
- OpenTelemetry, [*OpenTelemetry .NET*](https://opentelemetry.io/docs/languages/dotnet/) (2026). The SDK, exporters and instrumentation used here.
- Petabridge, [*Phobos release notes*](https://phobos.petabridge.com/articles/releases/RELEASE_NOTES.html) (2026). What the commercial alternative automates, release by release.

## Chapter 18. Metrics, Logs, Health Checks and Dashboards

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003), ch. 2 "Communication and the Use of Language" (section "Ubiquitous Language") and ch. 10 "Supple Design" (section "Intention-Revealing Interfaces"). The short summaries are in his free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015), pp. 3-4 and 20.
- Alberto Brandolini, [*Introducing EventStorming*](https://leanpub.com/introducing_eventstorming) (Leanpub), ch. 6 "Discovering Bounded Contexts with EventStorming". Pivotal events, which make natural SLI boundaries.
- Betsy Beyer et al. (eds.), *Site Reliability Engineering* (2016), [ch. 4 "Service Level Objectives"](https://sre.google/sre-book/service-level-objectives/). SLIs, SLOs and error budgets.
- Betsy Beyer et al. (eds.), *The Site Reliability Workbook* (2018), [ch. 5 "Alerting on SLOs"](https://sre.google/workbook/alerting-on-slos/), section ["6: Multiwindow, Multi-Burn-Rate Alerts"](https://sre.google/workbook/alerting-on-slos/#6-multiwindow-multi-burn-rate-alerts). Multiwindow, multi-burn-rate alerts and the factor 14.4.
- OpenTelemetry, [*Collector*](https://opentelemetry.io/docs/collector/) and its [*Configuration*](https://opentelemetry.io/docs/collector/configuration/) page. Receivers, processors, exporters and pipelines.
- Prometheus, [*Using Prometheus as your OpenTelemetry backend*](https://prometheus.io/docs/guides/opentelemetry/). The OTLP receiver and name translation.
- Aaron Stannard, ["You Don't Need to Use Akka.HealthChecks Anymore"](https://petabridge.com/blog/you-dont-need-akka-healthchecks-anymore/) (Petabridge, 2025). The health checks built into Akka.Hosting, and why the old packages were deprecated.
- Microsoft, [*What's new in .NET libraries for .NET 11*](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/libraries), section ["Activity tracing configuration"](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/libraries#activity-tracing-configuration). `AddTracing` and `ActivitySourceFactory`.

## Chapter 19. The Mobile Edge: An Offline-First .NET MAUI Driver App

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Chapter 14, "Maintaining Model Integrity", defines Bounded Context, Customer/Supplier, Open Host Service, Published Language and Anticorruption Layer.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 3, "Context Maps", and chapter 13, "Integrating Bounded Contexts", on integrating them through a Published Language.
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015). The Idempotent Receiver (ch. 9 "Message Endpoints", p. 382) and Guaranteed Delivery (ch. 5 "Messaging Channels", p. 175) patterns behind the outbox and the command-id window.
- Pat Helland, ["Idempotence Is Not a Medical Condition"](https://queue.acm.org/detail.cfm?id=2187821), *ACM Queue* 10(4) (2012). Why retried messages force idempotent receivers.
- Pat Helland, ["Life Beyond Distributed Transactions: An Apostate's Opinion"](https://queue.acm.org/detail.cfm?id=3025012), *ACM Queue* 14(5) (2016), section "Remembering Messages as State". Entities that remember the messages they have seen, the server's half of this chapter.
- Martin Kleppmann, Adam Wiggins, Peter van Hardenberg and Mark McGranaghan, ["Local-first software: You own your data, in spite of the cloud"](https://www.inkandswitch.com/essay/local-first/) (Onward! 2019). The case where the device owns its data and merges with CRDTs.
- Microsoft, [*App lifecycle*](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/app-lifecycle#cross-platform-lifecycle-events) (.NET MAUI, 2026), section "Cross-platform lifecycle events". What `Stopped` and `Resumed` promise, and what they do not.
- Microsoft, [*ASP.NET Core SignalR .NET client*](https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client#automatically-reconnect) (2026), section "Automatically reconnect". Automatic reconnect, its delays, and why the first start needs its own retry loop.

## Chapter 20. Events Are Forever: Evolving Schemas, Snapshots and Read Models

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003). Ch. 2 "Communication and the Use of Language" on the Ubiquitous Language, Part III "Refactoring Toward Deeper Insight", and ch. 14 "Maintaining Model Integrity" on the Published Language; both patterns are summarized in his free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015).
- Greg Young, [*Versioning in an Event Sourced System*](https://leanpub.com/esversioning) (Leanpub, 2017). Upcasting ("Basic Type Based Versioning"), weak schemas ("Weak Schema") and copy-and-transform migrations ("Copy and Replace", and "Cheating", section "Copy-Transform").
- Pat Helland, ["Immutability Changes Everything"](https://www.cidrdb.org/cidr2015/Papers/CIDR15_Paper16.pdf) (CIDR 2015), section 2.1 "'Append-Only' Computing". Why an append-only log is the truth and everything else is a cache.
- Martin Fowler, ["TolerantReader"](https://martinfowler.com/bliki/TolerantReader.html) (2011). The reader's half of every additive change.
- Danilo Sato, ["ParallelChange"](https://martinfowler.com/bliki/ParallelChange.html) (2014). Expand, migrate, contract, step by step.
- Ian Robinson, ["Consumer-Driven Contracts: A Service Evolution Pattern"](https://martinfowler.com/articles/consumerDrivenContracts.html) (2006). The idea behind `WireNamesRead`.
- Akka.NET, ["Event Adapters"](https://getakka.net/articles/persistence/event-adapters.html). Read adapters, `EventSequence` and their binding rules.
- Akka.Persistence.Sql, [`docs/ddl/`](https://github.com/akkadotnet/Akka.Persistence.Sql/tree/1.5.73/docs/ddl) at tag 1.5.73, with its [README](https://github.com/akkadotnet/Akka.Persistence.Sql/blob/1.5.73/docs/ddl/README.md). The published, idempotent DDL the migrator applies.

## Chapter 21. Versioning, Releasing and Running the Cluster

- Eric Evans, [*Domain-Driven Design Reference*](https://www.domainlanguage.com/ddd/reference/) (2015; [PDF](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)). Continuous Integration (p. 5), Open-host Service (p. 35) and Published Language (p. 36), in their shortest form.
- Pat Helland, ["Life beyond Distributed Transactions: an Apostate's Opinion"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007), section 2, "Entities". Why one entity must have exactly one place that updates it.
- Tom Preston-Werner, [*Semantic Versioning 2.0.0*](https://semver.org/). The public-API rule (item 1) and the pre-release grammar (item 9) that Akka.NET's parser only half accepts.
- [*Conventional Commits 1.0.0*](https://www.conventionalcommits.org/en/v1.0.0/). The commit format release-please reads.
- Aaron Stannard, ["Akka.NET + Kubernetes: Everything You Need to Know"](https://petabridge.com/blog/akkadotnet-guide-to-kubernetes/) (Petabridge, 2025). Deployments over StatefulSets, cluster bootstrap and the headless service.
- Akka.NET, ["Split Brain Resolver"](https://getakka.net/articles/clustering/split-brain-resolver.html). Keep-majority, lease-majority and their timings.
- Pete Hodgson, ["Feature Toggles (aka Feature Flags)"](https://martinfowler.com/articles/feature-toggles.html) (martinfowler.com, last revised 2017). Kinds of flags ("Categories of toggles") and where to decide them ("Where to place your toggle").
- Akka.NET, [`BREAKING_CHANGES_V1.6.md`](https://github.com/akkadotnet/akka.net/blob/dev/BREAKING_CHANGES_V1.6.md). Every behaviour and wire change behind section 21.10.

## Interlude F. Shipping It

- Microsoft, *Publish an Android app using the command line* (2026), https://learn.microsoft.com/en-us/dotnet/maui/android/deployment/publish-cli. Signing properties, `env:` and `file:`, and R8.
- Android Developers, *Sign your app* (2026), https://developer.android.com/studio/publish/app-signing. Upload keys and Play App Signing.
- Android Developers, *Run apps on a hardware device* (2026), https://developer.android.com/studio/run/device. Setting up the demo phone.
- Android Developers, *Android developer verification FAQ* (2026), https://developer.android.com/developer-verification/guides/faq. Sideloading from 2027, and the `adb` exemption.
- Microsoft, *Understand Cost Management data* (2026), https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-cost-mgt-data. The offers Cost Management supports, and the sponsorship it does not.
- Microsoft, *Azure Retail Prices REST API* (2026), https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices. The source of F.5's prices.
