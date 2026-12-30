# Digest: Chapter 14, CQRS II: Living with Eventual Consistency

## 1. Opening hook

18:05, no day given, "the Salt Lake City depot's public bays". Roles: "a driver" (female) and "the duty operator". She taps "Stop charging"; "The server answers at once: `202 Accepted`, version 3. The app reloads her session and shows "Charging, 7.35 kWh", because the session history has not yet seen the stop. She taps "Stop" again. The session has already ended, so the decider accepts the second stop as a change of nothing, still version 3, and the reloaded screen still says "Charging". For most of a second the app told her something false, and nothing in its design said that could happen."

The operator's live board lags too, harmlessly: "Nobody acts on one connector's status within a second". Coming in Ch 19: a phone "in an underground car park" that misses pushes. Defect: undesigned staleness, not lost data or double billing. Starting tag `ch13-s08`.

## 2. Sections

- **14.1, `ch14-s01`.** Reads after a command race the projection. Built: `?minVersion=n` in `Location`, `ReadYourWrites`, `CatchUp<T>(CaughtUp<T>, StillBehind)`, 200 with `ETag` or 202 with `Retry-After`. Rejects 503, 200 with the old row, client-computed versions.
- **14.2, `ch14-s02` (document only).** Operator has no token; a "free" connector may be taken. Built: `docs/consistency-per-screen.md`. Rejects one guarantee for all, unmarked optimistic values, endless spinners.
- **14.3, `ch14-s03`.** History took most of a second. Built: `ProjectionOptions`, measured `lagMs` at `GET /projections/status`, `ProjectionLagTests`. Rejects tuning one poller, 10 ms, guessing.
- **14.4, `ch14-s04`.** Browser follows a session. Built: publish after commit, DistributedPubSub, `SessionSummarySubscriber`, `SessionEventsEndpoint` (SSE). Rejects the aggregate as announcer and read-before-subscribe.
- **14.5, `ch14-s05`.** App follows several sessions. Built: `ChargingHub` (`/hubs/charging`), `LiveUpdatesBridge`, `LiveHubTests`. No Redis backplane needed; no replay.
- **14.6, `ch14-s06`.** Home screen needs one request and names, not `OHM-SLC-0042/1`. Built: `driver-app-v1`, `driver_app_cards`, `driver_app_feed`, `/app/v1` cards and feed. Wrong first idea (13.2): read names from `charging` events; the listing deletes them (11.7).
- **14.7, `ch14-s07`.** Hand-built test events may not match the actors'. Built: `MemoryJournal`, `ProjectionRulesTests`, `InMemoryRunnerTests`, `ReplayTests`.
- **14.8, preview.** Rebuilds. Rejects offset reset as repair, truncating the live table, trusting feed positions.

No "wrong/" tags; broken variants only in exercises 5 and 6.

## 3. Facts a scene may cite

- **14.1:** stop persists `SessionEnded`, third event; `CommandAccepted(3)`. Poll 50 ms, timeout 2 s (configurable 0 to 10 s), 41 reads. Missing row is version 0. `minVersion=1000` gets 202 for ever. Paused-projection test returns `{version: 1, minVersion: 2}`. Session id `019a5a3e-7c00-7d2a-9b3e-5c0a00000014`. 1607 tests.
- **14.2:** "A new screen gets a row there before it gets an endpoint." "Choose by what a wrong answer costs the person looking at the screen." Stranded "at a blocked connector at 23:00". UI texts "Updating…", "Your receipt is being prepared". Live board push is "the design, not yet the code"; console polls. 1607.
- **14.3:** two pollers, 1 s defaults (500 to 1,200 ms); `refresh-interval` and `query-delay` now 100 ms; 10/10 ms gives 20 to 100 ms. Idle: about 40 event queries a second for four streams, plus 10 sequence queries per node. Lags logged 98, 90, 92 ms; manual 180 and 179 ms. The 179 understates a stop held about five seconds by a lock. 1614.
- **14.4:** channel of 16, `DropOldest`; `Last-Event-ID: 3` gets 204; `SessionSummaryChanged`, topic `session-summaries`; delivery at most once. 1626.
- **14.5:** groups `session-{id}`, `token-{uid}`; reconnect after 0, 2, 10, 30 s, then gives up; rejoin groups. Bad token: "TokenUid must be 4 to 10 bytes of hexadecimal, like 04A2B3C4, not 'not-a-card'." 1628.
- **14.6:** name "Salt Lake bus depot, public bays"; active card plus up to 10 recent; feed 100 default, 500 max; name lookup 3 s timeout inside the database transaction; history stops after five retries, driver app skips. Token `04A2B3C4D5E6F7`, position 5. 1655.
- **14.7:** 13 `DriverAppCardTests` cases; reading 1,211,000 Wh, 11 kWh, version 3; runner test about 645 ms; fast loop 45 tests (was 25); replay rows identical. 1661.
- **14.8:** `session-history-v2`; batches of 500; app holding position 1,207; "a thousand cards".

