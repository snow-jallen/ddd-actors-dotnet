# Digest: Chapter 4. Discovering the Domain: Storytelling and EventStorming

Part II opens here, before any aggregate exists. Starting tag `ch03-s09` (serialization tests and house style, section 3.9).

## 1. Opening hook

"On Monday at 09:00 the billing specialist opens the weekly operations call with a line from her list: 'A transaction failed at the west garage on Friday night.'" The developer searches logs for rolled-back database transactions and finds none. The charging operations lead finds a clean `StopTransaction` from connector `OHM-SLC-0107/2` at 19:15. "For forty minutes, three competent people look in three places for a failure none of them can see."

"Nothing had failed." A car finished charging at 18:40 and stayed plugged in; the idle fee pushed the price to USD 45.79 against a USD 40.00 hold; TallyPay declined the larger capture; Ohmline took USD 40.00 and recorded a debt of USD 5.79. Each used "transaction" differently: a payment, a database commit, a charging session in the charger's protocol.

Stakes: code would freeze one meaning into types; some names reach stored data and never change.

## 2. Sections

- **4.1** (`ch04-s01`): three stories in `docs/domain-stories/` (RFID charge; depot curtailment; `03-failed-capture.md`). Against asking for "requirements" (wish list).
- **4.2** (`ch04-s02`): whole business on one timeline, `docs/eventstorming/big-picture.md`. Against technical events ("Row inserted") or states ("Charging").
- **4.3** (`ch04-s03`): why events happen when starting and settling a charge; `process-start-charging.md`, `process-settle-session.md`. External systems can refuse.
- **4.4** (`ch04-s04`): who refuses a second car on a connector? `design-level.md`: four aggregates, sticky-to-code table. Against nesting sessions in charge points.
- **4.5** (`ch04-s05`): "transaction", "hold"/"reservation", "rebalance"; `docs/glossary.md` rewritten per context, new `docs/naming-rules.md`. Anti-patterns: `SetConnectorStatus(Status)`; `ConnectorStatusChanged { Status = 2 }`; changing shard count, persistence-id formats or serializer ids.
- **4.6** (`ch04-s06`): `ChargePointCommand.cs` in `Ohmline.Charging.Contracts`, `ChargePointEvent.cs` in `Ohmline.Charging.Domain`; closed records, empty sealed leaves; no tests (compiler is the check).
- **4.7** (`ch04-s07`): where to spend modeling effort; `docs/subdomains.md`. Tariffs is borderline.
- **4.8** (`ch04-s08`): ADR 0004. Against "everything is an event-sourced sharded actor".

No `wrong/` tags; broken variants only in exercises 5 and 6.

## 3. Facts a scene may cite

**4.1** Story 01: connector `OHM-SLC-0042/1`; hold USD 40.00 (the spend cap); 50 kW asked, 38 kW allocated; price USD 16.59. Arrows 5, 6, 9, 13 are Ohmline talking to itself. Story 02 (duty officer, fleet manager): Northgate Grid *requests* 40 kW back, Ohmline *applies* it; fleet first. Story 03: energy 36.79 + session fee 1.00 + idle fee 8.00 = USD 45.79; declined; 40.00 captured; debt 5.79. "a capture that is asked for twice must never take the money twice." `total: 137`.

**4.2** Four hours; five domain experts, two developers, a facilitator; about 120 stickies in 25 minutes. Phases: Onboarding, Arrival, Starting, Charging, Ending, Settling. Pivotal: Session started, Curtailment requested, Session ended, Payment captured. "Connector faulted" and "Charge point went offline" sit below the wall. Ten hotspots; votes: H2 who suspended the charge, no idle fee if Ohmline paused it (6; 8.6); H3 idle fee above hold (5); H1 three words for one thing (4); H8 retry takes money twice (4; 15.6); H9 tariff change mid-session (0; pricing analyst settled it).

**4.3** Lock token, place hold, request allocation, remote start. P4/P5 refused token, declined hold. P6: not started 60 s after remote start, release allocation, void hold, unlock token. P8: retry capture after 1, 5, 30 minutes, same idempotency key. P1 to P9; read models Receipt, Session history, Open debts. Money is held before power is committed. `ChargingJourney` (15.2).

**4.4** Charge point (`OHM-SLC-0042`, `charge-point`); Charging session (Guid v7, `charging-session`); Site power budget (`slc-depot`, `site-power-budget`); Id token (token UID, `id-token`). Charge point lives years; session an hour, a meter value per minute. Pricing is a pure service. `ApplyCurtailment`, `CurtailmentApplied` (16.8).

