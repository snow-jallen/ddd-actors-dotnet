# Chapter 16. Integrating Bounded Contexts: Anticorruption Layers, Open Host and the Outbox

> **In this chapter you will:**
>
> - publish facts to other contexts through a versioned Published Language written by a projection, so the journal is the only write and a crash neither loses nor invents an event;
> - serve that language as a pull feed with positions, ETags and cacheable pages, and consume it in a service without actors that bills each session once however often it reads it;
> - put a payment provider, a charger protocol and a grid operator behind Anticorruption Layers whose translators are pure functions tested as tables;
> - connect chargers over WebSockets through one actor per connection, reach Charging's shard regions through proxies, and send commands back through a topic per charge point;
> - run the whole system from a simulated charger to a receipt in one Aspire test, and pin the Published Language with golden files and a consumer test.

> **Starting point:** `ch15-s07`, the charging journey with ports behind in-memory fakes, from Chapter 15.
>
> ```bash
> git checkout ch15-s07
> ```

::: story

## The story: One evening

The water bill was on my desk on Friday morning, face down, with a column ruled on the back in blue ballpoint. That, and what Rachel told me on Monday, is how I know about Thursday night.

Her phone was face up on her kitchen table when it rang at 21:16. It was the evening duty officer, with the first notice she had ever had.

"It's Northgate. Sixty back, until eleven. The old system says it's applied it."

"It said so in September. Go into the yard and take me with you."

Rachel turned the water bill over because it was the nearest paper, and ruled the column: 130 kW to share, buses first. Then the voice walked down the row in the dark, a little out of breath, reading out each charger's screen, and Rachel answered each one with a number and wrote the number down.

"One more. It's got the film still on its screen, and a bus on it. It says Chargewell."

"That went in today. Stop it."

"It's a bus."

"I can't share out what I can't count."

The pilot couldn't count it either. Two minutes before the phone rang, at 21:14, that Chargewell CW-11 had sent its first meter reading: `"1210.5"`, in `kWh`. Every other charger at the depot reports watt-hours. So the pilot saw the register fall from 1,200,000 Wh to 1,210 Wh, and recorded an anomaly.

At 23:00 the depot was still under its limit, and one bus had stood idle. Rachel stayed at the table for a while with the pen, in case it rang again. Her shift began at half past five.

On Friday morning I put the bill on the table in the Sessions room between two other pieces of paper. One was Northgate's notice, two pages of `eventID` and `modificationNumber` and `PT2H` from 21:00, which had been four words on the telephone. The other was TallyPay's answer to a capture at 23:40 the same night, a single line: `"STATUS_CD":"00"`, and a date with no separators in it.

Doug read all three to the bottom before he said anything. "Who put a Chargewell in my yard?"

"It was on the installer's sheet," I said.

"I wasn't asked."

He hadn't been. It had not crossed my mind that he should be.

Hannah had come down about something that was on none of the three. She waited until Doug had finished, and then waited a little longer, which is how she starts.

"Billing has been up since Monday, and there isn't an invoice in it. Nothing tells it anything."

"We already store the end of every session," Kevin said. "Let Billing listen to that. A stored event never changes."

"When did you last change one?"

He looked at the ceiling for the date. "November."

She let that stand. Then she said that she would rather come and read a numbered list, when it suited her, than be sent anything by us. On the wall by her desk there is an index card with four lines on it, and that is all Billing is. She meant to keep it at four, and she went back upstairs to it.

Nobody had raised a voice. I think I would have liked it better if somebody had. Afterward I gathered up the three papers and stood at the whiteboard with them, under the ten, and couldn't decide which to pin up first. In the end I pinned up none of them. I laid them in a row on my desk and squared the edges, and went home at five. Northgate's week began on Monday.

It rained all of Sunday. I had not said a word aloud since Friday at five. On Wednesday I had found Linda's number and not let it ring, and I could think of nobody else to try. At six the phone rang.

"It's your dad."

I had the laptop shut, for once, and both elbows on the table. I told him there was a ten in a box, and what the ten was for. I told him the grid people would send a notice this week and wouldn't say which day.

"They wouldn't," he said.

Then I told him about Thursday. A new charger had gone into the yard that day, and our system couldn't read it. And when the notice came, a woman kept the depot under its limit from her kitchen table, at night, with a telephone.

"Anybody hurt."

"No. A bus sat idle."

I heard him drink some coffee. The extension didn't click. I waited for him to say something more, and he didn't, and I have never been able to wait as long as he can.

"It's going to be the third rewrite," I said.

"The third what."

So I had to explain it. A man at work has seen two of these before. Each was going to replace the old system. Neither asked him one thing, and neither is running. He said so in the first week, in front of everybody, and I sat there thinking, well, not mine. I had been handed the thing the company sells, the first time anybody had handed it to me, and since September I had gotten it as far as a number on a whiteboard, with the real work still being done by a woman with a pen. I told my father all of that. Laid out for him in whole sentences it was worse than it had been in my head, and he doesn't interrupt, so there was nowhere in it to stop. The one thing I left out was the Thanksgiving I had spent on it. He didn't need telling. He had eaten that dinner across from my chair.

When I had finished I could tell from the sound of the cup that the coffee was nearly gone. He asked nothing about the box. He asked nothing about software at all.

"What's she do when it rains," he said. "The woman in the yard."

I didn't know what Rachel did when it rained.

"She was at home. They phoned her at home."

"I heard you. When she's there."

It was raining on the carport.

:::

## 16.1 Domain events versus integration events: the journal is the outbox

### The conversations on the map

This chapter builds these lines of Chapter 5's context map:

```mermaid
flowchart LR
    Chargers["Chargers (OCPP-style)"] -- "ACL: Device Gateway" --> Gateway[Device Gateway]
    Gateway -- Partnership --> Charging
    Charging -- "OHS + PL: /feeds/charging" --> Billing
    Charging -- "Customer/Supplier: hold API" --> Billing
    Billing -- "ACL: TallyPay" --> TallyPay[(TallyPay)]
    Northgate[(Northgate Grid)] -- "ACL: grid signals" --> SiteEnergy[Site Energy]
    SiteEnergy -- "allocation events" --> Charging
```

### Two kinds of event

A **domain event** is a context's private record of a decision, free to change with its model (section 8.6). An **integration event** is a fact promised to other contexts: named and versioned for them, carrying all they need without calling back, and never changed in place. [Vernon (2013)](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) covers it in chapter 13, "Integrating Bounded Contexts" (section "Exchanging Information across System Boundaries"); [Khononov (2021)](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch09.html) calls the step between the two models **model translation** (chapter 9, "Communication Patterns", section "Model Translation"). A context's integration events form its **Published Language** (section 5.5). Tag `ch16-s01` adds Charging's first:

```csharp
// File: src/Charging/Ohmline.Charging.Contracts/Integration/ChargingIntegrationEvent.cs @ ch16-s01
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(SessionCompleted), SessionCompleted.WireName)]
public closed record ChargingIntegrationEvent(Guid EventId, DateTimeOffset OccurredAt);
// ...
public sealed record SessionCompleted(
    Guid EventId,
    DateTimeOffset OccurredAt,
    Guid SessionId,
    string TokenUid,
    string ConnectorId,
    decimal EnergyKwh,
    PriceBreakdown Price,
    DateTimeOffset StartedAt,
    DateTimeOffset EndedAt)
    : ChargingIntegrationEvent(EventId, OccurredAt)
{
    public const string WireName = "ohmline.charging.session-completed.v1";
}
```

The base is a `closed record` because it is serialized (ADR 0003) and System.Text.Json drops a derived type's fields unless the hierarchy declares them (section 3.9). The wire name is a constant, never derived from a C# name. Fields are plain values named with their units, and `PriceBreakdown` holds a currency code, a total and lines rather than `Money`, so consumers need no Ohmline type.

### Where an integration event is written

If the session's actor persists `SessionEnded` and then sends the integration event, a crash in between loses the event; in reverse order, a crash publishes a session the journal lacks. No retry inside either write repairs this **dual write**.