## 4. Exercises

1. Topic per session versus actor-path `Send` versus one topic.
2. Which charge point name history and receipt should show.
3. `304 Not Modified` on matching ETag.
4. Feed epoch with 409 on a stale one.
5. Publish before commit and watch the crash test fail.
6. Add a `LiveUpdate` case without a topic (`CS8509`).

## 5. Unnamed people

- The driver at the public bays (opening, 14.2).
- The duty operator (opening, 14.2).
- Another driver who takes a connector (14.1, 14.2).
- A driver who scans a charger's QR code (14.4).
- "Finance", wanting tariff names (14.8).
- "the coder", whose runs gave lag figures (14.3).
- Owning teams per screen row (14.2).

## 6. Knowledge state

**New:** version as causal token, read-your-writes, 202 on a GET, per-screen consistency, projection lag tuning and measurement, push after commit, DistributedPubSub, SSE, SignalR, change feed, in-memory read journal tests, whole-pipeline replay, feed epochs.

**Depends on:** 1.6, 6.2, 10.4, 10.9, 11.7, 12.6, 12.11, and Ch 13 (journal polling 13.3, runner and offsets 13.5, daemon 13.6, failure policy 13.7, live board 13.8). Forward: 18 (lag alerts), 19 (app, pending marks), 20.9 (rebuild).

## 7. Story openings

1. **Double tap** (before 14.1): the driver reports "I pressed Stop twice"; argument over whether it is a bug when the data is right.
2. **"Just make everything wait"** (before 14.2): a blanket fix collides with the operator board or a driver sent to a reserved bay.
3. **"Just set it to 10 ms"** (before 14.3): someone tunes one poller, sees nothing change, and a database owner objects.
4. **Push demo** (before 14.4 and 14.5): pushing from the aggregate redraws stale data; an app in a car park misses the stop.
5. **One bar of signal** (before 14.6 to 14.8): a half-drawn home screen with codes; later a renamed listing or a "just truncate it" proposal.

## 8. Cuttable prose

**A scene can carry:** the chapter opening; 14.1 "The stale screen after a stop"; 14.2 first paragraph and the closing sentence on the driver; 14.3 motivation and "A tuned number nobody measures is a hope"; 14.4 QR-code setup; 14.5 "What an app client needs"; 14.6 cellular-link paragraph; 14.8 Finance setup and closing takeaway (restated in Summary).

**Must stay:**
- 14.1: three answers, definitions, 202 defence, timeout rule, costs.
- 14.2: the rule, both tables, "a query never makes a later command safe", push does not change guarantees, wording rules.
- 14.3: poller interaction, load trade-off, lag definition, three caveats.
- 14.4: publish after commit, subscribe before read, delivery costs.
- 14.5: definitions, no replay, SSE versus SignalR table.
- 14.6: failure policies, why names are not in events, name-at-creation, feed ordering, contract versioning.
- 14.7: hand-made-event blind spot, offset-0 note, why replay matches.
- 14.8: new projection id, side by side, what survives a rebuild.
