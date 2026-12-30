# Chapter 12. Cluster Sharding: The Shard Region as Repository

> **In this chapter you will:**
>
> - start a node that joins a cluster with a role, a self-join for development and an explicit split-brain resolver, and explain when the one-writer guarantee can fail;
> - replace the hand-made directory with one shard region per aggregate, and name the durable vocabulary (type names, persistence ids, 100 shards) that must never change;
> - map HTTP requests to commands in minimal API endpoints that answer 202, 409, 422, 404 or 504 from an exhaustive switch;
> - make every command retryable with an `Idempotency-Key` that the shell remembers across restarts and snapshots;
> - enforce "one active session per token" with a token aggregate, and run the tariff book as a persistent cluster singleton;
> - test the real wiring in a one-node cluster, run three nodes on PostgreSQL under Aspire, and prove with Testcontainers that state survives a restart.

> **Starting point:** `ch11-s08`, the decider shell with snapshots, failure semantics and the persistence test kit spec of Chapter 11.
>
> ```bash
> git checkout ch11-s08
> ```

## 12.1 From one node to a cluster

### Membership, failure detection and downing

An Akka.NET **cluster** is a set of actor systems with one name (`ohmline`) that agree on a membership list by gossip: they pass it to one another over Akka.Remote, Akka.NET's network transport. A node joins through a **seed node** at a known address; the first joins itself. A member's **roles**, such as `charging`, decide what runs on it.

A failure detector marks a silent member **unreachable**, not dead: a crash and a network partition look alike. If both halves carried on, each would start its own `OHM-SLC-0042`.

Akka.NET's **split-brain resolver** (SBR) turns "unreachable" into **down**, permanently. [Since 1.5.2 its default strategy is **keep-majority**](https://getakka.net/articles/clustering/split-brain-resolver.html#:~:text=the%20keep%2Dmajority%20split%20brain%20resolution%20strategy%20is%20now%20enabled%20by%20default): once reachability is stable for `stable-after` (20 s), the larger side downs the smaller, which also downs itself; on an even split, [the documentation says](https://getakka.net/articles/clustering/split-brain-resolver.html#:~:text=the%20one%20which%20contains%20the%20lowest%20address%2C%20will%20survive), the side with the lowest address survives. If reachability never settles, `down-all-when-unstable` downs everyone. [The documentation estimates the failover](https://getakka.net/articles/clustering/split-brain-resolver.html#:~:text=total%20failover%20time%20of%2045%20seconds) at 45 s ("Expected Failover Time for Shards and Singletons").

### The code

Tag `ch12-s01` adds `Akka.Cluster.Hosting`:

```csharp
// File: src/Ohmline.Node/ClusterExtensions.cs @ ch12-s01
public AkkaConfigurationBuilder WithOhmlineCluster(
    IConfiguration configuration, IHostEnvironment environment)
{
    var hostname = configuration["Akka:Remote:Hostname"] ?? "localhost";
    var port = configuration.GetValue<int>("Akka:Remote:Port");
    var seedNodes =
        configuration.GetSection("Akka:Cluster:SeedNodes").Get<string[]>() ?? [];

    if (seedNodes is [] && !environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "Akka:Cluster:SeedNodes is empty. Only a development node may form a " +
            "cluster on its own.");
    }
```

The guard stops a production node from forming its own cluster and becoming a second journal writer. A lone Development node joins itself. The resolver's defaults are written out because an upgrade can change them:

```csharp
// File: src/Ohmline.Node/ClusterExtensions.cs @ ch12-s01
akka
    .WithRemoting(hostname, port)
    .WithClustering(new ClusterOptions
    {
        Roles = [ClusterRoles.Charging],
        SeedNodes = seedNodes,
        // Akka.NET's defaults since 1.5.2, made explicit: after 20 s without a
        // change in reachability, the side with most nodes downs the other side.
        SplitBrainResolver = new KeepMajorityOption(),
    })
    .AddHocon(
        "akka.cluster.split-brain-resolver.stable-after = 20s",
        HoconAddMode.Prepend);

return seedNodes is []
    ? akka.AddStartup((system, _) =>
    {
        var cluster = Cluster.Get(system);
        cluster.Join(cluster.SelfAddress);
    })
    : akka;
```

> **Version note:** `KeepMajorityOption` in Akka.Cluster.Hosting 1.5.76 has no `StableAfter` property, so the window is set with one line of HOCON. `NodeClusterTests` (section 12.9) reads the effective configuration back and asserts `keep-majority` and 20 s.

The node logs a cluster of one:

```text
$ dotnet run --project src/Ohmline.Node
[INFO][...] Remoting started; listening on addresses : [akka.tcp://ohmline@localhost:4053]
[INFO][...] ... - No seed-nodes configured, manual cluster join required
[INFO][...] ... - Node [akka.tcp://ohmline@localhost:4053] is JOINING itself (with roles [charging], version [1.0.0]) and forming a new cluster
[INFO][...] ... - Leader is moving node [akka.tcp://ohmline@localhost:4053] to [Up]
```

### When the guarantee fails

One writer is guaranteed only while a partition's losing side stops before the winner takes over its shards (groups of aggregates, section 12.2), which SBR's timings are designed to ensure. The guarantee fails when two clusters share a journal, when a process frozen (a paused virtual machine) for longer than detection plus `stable-after` wakes believing it owns its shards, or when an operator downs a node that is still running. The last defence is the journal's unique `(persistence_id, sequence_number)`: the second write fails and that incarnation stops (section 10.9).

> **Try it**
>
> ```bash
> git checkout ch12-s01
> git diff ch11-s08 ch12-s01 --stat
> dotnet run --project src/Ohmline.Node
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `6 files changed, 94 insertions(+), 3 deletions(-)`. The node logs `is JOINING itself (with roles [charging], version [1.0.0]) and forming a new cluster`, and on Ctrl+C `Exiting completed.`. The tests still report `total: 1170`; section 12.9 tests the cluster setup.

## 12.2 The shard region is the repository

### Evans's repository, without Load and Save

Evans's **repository** provides "[the illusion of an in-memory collection](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)" of aggregates, found by identity (*Domain-Driven Design*, ch. 6 "The Life Cycle of a Domain Object", section "Repositories"; *Domain-Driven Design Reference*, p. 17). Here, loading is recovery (section 11.1) and saving is `PersistAll` (section 10.4); there is no `Save` to call or mock.

Akka.NET's [**cluster sharding**](https://getakka.net/articles/clustering/cluster-sharding.html) is that repository for a cluster. An **entity** is one aggregate's actor. A **shard** is a group of entities that move together, chosen by hashing the entity id. Each node's **shard region** is the entry point for one entity type. The **shard coordinator**, a cluster singleton (one instance per cluster, section 12.8), places and moves shards as nodes come and go (**shard rebalancing**, not Site Energy's allocation rebalance); regions remember its answers:

```mermaid
sequenceDiagram
    participant Caller
    participant R2 as ShardRegion (node-2)
    participant Coordinator as ShardCoordinator
    participant R1 as ShardRegion (node)
    participant Shard as Shard 67
    participant Entity as ChargePointActor OHM-SLC-0042
    Caller->>R2: ReserveConnector(OHM-SLC-0042, 1)
    Note over R2: extractor: entity OHM-SLC-0042, shard 67
    R2->>Coordinator: where is shard 67?
    Coordinator-->>R2: on node
    R2->>R1: ReserveConnector
    R1->>Shard: ReserveConnector
    Shard->>Entity: start on first message, then deliver
    Entity-->>Caller: CommandAccepted(2)