[Richardson's **transactional outbox**](https://microservices.io/patterns/data/transactional-outbox.html) fixes it in a state-stored service: write the message to an outbox table in the state change's database transaction; a relay delivers it later. With event sourcing the event *is* the state change, so **the journal is the outbox** and the relay a projection:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Outbox/IntegrationEventRelay.cs @ ch16-s01
public sealed class IntegrationEventRelay : IProjectionHandler
{
    /// <summary>Durable: its offsets are kept under it.</summary>
    public const string Id = "integration-relay-v1";

    public string ProjectionId => Id;

    public IReadOnlyList<string> Tags { get; } = [ChargingTags.ChargingSession];
    // ...
    public ProjectionFailurePolicy FailurePolicy { get; } = new StopAfterRetries(MaxRetries: 5);
    // ...
    public async Task<ImmutableArray<LiveUpdate>> HandleAsync(
        EventEnvelope envelope, NpgsqlTransaction transaction, CancellationToken cancellationToken)
    {
        switch (envelope.Event)
        {
            case SessionStarted started:
                await OutboxTables.KeepSessionAsync(
                    transaction, RelayedSession.From(started), cancellationToken);
                break;
            case SessionEnded ended:
                var session = await OutboxTables.FindSessionAsync(
                    transaction, ended.SessionId.Value, cancellationToken)
                    ?? throw new InvalidOperationException(
                        $"Session {ended.SessionId} ended, but the relay never saw it start.");
                await OutboxTables.AppendAsync(
                    transaction,
                    SessionCompletedTranslation.Translate(session, ended),
                    cancellationToken);
                await OutboxTables.ForgetSessionAsync(
                    transaction, ended.SessionId.Value, cancellationToken);
                break;
        }

        return [];
    }
```

The relay runs as one instance in the cluster (section 13.6). `SessionEnded` lacks the start time and rates, so the relay keeps a row per running session: a stateful translation (Khononov, *Learning Domain-Driven Design*, [chapter 9, "Stateful Model Translation"](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch09.html), p. 141). Its writes and the offset commit in one database transaction (section 13.5). After its retries it stops (section 13.7): a skipped session would never be billed.

The translation is pure:

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Outbox/SessionCompletedTranslation.cs @ ch16-s01
public static SessionCompleted Translate(RelayedSession session, SessionEnded ended)
{
    // ...
    return new SessionCompleted(
        EventIdOf(ended.SessionId),
        ended.OccurredAt,
        session.SessionId,
        session.TokenUid,
        session.ConnectorId,
        kWh,
        new PriceBreakdown(total.Currency.Code, total.Amount, lines),
        session.StartedAt,
        ended.OccurredAt);
}

public static Guid EventIdOf(SessionId sessionId) =>
    GuidV7.Derive(sessionId.Value, SessionCompleted.WireName);
```

The event id derives from session id and wire name, and the insert into the outbox table, `read_models.integration_outbox`, uses `ON CONFLICT (event_id) DO NOTHING`: at least once from the journal, once in the table.

The elided lines price the session by the journey's capture rule (section 15.4), so receipt and capture agree. The price is unrounded: 7.35 kWh at USD 0.42 is `3.087`.

> **Anti-pattern: dual writes.** Branch `wrong/ch16-s01-dual-write` gives the relay a `publish` function that sends the event straight to "a broker", outside the runner's database transaction. Its test `Demonstrates_a_crash_after_publishing_publishes_the_event_twice` reuses Chapter 13's `CrashingOffsetStore(crashAt: 1)`: the event is published, the offset is not stored, and the restarted runner publishes it again. Its comment names the other order: publish after the commit, and the same crash tells Billing nothing.

The journal-as-outbox costs latency (projection lag plus polling) and a second copy of each fact; it buys a crash-proof hand-over without a distributed transaction.

> **Try it**
>
> ```bash
> git checkout ch16-s01
> git diff ch15-s07 ch16-s01 --stat
> git diff ch15-s07 ch16-s01 -- src/Charging/Ohmline.Charging.ReadModels/Outbox
> export DOCKER_HOST=unix:///run/user/$(id -u)/podman/podman.sock
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch16-s01-dual-write
> dotnet test --project tests/Ohmline.Charging.ReadModels.Tests
> ```
>
> The diff shows `14 files changed, 637 insertions(+), 10 deletions(-)`. The run reports `total: 1914`, `failed: 0`, among them `The_price_is_what_the_journey_captures` and the integration test `Given_the_journal_read_again_from_the_start_then_nothing_is_published_twice`. On the side branch the `Demonstrates_` test passes, and both `IntegrationEventRelayTests` fail because the outbox stays empty.

## 16.2 Open Host Service: a notification feed

### Publish once, for every reader

Evans's **Open Host Service** (OHS) is one protocol that gives access to what several contexts need, open to anyone and extended as needs appear ([Evans, *Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 14 "Maintaining Model Integrity", section "Open Host Service"; [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), p. 35). [Vernon (2013)](https://www.informit.com/store/implementing-domain-driven-design-9780321834577) publishes events as a **notification log** (chapter 8, "Domain Events", sections "Publishing Notifications as RESTful Resources" and "Publishing the NotificationLog"): numbered notifications over HTTP that each consumer reads from its last position.

### The feed

Tag `ch16-s02` serves the outbox at `GET /feeds/charging?after={position}&limit={n}`. The rules of a page are pure functions:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Feeds/FeedPaging.cs @ ch16-s02
public static class FeedPaging
{
    public const int DefaultLimit = 100;

    public const int MaxLimit = 500;
    // ...
    public static string NextLink(string path, long after, int limit, long? last) =>
        $"{path}?after={last ?? after}&limit={limit}";
    // ...
    public static string ETag(long after, long? last) => $"\"{after}-{last ?? after}\"";
    // ...
    public static string CacheControl(int count, int limit) =>
        count == limit ? "public, max-age=31536000, immutable" : "no-cache";
}
```

At the end of the feed the page is empty and `next` repeats the same question. Positions are never reused or filled in later, so ETag `"40-45"` always means events 41 to 45, and caches may keep a full page for a year; a page with room left is `no-cache`. The endpoint applies these rules:

```csharp
// File: src/Charging/Ohmline.Charging.Api/Feeds/FeedEndpoints.cs @ ch16-s02
var (from, count) = (after ?? 0, limit ?? FeedPaging.DefaultLimit);
if (from < 0 || count is < 1 or > FeedPaging.MaxLimit)
{
    return Problems.Invalid(new Dictionary<string, string[]>
    {
        [from < 0 ? "after" : "limit"] =
            [from < 0 ? "A position is 0 or more." : $"From 1 to {FeedPaging.MaxLimit}."],
    });
}

var entries = await EntriesAsync(readModels, from, count, cancellationToken);
long? last = entries is [.., var newest] ? newest.Position : null;
var etag = FeedPaging.ETag(from, last);
http.Response.Headers.ETag = etag;
http.Response.Headers.CacheControl = FeedPaging.CacheControl(entries.Count, count);
if (http.Request.Headers.IfNoneMatch.Contains(etag))
{
    return TypedResults.StatusCode(StatusCodes.Status304NotModified);
}

return TypedResults.Ok(new ChargingFeedPage(
    [.. entries],
    FeedPaging.NextLink(ChargingFeedPage.Path, from, count, last)));
```

The contract is `docs/feeds.md`: positions only grow, with possible gaps; delivery is at least once, so events carry an `eventId`; readers skip unknown types and fields, and may restart from 0 at any time.

> **Warning:** The order guarantee rests on one writer. A `bigserial` position is taken at insert and becomes visible at commit. With two writers, row 12 can commit while row 11 is still open; a consumer reads 12, stores 12, and never sees 11. The relay is the only writer of `read_models.integration_outbox`, and the projection daemon keeps it to one instance (section 13.6). Never add a second process that inserts into the table.

> **Sidebar: a broker instead of a feed**
>
> A broker such as Kafka pushes instead of being polled and partitions a stream for parallel consumers; it is the usual choice once a dozen services read the same events. The relay would not change, writing to a topic instead of a table (Akka.Streams.Kafka 1.5.73 offers producer sinks, such as [`KafkaProducer.PlainSink`](https://github.com/akkadotnet/Akka.Streams.Kafka/blob/1.5.73/README.md#plainsink), that could follow a projection's stream; the sample has not tried them). Everything around it would: the broker is infrastructure to run and secure, "read from 0" becomes a retention setting, and order holds only within a partition, so the partition key becomes a durable choice.

> **Try it**
>
> ```bash
> git checkout ch16-s02
> git diff ch16-s01 ch16-s02 --stat
> git diff ch16-s01 ch16-s02 -- src/Charging/Ohmline.Charging.Api/Feeds docs/feeds.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `8 files changed, 450 insertions(+), 3 deletions(-)`. The run reports `total: 1923`, `failed: 0`, among them `Given_the_end_of_the_feed_then_the_next_page_is_the_same_question_again` and the integration test `Given_a_page_already_read_then_its_etag_answers_not_modified`.

## 16.3 Billing, deliberately simple

### A context that does not need actors

Billing manages payment holds and issues an invoice and a receipt per completed session. Its rules: no capture without a hold, never more than the hold, at most once; one invoice per session. For this supporting context (section 4.7), ADR 0004 chose transaction scripts over Npgsql, without event sourcing or actors.

[Khononov's heuristic](https://speakerdeck.com/vladikk/7-years-of-domain-driven-design) sends a context that moves money toward event sourcing ("7 Years of Domain-Driven Design", 2018; *Learning Domain-Driven Design*, [chapter 10, "Design Heuristics"](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch10.html), section "Business Logic Implementation Patterns"). Billing can stay plain because Charging's journal keeps the facts behind every amount, and each hold row carries TallyPay's reference. The cost: a hold row shows its latest status, not its history; if someone needs that, event-source the hold first.

### Read, decide, write

Without an actor, the database is the single writer: each request reads the row, decides with a pure function returning the union `HoldDecision(Proceed, AlreadyDone, Refuse)`, and writes only if the row is unchanged:

```csharp
// File: src/Billing/Ohmline.Billing/Holds/HoldRules.cs @ ch16-s03
public static HoldDecision Capture(Hold hold, decimal amount, string currency) => hold switch
{
    { Status: HoldStatus.Voided } => Refused(
        StatusCodes.Status409Conflict,
        HoldProblemCodes.HoldVoided,
        $"Hold {hold.HoldId} was voided."),
    { Status: HoldStatus.Captured } when hold.Captured == amount && hold.Currency == currency
        => new AlreadyDone(hold),
    { Status: HoldStatus.Captured } => Refused(
        StatusCodes.Status409Conflict,
        HoldProblemCodes.AlreadyCaptured,
        $"Hold {hold.HoldId} was captured for {hold.Captured} {hold.Currency}."),
    _ when currency != hold.Currency || amount < 0m || amount > hold.Amount => Refused(
        StatusCodes.Status409Conflict,
        HoldProblemCodes.ExceedsHold,
        $"{amount} {currency} is not within the {hold.Amount} {hold.Currency} held."),
    _ => new Proceed(),
};
```

`AlreadyDone` is idempotency by state. `HoldStore.MoveAsync` writes with `WHERE hold_id = @hold_id AND status = @expected`, optimistic concurrency with the status as version. In the endpoints' shared loop, a request that loses the race reads and decides again:

```csharp
// File: src/Billing/Ohmline.Billing/Holds/HoldEndpoints.cs @ ch16-s03
while (true)
{
    if (await holds.FindAsync(holdId, cancellationToken) is not { } hold)
    {
        return Problems.NotFound(HoldProblemCodes.UnknownHold, $"No hold {holdId}.");
    }

    switch (decide(hold))
    {
        case Proceed:
            var changed = change(hold);
            if (await holds.MoveAsync(hold, changed, cancellationToken))
            {
                return TypedResults.Ok(changed.ToResponse());
            }

            continue;
        case AlreadyDone done:
            return TypedResults.Ok(done.Hold.ToResponse());
        case Refuse refusal:
            return Problems.Refused(refusal);
        case null:
            throw new InvalidOperationException("The decision is default: no case.");
    }
}
```

Placing a hold inserts with `ON CONFLICT (hold_id) DO NOTHING`. The id is the journey's idempotency key (section 15.6), so placing twice holds once and a void needs only the key.

### An inbox for the feed

`ChargingFeedConsumer` reads from Billing's stored position, pausing 1 s on an empty page and 5 s after a failure. It is a **tolerant reader** ([Fowler's term](https://martinfowler.com/bliki/TolerantReader.html)): the one wire name Billing bills for becomes a `CompletedSession`, anything else a `SkippedEntry`, cases of the union `FeedItem`. Both go to an **idempotent receiver** ([Hohpe and Woolf](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html), [*Enterprise Integration Patterns*](https://www.informit.com/store/enterprise-integration-patterns-designing-building-9780321200686), ch. 10 "Messaging Endpoints", p. 528; Vernon, [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836), 2015, ch. 9 "Message Endpoints", p. 382):

```csharp
// File: src/Billing/Ohmline.Billing/Invoicing/InvoiceIssuer.cs @ ch16-s03
public async Task HandleAsync(FeedItem item, CancellationToken cancellationToken)
{
    await using var connection = await database.OpenConnectionAsync(cancellationToken);
    await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
    if (item.Value is CompletedSession completed)
    {
        var invoice = Invoice.From(completed.Event, clock.GetUtcNow());
        if (await InvoiceStore.TryAddAsync(transaction, invoice, cancellationToken))
        {
            await BillingOutbox.AppendAsync(
                transaction,
                ReceiptIssued.Type,
                new ReceiptIssued(
                    invoice.SessionId, invoice.TokenUid, invoice.Total, invoice.Currency),
                cancellationToken);
        }
    }

    await Inbox.MoveToAsync(
        transaction, Inbox.ChargingFeed, item.Position, cancellationToken);
    await transaction.CommitAsync(cancellationToken);
}
```

Invoice, receipt message and position commit in one database transaction. The invoice insert uses `ON CONFLICT (session_id) DO NOTHING`, so a repeated entry only moves the position: delivered at least once, billed once.

### Billing's own outbox

Billing has no journal, so `billing.outbox` is [Richardson's outbox](https://microservices.io/patterns/data/transactional-outbox.html) in its classic form. `OutboxDispatcher` locks up to 50 unsent rows with `FOR UPDATE SKIP LOCKED`, sends and marks each, then commits. A crash before the commit sends again, so receivers must tolerate copies. Akka.Delivery's durable `EventSourcedProducerQueue` needs an actor system, which Billing lacks (ADR 0005).

```mermaid
sequenceDiagram
    participant ChargingFeedConsumer
    participant FeedEndpoints
    participant InvoiceIssuer
    participant BillingDb as billing database
    participant OutboxDispatcher
    ChargingFeedConsumer->>BillingDb: read inbox_position (40)
    ChargingFeedConsumer->>FeedEndpoints: GET /feeds/charging?after=40&limit=100
    FeedEndpoints-->>ChargingFeedConsumer: entries 41, 42 and next
    ChargingFeedConsumer->>InvoiceIssuer: HandleAsync(CompletedSession 41)
    InvoiceIssuer->>BillingDb: BEGIN, insert invoice, insert outbox row, position 41, COMMIT
    ChargingFeedConsumer->>InvoiceIssuer: HandleAsync(SkippedEntry 42)
    InvoiceIssuer->>BillingDb: BEGIN, position 42, COMMIT
    OutboxDispatcher->>BillingDb: lock unsent rows (SKIP LOCKED)
    OutboxDispatcher->>OutboxDispatcher: send receipt, mark sent, COMMIT
```

The consumer commits per entry and resumes after the last committed one. The dispatcher holds row locks while sending; with a slow mail gateway, claim rows in a short database transaction and send outside it.

> **Try it**
>
> ```bash
> git checkout ch16-s03
> git diff ch16-s02 ch16-s03 --stat
> git diff ch16-s02 ch16-s03 -- src/Billing/Ohmline.Billing
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `46 files changed, 1775 insertions(+)`. The run reports `total: 1951`, `failed: 0`, among them `Given_the_same_session_delivered_twice_then_it_is_billed_once`, `Given_a_hold_when_it_is_placed_again_under_its_id_then_it_is_the_same_hold` and `Given_an_invoice_then_its_receipt_is_sent_once`.

## 16.4 The payment provider ACL

### TallyPay's words

A hold is TallyPay's pre-authorization on the driver's card. Its API uses minor units (`AMT_MINOR`), `yyyyMMdd` dates and a two-digit `STATUS_CD`.

Evans's **Anticorruption Layer** (ACL) speaks the other system's language on one side and the downstream model's on the other ([*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 14 "Maintaining Model Integrity", section "Anticorruption Layer"; [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), p. 34). Billing's has `internal` message shapes, a pure translator, and a typed `HttpClient` that turns every result into one of Billing's outcomes.

### Three outcomes, not two

Every call to TallyPay ends in one of three cases:

```csharp
// File: src/Billing/Ohmline.Billing/TallyPay/PaymentOutcome.cs @ ch16-s04
public union PaymentOutcome(Authorized, Declined, ProviderUnavailable);
// ...
public sealed record Authorized(string Reference, DateOnly On);
// ...
public sealed record Declined(string Code, string Message);
// ...
public sealed record ProviderUnavailable(string Reason);
```

A call can also end with nobody knowing: a timeout, a 503, an unreadable body. Treated as a refusal, it would void approved holds; as an approval, capture money never reserved. `ProviderUnavailable` means "ask again", safe only because every call carries an idempotency key and TallyPay repeats its first answer for that key. The translator is a switch over the status code:

```csharp
// File: src/Billing/Ohmline.Billing/TallyPay/TallyPayTranslator.cs @ ch16-s04
public static PaymentOutcome Translate(TallyPayReply reply) => reply.StatusCode switch
{
    "00" when reply.AuthorizationId is { Length: > 0 } reference
        && DateOf(reply.TransactionDate) is { } on => new Authorized(reference, on),
    "00" => new ProviderUnavailable(
        $"TallyPay approved without a reference or a date: {reply}."),
    "05" => Declined("do-not-honour", "The card's issuer refused the payment."),
    "51" => Declined("insufficient-funds", "There is not enough money on the card."),
    "54" => Declined("card-expired", "The card has expired."),
    "12" => Declined("unknown-authorization", "TallyPay knows no open authorization."),
    "13" => Declined("invalid-amount", "TallyPay refused the amount."),
    "91" => new ProviderUnavailable("The card's issuer is not answering (91)."),
    "96" => new ProviderUnavailable("TallyPay reported a malfunction (96)."),
    var other => Declined(
        "declined-by-provider", $"TallyPay refused with a code Billing does not know: {other}"),
};

/// <summary>
/// TallyPay counts in minor units: cents. A price with fractions of a cent is rounded half
/// away from zero here, at the border, and nowhere inside Billing.
/// </summary>
public static long ToMinorUnits(decimal amount) =>
    (long)decimal.Round(amount * 100m, 0, MidpointRounding.AwayFromZero);
```

An unknown code is a refusal: when in doubt about money, take none. The cost: a new code meaning "try again" fails a hold a retry could have placed (exercise 3).

A table test pins the rounding (`3.087` becomes 309 cents) with `TheoryData<decimal, long>`, because `[InlineData(3.085)]` passes a `double`, which is not exactly 3.085.

### One retry loop, not two

`TallyPayClient` keys each call: the hold id for a pre-authorization, `{holdId}-capture` or `{holdId}-void`. HTTP and JSON failures, and timeouts or cancellations the caller did not cause, become `ProviderUnavailable`. `Microsoft.Extensions.Http.Resilience` 11.0.1 retries:

```csharp
// File: src/Billing/Ohmline.Billing/TallyPay/TallyPayExtensions.cs @ ch16-s04
            // The host's default handler (AddServiceDefaults) would wrap this one: two retry
            // loops, up to 16 calls for one. RemoveAllResilienceHandlers is still experimental
            // in Microsoft.Extensions.Http.Resilience 11.0 (EXTEXP0001); section 16.4.
#pragma warning disable EXTEXP0001
            services
                .AddHttpClient<TallyPayClient>((provider, http) =>
                    http.BaseAddress = provider
                        .GetRequiredService<IOptions<TallyPayOptions>>().Value.BaseAddress)
                .RemoveAllResilienceHandlers()
                .AddStandardResilienceHandler(Configure);
#pragma warning restore EXTEXP0001
```

`Configure` sets 3 s per attempt, three retries from 250 ms and 15 s in all; only the key makes retrying a `POST` safe. Removing the handler that `AddServiceDefaults` (section 12.10) puts on every `HttpClient` keeps one call to at most four requests.

> **Version note:** In Microsoft.Extensions.Http.Resilience 11.0.1, as in 10.11, `RemoveAllResilienceHandlers` is still experimental and fails a warnings-as-errors build with `EXTEXP0001`; the sample suppresses it with a `#pragma` and a comment naming this section.

### The endpoints in front of TallyPay

`POST /holds` stores the hold only on `Authorized`; `Declined` is a 402, and `ProviderUnavailable` a 503 the caller may retry. Capture and void call TallyPay in the `Proceed` arm of section 16.3's loop. An idempotent receiver must remember outcomes, not transient failures (section 15.6), so Billing moves a row only after a final answer, and the stand-in `tools/Ohmline.FakePsp` does not record the 503s it returns at random.

> **Try it**
>
> ```bash
> git checkout ch16-s04
> git diff ch16-s03 ch16-s04 --stat
> git diff ch16-s03 ch16-s04 -- src/Billing/Ohmline.Billing/TallyPay tools/Ohmline.FakePsp
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `30 files changed, 993 insertions(+), 51 deletions(-)`. The run reports `total: 1981`, `failed: 0`, among them `Given_TallyPay_failing_twice_then_the_third_try_is_authorized_under_one_key` and `Given_TallyPay_down_then_the_hold_is_unavailable_and_can_be_asked_again`.

## 16.5 Charging to Billing: Customer/Supplier

### Who plans for whom

For session facts Charging is upstream and Billing reads; for payments Billing is upstream, owning the hold API the journey calls. Evans's **Customer/Supplier** fits both: the downstream team is the customer, its needs go on the upstream team's backlog, and the two agree on acceptance tests for the interface ([*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), ch. 14 "Maintaining Model Integrity", section "Customer/Supplier Development Teams"; [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), p. 32). The journey's needs shaped Billing's API: the caller names the hold, and every refusal carries a stable code from `HoldProblemCodes`, append-only because the port maps each one.

### The port's adapter

Tag `ch16-s05` adds `BillingPaymentPort`, the journey's `IPaymentPort`, to `Charging.Actors`, which references only Billing's contracts:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/Ports/BillingPaymentPort.cs @ ch16-s05
public async Task<PaymentPortResult> PlaceHoldAsync(
    IdempotencyKey key, DriverRef driver, Money amount, CancellationToken cancellationToken)
{
    var request = new PlaceHoldRequest(
        key.Value, driver.Value, amount.Amount, amount.Currency.Code);
    using var response = await billing.PostAsJsonAsync("/holds", request, cancellationToken);
    return response.StatusCode switch
    {
        HttpStatusCode.Created or HttpStatusCode.OK =>
            Placed(await ReadAsync<HoldResponse>(response, cancellationToken)),
        HttpStatusCode.PaymentRequired =>
            Declined(await ReadAsync<HoldProblem>(response, cancellationToken)),
        _ => throw NoAnswer(response),
    };
}
// ...
/// <summary>A hold Billing never placed is a hold with nothing to release.</summary>
public async Task<PaymentPortResult> VoidAsync(
    IdempotencyKey hold, CancellationToken cancellationToken)
{
    using var response = await billing.PostAsync(
        $"/holds/{hold.Value}/void", content: null, cancellationToken);
    return response.StatusCode switch
    {
        HttpStatusCode.OK or HttpStatusCode.NotFound => new HoldVoided(hold.Value),
        _ => throw NoAnswer(response),
    };
}
```

The adapter is Charging's small Anticorruption Layer toward Billing: status codes and Billing's DTOs in, the journey's own inputs out. A refusal is an answer and becomes an input: a capture refused with 402, 404 or 409 is `CaptureFailed` with Billing's code. No answer (a 503, a 500 or a timeout) throws, the task piped to the journey fails, and the journey asks again under the same key (sections 15.5 and 15.6).

`AddJourneyPorts()` registers the adapter at `http://billing`, which service discovery resolves to the Aspire resource. This client keeps the host's standard resilience handler: a repeated request is safe because Billing is idempotent by hold id.

The AppHost adds `billingdb`, Billing, and TallyPay's stand-in `fakepsp`, which answers one request in ten with 503 (`FLAKY_RATE` 0.1). A hold placed with one flaky answer:

```mermaid
sequenceDiagram
    participant ChargingJourneyActor
    participant BillingPaymentPort
    participant HoldEndpoints
    participant TallyPayClient
    participant FakePsp
    ChargingJourneyActor->>BillingPaymentPort: PlaceHoldAsync(key, driver, USD 50.00)
    BillingPaymentPort->>HoldEndpoints: POST /holds (holdId = key)
    HoldEndpoints->>TallyPayClient: PreauthorizeAsync(key)
    TallyPayClient->>FakePsp: POST /v1/preauth, X-Idempotency-Key = key
    FakePsp-->>TallyPayClient: 503 (flaky, nothing recorded)
    TallyPayClient->>FakePsp: POST /v1/preauth, same key
    FakePsp-->>TallyPayClient: STATUS_CD 00, AUTH_ID, TXN_DT
    TallyPayClient-->>HoldEndpoints: Authorized(reference, date)
    HoldEndpoints-->>BillingPaymentPort: 201 Created, HoldResponse
    BillingPaymentPort-->>ChargingJourneyActor: HoldPlaced (piped to the actor)
```

The journey never sees TallyPay's 503.

> **Try it**
>
> ```bash
> git checkout ch16-s05
> git diff ch16-s04 ch16-s05 --stat
> git diff ch16-s04 ch16-s05 -- src/Charging/Ohmline.Charging.Actors/Journeys/Ports
> dotnet test --solution Ohmline.slnx
> dotnet run --project src/Ohmline.AppHost
> ```
>
> The diff shows `12 files changed, 303 insertions(+), 23 deletions(-)`. The run reports `total: 1991`, `failed: 0`, among them the 11 cases of `BillingPaymentPortTests`, such as `Given_no_answer_from_Billing_then_the_task_fails_and_the_journey_asks_again`. With the AppHost running, register a tariff, a charge point, a site and a token on `http://localhost:5180` and post to `/journeys`: `GET /journeys/{id}` reports `"step":"awaiting-energy-flow"` at version 4, the hold placed through Billing and the TallyPay stand-in. Finishing the session takes the journey to `"completed"` at version 7, Billing's `GET /receipts/{sessionId}` returns the receipt, and the feed shows the session:
>
> ```text
> $ curl "http://localhost:5180/feeds/charging?after=0&limit=5"
> {"entries":[{"position":1,"event":{"type":"ohmline.charging.session-completed.v1","price":{...},
> ...,"connectorId":"OHM-SLC-0101/1"}}],"next":"/feeds/charging?after=1&limit=5"}
> ```
>
> The keys come back in `jsonb`'s order, shortest first, which is why `PublishedLanguage.Json` sets `AllowOutOfOrderMetadataProperties`: System.Text.Json otherwise expects the `type` discriminator first.

::: story

## The story: When it rains

On Monday I was at the depot at half past five. It was dark, and under the yard lights the rain was turning to sleet. I left the hatchback on the street side of the fence and walked in through the gate.

Rachel was at the top of the row in a yellow rain jacket, with her clipboard in a clear plastic bag. She looked at my shoes and said nothing about them.

"You're not on my sheet."

"No. I came to see what you do when it rains."

"Same as when it doesn't." She set off, and I went with her. "Slower. And there's a bag on the clipboard."

We walked the row as the first buses pulled out. At each charger she stopped, read the screen through the wet, wrote something with her hand inside the bag, and went on. I carried nothing and did nothing. By the fourth charger my feet were soaked and I had stopped pretending they weren't.

She told me Thursday night in about six sentences. The phone rang. It was a notice, and the old system said it had dealt with it. She sent the duty officer out with the phone. They went charger by charger. The new one she stopped, since she couldn't count it. Then she went to bed.

"Were you angry?"

"Who at? She did what I'd have done."

At Thanksgiving my father had asked me whether Rachel had people, and I hadn't known. I asked her now, three months late.

"My sister's in the valley. She holds dinner till four so I can come off shift." She wrote a number down. "You could have asked."

"I know."

A bus went by us with all its lights on and nobody aboard but the driver.

"Friday," she said. "After Friday this isn't supposed to be me." She said it like a time off her sheet.

At the end of the row stood the Chargewell, with the film still on its screen and sleet sliding down the film. She read what she could of it, wrote nothing, and started back.

That afternoon I went to Kevin's desk by the window in a coat that was still wet. I hadn't been home. I had stayed in the yard until the night shift was back, and after that I had sat in the car, outside the depot for a while and then outside the office for a longer one.

"Emily," he said, in the voice he had for work.

"I want to tell you about December."

"I know what you did."

"Why, then." I had rehearsed it in the car, and it came out in another order. "I'd said yes to Janet. The first week back. I didn't tell you, because you would have said no, and you'd have been right. And then we'd have switched when your count said so. I wanted it to be mine."

He was a long time answering. Sleet ticked on the window beside him. On his second screen was the photograph of the October wall, and I looked at that, since I couldn't look at him.

"I let Janet count ten on one process for two weeks," he said. "I knew on the first day what it was a count of. I liked being the one with the number."

It was what I had just told him, in fewer words, and he had gotten to it without sitting in a car first.

He didn't say it was all right. I hadn't said that to him either. My coat dripped on his floor, and neither of us did anything about it.

"Are you coming to the yard tomorrow?" he said. "I'm taking Doug last week's anomalies."

On Tuesday it was dry, for the first time in a week, and we stood at the end of the row with the Gateway developer. Kevin gave Doug the page. Doug got no further than the top line.

"Nothing loses a thousandfold in a minute. It went up by ten or so, and it counts in kilowatt-hours. That's this one." He put a hand flat on the Chargewell. "I could have told somebody that before it was bolted down."

The Gateway developer had a laptop open on top of the charger. "Its time has no offset. I've been reading it as local."

"Whose local? It's UTC. It doesn't say so. And a driver's token will come in lower case."

"You carry all of that round with you," Kevin said.

"Two rewrites went past me without asking for it." Doug peeled the film off the screen in one piece, folded it, and put it in his pocket. "Somebody find a keyboard."

He dictated and the Gateway developer typed, one sentence to a quirk. He took his time over each, and had his eyes shut for some of them. A unit that is neither Wh nor kWh gets refused, he said, and nobody guesses. Kevin and I had nothing to do but listen, and we did it from the same side of the charger. By the afternoon Thursday's reading from the Chargewell CW-11 and one from a Voltaris VX-22 both came out as 1,210,500 Wh.

Doug had four AssetTrack rows left. One had come back that morning, corrected, and he read it out with no expression. "`Publc`." Then he looked past me, through the fence, at the hatchback. "Still running, that."

Kevin had one more thing to show him: a start sent to a charger that wasn't connected. The journey asked it seven times, five seconds each. That made 35 seconds of asking a charger that anybody standing in the yard could see was dark.

"Which of yours go dark?" I asked.

"That's twice in one day I've been asked," Doug said, and went to find out.

:::

## 16.6 The Device Gateway: OCPP frames to domain commands

### A protocol bent by its vendors

Charge points talk to their operator over a WebSocket in a protocol shaped like [OCPP 1.6J](https://openchargealliance.org/protocols/open-charge-point-protocol/), where every message is a JSON array ([OCPP-J 1.6 specification](https://github.com/mobilityhouse/ocpp/blob/master/docs/v16/ocpp-j-1.6-specification.pdf), section 4.2, "Message structures for different message types"): `[2, "id", "Action", {payload}]` for a call, `[3, "id", {payload}]` for its result, `[4, "id", "ErrorCode", "description", {details}]` for its error. **Ohmline's gateway speaks a simplified subset in the style of OCPP 1.6J. It is not OCPP and makes no claim of conformance to any version.**

Each vendor bends the protocol: a second Big Ball of Mud (section 5.6). The fixtures record two fictional vendors. A Voltaris VX-22 reports the register in Wh with a `measurand` (the name of the quantity measured) and an OCPP transaction id; a Chargewell CW-11 reports `"value":"1210.5","unit":"kWh"` with neither, sends lower-case tokens and times without an offset. A gateway that assumed Wh would record a `MeterAnomalyDetected` (section 7.7). OCPP also calls a charging session a "transaction" and numbers it with an integer. The Device Gateway is the ACL in front of all this.

### Frames and translations as unions

`Ohmline.DeviceGateway.Ocpp` references no Akka. `OcppFrameParser.Parse` returns `Result<OcppFrame, FrameError>`, where `OcppFrame` is a union of `Call`, `CallResult` and `CallError`; a frame is never persisted or told (ADR 0003).

`OcppTranslator.Translate(call, context, now, commandId)` returns a `Translation`: `Translated` (commands for Charging, the charger's reply, the next `ChargerContext`), `Ignored` or `Malformed`, each with a reply. The commands are `public union ChargingCommand(ChargePointCommand, SessionCommand);`. `ChargerContext` holds what the gateway remembers about one charger: connector statuses, starts Ohmline asked for, and each open OCPP transaction with its session. This is section 7.4's decider shape, applied to a protocol.

### What a status means

A `StatusNotification` is a command only when it changes something Charging knows:

```csharp
// File: src/DeviceGateway/Ohmline.DeviceGateway.Ocpp/Translation/OcppTranslator.cs @ ch16-s06
var connector = status.ConnectorId;
var before = context.Statuses.GetValueOrDefault(connector);
var session = context.OnConnector(connector)?.SessionId;
var chargePoint = context.ChargePointId;
ChargingCommand? change = (before, status.Status, session) switch
{
    (_, "Faulted", _) =>
        new ReportConnectorFault(commandId, chargePoint, connector, status.ErrorCode),
    ("Faulted", "Available", _) =>
        new ClearConnectorFault(commandId, chargePoint, connector),
    ("Finishing", "Available", _) =>
        new ReleaseConnector(commandId, chargePoint, connector),
    (_, "SuspendedEV", { } suspended) =>
        new SuspendCharging(commandId, suspended, new ByEv()),
    (_, "SuspendedEVSE", { } suspended) =>
        new SuspendCharging(commandId, suspended, new ByCharger()),
    ("SuspendedEV" or "SuspendedEVSE", "Charging", { } resumed) =>
        new ResumeCharging(commandId, resumed),
    _ => null,
};

return new Translated(
    change is { } changed ? [changed] : [],
    Reply(call, Empty),
    context with { Statuses = context.Statuses.SetItem(connector, status.Status) });
```

Every other status is remembered and answered with `{}`.

The gateway accepts a `StartTransaction` only if `PendingStarts` holds that token on that connector, because only a journey holds the money a session needs; any other is answered `Invalid`. An accepted start becomes `OccupyConnector` and `StartSession`. Its OCPP transaction id is 31 bits of the session id, so a session keeps its number after a reconnection.

### Vendor quirks, normalized at the border

Every register reading becomes whole Wh, and a unit that is not energy is refused:

```csharp
// File: src/DeviceGateway/Ohmline.DeviceGateway.Ocpp/Translation/OcppTranslator.cs @ ch16-s06
private static long WattHours(SampledValue sample)
{
    var value = decimal.Parse(sample.Value, NumberStyles.Float, CultureInfo.InvariantCulture);
    return sample.Unit switch
    {
        null or "Wh" => (long)decimal.Round(value, MidpointRounding.AwayFromZero),
        "kWh" => (long)decimal.Round(value * 1000m, MidpointRounding.AwayFromZero),
        var unit => throw new FormatException($"A register in {unit} is not energy."),
    };
}
```

A sample without a `measurand` counts as the energy register, a reading without an OCPP transaction id belongs to the open OCPP transaction on its connector, tokens are upper-cased, and a time without an offset is UTC, never the gateway machine's local time.

A Pluggable Component Framework of per-vendor rules (section 5.9) is not needed until two vendors' quirks contradict each other.

> **Try it**
>
> ```bash
> git checkout ch16-s06
> git diff ch16-s05 ch16-s06 --stat
> git diff ch16-s05 ch16-s06 -- src/DeviceGateway/Ohmline.DeviceGateway.Ocpp
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `31 files changed, 1235 insertions(+)`, eleven of them recorded frames. The run reports `total: 2031`, `failed: 0`, among them both vendor rows of `Given_a_meter_reading_then_the_session_records_its_register_in_Wh`.

## 16.7 Connection actors and the charger simulator

### A socket that lives for days

A charger's frames must reach Charging in order, and each must be answered. So **one `ChargerConnectionActor` per WebSocket** owns the connection's `ChargerContext`, takes frames one at a time, and keeps timers for silence and unanswered calls. It is neither sharded nor persistent: its identity is the socket, and a charger that reconnects gets a new actor that learns again from the boot notification.

### Joining the cluster without hosting Charging

The gateway joins the nodes' Akka.NET cluster with the role `gateway` (ADR 0005). `AddChargingProxies()` registers Charging's serializer and a `WithShardRegionProxy` for each of its regions; a proxy routes to entities on the charging nodes and hosts none (section 12.2). Shared cluster, contracts and serializer ids are the Partnership on the map: the teams must plan releases together (section 21.7).

### In order, one call at a time

When a call translates into commands, the actor sends them and stashes everything else until they are answered:

```csharp
// File: src/DeviceGateway/Ohmline.DeviceGateway/Connections/ChargerConnectionActor.cs @ ch16-s07
/// <summary>A call's commands are on their way to Charging: everything else waits.</summary>
private void Forwarding()
{
    // ...
    Receive<Disconnected>(_ => Context.Stop(Self));
    ReceiveAny(_ => Stash.Stash());
}
// ...
private void Translated(Call call, Translated translated)
{
    var before = _context;
    _context = translated.Context;
    // ...
    if (translated.Commands.IsEmpty)
    {
        Send(translated.Reply);
        return;
    }

    SendToChargingAsync(_regions, translated.Commands, _options.AskTimeout).PipeTo(
        Self,
        success: rejected => new Forwarded(translated.Reply, rejected),
        failure: cause => new ForwardFailed(call.MessageId, before, cause));
    Become(Forwarding);
}
```

`SendToChargingAsync` asks the proxies one command at a time, in order; nothing is awaited inside the mailbox (section 2.8). The charger is answered only after the last one. If Charging does not answer, the actor restores its previous context and replies with an OCPP `InternalError`, so the charger sends the call again.

### Commands to a charger, wherever it is

The journey's `RemoteStart` must find the one gateway node that holds the socket, and a shard region would place the charger's entity on *some* gateway node. So the connection actor subscribes at boot to the **DistributedPubSub** topic `charger-commands-{chargePointId}`, and the journey's charger port publishes `RemoteStart`, `RemoteStop` and `SetChargingProfile` there:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Journeys/Ports/GatewayChargerCommandPort.cs @ ch16-s07
private async Task<ChargerCommandResult> AskAsync(
    ChargerCommand command, CancellationToken cancellationToken)
{
    var mediator = DistributedPubSub.Get(system).Mediator;
    var publish = new Publish(ChargerTopics.Of(command.ConnectorId.ChargePointId), command);
    for (var attempt = 1; ; attempt++)
    {
        try
        {
            var reply = await mediator.Ask<ChargerCommandReply>(
                publish, Attempt, cancellationToken);
            return reply switch
            {
                ChargerCommandAccepted accepted => new ChargerAccepted(accepted.ConnectorId),
                ChargerCommandRejected rejected =>
                    new ChargerRejected(rejected.ConnectorId, rejected.Reason),
            };
        }
        catch (AskTimeoutException) when (attempt < Attempts)
        {
            // Not yet known on this node, or the charger is slow: ask again.
        }
    }
}
```

A mediator (section 14.4) that runs only on `charging` nodes never sees the gateway's subscription; `WithDistributedPubSub(role: "")` runs it everywhere. Its registry spreads by gossip, in about a second, and a command published sooner becomes a dead letter. Hence seven asks of 5 s, 35 s in all, longer than the gateway's 30 s `CallTimeout`, so a silent charger comes back as a refusal.

Seven asks must not mean seven calls. `ChargerConnectionActor.Ask` keeps the requests in flight: a repeated ask joins the pending call, and the charger's answer, or a timeout's refusal, goes to all who joined. `RemoteStart` also remembers its answer under the journey's idempotency key.

```mermaid
sequenceDiagram
    participant ChargingJourneyActor
    participant GatewayChargerCommandPort
    participant Mediator as DistributedPubSubMediator
    participant ChargerConnectionActor
    participant Charger
    ChargingJourneyActor->>GatewayChargerCommandPort: RemoteStartAsync(key, connector, ...)
    GatewayChargerCommandPort->>Mediator: Ask Publish(charger-commands-OHM-SIM-6889, RemoteStart)
    Mediator->>ChargerConnectionActor: RemoteStart (sender = the ask)
    ChargerConnectionActor->>Charger: [2, id, RemoteStartTransaction, ...]
    Charger-->>ChargerConnectionActor: [3, id, status Accepted]
    ChargerConnectionActor-->>GatewayChargerCommandPort: ChargerCommandAccepted
    GatewayChargerCommandPort-->>ChargingJourneyActor: ChargerAccepted (piped)
    Charger->>ChargerConnectionActor: [2, id2, StartTransaction, ...]
    ChargerConnectionActor->>ChargerConnectionActor: OccupyConnector, then StartSession, via proxies
    ChargerConnectionActor-->>Charger: [3, id2, transactionId]
```

`StartSession` needs a site, a tariff and a spend cap that `RemoteStart` does not carry, so the gateway looks up the site and takes the tariff id and spend cap from its configuration: a shortcut (exercise 1).

### A charger you can run

`tools/Ohmline.Simulator` plays N chargers and their drivers: each creates its own charge point `OHM-SIM-nnnn`, connects, boots, and runs `plug-in-and-charge` (12.5 kWh in three readings), `fault` or `disconnect`.

> **Try it**
>
> ```bash
> git checkout ch16-s07
> git diff ch16-s06 ch16-s07 --stat
> git diff ch16-s06 ch16-s07 -- src/DeviceGateway/Ohmline.DeviceGateway
> dotnet test --solution Ohmline.slnx
> dotnet run --project src/Ohmline.AppHost
> dotnet run --project tools/Ohmline.Simulator -- --chargers 3 --scenario plug-in-and-charge
> ```
>
> The diff shows `53 files changed, 2056 insertions(+), 226 deletions(-)`. The run reports `total: 2070`, `failed: 0`, among them `Given_the_same_start_asked_again_then_the_charger_is_asked_once`. With the AppHost running, the simulator prints (session ids differ):
>
> ```text
> $ dotnet run --project tools/Ohmline.Simulator -- --chargers 3 --scenario plug-in-and-charge
> 3 charger(s), scenario plug-in-and-charge, gateway http://localhost:5190/, node ...
> OHM-SIM-6889: session 01a1ac7d-4844-79ab-bbee-de5124df566c, completed
> OHM-SIM-8107: session 01a1ac7d-4844-7b0a-82f9-3a99b02b0c23, completed
> OHM-SIM-3059: session 01a1ac7d-4844-7463-b188-766661f8d459, completed
> ```
>
> Billing's receipt for the first shows `"energyKwh":12.5` and one line, `"code":"energy","quantity":12.5,"unit":"kWh","unitPrice":0.42,"amount":5.250`.

::: story

## The story: Nobody phoned

On Wednesday Janet stood in the depot office in front of the wall screen, the old board on the left and the new one on the right, and asked what she was choosing between.

"Everything at the depot moves today," I said, "or only the notices. If it's only the notices, the old system goes on starting sessions and taking payment here."

"Which can I undo?"

"The second. In a morning. It's the ugly one."

"I can explain ugly to a board. I can't explain another forty minutes." She turned to Kevin. "From a charger to a receipt. What has been tried?"

"Each joint by itself. All of them at once, never."

"Then do it once. I'd like the next thing I sign to have happened."

One setting switches off the old curtailment handler at the depot. It was the handler from September, the one that had done what it was told. It had been patched that same week, and had run every notice since with Rachel walking behind it. I offered to make the change. I meant it kindly.

"I wrote it," Kevin said. He read the line twice before he committed it, which is a long time to watch somebody read one line. Janet watched too, with her coat over her arm, and didn't leave until it was done.

After that there was nothing to do but wait, and I am bad at waiting: at four I tidied `EnergyKwh` to `Energy` in the `SessionCompleted` that Billing reads, with every test green. That evening Hannah phoned about a receipt for USD 5.25 and 0 kWh, and it was gone before morning.

On Thursday Kevin and I drove out in one car. We argued the whole way about which exit was quicker, and I enjoyed it more than I could have explained to him. We were in the depot office by half past seven. It was dark. The yard lights were on, and every bus had a wet shine along its roof. I had never met the evening duty officer. She made us tea without asking whether we wanted any, and told me the one about Nicole and the second while the kettle boiled.

We had no reason to think it would be that night. Northgate had named the week and nothing else, and the week had a day and a half left in it. Kevin sat on a chair meant for drivers and read a printout. I drank the tea and watched the old board, out of habit, and then made myself watch the new one. The duty officer did the crossword in pen.

At 19:48 it came. Northgate asked for 60 kW.

She had one arm in her jacket before she had finished reading.

"Stay," Kevin said. "Please."

She stopped with the jacket hanging from one shoulder. She looked at the desk phone. A week before, she had picked it up. Then she put the other arm in after all, and pushed both hands down into the pockets, where we could see the shape of them. Kevin was on his feet. He put his on the back of his chair. I put mine on my knees. Since September the answer to that message had been somebody going out through that door, and now the three of us stayed where each could see that the other two weren't going to.

I counted. I couldn't help it. The kettle ticked as it cooled. Somewhere around four it came to me that I hadn't decided where I would stop.

I got to eight.

"Version 2," Kevin read. "130 to share."

On the right-hand board the chargers took their new limits within seconds, row after row, with nobody near them. I had worked since September for that and had never watched it happen to a real yard. I had thought it would feel like more. Through the window nothing looked any different. There were buses, and lights.

"Is that it?" the duty officer said.

"That's all it does," Kevin said.

She stayed where she was, in her jacket. I found that I was still holding my knees.

One row hadn't changed. A charger that had been dark since the afternoon hadn't answered. A minute later a bus plugged in. The budget granted it power at once, and nothing reached it.

Any of us could have set it by hand, on the one evening that had to show nobody did. The duty officer looked at Kevin. Kevin looked at the board. Her hands stayed in her pockets. Mine stayed on my knees, and they are not hands that stay where they are put.

Some minutes went by. Then the fleet manager was in the doorway.

"I've got a bus plugged in and getting nothing."

"Its grant is queued behind the dark charger's limit," Kevin said, "which is still being offered, 35 seconds at a time."

"And on a morning when it's every bus?"

"They all wait the same. I don't know yet how to stop it."

Outside, the bus's charger lit up. The duty officer took her hands out of her pockets and looked at them.

"I'll ask again next week," the fleet manager said.

On the way out we passed the electrical room. The door was open. The mini PC was where it had always been, with TEMPORARY across its case, still switched on.

"What does it still do?" I asked.

"I'm not sure anyone knows."

By Friday morning the night's run stood at 2,111 tests. One of them went from a simulated charger to a receipt through every process, because Janet had asked. A handful failed if a published name changed, because Hannah had.

I was at the depot at half past five again, in different shoes. The record was on Rachel's desk before she was: one typed page, for Janet to sign. Every record before it had been in her handwriting.

She came in off the yard and saw me, and then saw the page. She put her phone down on the desk, face up, the way it must lie on her kitchen table. She read the page standing, with her glasses on. It didn't take long. I had wondered all the way out what I would say when she had finished, and I had nothing.

She looked at the phone beside the page.

"Nobody phoned," she said.

:::

## 16.8 The grid operator ACL and a projection-fed dispatcher

### A signal in someone else's words

Northgate publishes demand-response events in an OpenADR-like shape, played by `tools/Ohmline.FakeGridOperator` at `GET /signals?since={sequence}`: revisions with an `eventID`, a `modificationNumber`, an `eventStatus`, targets named by `venID` (Northgate's id for a site), and intervals with a start, an ISO 8601 duration such as `PT2H` and a negative `payload` in kW, W or MW. Site Energy knows only `ApplyCurtailment(SiteId, Power)` and `EndCurtailment(SiteId)` (section 7.8).

The ACL, `Ohmline.SiteEnergy.Acl.GridOperator`, is a pure translator and an actor that polls.

### What each site should be doing now

The translator maps each `venID` to a site through configuration (`NG-VEN-0042` to `slc-depot`) and decides, from the latest revision of every event, how much each site should be curtailed now:

```csharp
// File: src/SiteEnergy/Ohmline.SiteEnergy.Acl.GridOperator/GridSignalTranslator.cs @ ch16-s08
/// <summary>The deepest cut in force wins; with none, the last event restores.</summary>
private static GridInstruction Instruction(
    SiteId site, IReadOnlyList<DemandResponseEvent> revisions, DateTimeOffset now)
{
    var inForce = revisions
        .Select(revision => (Revision: revision, Reduction: ReductionAt(revision, now)))
        .Where(cut => cut.Reduction is not null)
        .OrderByDescending(cut => cut.Reduction!.Value.Kilowatts)
        .FirstOrDefault();
    if (inForce.Revision is { } deepest)
    {
        return new Curtail(
            site, inForce.Reduction!.Value, deepest.EventId, deepest.ModificationNumber);
    }

    var latest = revisions.MaxBy(revision => revision.Sequence)!;
    return new Restore(site, latest.EventId, latest.ModificationNumber);
}
```

The command id is derived from the site, the event, its modification number and the purpose, so the budget's recent-command window (section 12.6) recognizes a repeat.

`GridSignalPoller` runs as the cluster singleton `grid-signal-poller`. Every 5 s it pipes the next page of signals to itself, keeps the latest revision of each event, and tells a site only when what it should be doing has changed, never while an earlier command to it is in flight. A failed poll still re-evaluates. It persists nothing; a poller that takes over reads Northgate from the start and tells every site once, which the derived ids make harmless.

### From allocations to chargers

A curtailment makes `SitePowerBudget` record `AllocationsRebalanced` (section 7.8), which the chargers do not know yet. The bridge is a projection with no table (section 15.1):

```csharp
// File: src/Charging/Ohmline.Charging.ReadModels/Dispatch/ChargingProfileDispatcher.cs @ ch16-s08
public async Task<ImmutableArray<LiveUpdate>> HandleAsync(
    EventEnvelope envelope, NpgsqlTransaction transaction, CancellationToken cancellationToken)
{
    if (envelope.Event is not ISiteAllocationEvent allocations)
    {
        return [];
    }

    var port = chargers ?? throw new InvalidOperationException(
        $"{nameof(ChargingProfileDispatcher)} tells chargers only when it runs in a node.");
    await Task.WhenAll(ProfilesFor(allocations, envelope.SequenceNr).Select(profile =>
        port.SetChargingProfileAsync(
            profile.ConnectorId, profile.Limit, profile.Version, cancellationToken)));
    return [];
}
// ...
public static ImmutableArray<SetChargingProfile> ProfilesFor(
    ISiteAllocationEvent allocations, long version) =>
    [
        .. allocations.Allocations
            .Where(allocation => allocation.Allocated is not null)
            .Select(allocation => new SetChargingProfile(
                allocation.ConnectorId, allocation.Allocated!.Value, version)),
    ];
```

The dispatcher reads Site Energy's events only through `ISiteAllocationEvent`, the view it publishes. A connector that waits gets a zero profile; a released one gets none. The version is the site budget's aggregate version. Delivery is at least once; `ChargerConnectionActor.Profile` answers a version the connector already has, or an older one, without calling the charger.

```mermaid
flowchart LR
    Northgate[(FakeGridOperator)] -- "GET /signals" --> Poller[GridSignalPoller]
    Poller -- "ApplyCurtailment" --> Budget[SitePowerBudgetActor]
    Budget -- "AllocationsRebalanced" --> Journal[(Journal)]
    Journal -- "site-energy tag" --> Dispatcher[ChargingProfileDispatcher]
    Dispatcher -- "SetChargingProfile v7" --> Port[GatewayChargerCommandPort]
    Port -- "charger-commands topic" --> Connection[ChargerConnectionActor]
    Connection -- "OCPP SetChargingProfile" --> Charger[Charger]
```

The dispatcher's failure policy is `RecordAndSkip(MaxRetries: 3)`: a charger that cannot be told keeps its old limit until the next allocation, while a stopped dispatcher would leave every charger on its old one. The cost: a disconnected charger's profile fails only after the port's seven asks, and `Task.WhenAll` holds the stream that long on every retry. One offline charger delays every later allocation by minutes before the event is recorded in `projection_failures` and skipped (exercise 4).

> **Try it**
>
> ```bash
> git checkout ch16-s08
> git diff ch16-s07 ch16-s08 --stat
> git diff ch16-s07 ch16-s08 -- src/SiteEnergy/Ohmline.SiteEnergy.Acl.GridOperator
> dotnet test --solution Ohmline.slnx
> dotnet run --project src/Ohmline.AppHost
> ```
>
> The diff shows `31 files changed, 1081 insertions(+), 5 deletions(-)`. The run reports `total: 2090`, `failed: 0`, among them `Given_two_events_in_force_then_the_deepest_cut_wins` and `Given_a_revision_that_cancels_the_event_then_the_site_is_restored`. With the AppHost running and `slc-depot` configured, post an event for `NG-VEN-0042` with a 60 kW reduction to the fake grid's `/signals` (its port is assigned at start; the dashboard shows it). About 8 s later `GET /sites/slc-depot/budget` shows `"version":2,"effectiveCapacityKw":130,"curtailmentKw":60`; post the same event as `cancelled` and it shows `"version":3,"effectiveCapacityKw":190,"curtailmentKw":0`.

## 16.9 System tests with Aspire

### What no other test covers

A **system test** covers the joints between processes: it starts the system and drives it from outside, in the domain's words.

`Aspire.Hosting.Testing` 17.0.1 starts section 12.10's AppHost: the PostgreSQL container and, as processes, every project but the simulator. The test names the AppHost by a generated type, `Projects.Ohmline_AppHost` ([Aspire's testing guide](https://aspire.dev/testing/write-your-first-test/)):

```csharp
// File: tests/Ohmline.SystemTests/ChargeToReceiptTests.cs @ ch16-s09
[Fact]
public async Task Given_a_charger_and_a_driver_then_a_charge_ends_with_a_receipt()
{
    var appHost = await DistributedApplicationTestingBuilder
        .CreateAsync<Projects.Ohmline_AppHost>(Ct);
    await using var app = await appHost.BuildAsync(Ct).WaitAsync(Startup, Ct);
    await app.StartAsync(Ct).WaitAsync(Startup, Ct);
    // In the order the AppHost starts them: each waits for what it needs (WaitFor), and
    // healthy means an Up member of the cluster for a node and the gateway.
    foreach (var resource in new[] { "node", "billing", "gateway" })
    {
        await app.ResourceNotifications.WaitForResourceHealthyAsync(resource, Ct)
            .WaitAsync(Startup, Ct);
    }

    var options = new SimulatorOptions(
        app.GetEndpoint("gateway", "http"),
        app.GetEndpoint("node", "http"),
        Chargers: 1,
        SimulatorOptions.PlugInAndCharge);
    var charged = await Scenarios.PlugInAndChargeAsync(options, number: 1, Ct);

    charged.Outcome.ShouldBe("completed");
    var receipt = await ReceiptAsync(app.CreateHttpClient("billing"), charged.SessionId!.Value);
    receipt.ConnectorId.ShouldBe($"{charged.ChargePointId}/1");
    receipt.EnergyKwh.ShouldBe(12.5m);
    receipt.Total.ShouldBe(5.25m);
    receipt.Lines.ShouldBe([new ReceiptLine("energy", 12.5m, "kWh", 0.42m, 5.25m)]);
}
```

`[Trait("Category", "System")]` keeps the test out of the fast loop. Run it alone: a few SQLite-backed actor tests have timed out beside it.

### The launch-profile gotcha

`CreateHttpClient` and `GetEndpoint` need a named endpoint. [Aspire derives a project's endpoints from its launch profile](https://aspire.dev/integrations/dotnet/launch-profiles/), named by scheme, so a project with `ExcludeLaunchProfile = true` and no `WithHttpEndpoint` has none. Billing and the gateway therefore use launch profiles; the nodes, which would all share one profile's address, declare `WithHttpEndpoint(port: 5180 + index, name: "http")`. Fixed ports break section 12.9's any-free-port rule, so a system test owns its machine.

### WaitFor, and what the first run found

`WaitFor` holds a resource back until another is healthy. While PostgreSQL boots, `3D000: database "billing" does not exist` in the log is Aspire's health probe, and normal.

On the first run Billing read the feed before the seed node had created its table, and got a 500 (`42P01`). Now it waits:

```csharp
// File: src/Ohmline.AppHost/AppHost.cs @ ch16-s09
// Billing reads the feed from the seed node, so it starts once the seed is an Up member.
billing.WithReference(seed).WaitFor(seed);
```

Without the table, the feed now answers `503 Service Unavailable` with `Retry-After: 1`.

> **Warning:** A system test is the slowest and least specific test you have. When it fails, the cause can be in any process the AppHost started, and the logs are the only witness. Keep business rules in the layers below, where a failure names its rule, and keep system tests to a few journeys that cross every boundary.

> **Try it**
>
> ```bash
> git checkout ch16-s09
> git diff ch16-s08 ch16-s09 --stat
> git diff ch16-s08 ch16-s09 -- src/Ohmline.AppHost tests/Ohmline.SystemTests
> export DOCKER_HOST=unix:///run/user/$(id -u)/podman/podman.sock
> dotnet test --project tests/Ohmline.SystemTests
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `10 files changed, 191 insertions(+), 15 deletions(-)`. The system test project reports one test, `Given_a_charger_and_a_driver_then_a_charge_ends_with_a_receipt`, passed after 35 to 40 s. The whole solution reports `total: 2092`, `failed: 0`.

## 16.10 Contract tests for the Published Language

### The rename that every test would let through

Rename `EnergyKwh` to `Energy` and every Charging test passes, because relay and tests share the type. A Billing on the old contract finds no `energyKwh` and reads 0; one rebuilt on the new misreads existing entries. A Published Language needs two tests. A golden file (section 10.3) fails when the *wire* shape changes. In a **consumer-driven contract** ([Robinson, 2006](https://martinfowler.com/articles/consumerDrivenContracts.html)), the consumer states what it reads and the provider's build checks that it still gets it. [Pact](https://docs.pact.io/) carries those expectations between repositories; in one repository, a test project referencing both sides is enough.

### Charging's side

`tests/Ohmline.ContractTests` holds a sample and a golden file for every integration event and Billing DTO; a reflection test fails a new event without both. Each event must serialize to its golden file and read back from it:

*File: tests/golden/published-language/ohmline.charging.session-completed.v1.json @ ch16-s10*

```json
{
  "type": "ohmline.charging.session-completed.v1",
  "sessionId": "019a4f6e-1c40-7a51-8e2f-3b1d00000a01",
  "tokenUid": "04A2B3C4D5E6F7",
  "connectorId": "OHM-SLC-0042/1",
  "energyKwh": 30,
  "price": {
    "currency": "USD",
    "total": 13.60,
    "lines": [
      {
        "code": "energy",
        "quantity": 30,
        "unit": "kWh",
        "unitPrice": 0.42,
        "amount": 12.60
      },
      {
        "code": "session-fee",
        "quantity": 1,
        "unit": "session",
        "unitPrice": 1,
        "amount": 1
      }
    ]
  },
  "startedAt": "2026-11-04T14:40:00+00:00",
  "endedAt": "2026-11-04T15:25:00+00:00",
  "eventId": "019a4f6e-1c40-7f3e-9c2a-5d1b00000b01",
  "occurredAt": "2026-11-04T15:25:00+00:00"
}
```

The rename now fails this test. Accepting it with `OHMLINE_ACCEPT_GOLDEN=1` is wrong: add a `.v2` beside `.v1` (section 20.9), never edit `.v1`.

### Billing's side

The consumer test runs Billing's real `ChargingFeedReader` over Charging's golden feed page:

```csharp
// File: tests/Ohmline.ContractTests/BillingReadsTheFeedTests.cs @ ch16-s10
[Fact]
public void Given_a_version_and_a_kind_of_event_Billing_does_not_know_then_it_steps_over_them()
{
    var page = GoldenJson();
    var entries = page["entries"]!.AsArray();
    var v2 = entries[0]!.DeepClone();
    v2["position"] = 42;
    v2["event"]!["type"] = "ohmline.charging.session-completed.v2";
    entries.Add(v2);
    entries.Add(new JsonObject
    {
        ["position"] = 43,
        ["event"] = new JsonObject { ["type"] = "ohmline.charging.tariff-changed.v1" },
    });

    var items = ChargingFeedReader.Read(Read(page.ToJsonString()));

    items.Select(item => item.Value.GetType().Name).ShouldBe(
        [nameof(CompletedSession), nameof(SkippedEntry), nameof(SkippedEntry)]);
    items.Select(item => item.Position).ShouldBe([41L, 42L, 43L]);
}
```

Unknown versions and kinds are stepped over, and positions still advance. Another test adds unknown fields and expects the same session, so Charging can add fields without asking.

Charging's side fails when its contract changed, Billing's when its reader no longer understands it.

> **Try it**
>
> ```bash
> git checkout ch16-s10
> git diff ch16-s09 ch16-s10 --stat
> git diff ch16-s09 ch16-s10 -- tests/Ohmline.ContractTests tests/golden/published-language
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff shows `15 files changed, 419 insertions(+)`. The run reports `total: 2111`, `failed: 0`, among them `Given_a_version_and_a_kind_of_event_Billing_does_not_know_then_it_steps_over_them`.

## Summary

- A domain event is a context's private record of a decision; an integration event is a versioned promise in its Published Language, with a wire name written once and plain values, translated by a pure function.
- With event sourcing the journal is the outbox: a projection writes integration events in the database transaction that stores its offset, and a derived event id makes at-least-once delivery one row. Publishing beside the persist is a dual write.
- An Open Host Service publishes once for every reader. A feed with positions, a `next` link that repeats at the end and ETags that name a page by its range lets consumers keep their own place and caches full pages for good, if one writer numbers the rows.
- A supporting context can stay plain: rows, pure decisions, a status guard that makes the database the single writer, and an inbox whose position commits with each entry's effects.
- An Anticorruption Layer is a pure translator plus plumbing; its outcome needs a case for "nobody knows", which may be retried only under an idempotency key and by one retry loop.
- Customer/Supplier can run both ways between two contexts; the customer's needs shape the supplier's API, and its adapter turns refusals into inputs and silence into retries.
- One actor per WebSocket owns a connection's state and order; proxies reach Charging's aggregates, and a topic per charge point reaches the node holding the socket, if the sender outlasts the gossip delay and the receiver deduplicates.
- A few system tests prove the joints between processes; contract tests pin the wire shape and check the consumer's reading of it, each failing for the team that broke it.

## DDD canon covered

Context Map; ACL; OHS; Published Language; Customer/Supplier; Partnership; Big Ball of Mud; Large-scale structure: Pluggable Component Framework; Domain vs Integration events; Outbox (journal-as-outbox, Akka.Delivery); Idempotency and delivery semantics; Business-logic pattern choice (Khononov: transaction script / active record / domain model / event-sourced domain model); ACL translating actor; Projections via Persistence Query; Functional core / actor shell.

## Exercises

1. **Reflect.** The gateway chooses each session's tariff and spend cap from its configuration, because `RemoteStart` carries neither (section 16.7). Decide whether `RemoteStart` should carry the journey's terms instead. Weigh where the hold amount already lives, whether an Anticorruption Layer should make business choices, and the cost of changing a published command.
2. **Reflect.** Charging wants to publish `ohmline.charging.connector-faulted.v1` from the `charging` tag, and adding that tag to `IntegrationEventRelay` gives it a second stream with its own offset. Decide how to publish it. Weigh section 16.2's one-writer warning, a second outbox table and feed, a tag covering both kinds of event (tags apply only to events written after they exist), and what Billing's reader does with an unknown type.
3. **Extend.** Starting from `ch16-s04`, suppose TallyPay adds code `19`, "re-enter transaction", meaning try again. Make it `ProviderUnavailable` in `TallyPayTranslator`. It works when a new row in `Each_answer_of_TallyPay_is_an_outcome_of_Billing` passes. Then decide whether `TallyPayLedger` should remember a `19` at all (section 15.6's warning).
4. **Extend.** Starting from `ch16-s08`, stop one disconnected charger from holding up `ChargingProfileDispatcher`: send each connector's profile independently and log a failed one instead of failing the event. It works when a new `ChargingProfileDispatcherTests` case, with a port that throws for one connector, sees `HandleAsync` complete and the other connectors' profiles sent.
5. **Break it.** At `ch16-s07`, delete the `if (_requests.TryGetValue(request, out var inFlight))` block at the top of `ChargerConnectionActor.Ask` and run `ChargerConnectionActorTests`. Expect `Given_the_same_start_asked_again_then_the_charger_is_asked_once` to fail: the charger side receives a second `RemoteStartTransaction` where the test expects none.
6. **Break it.** At `ch16-s03`, remove `ON CONFLICT (session_id) DO NOTHING` from `InvoiceStore.TryAddAsync` and run `InvoiceIssuerTests`. Expect `Given_the_same_session_delivered_twice_then_it_is_billed_once` to fail with a `PostgresException` whose SQL state is `23505`, a unique violation. Explain what the feed consumer would then do with that entry, forever.