**4.5** `StartTransaction` to `StartSession`; `Authorize` to `LockForSession`. Events reserved: `TokenRegistered`, `TokenBlocked`, `TokenLockedForSession`, `TokenUnlocked`. Banned: `Update*`, `Set*`, `*Changed`, `*Manager`, `*Helper`, `*Util`, bare `Transaction`; exception `SetChargingProfile`. Persistence id `charge-point-OHM-SLC-0042`; manifest `charging.connector-reserved.v1`; a changed id recovers as a new aggregate and "Nothing fails". "out of order" replaces "fault" later (20.7). The footnote on 4.5's first paragraph must be preserved.

**4.6** Eight commands incl. `RegisterChargePoint`, `ReserveConnector`, `ExpireReservation`, `ClearConnectorFault`; events incl. `ChargePointRegistered`, `ConnectorReserved`, `ConnectorFaulted`, `ConnectorFaultCleared`. CS9382, CS8509. 0 warnings; `total: 137`.

**4.7** Eleven subdomains: two core (site power allocation, charging sessions), four supporting, five generic. Ten chargers on a connection sized for four. Tariffs: "the volatility is in the *data*, not in the model".

**4.8** Charging: event-sourced sharded actors, timers. Site Energy: event-sourced, actor per site. Tariffs: Knowledge Level, cluster singleton. Driver Accounts: small event-sourced aggregate. Billing: transaction scripts on Npgsql, inbox/outbox, no actors.

## 4. Exercises (story must not solve)

1. Argue against the analyst's "same rate during curtailment" (H5).
2. Name a business change justifying event-sourced Billing, and its cost.
3. Write `04-reservation-expires.md` (H6: driver reserves at depot, loses signal underground).
4. Add `SessionCommand.cs` (five commands) and `SessionEvent.cs` (seven events) with an exhaustive switch.
5. Leave `ClearConnectorFault` out of a switch; expect CS8509.
6. Add `Sneaky` in Domain (CS9382); then rename to `UpdateChargePoint` and see it builds (naming is enforced by review).

## 5. Unnamed people

- Billing specialist ("her"): opening, 4.1. The developer: opening. Charging operations lead: opening, 4.1.
- Duty officer who watches the depot: 4.1. Fleet manager: 4.1. Driver: 4.1, 4.3.
- Pricing analyst: 4.2, 4.3, exercise 1.
- Five domain experts, two developers, a facilitator: 4.2. Moderator: 4.1. Operations: 4.5. Accountants: 4.8. Site owner: 4.7.

## 6. Knowledge state

New: Domain Storytelling; three EventStorming levels (colours, hotspots, pivotal events, policies); aggregate discovery; per-context language and naming rules; durable names; first Charging projects and closed hierarchies; subdomain types; four business-logic patterns; ADR 0004.

Depends on: Ch 1 (charge walkthrough, primer, 13-row glossary in 1.3, hold, idle fee, tariff snapshot); Ch 3 (ADR 0003, `Ch03.ClosedLib`, CS8509 as error, serialization tests). Not yet known: bounded contexts (Ch 5), value objects (Ch 6), deciders (Ch 7).

## 7. Story openings

1. The Monday "transaction failed" call and forty wasted minutes: before 4.1.
2. Stories disagree on when a session "starts", or a developer resists a four-hour workshop: before 4.2 and 4.3.
3. A declined hold or silent charger, leading to "who refuses a second car?": before 4.3 and 4.4.
4. A developer about to commit `SetConnectorStatus` or `Transaction` as a permanent name: before 4.5 and 4.6.
5. Pressure to build Billing as actors "like everything else", or Tariffs "is complex, so core": before 4.7 and 4.8.

## 8. Cuttable prose

**A scene can carry** (motivation, restatement, narrative): the three opening paragraphs (keep the point about freezing names into types); the first paragraph or two of 4.1, 4.2, 4.3, 4.6, 4.7, 4.8; 4.4's opening question; 4.5's setup sentences (keep Evans citation and footnote); "Stories are cheap" (4.1); the arrows-to-itself and "Real numbers are why this works" observations (4.1); the session recap (4.2).

**Must stay:** objectives and starting point; DST vocabulary, scope axes, actor note (4.1); workshop phases, colours, pivotal events, hotspots, common failure (4.2); process grammar, policy form, refusal, time-triggered policy, undo and P1/P2 ordering, subscriber vs process manager (4.3); design-level question, aggregate table and boundary reasons, sticky-to-code table (4.4); per-context rule, word table, naming rules, banned and durable names, anti-patterns (4.5); closed-hierarchy rules, listings, references (4.6); definitions, four questions, Tariffs trade-off (4.7); patterns, heuristic, ADR table, Billing and Driver Accounts justification, quoted pitfall (4.8). All code, Try it blocks, links, summary, canon, exercises, further reading.