```

Replies go straight back: every hop forwards the original sender.

### The message extractor is the identity map

An `IMessageExtractor` (tag `ch12-s02`) maps a message to its entity and shard:

```csharp
// File: src/Ohmline.ActorShell/Sharding/EntityMessageExtractor.cs @ ch12-s02
public sealed class EntityMessageExtractor(Func<object, string?> entityIdOf)
    : HashCodeMessageExtractor(NumberOfShards)
{
    /// <summary>
    /// Durable: entities are spread over this many shards, and shards over the nodes. About ten
    /// times the most nodes Ohmline will ever run. It never changes while any node of the cluster
    /// runs, because the same id would then hash to another shard, and two nodes could each start
    /// an actor for the same aggregate.
    /// </summary>
    public const int NumberOfShards = 100;

    public override string? EntityId(object message) => entityIdOf(message);
}
```

Each bounded context supplies `entityIdOf` as a switch over its closed message families:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingMessageExtractors.cs @ ch12-s02
public static EntityMessageExtractor ChargePoints { get; } = new(message => message switch
{
    ChargePointCommand command => command.ChargePointId.Value,
    ChargePointQuery query => query.ChargePointId.Value,
    _ => null,
});

public static EntityMessageExtractor Sessions { get; } = new(message => message switch
{
    SessionCommand command => command.SessionId.ToString(),
    _ => null,
});
```

A message that maps to `null` reaches no entity. Akka.NET handles sharding's own messages, such as `ShardRegion.StartEntity`, first; handling them yourself is a mistake [the AK2001 analyzer reports](https://getakka.net/articles/clustering/cluster-sharding.html#:~:text=will%20raise%20an%20analyzer%20warning).

The shard is Akka.NET's own hash, not the per-process `string.GetHashCode`, modulo `NumberOfShards`, so `OHM-SLC-0042` is always in shard `67`.

### One region per aggregate

`ShardOptions` is mutable, so each region gets a fresh copy:

```csharp
// File: src/Ohmline.ActorShell/Sharding/EntityShardOptions.cs @ ch12-s02
public static ShardOptions Create() => new()
{
    Role = ClusterRoles.Charging,
    // Not Akka.NET 1.5's default, persistence, which is deprecated. Changing it later
    // needs a full cluster restart, so it is chosen before the first deployment.
    StateStoreMode = StateStoreMode.DData,
};
```

