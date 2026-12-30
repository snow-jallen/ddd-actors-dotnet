# Chapter 2. Actors from First Principles

> **In this chapter you will:**
>
> - reproduce a double-booked connector deterministically with a `Barrier`, and fix it with a lock and then with a mailbox;
> - build `Mailbox<TMessage>`, a reply address, an `AskAsync` with a mandatory timeout and a restarting supervisor in about 200 lines of plain C#;
> - write the same connector as an Akka.NET `ReceiveActor` and test it with the TestKit;
> - model a charger's lifecycle with `Become`, `Stash` and a keyed heartbeat timer;
> - choose between `PipeTo` and `ReceiveAsync` for I/O, and between `Resume`, `Restart` and `Escalate` for failures;
> - host an actor in ASP.NET Core with Akka.Hosting and watch coordinated shutdown run when the host stops.

> **Starting point:** `ch01-s07`, the empty workbench from section 1.7.
>
> ```bash
> git checkout ch01-s07
> ```

::: story

## The story: Which one do I void?

I had spent the weekend after that first Friday looking for something small. Kevin had asked for one thing he could read all of, and run, and break, and by Sunday night I had a page of candidates on the kitchen table. Every one of them needed all the others before it would do anything.

On Monday morning, the day before Nicole put on the vest, Sam found it for me without trying to.

The tickets Sam can't answer live on the left-hand side of the support desk. That morning two receipts lay in the middle of the desk, side by side, with a pen across both, and Kevin and I had been sent for. He and I had never walked anywhere together. I spent the length of the floor failing to think of something to say that wasn't about his laptop and my build.

"Same connector," Sam said. "`OHM-SLC-0042/1` at `slc-depot`. Same minute, 17:58 on Friday. One driver tapped a card on the charger. The other pressed 'Start charging' in the app. Which one do I void?"

Kevin had brought his laptop and was already in a log. "They both went to the prototype."

I knew the prototype as a repository with Kevin's name all through it. What I hadn't known, until Doug walked me past it on Thursday, was that you could put a hand on it: a mini PC on a shelf in the depot's electrical room, with a strip of tape across its case and TEMPORARY printed on the tape in marker. I had wondered who at the depot wrote such careful capitals. Five months before, Kevin had built the depot a charger status service. It took him two weeks, and he meant it to last a few more. It kept each connector as an object in memory, fed the board in the depot office and answered the driver app, all from that shelf.

"The temporary one," Sam said. "Five months."

"It was temporary when I wrote that."

So that was whose capitals they were.

He read us the log. The card had come first and the app a few milliseconds behind it. "Each one checked the connector was free, waited 40 ms on the token service and recorded a session. And they'd both checked before either of them recorded."

Both drivers had been told "Charging started". One car was plugged in. The system kept one session, whichever was written last, and that was the app's.

"The app's driver was still crossing the car park," Sam said. "She got to the charger and found a car on the cable and a man putting his card away. So the one your system kept is the one that didn't happen." Sam took the pen off the receipts and wrote VOID across the app's.

I thought about her standing at that charger with a phone in her hand that said "Charging started", looking at somebody else's car.

"It's the depot again," I said. "Smaller."

"It's forty milliseconds of token service." But he didn't scroll away from it.

He sat down at the end of Sam's desk, very straight, and started to type. I write APIs. An API is a polite thing: somebody asks and it answers, and if two people ask in the same instant you assume that somebody further down has thought about that. Kevin was the somebody further down. Before Sam had finished the next phone call he had a test that held each driver inside the token check until the other one arrived, and both starts succeeded. He ran it again, and they both succeeded again.

Sam watched it go red twice. "On Friday it went wrong once. You've got it to go wrong every time. And that's better."

"Much," Kevin said.

The fix took him ten minutes. One lock around the check, the token call and the write, and after that exactly one start, on every run. It would be on the mini PC that night, he said. I watched it go green and had the feeling I'd had on Friday at noon, when his patch went out to every site: that he would be finished before I had started. On Friday I had waited for Linda to tell him it was the wrong kind of fix, and she had called it a good patch. Linda wasn't at the support desk.

"What does the lock do while that call is slow?" I said. "Not 40 ms. Four seconds."

"It's held. Everything for that connector waits behind it, on a service that isn't ours." He could have stopped there and left me my point. "And it's a lock in one process. The day somebody runs a second copy there are two locks, and Sam gets two receipts."

"Is somebody going to run a second copy?" Sam asked.

"Nobody was going to run the first one for five months."

He turned his chair around to face me. "I said show me on something small. One connector, two drivers. Show me here."

I hadn't expected to be asked at somebody else's desk, with the phones going and Sam holding a voided receipt. I talked too fast. "No lock. Nothing touches the connector except one loop. A request leaves a message in a queue and goes away, and the loop takes them one at a time. We write it by hand, so there's nothing in it you can't read. It goes in a folder called `learn`, and nothing in it ships. Give it this week."

"A week. On code we throw away."

"One of the twelve. I know."

I wanted him to say yes. I would have settled for a nod. He looked at the two receipts, and then at his green test, and I could see him naming another one.

"Fifty drivers at once, on yours. If two of them start, we stop, and the lock is the design."

:::

## 2.1 Shared mutable state: double-booking a connector

This chapter's code lives in `learn/` projects, not in the product. The prototype's in-memory connector has one invariant: it hosts at most one session.

```csharp
// File: learn/Ch02.ActorsByHand/RacyConnector.cs @ ch02-s01
public sealed class RacyConnector(string connectorId, Func<string, bool> authorize)
{
    public string ConnectorId { get; } = connectorId;

    public string? ActiveSession { get; private set; }

    public bool TryStartSession(string sessionId, string tokenUid)
    {
        if (ActiveSession is not null)
            return false;

        // Another thread can pass the check above while this one waits for the token service.
        if (!authorize(tokenUid))
            return false;

        ActiveSession = sessionId;
        return true;
    }
    // ...
}
```

The class is correct until two threads are inside `TryStartSession` at once:

```mermaid
sequenceDiagram
    participant A as Driver A (card)
    participant B as Driver B (app)
    participant C as RacyConnector
    participant T as Token service
    A->>C: TryStartSession(session-a)
    C->>C: ActiveSession is null
    B->>C: TryStartSession(session-b)
    C->>C: ActiveSession is still null
    C->>T: authorize(token-a)
    C->>T: authorize(token-b)
    T-->>C: true
    T-->>C: true
    C->>C: ActiveSession = session-a
    C->>C: ActiveSession = session-b
```

Both checks run before either write, so both drivers get `true`, and the last write wins.

### Making a race deterministic

A test that hopes two threads collide passes most of the time. Here, `authorize` waits on a `Barrier`, which releases nobody until both drivers arrive.

```csharp
// File: learn/Ch02.ActorsByHand.Tests/DoubleBookingTests.cs @ ch02-s01
    [Fact]
    public async Task Given_a_free_racy_connector_when_two_drivers_tap_at_once_then_both_start()
    {
        using var bothChecked = new Barrier(participantCount: 2);
        var connector = new RacyConnector(ConnectorId, _ => WaitForOtherDriver(bothChecked));

        var started = await TwoDriversTapAtOnce(connector.TryStartSession);

        started.ShouldBe([true, true]);
    }
    // ...
    private static bool WaitForOtherDriver(Barrier bothChecked)
    {
        bothChecked.SignalAndWait(MeetingTimeout);
        return true;
    }
```