Entities run only on nodes with the role; a region on any other node only forwards. `DData` keeps the coordinator's state in Akka.NET's Distributed Data, replicated between nodes. It is chosen because [Akka.NET 1.5 still defaults to the deprecated `persistence` mode and switching later means stopping the whole cluster](https://getakka.net/articles/clustering/cluster-sharding.html#:~:text=This%20setting%20is%20being%20deprecated%20after%201.5). `AddChargingContext()` registers a region per aggregate:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs @ ch12-s02
.WithShardRegion<ChargePointRegion>(
    ChargePointActor.TypeName,
    (_, _, resolver) =>
    {
        var clock = resolver.GetService<TimeProvider>();
        return entityId =>
            ChargePointActor.Props(new ChargePointId(entityId), clock);
    },
    ChargingMessageExtractors.ChargePoints,
    EntityShardOptions.Create())
```

`ChargePointRegion`, the `ActorRegistry` key, is an empty class in `Ohmline.Charging.Contracts`, so the HTTP edge (section 12.5) need not reference the actors. The regions `charge-point`, `charging-session`, `charge-point-listing` and `site-power-budget` replace `ChargePointDirectory` and its backoff supervisor: after a failed write stops an entity, the next message starts another.

### Durable vocabulary

`docs/adr/0009-durable-names.md` lists what outlives every deployment: the shard type name, the persistence id format (`{shard type name}-{entity id}`), each entity id's written form, the 100 shards and the state store mode.

> **Anti-pattern: changing `maxNumberOfShards`, PersistenceId formats or serializer IDs.** Renaming `charge-point` is not a refactoring: every charge point would wake up under a new persistence id with no history. A new shard count moves ids while old nodes still run, so two nodes can start the same aggregate (Exercise 5). A serializer id (section 10.3) is in every journal row.

On the branch below, `ChargingSessionActor` keeps its site budget's `IActorRef` to release its allocation later.

> **Anti-pattern: `IActorRef` used as identity.** An `IActorRef` names one incarnation on one node. Passivation, a shard rebalance or a restart ends it, and whatever is told to it afterwards is a dead letter, with no error at the sender. Store the id and send to the region. Branch: `wrong/ch12-s02-actorref-as-identity`.

> **Try it**
>
> ```bash
> git checkout ch12-s02
> git diff ch12-s01 ch12-s02 --stat
> git diff ch12-s01 ch12-s02 -- src/Ohmline.ActorShell/Sharding
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch12-s02-actorref-as-identity
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `23 files changed, 517 insertions(+), 166 deletions(-)`, and the tests report `total: 1235`, `failed: 0`. On the side branch, `ActorRefAsIdentityTests.Demonstrates_the_remembered_site_actor_is_gone_when_the_session_ends` passes by finding the `ReleaseAllocation` among the dead letters, addressed to the stopped incarnation.

## 12.3 Factories: domain versus actor

### Two factories, two jobs

Evans's **factory** encapsulates the creation of a complex object so that clients never assemble it (*Domain-Driven Design*, ch. 6 "The Life Cycle of a Domain Object", section "Factories"; summarized in his [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), "Factories", p. 18). Ohmline has two. The **domain factory** decides whether an aggregate may come into being; for a charge point it is the first row of the decision table:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/ChargePoints/ChargePoint.cs @ ch12-s03
(Unregistered, RegisterChargePoint register) => Accept(new ChargePointRegistered(
    register.ChargePointId, register.SiteId, register.ConnectorMaxPowers)),
(Unregistered, ConnectorCommand) =>
    Reject(new ChargePointError.NotRegistered(command.ChargePointId)),
```

The **actor factory** is the `Props` from which a shard makes an incarnation, many times in an aggregate's life. It decides nothing: an entity started for an unknown id recovers to `Unregistered` and rejects everything but `RegisterChargePoint`.

### The container makes the entity

The `resolver` that Akka.Hosting passes to each region's factory gives access to the node's service container. Its `Props<T>(params object[] args)` fills the actor's constructor parameters from the arguments by type, and the container supplies the rest, so a new service no longer changes the wiring (tag `ch12-s03`):

```csharp
// File: src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs @ ch12-s03
.WithShardRegion<ChargePointRegion>(
    ChargePointActor.TypeName,
    (_, _, resolver) => entityId =>
        resolver.Props<ChargePointActor>(new ChargePointId(entityId)),
    ChargingMessageExtractors.ChargePoints,
    EntityShardOptions.Create())
```

The actor gets its clock from the node's services, where a test can register a `FakeTimeProvider`. A scoped service would outlive its scope inside an actor, so inject only singletons.

> **Try it**
>
> ```bash
> git checkout ch12-s03
> git diff ch12-s02 ch12-s03 --stat
> git diff ch12-s02 ch12-s03 -- src/Charging/Ohmline.Charging.Actors/ChargingAkkaExtensions.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 50 insertions(+), 26 deletions(-)`, most of it the four factories shrinking. The tests report `total: 1236`, `failed: 0`; the new one is the fake-clock test.

## 12.4 Passivation and remember-entities

### How an entity is stopped

An entity is stopped by its **shard**, never by itself: after idling for `PassivateIdleEntityAfter` ([120 s by default](https://github.com/akkadotnet/akka.net/blob/dev/src/contrib/cluster/Akka.Cluster.Sharding/reference.conf)), when it sends its parent `Passivate(stopMessage)`, at shutdown, or for a **hand-off**, when the coordinator moves the shard. The shard sends the stop message; during passivation it also buffers new messages, then starts a fresh incarnation for them.

[Akka.NET's default stop message is `PoisonPill`](https://getakka.net/articles/clustering/cluster-sharding.html#:~:text=The%20default%20PoisonPill%20handoff%20message), which does not wait behind a write in flight. Tag `ch12-s04` replaces it:

```csharp
// File: src/Ohmline.ActorShell/Sharding/Stop.cs @ ch12-s04
/// <summary>
/// What the shard tells an entity when it must stop: after it has been idle too long
/// (passivation), before its shard moves to another node (hand-off), and at shutdown. An
/// ordinary message, unlike <c>PoisonPill</c>, which stops a persistent actor at once, even
/// with a write in flight. This one waits in the mailbox behind the commands that arrived
/// before it, and in the internal stash behind a write, so the entity answers them first.
/// </summary>
public sealed record Stop
{
    public static Stop Instance { get; } = new();
}
```

`DeciderActor` handles it like any other message:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch12-s04
// From the shard: passivation, a hand-off or shutdown (section 12.4). Its turn comes
// after everything that arrived before it, so the entity stops with nothing unanswered.
Command<Stop>(_ => Context.Stop(Self));
```

A subclass can ask its parent, the shard, to be stopped early:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch12-s04
protected void Passivate() => Context.Parent.Tell(new Passivate(Stop.Instance));
```

`EntityShardOptions` gains `HandOffStopMessage = Stop.Instance`, `PassivateIdleEntityAfter = TimeSpan.FromMinutes(2)` and `RememberEntities = false`. An ended session never changes, so `ChargingSessionActor` asks at once:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Sessions/ChargingSessionActor.cs @ ch12-s04
protected override void OnEventApplied(SessionEvent @event)
{
    if (@event is SessionEnded)
    {
        Passivate();
    }
}
```

In `PassivationTests`, a `SuspendCharging` arrives while `SessionEnded`'s write is held:

```mermaid
sequenceDiagram
    participant TestActor
    participant Shard as Shard (TestProbe)
    participant Session as ChargingSessionActor
    participant Journal
    TestActor->>Session: StopSession
    Session->>Journal: PersistAll([SessionEnded])
    TestActor->>Session: SuspendCharging
    Note over Session: stashed behind the write
    Journal-->>Session: written
    Session->>Shard: Passivate(Stop) from OnEventApplied
    Session-->>TestActor: CommandAccepted(2)
    Session-->>TestActor: CommandRejected already-ended
    Shard->>Session: Stop
    Note over Session: stops with nothing unanswered
```

> **Anti-pattern: `Context.Stop(Self)` or PoisonPill in sharded or persistent actors.** On branch `wrong/ch12-s04-context-stop` the session calls `Context.Stop(Self)` where main calls `Passivate()`. It stops inside the persist callback, before `PersistAll`'s completion replies, so even the `StopSession` that ended it is never answered, although `SessionEnded` is stored. The `SuspendCharging` stashed behind the write becomes a dead letter, and the shard, never asked, buffers nothing.

### Remember-entities

**Remember-entities** makes a shard restart all its running entities after a shard rebalance or restart, and [it switches idle passivation off](https://getakka.net/articles/clustering/cluster-sharding.html#:~:text=It%20is%20always%20disabled%20if%20Remembering%20Entities%20is%20enabled). Aggregates do nothing between commands (timers are re-armed on recovery, section 11.4), so it would cause section 11.3's recovery storm for nothing. Chapter 15's charging journey must act on a timeout unasked, so its region opts in.

> **Try it**
>
> ```bash
> git checkout ch12-s04
> git diff ch12-s03 ch12-s04 --stat
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch12-s04-context-stop
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `7 files changed, 226 insertions(+), 1 deletion(-)`, and the tests report `total: 1242`, `failed: 0`. On the side branch `ContextStopTests` passes by catching the dead letter, and four tests from main fail, among them `PassivationTests.Given_a_session_that_ends_then_it_asks_its_shard_to_passivate_it` with `Timeout 00:00:03 while waiting for a message of type ...CommandAccepted`.

## 12.5 Application services at the HTTP edge

### Thin by design

[Evans keeps the application layer thin](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/ddd-oriented-microservice#the-application-layer): it coordinates a task and holds no business rules (*Domain-Driven Design*, ch. 4 "Isolating the Domain", section "Layered Architecture"). [Vernon](https://www.oreilly.com/library/view/implementing-domain-driven-design/9780133039900/ch14lev1sec2.html) (*Implementing Domain-Driven Design*, ch. 14 "Application", section "Application Services", p. 521) calls its members **application services**, the domain model's direct clients. Ohmline's are minimal API handlers that:

1. read fields into value objects (section 6.2), reporting all invalid ones together;
2. build the command;
3. `Ask` the shard region;
4. turn the reply into an HTTP result.

`Ask` belongs almost only here, because an HTTP caller must wait (section 2.3). [Akka.NET's default ask timeout is infinite](https://github.com/akkadotnet/akka.net/blob/dev/src/core/Akka/Configuration/akka.conf), so every `Ask` names one.

### A handler

Command handlers in `Ohmline.Charging.Api` (tag `ch12-s05`) share this shape:

```csharp
// File: src/Charging/Ohmline.Charging.Api/ChargePointEndpoints.cs @ ch12-s05
public static async Task<Results<Accepted<CommandAcceptedResponse>, ProblemHttpResult>>
    ReserveAsync(
        string id,
        int number,
        ReservationRequest request,
        IRequiredActor<ChargePointRegion> chargePoints,
        TimeProvider clock,
        IOptions<ChargingApiOptions> options,
        CancellationToken cancellationToken)
{
    // ...
    var fields = new RequestFields();
    var tokenUid = fields.Read("tokenUid", TokenUid.TryCreate(request.TokenUid));
    if (!fields.AreValid)
    {
        return fields.Problem();
    }

    return await Edge.SendAsync(
        chargePoints.ActorRef,
        new ReserveConnector(CommandId.New(clock), chargePointId, number, tokenUid),
        $"/charge-points/{chargePointId}",
        options.Value.AskTimeout,
        cancellationToken);
}
```

`IRequiredActor<ChargePointRegion>` finds the region by its registry key. A malformed route id is a 404. `Edge` holds the common half:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Edge.cs @ ch12-s05
public static async Task<Results<Accepted<CommandAcceptedResponse>, ProblemHttpResult>>
    SendAsync(
        IActorRef region,
        object command,
        string location,
        TimeSpan timeout,
        CancellationToken cancellationToken)
{
    try
    {
        var reply = await region.Ask<CommandReply>(command, timeout, cancellationToken);
        return reply switch
        {
            CommandAccepted accepted =>
                TypedResults.Accepted(location, new CommandAcceptedResponse(accepted.Version)),
            CommandRejected rejected => Problems.Rejected(rejected),
        };
    }
    catch (AskTimeoutException)
    {
        return Problems.Timeout(timeout);
    }
}
```

The switch has no discard arm: `CommandReply` is closed (section 3.4), so an unmapped third case is a CS8509 build error.

| Outcome | Status | Body |
|---|---|---|
| Accepted and stored | 202 Accepted, `Location` | `{"version": n}` |
| Rejected by the aggregate | 409 Conflict | problem details with the decider's `code` |
| A field is not valid | 422 Unprocessable Entity | every invalid field |
| No such resource | 404 Not Found | problem details |
| No answer in time | 504 Gateway Timeout | problem details |

202, unlike 200, promises only that the events are journaled; read models lag (Chapter 13). After a 504 the command may still have run. Against a running node, the 422 names every invalid field at once:

```text
$ curl -i -X POST localhost:5180/charge-points -H 'Content-Type: application/json' -d '{"chargePointId":"OHM-SLC-0042","siteId":"slc-depot","connectorMaxPowersKw":[22,22]}'
HTTP/1.1 202 Accepted
Content-Type: application/json; charset=utf-8
Location: /charge-points/OHM-SLC-0042

{"version":1}
$ curl -i -X POST localhost:5180/charge-points ... -d '{"chargePointId":"OHM-0042","siteId":"Depot!","connectorMaxPowersKw":[-1]}'
HTTP/1.1 422 Unprocessable Entity
...
{..."errors":{"chargePointId":["ChargePointId must be OHM-, an area code, a hyphen and four digits, like OHM-SLC-0042, not 'OHM-0042'."],"siteId":["SiteId must be an area code and hyphenated words, like slc-depot, not 'Depot!'."],"connectorMaxPowersKw[0]":["Power must be 0 kW or more, not -1."]},...}
```

### Settings checked at start

`Ohmline:Charging:AskTimeout` is bound with `ValidateDataAnnotations().ValidateOnStart()`, so a bad value stops startup:

```csharp
// File: src/Charging/Ohmline.Charging.Api/ChargingApiOptions.cs @ ch12-s05
[Range(typeof(TimeSpan), "00:00:00.100", "00:01:00")]
public TimeSpan AskTimeout { get; set; } = TimeSpan.FromSeconds(5);
```

### The rest of the edge

Clients choose session ids, so a retried start names the same session; the edge copies its tariff into `StartSession` (section 12.8). `Ohmline.SiteEnergy.Api` adds `POST /sites` and `GET /sites/{id}/budget`, with its own HTTP helpers, because no context's API may depend on another's.

`DevScaffoldingEndpoints` is a pretend charger under `/dev/charge-points/{id}/connectors/{number}` (`plug-in`, `unplug`, `fault`, `repaired`), mapped in Development only:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch12-s05
if (app.Environment.IsDevelopment())
{
    app.MapDevScaffoldingEndpoints(); // A pretend charger, until section 16.7.
}
```

Tests call the static handlers directly, with a `TestProbe` behind a fake `IRequiredActor<T>`.

> **Try it**
>
> ```bash
> git checkout ch12-s05
> git diff ch12-s04 ch12-s05 --stat
> dotnet test --solution Ohmline.slnx
> dotnet run --project src/Ohmline.Node
> curl localhost:5180/sites/slc-depot/budget
> ```
>
> The diff shows `56 files changed, 1926 insertions(+), 10 deletions(-)`, and the tests report `total: 1279`, `failed: 0`. The budget is a 404 until a `POST /sites` (a `SiteRequest`: grid limit, safety margin, time zone and connectors) configures the depot; in the recorded run it then answered `{"siteId":"slc-depot","version":1,"effectiveCapacityKw":190,"curtailmentKw":0,"requests":[]}`.

## 12.6 Idempotency keys and read-your-writes

### Recognising the same command twice

No client can tell "not done" from "done, but the answer was lost", so it must retry, which is safe only if the receiver recognizes the retry. [Helland](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) makes idempotent messages a precondition of working without distributed transactions ("Life beyond Distributed Transactions", section 5, "Retries and Idempotence"); [Vernon](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (*Reactive Messaging Patterns with the Actor Model*, ch. 9 "Message Endpoints", p. 382), using Hohpe and Woolf's [pattern name](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html), calls the receiver an **Idempotent Receiver**.

Some commands are idempotent by state, such as reserving a connector the token already has (`NoChange`, section 7.4), but after an intervening cancel the retry would reserve again. So a retry reuses its `CommandId`, a version 7 Guid the sender creates and every resulting event records (section 8.1), and the shell remembers recent ids.

### A window of recent commands

Tag `ch12-s06` adds `RecentCommands`:

```csharp
// File: src/Ohmline.ActorShell/Deciders/RecentCommands.cs @ ch12-s06
public sealed class RecentCommands(int capacity = RecentCommands.DefaultCapacity)
{
    // ...
    public const int DefaultCapacity = 256;

    private readonly Dictionary<CommandId, LinkedListNode<RecentCommand>> _byId = [];
    private readonly LinkedList<RecentCommand> _byUse = new(); // The most recently used first.
    // ...
    /// <summary>Remembers the command at this version; a later event of it moves it on.</summary>
    public void Record(CommandId commandId, long version)
    {
        if (_byId.Remove(commandId, out var known))
        {
            _byUse.Remove(known);
        }

        _byId[commandId] = _byUse.AddFirst(new RecentCommand(commandId, version));
        if (_byId.Count > capacity)
        {
            _byId.Remove(_byUse.Last!.Value.CommandId);
            _byUse.RemoveLast();
        }
    }
```

The window keeps a version, which determines an accepted command's reply, and only for commands that stored events, since the journal can rebuild only those. Deciding a rejected command again is safe, though the answer can change with state.

`DeciderActor.Handle` checks the window first:

```csharp
// File: src/Ohmline.ActorShell/Deciders/DeciderActor.cs @ ch12-s06
protected void Handle(TCommand command, IActorRef replyTo)
{
    if (_recent.TryGetVersion(CommandIdOf(command), out var version))
    {
        // Sent again: a retry after a timeout, or a duplicate delivery. It gets the answer
        // it got the first time, and nothing is decided or stored again (section 12.6).
        replyTo.Tell(Accepted(version));
        return;
    }
```

`Apply` and `Replay` record `CausationOf(@event)` at `LastSequenceNr`, so replay rebuilds the window. Snapshots carry it in an optional field, read as empty from older snapshots. A retry during the original's write is stashed, then answered from the window.

In `IdempotencyTests`, a reservation (version 2) repeated after a cancel (version 3) still answers `CommandAccepted(2)`, even after a restart or snapshot.

### The key at the edge

The edge turns the `Idempotency-Key` header into the `CommandId`; anything but a version 7 Guid is a 422:

```csharp
// File: src/Charging/Ohmline.Charging.Api/RequestFields.cs @ ch12-s06
public CommandId CommandIdFrom(string? idempotencyKey, TimeProvider clock) =>
    idempotencyKey is null
        ? CommandId.New(clock)
        : Read(
            "Idempotency-Key",
            Guid.TryParse(idempotencyKey, out var key)
                ? CommandId.TryCreate(key)
                : Result.Fail<ValidationError>(
                    new Malformed("Idempotency-Key", idempotencyKey, "a version 7 Guid")));
```

A retry after a lost response:

```mermaid
sequenceDiagram
    participant App as Driver app
    participant Edge as ChargePointEndpoints
    participant Entity as ChargePointActor
    App->>Edge: POST reservations, Idempotency-Key k
    Edge->>Entity: ReserveConnector(CommandId k), via the region
    Entity->>Entity: decide, persist, record k at version 2
    Entity-->>Edge: CommandAccepted(2)
    Edge--xApp: 202, lost on the way
    App->>Edge: POST reservations, Idempotency-Key k
    Edge->>Entity: ReserveConnector(CommandId k), via the region
    Entity-->>Edge: CommandAccepted(2) from the window
    Edge-->>App: 202, version 2
```

With another reservation in between, the retry still gets its first answer, not the latest version:

```text
$ curl -i -X POST localhost:5180/charge-points/OHM-SLC-0042/connectors/1/reservations -H 'Content-Type: application/json' -H 'Idempotency-Key: 019a4f6e-1c00-7d2a-9b3e-5c0a00000042' -d '{"tokenUid":"04A2B3C4D5E6F7"}'
HTTP/1.1 202 Accepted
Location: /charge-points/OHM-SLC-0042

{"version":2}
$ curl -X POST localhost:5180/charge-points/OHM-SLC-0042/connectors/2/reservations ... -d '{"tokenUid":"04FFEEDDCC"}'
{"version":3}
$ (the first request again, same key)
HTTP/1.1 202 Accepted
Location: /charge-points/OHM-SLC-0042

{"version":2}
```

The window holds 256 commands per aggregate, enough for retries within seconds; older duplicates are decided again, and natural idempotency usually catches them. A key reused with a different body goes undetected (Chapter 19 closes that gap in the app).

### Read-your-writes, the aggregate's half

`GET /charge-points/{id}` asks the never-stale aggregate, so drivers can read their own writes: its `version` is at least the 202's. A message that may wake the entity is fine for one charge point, wrong for a screen of three hundred, which reads a lagging projection (section 14.1).

> **Try it**
>
> ```bash
> git checkout ch12-s06
> git diff ch12-s05 ch12-s06 --stat
> git diff ch12-s05 ch12-s06 -- src/Ohmline.ActorShell/Deciders
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `41 files changed, 759 insertions(+), 101 deletions(-)`, including four golden snapshot files that gained `recentCommands`. The tests report `total: 1293`, `failed: 0`, with `RecentCommandsTests`, `IdempotencyTests` and `IdempotencyKeyTests` new.

## 12.7 Uniqueness across aggregates: the IdToken aggregate

Token `04A2B3C4D5E6F7` is presented at the depot at 07:41, and a minute later the same UID is presented downtown: a cloned card.

### Turning the rule around

The rule is one active session per token, but no session aggregate can see the others. Checking it needs either a query over all sessions, which reads a lagging projection, or a write to two aggregates at once, which [Vernon's rules forbid](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf) ("a properly designed bounded context modifies only one aggregate instance per transaction in all cases": "Effective Aggregate Design, Part I"; *Implementing Domain-Driven Design*, ch. 10 "Aggregates") and a sharded cluster cannot do. This problem is called set validation.

Make the token an aggregate keyed by its UID, as [Helland's entities](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) are keyed by a unique value ("Each entity has a unique identifier or key": section 1, "Scalable Apps Use Uniquely Identified 'Entities'"), and the rule becomes a check of one field. The token's mailbox orders concurrent requests, so the first lock wins.

### The decider

In the Driver Accounts context (tag `ch12-s07`) the state is a union, `IdTokenState(Unknown, Active, Blocked)`; `Active` and `Blocked` carry the driver and the session holding the token, if any:

```csharp
// File: src/DriverAccounts/Ohmline.DriverAccounts.Domain/Tokens/IdToken.cs @ ch12-s07
(state, command) switch
{
    (Unknown, RegisterToken register) =>
        Accept(new TokenRegistered(register.TokenUid, register.Driver)),
    // ...
    (Active or Blocked, RegisterToken register) when state.Driver == register.Driver =>
        NoChange,
    (Active or Blocked, RegisterToken) =>
        Reject(new IdTokenError.RegisteredToAnotherDriver(command.TokenUid)),
    // ...
    (Active { ActiveSession: null }, LockForSession lockFor) =>
        Accept(new TokenLockedForSession(lockFor.TokenUid, lockFor.SessionId)),
    (Active active, LockForSession lockFor)
        when active.ActiveSession == lockFor.SessionId => NoChange,
    (Active { ActiveSession: { } other }, LockForSession) =>
        Reject(new IdTokenError.LockedByAnotherSession(command.TokenUid, other)),
    (Blocked, LockForSession) => Reject(new IdTokenError.TokenIsBlocked(command.TokenUid)),
    // ...
    (null, _) => throw DefaultState(),
};
```

`Driver` and `ActiveSession` are members of the union, used in `when` clauses because C# 15 forbids a variable inside an `or` pattern (CS8780).

### The shell answers in the journey's language

The sender of `LockForSession`, Chapter 15's charging journey, must learn whose account pays, or why it may not charge. Two new hooks in `DeciderActor` let `IdTokenActor` say so:

```csharp
// File: src/DriverAccounts/Ohmline.DriverAccounts.Actors/Tokens/IdTokenActor.cs @ ch12-s07
protected override object Accepted(IdTokenCommand command, long version) => command switch
{
    LockForSession lockFor when State.Driver is { } driver =>
        new TokenLocked(lockFor.TokenUid, lockFor.SessionId, driver, version),
    _ => Accepted(version),
};

protected override object Rejected(IdTokenError error) => error.ToReply();

protected override object Rejected(IdTokenCommand command, IdTokenError error) =>
    command switch
    {
        LockForSession lockFor => new TokenLockRefused(
            lockFor.TokenUid, lockFor.SessionId, error.Code, error.Message),
        _ => Rejected(error),
    };
```

The context also gets a serializer (id 9103), an extractor keyed on the UID, and an `id-token` region. When two sessions race for one card, its one entity answers them in turn:

```mermaid
sequenceDiagram
    participant Depot as Session at the depot
    participant Downtown as Session downtown
    participant Region as IdTokenRegion
    participant Token as IdTokenActor 04A2B3C4D5E6F7
    Depot->>Region: LockForSession(session 1)
    Downtown->>Region: LockForSession(session 2)
    Region->>Token: LockForSession(session 1)
    Region->>Token: LockForSession(session 2)
    Note over Token: session 2 waits in the stash
    Token-->>Depot: TokenLocked(driver, version 2)
    Token-->>Downtown: TokenLockRefused locked-by-another-session
```

`Ohmline.DriverAccounts.Api` adds `POST /tokens`, `POST /tokens/{uid}/block` and `GET /tokens/{uid}`:

```text
$ curl -i -X POST localhost:5180/tokens -H 'Content-Type: application/json' -d '{"tokenUid":"04a2b3c4d5e6f7","driver":"drv-7f3a91c2"}'
HTTP/1.1 202 Accepted
Location: /tokens/04A2B3C4D5E6F7

{"version":1}
$ curl -X POST localhost:5180/tokens/04A2B3C4D5E6F7/block
{"version":2}
$ curl -X POST localhost:5180/tokens ... '{"tokenUid":"04A2B3C4D5E6F7","driver":"drv-0b5e44d1"}'
{..."status":409,"detail":"Token 04A2B3C4D5E6F7 already belongs to another driver.","code":"registered-to-another-driver",...}
```

`TokenUid` canonicalizes the UID to upper case, because it is part of the persistence id, `id-token-04A2B3C4D5E6F7`. A `DriverRef` is opaque, which keeps names out of events (section 20.10).

> **Sidebar: three answers to uniqueness**
>
> A **reservation aggregate** keyed by the unique value is what this section built. It is consistent by construction and fits the actor model, but it adds an aggregate whose only job is the constraint, and a workflow that touches two aggregates (lock the token, then start the session) must undo the first step when a later one fails, as Chapter 15's journey does.
>
> A **unique constraint in a database** is the textbook answer for a state-stored context. Billing (section 16.3) could let a unique index refuse the second insert. It is simple to reason about and unavailable in an event-sourced journal, whose only uniqueness is `(persistence_id, sequence_number)`.
>
> **Accept and compensate** lets both sessions start, detects the duplicate from a projection, and stops one. It suits duplicates that are rare and cheap to undo, not a token, where the second session is a theft in progress.
>
> Choose by the cost of a duplicate that slips through.

> **Try it**
>
> ```bash
> git checkout ch12-s07
> git diff ch12-s06 ch12-s07 --stat
> git diff ch12-s06 ch12-s07 -- src/DriverAccounts/Ohmline.DriverAccounts.Domain
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `60 files changed, 1720 insertions(+), 5 deletions(-)`. The tests report `total: 1408`, `failed: 0`, with three new projects: `Ohmline.DriverAccounts.Domain.Tests`, `.Actors.Tests` and `.Api.Tests`.

## 12.8 The Knowledge Level in the cluster: the tariff book singleton

Tariffs are a **Knowledge Level** (section 8.2): versioned data that operators edit and that the operational level, the sessions, reads as a parameter. Every session copies one version, a `TariffSnapshot`, when it starts, so a later price change never reaches it.

### One book, one writer

Publishing a tariff makes its next version; retiring one stops new sessions from using it. Both have rules, so the book is an aggregate with a decider. For a single, rarely written aggregate Akka.NET offers the [**cluster singleton**](https://getakka.net/articles/clustering/cluster-singleton.html): exactly one instance in the cluster, [on the oldest node with a given role](https://getakka.net/articles/clustering/cluster-singleton.html#:~:text=always%20running%20on%20the%20oldest%20member%20with%20specified%20role). A **singleton proxy** on every node finds it, and [buffers messages](https://getakka.net/articles/clustering/cluster-singleton.html#:~:text=the%20proxy%20will%20buffer%20the%20messages%20sent%20to%20the%20singleton) while it moves to another node after the oldest one leaves. A singleton is a single mailbox and is unavailable for the seconds a hand-over takes; neither matters for a book written a few times a month. Nothing in the domain spans tariffs, so a busier book could become a region keyed by tariff id.

### The decider and the actor

In tag `ch12-s08` the decision table delegates validation to `Tariff.TryCreate` (section 8.2) and numbers versions itself:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Domain/Book/TariffBook.cs @ ch12-s08
private static Result<ImmutableArray<TariffBookEvent>, TariffBookError> DecisionTable(
    TariffBookState state, TariffBookCommand command) =>
    command switch
    {
        PublishTariff publish => Tariff.TryCreate(
                publish.TariffId,
                NextVersion(state, publish.TariffId),
                publish.Currency,
                publish.Components,
                publish.PriceCap,
                publish.Rounding,
                publish.TimeZoneId)
            .Match(
                tariff => Accept(new TariffPublished(tariff.Snapshot())),
                invalid => Reject(invalid)),
        RetireTariff retire => state.Tariffs.GetValueOrDefault(retire.TariffId).Value switch
        {
            Published published =>
                Accept(new TariffRetired(retire.TariffId, published.Current.Version)),
            Retired => NoChange,
            _ => Reject(new TariffBookError.NotPublished(retire.TariffId)),
        },
    };
```

`NextVersion` continues a retired tariff's numbering, so a version number names one set of prices for ever. The actor adds one query:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Actors/Book/TariffBookActor.cs @ ch12-s08
/// <summary>Durable vocabulary: the singleton's name and its persistence id.</summary>
public const string Name = "tariff-book";

public TariffBookActor(TimeProvider clock)
    : base(Name, clock) =>
    Command<GetTariffSnapshot>(get =>
        Sender.Tell(new CurrentTariff(get.TariffId, State.Current(get.TariffId))));
```

A singleton has no entity id, so its whole persistence id is `tariff-book`. The context's serializer id is 9104.

### Wiring the singleton and its proxy

Singleton and proxy are registered separately:

```csharp
// File: src/Tariffs/Ohmline.Tariffs.Actors/TariffsAkkaExtensions.cs @ ch12-s08
public AkkaConfigurationBuilder AddTariffsContext()
{
    var options = new ClusterSingletonOptions
    {
        Role = ClusterRoles.Charging,
        // Like an entity's hand-off: the book stops after what it is already writing.
        TerminationMessage = Stop.Instance,
    };
    return akka
        .WithCustomSerializer(
            TariffsSerializer.Name,
            TariffsSerializer.BoundTypes,
            system => new TariffsSerializer(system))
        .WithSingleton<TariffBookActor>(
            TariffBookActor.Name,
            (_, _, resolver) => resolver.Props<TariffBookActor>(),
            options,
            createProxyToo: false)
        .WithSingletonProxy<TariffBookProxy>(TariffBookActor.Name, options);
}
```

The proxy's key, `TariffBookProxy`, lives in `Ohmline.Tariffs.Contracts`, so `TariffBookCatalog`, which implements the Charging API's `ITariffCatalog`, asks the book without referencing the Tariffs actors. `TariffEndpoints` adds `POST /tariffs` and `GET /tariffs/{id}`:

```text
$ curl -i -X POST localhost:5180/tariffs -H 'Content-Type: application/json' -d '{"tariffId":"slc-standard","currency":"USD","timeZoneId":"America/Denver","components":[{"kind":"energy-rate","price":0.42},{"kind":"session-fee","price":1.00},{"kind":"idle-fee","price":0.40,"graceMinutes":10}]}'
HTTP/1.1 202 Accepted
Location: /tariffs/slc-standard

{"version":1}
$ (publish again with a night band) -> {"version":2}
$ (timeZoneId "Mars/Olympus")
{..."status":409,"detail":"The tariff is not valid: Time zone must be an IANA time zone like America/Denver, not 'Mars/Olympus'.","code":"invalid-tariff",...}
```

A session started now copies version 2 at the edge, before `StartSession` is sent: the session never asks another aggregate anything, and its own journal holds the prices it is billed by.

> **Try it**
>
> ```bash
> git checkout ch12-s08
> git diff ch12-s07 ch12-s08 --stat
> git diff ch12-s07 ch12-s08 -- src/Tariffs/Ohmline.Tariffs.Actors
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `49 files changed, 1513 insertions(+), 51 deletions(-)`. The tests report `total: 1469`, `failed: 0`, with `TariffBookTests`, `TariffBookActorTests` and `TariffEndpointsTests` among the new ones.

## 12.9 Testing sharding locally with Akka.Hosting.TestKit

### A cluster of one inside a test

Only running the wiring catches mistakes such as a region under the wrong key. `Akka.Hosting.TestKit` starts a real generic host in an xUnit v3 test; `PersistenceTestKit` adds section 11.8's scriptable journal. In `tests/Ohmline.Node.Tests` (tag `ch12-s09`), a base class mirrors `Program.cs`:

```csharp
// File: tests/Ohmline.Node.Tests/ShardedNode.cs @ ch12-s09
protected override void ConfigureAkka(
    AkkaConfigurationBuilder builder, IServiceProvider provider)
{
    base.ConfigureAkka(builder, provider); // The test journal and snapshot store.
    var settings = new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Akka:Remote:Hostname"] = "localhost",
            ["Akka:Remote:Port"] = "0", // Any free port: test classes run in parallel.
        })
        .Build();
    builder
        .WithOhmlineCluster(settings, new Development())
        .AddChargingContext()
        .AddSiteEnergyContext()
        .AddDriverAccountsContext()
        .AddTariffsContext();
}
```

`BeforeTestStart` waits until the member is `Up`; tests then ask regions through `ActorRegistry.GetAsync<TKey>`.

`NodeClusterTests` asserts section 12.1's settings; `RegionTests` uses the regions and singleton proxy. Its fifth test fails one write, then asks until a fresh incarnation answers at version 1.

> **Tip:** keep each attempt inside a retry loop shorter than the loop. That fifth test asks with a 10 s timeout inside a 10 s `AwaitAssertAsync`, so one question lost to the dying entity uses the whole window. At the Chapter 12 tags it fails now and then for that reason; a rerun passes.

> **Version note:** `Akka.Hosting.TestKit` must match the other Akka packages (1.5.76); [1.5.68 or later](https://github.com/akkadotnet/Akka.Hosting/releases/tag/1.5.68) is needed for parallel xUnit v3 runs.

> **Try it**
>
> ```bash
> git checkout ch12-s09
> git diff ch12-s08 ch12-s09 --stat
> dotnet test --project tests/Ohmline.Node.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `7 files changed, 302 insertions(+)`. The solution reports `total: 1476`, `failed: 0`; the seven new tests are `NodeClusterTests` (2) and `RegionTests` (5).

## 12.10 Postgres and a multi-node cluster on your laptop with Aspire

### The AppHost

Aspire's **AppHost** declares resources (containers, projects, databases) and starts them with one command, behind a dashboard. `src/Ohmline.AppHost` (tag `ch12-s10`) is a plain `Microsoft.NET.Sdk` project with three `Aspire.Hosting` packages at 17.0.1 (`AppHost`, `Dotnet`, `PostgreSQL`):

```csharp
// File: src/Ohmline.AppHost/AppHost.cs @ ch12-s10
using System.Globalization;
using Aspire.Hosting.Dotnet;

// Ohmline on a laptop: PostgreSQL 19 and a cluster of three nodes (section 12.10).
var builder = DistributedApplication.CreateBuilder(args);

var postgres = builder.AddPostgres("postgres").WithImageTag("19");
var ohmline = postgres.AddDatabase("ohmline");

// The first node is the seed: it listens for Akka.Remote on a port fixed here, and every node,
// itself included, names that address as its seed. The seed joins itself and forms the
// cluster; the others join through it, once it is healthy (an Up member, and the journal's
// tables made). A node is a resource of its own because a replica made with WithReplicas gets
// its remoting port only at run time, and a static seed must be known in advance (ADR 0010).
var seed = Node("node", 0).WaitFor(ohmline);
Node("node-2", 1).WaitFor(seed);
Node("node-3", 2).WaitFor(seed);

builder.Build().Run();

IResourceBuilder<DotnetProjectResource> Node(string name, int index) =>
    builder.AddDotnetProject(
            name, "../Ohmline.Node/Ohmline.Node.csproj",
            o => o.ExcludeLaunchProfile = true)
        .WithHttpEndpoint(port: 5180 + index, name: "http")
        .WithHttpHealthCheck("/health")
        .WithEnvironment("ASPNETCORE_ENVIRONMENT", "Development")
        .WithEnvironment("Akka__Remote__Port", Port(4053 + index))
        .WithEnvironment("Akka__Cluster__SeedNodes__0", "akka.tcp://ohmline@localhost:4053")
        .WithReference(ohmline);

static string Port(int port) => port.ToString(CultureInfo.InvariantCulture);
```

`ExcludeLaunchProfile = true` ignores the launch profile's fixed port. The topology:

```mermaid
flowchart LR
    postgres[(postgres 19: ohmline)]
    node[node: HTTP 5180, remoting 4053, seed]
    node2[node-2: HTTP 5181, remoting 4054]
    node3[node-3: HTTP 5182, remoting 4055]
    node -- journal --> postgres
    node2 -- journal --> postgres
    node3 -- journal --> postgres
    node2 -. joins through .-> node
    node3 -. joins through .-> node
```

Nodes join through a **static seed**, because [Akka.Aspire's bootstrap](https://www.nuget.org/packages/Akka.Aspire.Hosting) needs a discovery backend (Redis or Azure Table Storage, short of Kubernetes) outside Ohmline's approved packages (ADR 0010). Chapter 21 moves to Kubernetes discovery.

A restarted node reuses its predecessor's address, so Akka.NET peers could drop it; [1.5.76 fixes that](https://github.com/akkadotnet/akka.net/releases/tag/1.5.76).

Nodes starting together on an empty database would all run `autoInitialize`, and PostgreSQL refuses all but one (`23505: duplicate key value`), so `node-2` and `node-3` wait for a healthy `node`.

### The node on PostgreSQL

The node picks its journal by `ConnectionStrings:ohmline`, which `WithReference(ohmline)` sets:

```csharp
// File: src/Ohmline.Node/JournalExtensions.cs @ ch12-s10
var (connectionString, provider) = configuration.GetConnectionString("ohmline") is
    { } postgres
    ? (postgres, ProviderName.PostgreSQL15)
    : (configuration.GetConnectionString("journal")
        ?? throw new InvalidOperationException(
            "Neither ConnectionStrings:ohmline nor ConnectionStrings:journal is " +
            "set. In Development, appsettings.Development.json sets the second."),
        ProviderName.SQLiteMS);
```

PostgreSQL 19 accepts Linq2Db's PostgreSQL 15 dialect. The node references `Npgsql` 11.0.0 itself, because the journal plugin does not bring the driver. `src/Ohmline.ServiceDefaults` adds health checks, service discovery and HTTP resilience. `/alive` checks only the process; `/health` runs every check, including the one `WaitFor(seed)` needs: the node is an `Up` member (`WithAkkaClusterReadinessCheck()`).

> **Version note:** up to Aspire 13.6 an AppHost was built on the `Aspire.AppHost.Sdk` MSBuild SDK, which referenced `Aspire.Hosting.AppHost` implicitly (pinning it in `Directory.Packages.props` failed with NU1009), and each project resource was a `ProjectReference` that generated a class for `AddProject<T>`. [Aspire 17](https://aspire.dev/whats-new/aspire-17/) makes that SDK obsolete (warning ASPIRE012) and `AddProject<T>` obsolete in favour of `AddDotnetProject` from `Aspire.Hosting.Dotnet`, and [only the latest Aspire release is supported](https://aspire.dev/support/): 13.6's support ended on 2026-11-18. The AppHost keeps `<AspireUseCliBundle>true</AspireUseCliBundle>`, because a C# AppHost requires the Aspire CLI bundle and [any other value is error ASPIRE013](https://aspire.dev/diagnostics/aspire013/). An older Aspire CLI moves to 17 with `aspire update --self`.

A charge point registered through `node-3`, reserved through `node-2` and read through `node` answers version 2, wherever its shard lives. The journal, with a published tariff:

```text
      persistence_id       | sequence_number |              manifest               | identifier
---------------------------+-----------------+-------------------------------------+------------
 charge-point-OHM-SLC-0042 |               1 | charging.charge-point-registered.v1 |       9101
 charge-point-OHM-SLC-0042 |               2 | charging.connector-reserved.v1      |       9101
 tariff-book               |               1 | tariffs.tariff-published.v1         |       9104
```

> **Try it**
>
> ```bash
> git checkout ch12-s10
> git diff ch12-s09 ch12-s10 --stat
> export DOCKER_HOST=unix:///run/user/$(id -u)/podman/podman.sock
> dotnet run --project src/Ohmline.AppHost
> curl localhost:5182/health
> ```
>
> The diff shows `12 files changed, 247 insertions(+), 14 deletions(-)`. All three nodes answer `Healthy` on `/health` and `/alive`. `dotnet test --solution Ohmline.slnx` still reports `total: 1476`; the AppHost gets system tests in section 16.9.

## 12.11 Integration tests against real Postgres

These tests check that a new process on the same database brings every aggregate back. `Testcontainers.PostgreSql` 4.17.0 starts a container, and `Testcontainers.XunitV3` shares it as an assembly fixture:

```csharp
// File: tests/Ohmline.IntegrationTests/PostgresFixture.cs @ ch12-s11
[assembly: AssemblyFixture(typeof(Ohmline.IntegrationTests.PostgresFixture))]
// ...
public sealed class PostgresFixture(IMessageSink sink)
    : ContainerFixture<PostgreSqlBuilder, PostgreSqlContainer>(sink)
{
    protected override PostgreSqlBuilder Configure() =>
        new PostgreSqlBuilder("postgres:19-alpine").WithDatabase("ohmline");
// ...
```

`WebApplicationFactory<Program>` (`Microsoft.AspNetCore.Mvc.Testing`) runs the node in memory; `Program.cs` ends with `public partial class Program;` so that tests can name it:

```csharp
// File: tests/Ohmline.IntegrationTests/OhmlineNode.cs @ ch12-s11
public sealed class OhmlineNode(PostgresFixture postgres) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) =>
        builder
            .UseEnvironment("Development")
            .UseSetting("ConnectionStrings:ohmline", postgres.ConnectionString)
            .UseSetting("Akka:Remote:Port", "0");
}
```

Disposing the factory runs coordinated shutdown; a second factory is the restarted node:

```csharp
// File: tests/Ohmline.IntegrationTests/RestartSurvivalTests.cs @ ch12-s11
[Fact]
public async Task Given_a_reservation_when_the_node_restarts_then_it_is_still_there()
{
    var chargePoint = Chargers.Next();
    await using (var before = new OhmlineNode(postgres))
    {
        var http = before.CreateClient();
        await http.PostAsJsonAsync("/charge-points", Chargers.Registration(chargePoint), Ct);
        await http.PostAsJsonAsync(
            $"/charge-points/{chargePoint}/connectors/1/reservations",
            Chargers.Reservation(),
            Ct);
    }

    await using var after = new OhmlineNode(postgres);
    var status = await after.CreateClient()
        .GetFromJsonAsync<Status>($"/charge-points/{chargePoint}", Ct);

    status.ShouldNotBeNull().Version.ShouldBe(2);
    status.Connectors[0].State.ShouldBe("reserved");
    status.Connectors[0].ReservedFor.ShouldBe("04A2B3C4D5E6F7");
}
```

A second test repeats one `Idempotency-Key` after the restart and gets the same version.

Every class joins one xUnit collection, `PostgresFixture.OneNodeAtATime`, so no two nodes race in `autoInitialize`; `DisableTestParallelization` is an error in xUnit v3 4.0.3 (CS0619). `[Trait("Category", "Integration")]` lets section 9.1's fast loop skip them.

> **Note:** with Podman, set `DOCKER_HOST` to its socket and run `systemctl --user enable --now podman.socket`. Ryuk, Testcontainers' reaper, worked rootless where the sample was verified; the [Testcontainers for .NET documentation](https://dotnet.testcontainers.org/) does not cover Podman, so if Ryuk fails, its [configuration page](https://dotnet.testcontainers.org/custom_configuration/) lists the settings to try (`TESTCONTAINERS_RYUK_DISABLED`, `TESTCONTAINERS_RYUK_CONTAINER_PRIVILEGED` and others).

> **Try it**
>
> ```bash
> git checkout ch12-s11
> git diff ch12-s10 ch12-s11 --stat
> export DOCKER_HOST=unix:///run/user/$(id -u)/podman/podman.sock
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `11 files changed, 255 insertions(+)`. The tests report `total: 1481`, `failed: 0`; the five integration tests run in about 14 s, the container's start included.

## Summary

- A cluster keeps one writer per aggregate only while its members agree on membership. The split-brain resolver turns "unreachable" into "down" (keep-majority after 20 s); when the guarantee's assumptions break, the journal's sequence numbers are the last defence.
- A shard region is the repository of an actor system: a command naming an aggregate reaches its one entity on whichever node hosts its shard. Loading is recovery, saving is persisting, and nothing holds an actor reference to an aggregate.
- Type names, persistence id formats, entity id forms, the shard count and the state store mode are durable names that never change on a live system.
- The domain factory decides whether an aggregate exists; the actor factory, run by the container, only builds an incarnation.
- Entities are stopped by their shard with an ordinary stop message that waits behind a write in flight; remember-entities is for processes that must run unasked, not for aggregates.
- Application services stay thin: fields to value objects, a command, an `Ask` with a timeout, and an exhaustive switch to 202, 409, 422, 404 or 504.
- An `Idempotency-Key` becomes the command id, and a window of recent ids, rebuilt from events and kept in snapshots, answers a retry with its first answer.
- Uniqueness across aggregates becomes local when the unique value is an aggregate's identity, and a rarely written Knowledge Level fits a persistent cluster singleton that sessions copy from.

## DDD canon covered

Repositories; Factories; Application Services; Idempotency and delivery semantics; Eventual consistency and UX; Large-scale structure (Knowledge Level); Invariants; Aggregates and Vernon's 4 rules; Aggregate = sharded persistent actor; Shard region as repository; Message extractor; Passivation; Remember-entities; Split-brain resolver and the single-writer guarantee; Serialization strategy and serializer IDs; Anti-pattern catalog.

## Exercises

1. **Reflect.** Compare the tariff book singleton with a `tariff` region keyed by tariff id, and with tariffs replicated to every node through Distributed Data. Weigh availability during a hand-over, the read on every session start, whether "the published tariffs" stays one consistent thing, and the moving parts each choice adds.
2. **Reflect.** A mobile client on a poor connection may queue a command and retry it hours later, but the window holds 256 ids. Choose between a count-based window, a time-based one, and natural idempotency for late duplicates, weighing snapshot size, which commands are not naturally idempotent, and what a too-late retry costs a driver.
3. **Extend.** Starting from `ch12-s08`, find out what `POST /sessions` returns when the tariff book does not answer in time, and make it a 504 like every other timeout. Start at `TariffBookCatalog.CurrentAsync` and `SessionEndpoints.StartAsync`; it works when a test in `Ohmline.Charging.Api.Tests` with a silent probe behind `TariffBookProxy` sees status 504.
4. **Extend.** Starting from `ch12-s06`, add a test to `IdempotencyTests` for the limit section 12.6 admits: a reservation rejected because another token has reserved the connector, sent again with the same command id after that reservation is cancelled, is accepted. It works when the first answer is a `CommandRejected` and the second a `CommandAccepted`.
5. **Break it.** At `ch12-s02`, set `EntityMessageExtractor.NumberOfShards` to 50 and run `EntityMessageExtractorTests`. Expect `Given_any_entity_id_then_its_shard_is_one_of_100` to fail, and the pinned shard of `OHM-SLC-0042` to move from `67` to `17` while `OHM-SLC-0043` and `slc-depot` stay put: in a rolling update, some aggregates would live in two places and others would not.
6. **Break it.** At `ch12-s06`, delete the `_recent.Record(...)` line from `DeciderActor.Replay` and run `IdempotencyTests`. Expect `Given_its_events_in_the_journal_when_sent_again_then_it_changes_nothing` to fail with `CommandAccepted(4)` instead of `CommandAccepted(2)`: the new incarnation has forgotten the id and reserves again. Explain why the snapshot test still passes.

## Further reading

- Eric Evans, [*Domain-Driven Design: Tackling Complexity in the Heart of Software*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (Addison-Wesley, 2003); author's page: [domainlanguage.com/ddd](https://www.domainlanguage.com/ddd/). Chapter 6, "The Life Cycle of a Domain Object", for repositories and factories; chapter 4, "Isolating the Domain" (section "Layered Architecture"), for the thin application layer; chapter 16, "Large-Scale Structure" (section "Knowledge Level"), for the Knowledge Level. His free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015) summarizes the same patterns.
- Vaughn Vernon, [*Implementing Domain-Driven Design*](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) (Addison-Wesley, 2013). Chapter 12, "Repositories", and chapter 14, "Application", repositories and application services from the object-relational side this chapter departs from; chapter 10, "Aggregates", for the rules of aggregate design, first published as ["Effective Aggregate Design"](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf) (2011).
- Vaughn Vernon, [*Reactive Messaging Patterns with the Actor Model: Applications and Integration in Scala and Akka*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (Addison-Wesley, 2015). The Idempotent Receiver (chapter 9, "Message Endpoints", p. 382) and Guaranteed Delivery (chapter 5, "Messaging Channels", p. 175), with actors.
- Pat Helland, ["Life beyond Distributed Transactions: an Apostate's Opinion"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007). Entities keyed by a unique value (sections 1 and 2), one atomic writer each, and messages that must be idempotent (section 5, "Activities: Coping with Messy Messages").
- Akka.NET, [*Cluster Sharding*](https://getakka.net/articles/clustering/cluster-sharding.html) (2026). Regions, shards, the coordinator, passivation, remember-entities and state store modes.
- Akka.NET, [*Split Brain Resolver*](https://getakka.net/articles/clustering/split-brain-resolver.html) (2026). The strategies, `stable-after`, `down-all-when-unstable` and failover timing.
- Akka.NET, [*Akka.Hosting*](https://github.com/akkadotnet/Akka.Hosting) (2026). `WithShardRegion`, `WithSingleton`, `IRequiredActor<T>`, dependency injection into actors and the hosting test kit; the singleton methods are documented in the [Akka.Cluster.Hosting README](https://github.com/akkadotnet/Akka.Hosting/blob/dev/src/Akka.Cluster.Hosting/README.md).
- Aaron Stannard (Petabridge), [*Improving Messaging Safety with Time-to-Live Values (TTLs) and Expiring Messages*](https://petabridge.com/blog/akkadotnet-expiring-messages/) (2026). Why a request whose `Ask` timed out is still waiting in the recipient's mailbox, and a deadline on the message that lets the recipient skip work nobody waits for: the other side of section 12.5's 504.
- [Testcontainers for .NET](https://dotnet.testcontainers.org/) (2026). Containers as test fixtures, and [the settings for Ryuk](https://dotnet.testcontainers.org/custom_configuration/).