Now every run double-books. If only one driver gets inside, the `Barrier` gives up after `MeetingTimeout` (one second) and that driver continues.

### The lock fix, and its limits

`LockedConnector` holds one `System.Threading.Lock`, the lock type .NET 9 introduced and the C# `lock` statement recognizes (Microsoft's [`lock` statement reference](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock#guidelines), "Guidelines").

```csharp
// File: learn/Ch02.ActorsByHand/LockedConnector.cs @ ch02-s01
    public bool TryStartSession(string sessionId, string tokenUid)
    {
        lock (_gate)
        {
            if (_activeSession is not null)
                return false;

            if (!authorize(tokenUid))
                return false;

            _activeSession = sessionId;
            return true;
        }
    }
```

Under the same harness the barrier times out and exactly one driver gets `true`. The fix is correct but does not scale:

- **The lock is held across I/O.** A slow token service becomes a queue of blocked threads.
- **Every access must remember the lock,** even the `ActiveSession` getter. Forgetting it once reintroduces the race with no compiler warning.
- **Rules span objects.** The site's power budget involves every connector; locking several in inconsistent order deadlocks.
- **A lock lives in one process.** Two instances behind a load balancer have two locks.

### A first look at xUnit v3 on Microsoft.Testing.Platform

The tests use xUnit v3 4.0.3 and Shouldly 4.3.0, pinned in `Directory.Packages.props`. This file adds them to every `.Tests` project under `learn/`:

```xml
<!-- File: learn/Directory.Build.props @ ch02-s01 -->
<Project>
  <!-- MSBuild uses only the nearest Directory.Build.props, so import the root one explicitly. -->
  <!-- ... -->

  <PropertyGroup>
    <IsPackable>false</IsPackable>
  </PropertyGroup>

  <!-- Learning test projects (named *.Tests) follow the same rules as the projects in tests/. -->
  <PropertyGroup Condition="$(MSBuildProjectName.EndsWith('.Tests'))">
    <!-- xUnit v3 test projects are executables: xUnit generates the entry point. -->
    <OutputType>Exe</OutputType>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>

  <ItemGroup Condition="$(MSBuildProjectName.EndsWith('.Tests'))">
    <PackageReference Include="xunit.v3" />
    <PackageReference Include="Shouldly" />
    <Using Include="Xunit" />
    <Using Include="Shouldly" />
  </ItemGroup>
</Project>
```

The elided `<Import>` finds the root file with `$([MSBuild]::GetPathOfFileAbove(...))`. Microsoft.Testing.Platform (MTP), selected in `global.json`, runs the test executable; under it `dotnet test` must be told what to run, hence `--solution` (Chapter 9).

> **Tip:** the xUnit analyzer rule xUnit1051 is a build error in this repo, because every warning is. Inside a test method, pass `TestContext.Current.CancellationToken` to every call that accepts a token, including `Task.Run`.

> **Try it**
>
> ```bash
> git checkout ch02-s01
> git diff ch01-s07 ch02-s01 --stat
> git diff ch01-s07 ch02-s01 -- learn/Ch02.ActorsByHand
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends with `8 files changed, 170 insertions(+)`. The test run's summary reports `total: 3` and `failed: 0`; the locked test takes about a second because its barrier times out.

## 2.2 A mailbox in sixty lines

An actor enforces ADR 0001's rule: one writer per aggregate. Threads never touch its state; they queue messages in its *mailbox*, and one loop handles them one at a time, so nothing interleaves with a check-then-act. The queue here is a .NET `Channel`:

```csharp
// File: learn/Ch02.ActorsByHand/Mailbox.cs @ ch02-s02
public sealed class Mailbox<TMessage> : IAsyncDisposable
{
    private readonly Channel<TMessage> _channel =
        Channel.CreateUnbounded<TMessage>(new UnboundedChannelOptions { SingleReader = true });
    private readonly Action<TMessage> _handle;
    private readonly Task _loop;

    public Mailbox(Action<TMessage> handle)
    {
        _handle = handle;
        _loop = Task.Run(ProcessMessagesAsync);
    }

    /// <summary>Completes when the mailbox stops, and faults if the handler threw.</summary>
    public Task Completion => _loop;

    /// <summary>Queues the message and returns at once. A stopped mailbox drops it.</summary>
    public void Tell(TMessage message) => _channel.Writer.TryWrite(message);
```

The handler is synchronous, so each message finishes before the next is read.

```csharp
// File: learn/Ch02.ActorsByHand/Mailbox.cs @ ch02-s02
    private async Task ProcessMessagesAsync()
    {
        try
        {
            await foreach (var message in _channel.Reader.ReadAllAsync())
                _handle(message);
        }
        catch (Exception exception)
        {
            _channel.Writer.TryComplete(exception);
            throw;
        }
    }

    /// <summary>Stops accepting messages, processes those already queued, then stops.</summary>
    public async ValueTask DisposeAsync()
    {
        _channel.Writer.TryComplete();
        await _loop.ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
    }
}
```

If the handler throws, `Completion` faults and later tells are dropped (section 2.4).

### The connector as an actor

Messages cross threads, so they should be immutable. A positional record's init-only properties protect only shallowly: a sender can still change a `List<T>` inside while the actor reads it (*mutable messages* in Appendix C). Keep fields to strings, numbers, other records and immutable collections.

```csharp
// File: learn/Ch02.ActorsByHand/ConnectorMessage.cs @ ch02-s02
public abstract record ConnectorMessage;

public sealed record StartSession(string SessionId, string TokenUid) : ConnectorMessage;

public sealed record EndSession(string SessionId) : ConnectorMessage;
```

`ConnectorActor` owns a mailbox; its `Start` is the racy logic, unlocked, publishing each outcome as an event through a callback.

```csharp
// File: learn/Ch02.ActorsByHand/ConnectorActor.cs @ ch02-s02
    private void Start(StartSession start)
    {
        if (_activeSession is not null)
        {
            _publish(new SessionRejected(
                ConnectorId, start.SessionId, RejectionReason.ConnectorOccupied));
            return;
        }

        if (!_authorize(start.TokenUid))
        {
            _publish(new SessionRejected(
                ConnectorId, start.SessionId, RejectionReason.TokenNotAuthorized));
            return;
        }

        _activeSession = start.SessionId;
        _publish(new SessionStarted(ConnectorId, start.SessionId));
    }
```

Its `Handle` method dispatches each message with a `switch` whose `default` arm throws, because `ConnectorMessage` is not a closed hierarchy (section 3.4). Two simultaneous requests now run like this:

```mermaid
sequenceDiagram
    participant A as Driver A (card)
    participant B as Driver B (app)
    participant M as Mailbox
    participant C as ConnectorActor
    A->>M: Tell(StartSession session-a)
    B->>M: Tell(StartSession session-b)
    M->>C: StartSession session-a
    C->>C: free, authorized: _activeSession = session-a
    C-->>A: SessionStarted (published)
    M->>C: StartSession session-b
    C->>C: occupied
    C-->>B: SessionRejected ConnectorOccupied (published)
```

In `ConnectorActorTests`, fifty threads telling `StartSession` get one start and 49 rejections.

### What the mailbox costs

- **The token check still blocks the actor**, but only this connector waits.
- **The mailbox is unbounded.** A flood of tells can exhaust memory; a bounded channel adds back-pressure but blocks senders or drops messages.
- **The caller of `Tell` learns nothing directly.** Section 2.3 adds replies.

> **Try it**
>
> ```bash
> git checkout ch02-s02
> git diff ch02-s01 ch02-s02 --stat
> git diff ch02-s01 ch02-s02 -- learn/Ch02.ActorsByHand
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `6 files changed, 235 insertions(+)`, and the run reports `total: 7`, `failed: 0`.

## 2.3 Tell, don't ask: reply addresses and futures

The live board in the depot office shows each connector's status, but `Tell` returns nothing and the connector does not know who is asking. A message that expects an answer carries the address to send it to: Hohpe and Woolf's [*Return Address*](https://www.enterpriseintegrationpatterns.com/patterns/messaging/ReturnAddress.html) pattern (*Enterprise Integration Patterns*, 2003, ch. 5 "Message Construction"); Vernon's [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (2015, ch. 6 "Message Construction", section "Return Address") applies it to actors. By hand, an address is anything you can tell (`ICanTell<TMessage>`), and a reply address is a delegate:

```csharp
// File: learn/Ch02.ActorsByHand/ReplyTo.cs @ ch02-s03
public delegate void ReplyTo<in TReply>(TReply reply);
```

`GetStatus(ReplyTo<ConnectorStatus> ReplyTo)` carries one, and the connector's handler calls it:

```csharp
// File: learn/Ch02.ActorsByHand/ConnectorActor.cs @ ch02-s03
            case GetStatus get:
                get.ReplyTo(new ConnectorStatus(ConnectorId, _activeSession));
                break;
```

Between actors, the address is another mailbox's `Tell`, as in `new GetStatus(ReplyTo: statusBoard.Tell)`, and nobody waits.

### Asking from outside

An HTTP endpoint or a test has no mailbox, so it needs a *future*: a `Task` that completes with the reply.

```csharp
// File: learn/Ch02.ActorsByHand/AskExtensions.cs @ ch02-s03
    public static async Task<TReply> AskAsync<TMessage, TReply>(
        this ICanTell<TMessage> actor,
        Func<ReplyTo<TReply>, TMessage> createMessage,
        TimeSpan timeout,
        CancellationToken cancellationToken = default)
    {
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(timeout, TimeSpan.Zero);

        // Without RunContinuationsAsynchronously the asker's code after the await would run on
        // the actor's loop, inside the actor's turn.
        var reply = new TaskCompletionSource<TReply>(
            TaskCreationOptions.RunContinuationsAsynchronously);

        using var timeoutSource =
            CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutSource.CancelAfter(timeout);
        using var registration = timeoutSource.Token.Register(() =>
        {
            if (cancellationToken.IsCancellationRequested)
                reply.TrySetCanceled(cancellationToken);
            else
                reply.TrySetException(new TimeoutException($"No reply within {timeout}."));
        });

        // A reply that arrives after the timeout finds the task completed and is dropped.
        actor.Tell(createMessage(answer => reply.TrySetResult(answer)));
        return await reply.Task;
    }
```

The timeout is mandatory, because an actor can be busy, stopped, or never answer. The guard refuses zero and `Timeout.InfiniteTimeSpan`.

Typing the lambda's parameter lets C# infer both type arguments:

```csharp
// File: learn/Ch02.ActorsByHand.Tests/ReplyAndAskTests.cs @ ch02-s03
        var status = await connector.AskAsync(
            (ReplyTo<ConnectorStatus> replyTo) => new GetStatus(replyTo),
            AskTimeout,
            TestContext.Current.CancellationToken);
```

> **Version note:** `AskAsync` is a classic `this` extension method. Written as a C# 14 extension block on SDK 11.0.100, `connector.AskAsync<ConnectorStatus>(...)` fails with CS1061, because once you supply one type argument you must supply all of them.

### Why fire-and-forget is the default

An ask waits for everything ahead of it in the mailbox: a `GetStatus` behind a slow `StartSession` can throw `TimeoutException`.

An actor that awaits an answer during its turn stalls its own mailbox, and its askers time out in turn (*Ask chains* in Appendix C). Between actors, tell; keep asks at the edges.

> **Try it**
>
> ```bash
> git checkout ch02-s03
> git diff ch02-s02 ch02-s03 --stat
> git diff ch02-s02 ch02-s03 -- learn/Ch02.ActorsByHand
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `7 files changed, 135 insertions(+), 2 deletions(-)`, and the run reports `total: 12`, `failed: 0`.

## 2.4 Let it crash: supervision and addresses by hand

Anything an actor calls during its turn fails inside the actor: a throwing event subscriber ends the mailbox loop, and later tells are silently dropped. Akka.NET avoids this: its subscribers receive messages instead.

Wrapping every call in `try`/`catch` spreads recovery code, and after an unexpected exception the state may be incoherent. [Joe Armstrong's Erlang thesis](https://erlang.org/download/armstrong_thesis_2003.pdf) (2003) instead lets the failing process die and its watcher, the *supervisor*, decide what to do: "let some other process fix the error" and "let it crash" (ch. 4 "Programming Techniques", sections 4.3 "Error handling philosophy" and 4.4 "Let it crash", pp. 104–107).

### A supervisor by hand

`Supervisor` holds one child and is the stable address callers keep. When the child's `Completion` faults, it creates a new child:

```csharp
// File: learn/Ch02.ActorsByHand/Supervisor.cs @ ch02-s04
    public void Tell(ConnectorMessage message) => Volatile.Read(ref _child).Tell(message);

    private async Task SuperviseAsync()
    {
        while (true)
        {
            try
            {
                await _child.Completion;
                return; // The child stopped because it was disposed, not because it crashed.
            }
            catch (Exception exception)
            {
                Volatile.Write(ref _child, _createChild());
                ChildRestarted?.Invoke(exception);
            }
        }
    }
```

A test crashes an occupied connector with a subscriber that throws:

```csharp
// File: learn/Ch02.ActorsByHand.Tests/SupervisionTests.cs @ ch02-s04
        connector.Tell(new StartSession("session-a", "token-a"));
        (await GetStatusAsync(connector, ct)).ActiveSession.ShouldBe("session-a");

        connector.Tell(new StartSession("session-b", "token-b")); // Rejected, and publishing fails.

        (await _restarted.Task.WaitAsync(Timeout, ct)).ShouldBeOfType<InvalidOperationException>();
        // Session A is still charging, but the restarted connector no longer knows about it.
        (await GetStatusAsync(connector, ct)).ActiveSession.ShouldBeNull();
```

A restart reruns the constructor, so state is lost. State that matters must be stored elsewhere; Chapters 10 and 11 use a journal of events.

This supervisor restarts forever, at once, and loses the messages queued behind the failure; section 2.8 adds decision rules and backoff.

### Addresses by identity

`ActorDirectory<TActor>` maps an identity such as `OHM-SLC-0042/1` to its one actor, created on first use.

```csharp
// File: learn/Ch02.ActorsByHand/ActorDirectory.cs @ ch02-s04
public sealed class ActorDirectory<TActor>(Func<string, TActor> createActor) : IAsyncDisposable
    where TActor : IAsyncDisposable
{
    // GetOrAdd may run its factory twice under contention and keep only one result. Storing a
    // Lazy means a losing call creates a cheap wrapper, never a second running actor.
    private readonly ConcurrentDictionary<string, Lazy<TActor>> _actors = new();

    public TActor GetOrCreate(string id) =>
        _actors.GetOrAdd(id, key => new Lazy<TActor>(() => createActor(key))).Value;
    // ...
}
```

Two actors for one connector would double-book again, hence the `Lazy`. The directory is Evans's repository, "the illusion of an in-memory collection of all objects of that aggregate's root type" ([*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), "Repositories", p. 17; [*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 6 "The Life Cycle of a Domain Object"), for actors in one process; Chapter 12's shard region extends it across a cluster.

> **Try it**
>
> ```bash
> git checkout ch02-s04
> git diff ch02-s03 ch02-s04 --stat
> git diff ch02-s03 ch02-s04 -- learn/Ch02.ActorsByHand
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `4 files changed, 183 insertions(+)`, and the run reports `total: 17`, `failed: 0`.

## 2.5 Hello, Akka.NET

Akka.NET, a [.NET port](https://github.com/akkadotnet/akka.net/blob/1.5.76/README.md) of the JVM's Akka, runs many actors on a few threads (its *dispatcher* does this) and adds failure rules, timers, logging, persistence and clustering:

| By hand (sections 2.2 to 2.4) | Akka.NET |
|---|---|
| `Mailbox<TMessage>` and its loop | The actor's mailbox and dispatcher |
| `ConnectorActor.Handle` | `Receive<T>` handlers on a `ReceiveActor` |
| `ICanTell<TMessage>` | `IActorRef` |
| `ReplyTo<T>` in each message | `Sender`, sent with every message |
| `AskAsync` with a timeout | `Ask<T>(message, timeout)` |
| `Supervisor` | The parent and its `SupervisorStrategy` |
| `ActorDirectory<TActor>` | `ActorOf` for children; the shard region (Chapter 12) |

### The connector in Akka.NET

This version uses `Akka` and `Akka.TestKit.Xunit` 1.5.76 and leaves out the token check:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Connectors/AkkaConnectorActor.cs @ ch02-s05
public sealed class AkkaConnectorActor : ReceiveActor
{
    private string? _activeSession;

    public AkkaConnectorActor(string connectorId)
    {
        Receive<StartSession>(start =>
        {
            if (_activeSession is not null)
            {
                Sender.Tell(new SessionRejected(connectorId, start.SessionId));
                return;
            }

            _activeSession = start.SessionId;
            Sender.Tell(new SessionStarted(connectorId, start.SessionId));
        });

        // Handlers are tried in order and the first match wins. An EndSession for any other
        // session matches nothing: Akka.NET treats it as unhandled and sends no reply.
        Receive<EndSession>(end => end.SessionId == _activeSession, end =>
        {
            _activeSession = null;
            Sender.Tell(new SessionEnded(connectorId, end.SessionId));
        });

        Receive<GetStatus>(_ => Sender.Tell(new ConnectorStatus(connectorId, _activeSession)));
    }
    // ...
    public static Props Props(string connectorId) =>
        Akka.Actor.Props.Create(() => new AkkaConnectorActor(connectorId));
}
```

A `ReceiveActor` registers handlers in its constructor, optionally with a predicate. `Sender` is whoever told the current message. `Props` is the recipe from which Akka.NET constructs the actor, and constructs it again on a restart. `ActorOf` creates the actor and returns an `IActorRef` (`Sys` and `TestActor` come from the TestKit, described below):

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Connectors/AkkaConnectorActorTests.cs @ ch02-s05
        var connector = Sys.ActorOf(AkkaConnectorActor.Props(ConnectorId));

        connector.Tell(new StartSession("session-a"), sender: TestActor);

        await ExpectMsgAsync(
            new SessionStarted(ConnectorId, "session-a"),
            cancellationToken: TestContext.Current.CancellationToken);
```

### Akka.Analyzers: never `new` an actor

`new AkkaConnectorActor(...)` has no mailbox, address or parent. `Akka.Analyzers` 0.3.3, which comes with `Akka`, rejects it. The repo keeps such a call inside `#if DEMO_COMPILE_ERRORS` (output wrapped):

```text
$ dotnet build learn/Ch02.AkkaBasics.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
.../Connectors/NeverNewAnActor.cs(7,50): error AK1000: Actors must be instantiated using
`ActorOf` or `ActorOfAsTestActorRef` via a `Props` class.
(https://getakka.net/articles/debugging/rules/AK1000.html)
```

[AK1000](https://getakka.net/articles/debugging/rules/AK1000.html) is an error by default, even without `TreatWarningsAsErrors`.

### The first TestKit tests

`TestKit` gives every test a fresh `ActorSystem` (the runtime that hosts actors), `Sys`, and a `TestActor` that records what it receives. `ExpectMsgAsync` waits up to three seconds by default ([`single-expect-default = 3s`](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka.TestKit/Internal/Reference.conf#L22-L24)) and compares by value. Pass the sender explicitly, `Tell(message, TestActor)`: after an `await` the test may resume on a thread with no implicit sender. `Ask` also needs a timeout:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Connectors/AkkaConnectorActorTests.cs @ ch02-s05
        // Always pass a timeout: Akka.NET's default ask timeout is infinite.
        var status = await connector.Ask<ConnectorStatus>(new GetStatus(), AskTimeout, ct);
```

The effective default `akka.actor.ask-timeout` is `infinite` ([`akka.conf`](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka/Configuration/akka.conf#L128-L129) at 1.5.76). An ask that no handler answers throws `Akka.Actor.AskTimeoutException`, not `System.TimeoutException`, when its timeout expires.

> **Note:** actors in these tests are unnamed. A connector id such as `OHM-SLC-0042/1` contains `/`, which is not allowed in an actor name. Section 2.9 names its actor `charger-twin`.

> **Try it**
>
> ```bash
> git checkout ch02-s05
> git diff ch02-s04 ch02-s05 --stat
> git diff ch02-s04 ch02-s05 -- Directory.Packages.props learn/Ch02.AkkaBasics.Tests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 170 insertions(+)`, and the run reports `total: 22`, `failed: 0`.

## 2.6 Behaviour as state: Become and Stash

The back office keeps a *twin* actor per charge point, holding the device's latest known state. Nothing reliable is known about a reconnecting charger until it sends a *boot notification* with its vendor, model and firmware version.

Instead of checking a status field in every handler, *become* replaces all an actor's handlers at once, so the behaviour *is* the state. In Gul Agha's words, an actor accepting a message "must also compute a replacement behavior" ([*Actors: A Model of Concurrent Computation in Distributed Systems*](https://dspace.mit.edu/handle/1721.1/6952), MIT AI Lab TR 844, 1985, section 3.1.2 "The Behavior of an Actor"). Akka.NET calls it [`Become`](https://getakka.net/articles/actors/receive-actor-api.html#becomeunbecome). The twin has four behaviours:

```mermaid
stateDiagram-v2
    [*] --> Booting
    Booting --> Available: BootNotification (unstash all)
    Available --> Charging: StatusChanged(Charging)
    Available --> Faulted: StatusChanged(Faulted)
    Charging --> Available: StatusChanged(Available)
    Charging --> Faulted: StatusChanged(Faulted)
    Faulted --> Available: StatusChanged(Available)
    Available --> Available: BootNotification
    Charging --> Available: BootNotification
    Faulted --> Available: BootNotification
```

A boot notification while running means the charger restarted.

### The code

`ChargerTwin` gets `Stash` from `IWithStash`; its constructor calls `Booting()`.

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Chargers/ChargerTwin.cs @ ch02-s06
    private void Booting()
    {
        Receive<BootNotification>(boot =>
        {
            _firmwareVersion = boot.FirmwareVersion;
            Become(Available);
            Stash.UnstashAll(); // The stashed messages go back to the front of the mailbox.
        });
        ReceiveAny(_ => Stash.Stash());
    }

    private void Available()
    {
        Receive<StatusChanged>(s => s.Status == ChargerStatus.Charging, _ => Become(Charging));
        Receive<StatusChanged>(s => s.Status == ChargerStatus.Faulted, _ => Become(Faulted));
        ReceiveWhileRunning(ChargerStatus.Available);
    }
```

`Stash.Stash()` sets a message aside, so Booting keeps everything except the boot notification. After `UnstashAll()` the new behaviour handles the stashed messages first, in the order they arrived.

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Chargers/ChargerTwin.cs @ ch02-s06
    private void Faulted()
    {
        // A faulted charger must be repaired (report Available) before it can charge again, so
        // StatusChanged(Charging) has no handler here and goes unhandled.
        Receive<StatusChanged>(s => s.Status == ChargerStatus.Available, _ => Become(Available));
        ReceiveWhileRunning(ChargerStatus.Faulted);
    }

    private void ReceiveWhileRunning(ChargerStatus status)
    {
        Receive<GetStatus>(_ =>
            Sender.Tell(new ChargerStatusReport(_chargePointId, status, _firmwareVersion)));
        // ...
```

Each behaviour passes its own status to `ReceiveWhileRunning`, so status and handlers cannot disagree. A `GetStatus` sent to a booting twin is answered after the boot, normally with `Available`.

### Costs and cautions

- **A stash is memory.** A twin whose charger never boots stashes everything.
- **Unhandled is silent.** The sender of an unmatched message hears nothing, even if that is unintended.
- **Behaviours hide the state from plain tests.** From Chapter 7 on, domain lifecycles live in a state union inside a pure decider; `Become` stays for shell concerns, such as section 2.8's loading.

> **Try it**
>
> ```bash
> git checkout ch02-s06
> git diff ch02-s05 ch02-s06 --stat
> git diff ch02-s05 ch02-s06 -- learn/Ch02.AkkaBasics.Tests/Chargers
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `5 files changed, 205 insertions(+)`, and the run reports `total: 29`, `failed: 0`.

## 2.7 Time inside actors

A charger that loses its network connection sends no goodbye, and the twin keeps reporting `Available` for a charger nobody can use. In OCPP 1.6 a connected charger sends a *heartbeat* "after a configurable time interval", set in the central system's reply to the boot notification ([*Open Charge Point Protocol 1.6*](https://openchargealliance.org/protocols/open-charge-point-protocol/), edition 2, sections 4.6 "Heartbeat" and 6.4 "BootNotification.conf"; over 1.6J's WebSocket transport the spec makes heartbeats optional but advised). After three silent intervals the twin marks the charger offline.

A timer touching the fields from its own thread would bring back section 2.1's race, so time must arrive as a message. `IWithTimers` gives the actor keyed timers that deliver to its own mailbox.

### The watchdog

`ChargerTwin` now takes the heartbeat interval (default one minute) and gains an `Offline` status. Every boot calls `Start`:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Chargers/ChargerTwin.cs @ ch02-s07
    private void Start(BootNotification boot)
    {
        _firmwareVersion = boot.FirmwareVersion;
        _missedHeartbeats = 0;
        // Starting a timer with a key that is already in use replaces the old timer.
        Timers.StartPeriodicTimer(HeartbeatCheckKey, CheckHeartbeat.Instance, _heartbeatInterval);
        Become(Available);
    }

    private sealed record CheckHeartbeat
    {
        public static readonly CheckHeartbeat Instance = new();
    }
```

The timer starts at boot, not in `PreStart` (which runs when the actor starts), where its ticks would only be stashed. `CheckHeartbeat` is private, so other actors cannot forge ticks. The running behaviours share these handlers:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Chargers/ChargerTwin.cs @ ch02-s07
        Receive<Heartbeat>(_ => _missedHeartbeats = 0);
        Receive<CheckHeartbeat>(_ =>
        {
            if (++_missedHeartbeats < MaxMissedHeartbeats)
                return;

            Timers.Cancel(HeartbeatCheckKey);
            Context.Parent.Tell(new ChargerWentOffline(_chargePointId, _missedHeartbeats));
            Become(Offline);
        });
```

Only a new `BootNotification`, not a stray heartbeat, brings an offline twin back.

Akka.NET cancels an actor's timers when it stops. They live in the memory of one actor instance, so a restart or deployment loses pending ticks. A watchdog can tolerate that; a deadline that must fire even when nothing is running must be stored (sections 11.4 and 15.3; Akka.Reminders is Akka.NET's module for durable wake-ups).

### Testing with real time

The tests use a 200 ms interval; `ChildActorOfAsync` makes `TestActor` the twin's parent:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Chargers/ChargerTwinHeartbeatTests.cs @ ch02-s07
        var twin = await ChildActorOfAsync(
            ChargerTwin.Props(ChargePointId, HeartbeatInterval), cancellationToken: ct);

        twin.Tell(Boot);

        await ExpectNoMsgAsync(HeartbeatInterval, ct); // One or two missed: not offline yet.
        await ExpectMsgAsync(new ChargerWentOffline(ChargePointId, 3), cancellationToken: ct);
```

Real time makes tests slow; sections 3.8 (`FakeTimeProvider`) and 15.7 (`TestScheduler`) replace it.

### AK1004: the scheduler that leaks

`LeakyHeartbeatWatchdog.cs` uses the older `Context.System.Scheduler.ScheduleTellRepeatedly(...)`, which nothing cancels when the actor stops or restarts; Akka.Analyzers flags it (output wrapped):

```text
$ dotnet build learn/Ch02.AkkaBasics.Tests -p:DefineConstants=DEMO_COMPILE_ERRORS
...
.../Chargers/LeakyHeartbeatWatchdog.cs(11,9): error AK1004: Usage of ScheduleTellOnce() and
ScheduleTellRepeatedly() inside an Akka actor, especially the variant that does not accept an
ICancelable parameter, can cause memory leak and unnecessary CPU usage if they are not canceled
properly inside PostStop(). Consider implementing the IWithTimers interface and use the
Timers.StartSingleTimer() or Timers.StartPeriodicTimer() instead.
(https://getakka.net/articles/debugging/rules/AK1004.html)
```

[AK1004](https://getakka.net/articles/debugging/rules/AK1004.html) is a warning by default; the repo treats warnings as errors.

> **Try it**
>
> ```bash
> git checkout ch02-s07
> git diff ch02-s06 ch02-s07 --stat
> git diff ch02-s06 ch02-s07 -- learn/Ch02.AkkaBasics.Tests/Chargers/ChargerTwin.cs
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `6 files changed, 163 insertions(+), 10 deletions(-)`, and the run reports `total: 33`, `failed: 0`.

::: story

## The story: A folder called learn

On Friday afternoon I heard Doug's keys in the corridor before I saw him.

"Firmware," he said from the doorway. "The vendor keeps a catalog of the latest version for each model, and I want to know which of mine are behind. The catalog's slow. Some days it isn't there."

He said it to Kevin, and I couldn't complain. It was Doug who had moved him.

By Thursday we had about two hundred lines, written by hand, and Kevin had read every one of them. I had Akka.NET 1.5.76 open, which did everything our two hundred lines did and which he hadn't read. Then Doug came by to see the week's work. He had read the page I owed him, he said, and it was short. I chose to hear that as praise. He described two chargers we had nowhere to put: one that reconnects and can't be asked anything until it has said what it is, and one that drops off the network without a goodbye, while the board goes on calling it available. Kevin asked how many heartbeats he let one miss.

"Type one," Doug said. "The last two rewrites typed all of theirs and never asked me anything, so you're ahead."

Kevin typed three, and said aloud, to the room, that three missed heartbeats was his number and not Doug's. Then he took the framework, on his terms. Every feature would get a test before he believed in it.

So on Friday the firmware got a test. Kevin's first version waited for the catalog inside the actor and then replied. The test passed, and he turned the screen toward Doug, who wasn't interested in the green.

"What's it doing while the catalog takes its time? And the next one who asks it something?"

I sat back to enjoy that. Since Tuesday the one asking had been Kevin, and the one being asked had been me.

By Tuesday afternoon fifty threads had tried to start my connector, and one of them got it. I didn't get a minute with that. I had said at the support desk that it would work, talking too fast, and it had worked. Kevin read the one green line. Then he pointed out that the board in the depot office asked his service what every connector was doing, all day, and that mine could be told things and couldn't be asked.

That was the week. Whatever I got working, he found the next thing it couldn't do, and he was right every time, which I was coming to think was the worst thing about him. He wrote a subscriber that threw an exception, and no test went red: my connector's loop had ended, and everything sent to it afterward was dropped. "It didn't fall over," he said. "It left." So we wrote something to watch the connector and start a new one behind the same address. The new one came up saying it was free, with the first driver's car still on the cable. Kevin went to the box on the whiteboard, and under the sentence and the blank after "Owner:" he wrote that a restarted connector forgets its session.

Now Doug had done it to him, in two sentences, and Kevin took it better than I had. He answered with a test. He held the catalog's reply back and sent the actor a ping, and for 300 ms nothing came.

"Everything waits behind one slow vendor," he said, and wrote the longer version, the one that doesn't wait. When he had it he made the catalog fail on purpose. The screen filled with errors, and under the errors was a line saying that every test had passed.

"That's the vendor," Doug said. "That's the most accurate thing I've seen on this screen."

"It's a catalog I faked."

"And my list?"

"You get a test that says we could make you one."

Doug took that as about what he had expected, and the keys went back down the corridor.

By the middle of the afternoon the sun had come around to Kevin's window, and the charger's actor was running inside a web application. Kevin stopped it and read a line out of its log. "'Host is stopping: draining charger twins.' It says goodbye. That's more than the chargers do." He ran everything we had: 46 tests, none failed. "The runtime I'll take." His eyes went to the box. "Bar that one."

From Kevin that was a yes with a footnote, and I took it. On Monday I couldn't get a nod.

Linda had come in behind us with her roll of paper under her arm, and she was reading the names of the tests down Kevin's screen. "Which rule does the connector actor run?"

I wrote it on the whiteboard, outside the box: a connector hosts at most one session.

"Who at the depot told you that?"

"Nobody," Kevin said. "I typed it into the prototype five months ago. It seemed like something a connector would want. The three heartbeats are mine as well, and every status. All but one." He didn't look at me. "`"Reserved"` is Emily's."

It was, and I felt it in my face. A couple of weeks before the depot went over its limit, a one-line ticket had asked for a way to let dispatch hold a connector for a bus. I added a string, and a color for it in the driver app. Kevin approved it in minutes. The check that starts a session never looked at it.

"And a reserved connector," Linda said, "when somebody else's card taps it?"

"The card starts a session. The label doesn't stop anything."

"Is that what the depot wants?"

"I don't know. I never asked."

"Who would know?"

"Rachel."

Rachel works the early shift, and had gone home at two. I had her number. I got as far as finding it. But it was past four on a Friday, she was a name on a shift sheet to me and I was nobody at all to her, and the question had kept for weeks. I had an early shift of my own at the depot on Thursday of next week. I could ask her there, standing at the connector. I opened my notebook and wrote "Reserved: ask Rachel" at the top of Thursday's page. Linda watched me write it, and then went back to the names of Kevin's tests.

We were packing up when Janet stopped in the doorway with her coat over her arm. "Is that the rebuild?"

"It's forty-six tests in a folder called learn," Kevin said.

"Out of how many?"

"There isn't a how many."

"It isn't a number I can take upstairs. Is any of them the rule that failed at the depot?"

"No."

"Whose rules are they?"

"Mine. I typed them."

Janet looked at the blank after "Owner:".

"Ten weeks," she said, and went.

:::

## 2.8 Supervision, backoff and the async question

An actor doing I/O must settle what its mailbox does meanwhile and what happens on failure. `FirmwareLookupActor` caches each charger model's latest firmware from a vendor catalog that is slow and sometimes down.

### PipeTo and a loading behaviour

The actor never awaits the lookup. `PipeTo` turns the task's outcome into a message to itself.

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Firmware/FirmwareLookupActor.cs @ ch02-s08
    private void Ready()
    {
        Receive<CheckFirmware>(check =>
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(check.Model, nameof(check.Model));
            if (_latest.TryGetValue(check.Model, out var cached))
            {
                Sender.Tell(cached);
                return;
            }

            var requester = Sender; // Sender changes with every message; capture it now.
            _catalog.GetLatestAsync(check.Model).PipeTo(
                Self,
                success: release => new LookupSucceeded(release, requester),
                failure: exception => new LookupFailed(check.Model, exception, requester));
            Become(Loading);
        });
        Receive<Ping>(_ => Sender.Tell(new Pong()));
    }
```

Another message may be current when the task completes, so the result records carry the captured requester.

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Firmware/FirmwareLookupActor.cs @ ch02-s08
    private void Loading()
    {
        Receive<LookupSucceeded>(succeeded =>
        {
            _latest[succeeded.Release.Model] = succeeded.Release;
            succeeded.Requester.Tell(succeeded.Release);
            Become(Ready);
            Stash.UnstashAll();
        });
        Receive<LookupFailed>(failed =>
        {
            failed.Requester.Tell(new FirmwareUnavailable(failed.Model));
            throw new FirmwareCatalogUnavailableException(failed.Model, failed.Cause);
        });
        Receive<Ping>(_ => Sender.Tell(new Pong()));
        ReceiveAny(_ => Stash.Stash());
    }
```

While Loading, the actor answers `Ping` and stashes further lookups. A failure answers the requester, then throws on purpose so that the supervisor decides. The diagram shows a ping during a lookup (the test's fake catalog completes on `Publish`):

```mermaid
sequenceDiagram
    participant T as TestActor
    participant A as Ask
    participant L as FirmwareLookupActor
    participant F as FirmwareCatalogClient
    T->>L: CheckFirmware(VX-22)
    L->>F: GetLatestAsync(VX-22)
    Note over L: Become(Loading)
    A->>L: Ping
    L-->>A: Pong
    Note over F: the test calls Publish(VX-22, 4.3.0)
    F-->>L: LookupSucceeded (PipeTo Self)
    L-->>T: FirmwareRelease(VX-22, 4.3.0)
    Note over L: Become(Ready), UnstashAll
```

### ReceiveAsync: simpler, and the mailbox waits

`BlockingFirmwareLookupActor` is the same lookup with an `async` handler:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Firmware/BlockingFirmwareLookupActor.cs @ ch02-s08
        ReceiveAsync<CheckFirmware>(async check =>
        {
            var release = await catalog.GetLatestAsync(check.Model);
            Sender.Tell(release);
        });
        Receive<Ping>(_ => Sender.Tell(new Pong()));
```

`Sender` is still the original requester after the `await`, but Akka.NET suspends the mailbox until the task completes, so a `Ping` waits behind the lookup:

| | `PipeTo` + Loading + Stash | `ReceiveAsync` |
|---|---|---|
| Mailbox during the I/O | Keeps running | Suspended |
| `Sender` after completion | Capture it yourself | Stable |
| Code | A behaviour and two internal messages | One handler |
| Use for | Slow or unreliable I/O; actors that must stay responsive | Short awaits where ordering matters more than responsiveness |

### Deciding what a failure means

A parent's *supervisor strategy* decides what happens to a failed child. The default, `OneForOneStrategy`, affects only that child and restarts it for most exceptions; its *decider* maps the exception to a `Directive`. An ordinary parent overrides `SupervisorStrategy()`; a backoff supervisor, which delays each restart, takes its strategy through `WithSupervisorStrategy`:

```csharp
// File: learn/Ch02.AkkaBasics.Tests/Firmware/FirmwareSupervision.cs @ ch02-s08
    public static Props WithBackoff(
        Props lookup, TimeSpan minBackoff, TimeSpan maxBackoff, TimeSpan resetAfter) =>
        BackoffSupervisor.Props(
            Backoff.OnFailure(
                    lookup,
                    childName: "firmware-lookup",
                    minBackoff: minBackoff,
                    maxBackoff: maxBackoff,
                    randomFactor: 0.2,
                    maxNrOfRetries: -1)
                .WithAutoReset(resetAfter)
                .WithSupervisorStrategy(new OneForOneStrategy(Decide)));

    /// <summary>What to do with a child that threw, decided by the exception.</summary>
    public static Directive Decide(Exception exception) => exception switch
    {
        ArgumentException => Directive.Resume, // A bad request: drop it, keep the cache.
        FirmwareCatalogUnavailableException => Directive.Restart, // Try again, with backoff.
        _ => Directive.Escalate,
    };
```

- **Resume** keeps the actor and its state and drops the failed message.
- **Restart** builds a fresh instance from `Props`, losing state.
- **Escalate** fails the supervisor with the same exception, so its own parent decides; use it for exceptions this level does not understand.

Restarting at once only adds load to a catalog that is down. `BackoffSupervisor` starts a new child after `minBackoff`, doubles the delay after each further failure up to `maxBackoff`, and adds up to 20% jitter so actors do not retry in step. `WithAutoReset` returns to `minBackoff` once a child has run for `resetAfter`.

> **Version note:** in Akka.NET 1.5.76 the factory is the static class `Akka.Pattern.Backoff`, whose `OnFailure(...)` returns `BackoffOptions`. There is no JVM-style `BackoffOpts`.

> **Warning:** during the backoff there is no child, so messages sent to the supervisor in that window are not delivered to one. The restart test retries its final `Ask` inside `AwaitAssertAsync` for that reason. If callers need an answer during the backoff, look at `WithReplyWhileStopped`.

Akka.NET logs each supervised failure at error level, even when every test passes.

> **Try it**
>
> ```bash
> git checkout ch02-s08
> git diff ch02-s07 ch02-s08 --stat
> git diff ch02-s07 ch02-s08 -- learn/Ch02.AkkaBasics.Tests/Firmware
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `9 files changed, 343 insertions(+)`. The run logs the supervised failures and still reports `total: 42`, `failed: 0`.

## 2.9 Actors in the Generic Host

Akka.Hosting 1.5.76 ties the actor system to the .NET Generic Host, owner of configuration, dependency injection, logging and process lifetime. `learn/Ch02.Hosted` is a minimal API hosting one `ChargerTwin`.

```csharp
// File: learn/Ch02.Hosted/ChargerApp.cs @ ch02-s09
        builder.Services.AddAkka("learn", akka => akka
            .ConfigureLoggers(loggers =>
            {
                loggers.ClearLoggers();
                loggers.AddLoggerFactory(); // Akka.NET logs through Microsoft.Extensions.Logging.
            })
            .WithActorAskTimeout(TimeSpan.FromSeconds(5)) // For any Ask that passes no timeout.
            .WithActors((system, registry) =>
            {
                var twin = system.ActorOf(ChargerTwin.Props(ChargePointId), "charger-twin");
                registry.Register<ChargerTwin>(twin);
            })
            .AddStartup((system, _) =>
                CoordinatedShutdown.Get(system).AddTask(
                    CoordinatedShutdown.PhaseBeforeServiceUnbind,
                    "drain-charger-twins",
                    () =>
                    {
                        system.Log.Info("Host is stopping: draining charger twins");
                        return Task.FromResult(Done.Instance);
                    })));
```

- **`AddAkka("learn", ...)`** registers an actor system that starts and stops with the host, and makes `ActorSystem` and `ActorRegistry` injectable.
- **`WithActorAskTimeout`** replaces the infinite default.
- **`WithActors`** creates top-level actors; `Register` files the `IActorRef` under a key type.
- **`AddStartup`** runs after the actors start, here adding a task to [*coordinated shutdown*](https://getakka.net/articles/actors/coordinated-shutdown.html), Akka.NET's ordered shutdown phases. `before-service-unbind` comes first (["The first pre-defined phase that applications can add tasks to"](https://github.com/akkadotnet/akka.net/blob/1.5.76/src/core/Akka/Configuration/akka.conf#L1095-L1102)); later phases hand off shards and leave the cluster (Chapter 12). A real service would stop accepting work here.

### Reaching the actor from an endpoint

An endpoint injects `IRequiredActor<ChargerTwin>`, whose `GetAsync` waits for the actor's registration.

```csharp
// File: learn/Ch02.Hosted/ChargerEndpoints.cs @ ch02-s09
        var twinRef = await twin.GetAsync(ct);
        try
        {
            var report = await twinRef.Ask<ChargerStatusReport>(new GetStatus(), AskTimeout, ct);
            return TypedResults.Ok(report);
        }
        catch (AskTimeoutException)
        {
            // A twin that has not booted stashes the question, so the ask runs out of time.
            return TypedResults.Problem(
                "The charger twin did not answer in time.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
```

`AskTimeout` is 2 s. Ids other than `OHM-SLC-0042` get 404. `POST /chargers/{id}/boot-notification` stands in for the charger. Here is a trimmed run:

```text
$ dotnet run --project learn/Ch02.Hosted --urls http://127.0.0.1:5089
$ curl -i http://127.0.0.1:5089/chargers/OHM-SLC-0042/status
HTTP/1.1 503 Service Unavailable
Content-Type: application/problem+json
...
$ curl -i -X POST http://127.0.0.1:5089/chargers/OHM-SLC-0042/boot-notification \
    -H 'Content-Type: application/json' \
    -d '{"vendor":"Voltaro","model":"VX-22","firmwareVersion":"4.2.1"}'
HTTP/1.1 202 Accepted
...
Location: /chargers/OHM-SLC-0042/status
$ curl -i http://127.0.0.1:5089/chargers/OHM-SLC-0042/status
HTTP/1.1 200 OK
...
{"chargePointId":"OHM-SLC-0042","status":"Available","firmwareVersion":"4.2.1"}
```

The first ask times out because the booting twin stashed the question. At boot the twin answers the stashed `GetStatus`, but `Ask`'s temporary actor is gone, so the host logs a *dead letter*, an undeliverable message (wrapped):

```text
$ dotnet run --project learn/Ch02.Hosted --urls http://127.0.0.1:5089
...
info: Akka.Actor.ActorSystem[0]
      [INFO][11/05/2026 04:28:37.548Z][Thread 0009][akka://learn/deadLetters] Message
      [ChargerStatusReport] from [akka://learn/temp/c] to [akka://learn/deadLetters] was not
      delivered. [1] dead letters encountered. ...
```

One is harmless; many mean timeouts are too short. Stopping with SIGTERM, as Kubernetes and systemd do, logs (wrapped):

```text
$ kill -TERM <pid of Ch02.Hosted>
info: Akka.Actor.ActorSystem[0]
      [INFO][...][CoordinatedShutdown (akka://learn)] Starting coordinated shutdown from CLR
      termination hook.
...
info: Akka.Actor.ActorSystem[0]
      [INFO][...][ActorSystem(learn)] Host is stopping: draining charger twins
info: Microsoft.Hosting.Lifetime[0]
      Application is shutting down...
```

Ctrl+C (SIGINT) works interactively, but background processes started by a non-interactive shell ignore it.

> **Try it**
>
> ```bash
> git checkout ch02-s09
> git diff ch02-s08 ch02-s09 --stat
> git diff ch02-s08 ch02-s09 -- learn/Ch02.Hosted
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `10 files changed, 258 insertions(+)`, and the run reports `total: 46`, `failed: 0`; the 503 test takes the full 2 s ask timeout. Then run the host and the `curl` commands above: the first status read returns `503 Service Unavailable`, the boot returns `202 Accepted`, and the second read returns `200 OK` with `"status":"Available"`.

## 2.10 What actors do not give you: a model

Actors handle concurrency and failure, not rules; this chapter leaves undecided:

- whether a connector really hosts at most one session;
- whether a reserved connector may accept another driver's card;
- what "occupied" means for a car still plugged in after charging ends;
- whether operations uses `ChargerTwin`'s invented statuses;
- whether the connector, the charge point or the site must be consistent;
- whether a twin's status is a fact worth keeping or a cache of the device.

Evans's answer is to settle these with the people who know the business, in their language, and to draw boundaries around rules, not tables or devices ([*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 2 "Communication and the Use of Language" and ch. 6 "The Life Cycle of a Domain Object"; summarized in his free [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) under "Ubiquitous Language" and "Aggregates"). Chapters 4 and 5 do that work.

Before writing a `ReceiveActor` for a domain concept, write down the invariant it protects. If you cannot, you are not ready.

## Summary

- A check-then-act on shared state races whenever I/O sits between the check and the act; a `Barrier` makes the race deterministic, and a lock fixes one object but not a design.
- An actor is private state behind a single-reader queue; a `Channel` and one loop are enough to make one writer per connector real.
- Replies travel to an address carried with the message; asks belong at the edges, always with a timeout, because an ask waits for everything ahead of it in the mailbox.
- Supervision restarts a failed actor behind a stable address, and a restart forgets state, which is why aggregates will persist their events.
- Akka.NET maps every by-hand piece to a mature mechanism: `Props` and `ActorOf`, `Sender`, `Ask`, `Become` and `Stash`, keyed timers, deciders and backoff, and the TestKit.
- `PipeTo` with a loading behaviour keeps a mailbox responsive during I/O; `ReceiveAsync` is simpler but suspends the mailbox until the task completes.
- Akka.Hosting puts the actor system inside the Generic Host, with `IRequiredActor<T>` for endpoints and coordinated shutdown when the host stops.

## DDD canon covered

Invariants (one session per connector, held by a single writer); Repositories and Shard region as repository (preview: `ActorDirectory<TActor>`); Aggregate = sharded persistent actor (motivation: state lost on restart); Actor shape without a framework (client mailbox); Anti-pattern catalog (Ask chains, mutable messages); Functional core / actor shell (motivation in section 2.10).

## Exercises

1. **Reflect.** `ChargerTwin` keeps its lifecycle in behaviours, one `Become` per state. The alternative is a single handler that switches on an explicit state field kept in the actor. Compare what each choice costs to test, to read and to persist, and where you would draw the line for a twin that only mirrors a device.
2. **Reflect.** Section 2.2's mailbox is unbounded. Weigh a bounded channel with `BoundedChannelFullMode.Wait` against `DropOldest` for a connector that receives meter readings at 1 Hz, considering memory, latency and which messages may be lost.
3. **Extend.** Starting from `ch02-s04`, give `Supervisor` a restart limit: after three crashes within one minute it stops restarting and completes its own loop with the last exception. Write a test with a subscriber that always throws and assert the fourth crash is not restarted.
4. **Extend.** Starting from `ch02-s09`, add `POST /chargers/{id}/heartbeat` that tells the twin a `Heartbeat`. Write a test in `Ch02.Hosted.Tests` that boots the twin and posts a heartbeat, then reads status `Available`. Then explain what the hosted twin, which nobody sends heartbeats today, reports some minutes after a boot.
5. **Break it.** At `ch02-s08`, delete `var requester = Sender;` from `FirmwareLookupActor` and use `Sender` inside the `PipeTo` lambdas instead. Build and expect Akka.Analyzers to object (rule [AK1005](https://getakka.net/articles/debugging/rules/AK1005.html) exists for `Sender` read inside a lambda passed to an asynchronous method); if your build lets it through, expect the lookup tests to time out. Explain what `Sender` refers to when the task completes.
6. **Break it.** At `ch02-s01`, delete the `lock (_gate)` line and its braces from `LockedConnector.TryStartSession`. Expect `Given_a_free_locked_connector_when_two_drivers_tap_at_once_then_one_starts` to fail on every run, because the count of started sessions is 2 where 1 was expected.
