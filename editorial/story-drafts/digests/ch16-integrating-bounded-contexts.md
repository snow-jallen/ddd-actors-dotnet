# Digest: Chapter 16. Integrating Bounded Contexts: Anticorruption Layers, Open Host and the Outbox

## 1. Opening hook

No day or date is named. Place: the bus depot, then other systems. No human roles appear. Times are one evening:

- "At 21:14 a Chargewell CW-11 at the bus depot sends its first meter reading of the evening: `"1210.5"`, in `kWh`, with no OCPP transaction id and a timestamp with no offset." Every other charger there reports Wh; a gateway assuming Wh "would see the register fall from 1,200,000 Wh to 1,210 Wh and record a `MeterAnomalyDetected` (section 7.7) instead of 10.5 kWh."
- "Two minutes later [21:16] Northgate Grid announces that the depot must draw 60 kW less until 23:00", in a document with `eventID`, `modificationNumber`, `PT2H`.
- "At 23:40 TallyPay answers a capture with `{"STATUS_CD":"00","TXN_DT":"20261104"}`."
- "Billing ... has heard none of it: it runs in another process, against another database, and nothing tells it anything."

The defect is hypothetical ("would"): unit mismatch and missing integration, not a reported incident. Stakes: without boundaries "a word like 'transaction' starts to mean three things".

Starts at `ch15-s07` (journey ports are fakes).

## 2. Sections

- **16.1 Journal is the outbox.** Billing must invoice every finished session without depending on Charging's private events. `ch16-s01`: `SessionCompleted` (`ohmline.charging.session-completed.v1`), `ChargingIntegrationEvent` closed record, `IntegrationEventRelay` (`integration-relay-v1`), table `read_models.integration_outbox`. Argues against: Billing subscribing to `SessionEnded`; persist-then-send (dual write); `wrong/ch16-s01-dual-write` (test `Demonstrates_a_crash_after_publishing_publishes_the_event_twice`).
- **16.2 Open Host feed.** Charging should not push to each reader and track their acks. `ch16-s02`: `GET /feeds/charging?after=&limit=`, `FeedPaging`, `docs/feeds.md`. Argues against push-to-Billing's-API; warns against a second writer; sidebar weighs a Kafka broker.
- **16.3 Billing, plain.** Holds, invoices, receipts for accountants. `ch16-s03`: `HoldRules`, union `HoldDecision`, `ChargingFeedConsumer`, `ChargingFeedReader`, union `FeedItem`, `InvoiceIssuer`, `OutboxDispatcher`. Objection weighed: money suggests event sourcing (Khononov); answered, with stated cost (hold history lost).
- **16.4 TallyPay ACL.** Keep `STATUS_CD` out of Billing. `ch16-s04`: `PaymentOutcome(Authorized, Declined, ProviderUnavailable)`, `TallyPayTranslator`, `TallyPayClient`, `tools/Ohmline.FakePsp`. Argues against two-outcome answers and against nested retry loops (up to 16 calls).
- **16.5 Customer/Supplier.** The journey needs real holds instead of the fake. `ch16-s05`: `BillingPaymentPort`, `AddJourneyPorts()`, AppHost adds `billingdb`, Billing, `fakepsp`. Silence is not a refusal.
- **16.6 Device Gateway.** Vendors bend the charger protocol. `ch16-s06`: `Ohmline.DeviceGateway.Ocpp`, `OcppTranslator`, union `ChargingCommand`, `ChargerContext`. Unrequested starts are `Invalid`. Per-vendor plug-in framework not needed yet.
- **16.7 Connection actors, simulator.** A socket lasts days; `RemoteStart` must find the node holding it. `ch16-s07`: `ChargerConnectionActor`, `ChargerSockets`, `GatewayChargerCommandPort`, topic `charger-commands-{chargePointId}`, `tools/Ohmline.Simulator`. Argues against sharding the connection. Two first-run failures: mediator only on `charging` nodes; `RemoteStart` dead-lettered before gossip spread.
- **16.8 Grid ACL, dispatcher.** The depot must be curtailed and chargers told. `ch16-s08`: `Ohmline.SiteEnergy.Acl.GridOperator`, `GridSignalTranslator`, union `GridInstruction(Curtail, Restore)`, singleton `grid-signal-poller`, `ChargingProfileDispatcher` (`charging-profile-dispatcher-v1`), `tools/Ohmline.FakeGridOperator`. Known flaw: one offline charger delays later allocations by minutes.
- **16.9 Aspire system test.** Joints between processes are untested. `ch16-s09`: `tests/Ohmline.SystemTests/ChargeToReceiptTests.cs`. Gotchas: launch-profile endpoints; Billing asked for the feed before the table existed (500, `42P01`), fixed by `WaitFor(seed)` and 503 with `Retry-After: 1`.
- **16.10 Contract tests.** A rename of `EnergyKwh` to `Energy` would pass every test and put 0 kWh on every receipt beside a correct price. `ch16-s10`: `tests/Ohmline.ContractTests`, golden files. Argues against accepting with `OHMLINE_ACCEPT_GOLDEN=1`; add `.v2` instead.

## 3. Facts a scene may cite

- 16.1: event id derived from session id and wire name; `ON CONFLICT (event_id) DO NOTHING`; `StopAfterRetries(5)`; unrounded price 7.35 kWh x USD 0.42 = `3.087`.
- 16.2: default limit 100, max 500; full page cached a year, partial `no-cache`; row 12 can commit before row 11.
- 16.3: consumer pauses 1 s on empty, 5 s after failure; dispatcher takes 50 rows, `FOR UPDATE SKIP LOCKED`; receipt sender only logs.
- 16.4: codes 00 approved, 05 do not honour, 51 no funds, 54 expired, 12 unknown authorization, 13 invalid amount, 91 issuer silent, 96 malfunction, unknown = declined. `3.087` becomes 309 cents. Keys: hold id, `{holdId}-capture`, `{holdId}-void`. 3 s per attempt, 3 retries from 250 ms, 15 s total; test key `019a-hold-capture`;
- 16.5: 201/200 placed, 402 declined, 404 on void counts as voided; `FLAKY_RATE` 0.1; hold USD 50.00; journey `awaiting-energy-flow` v4, `completed` v7.
- 16.6: frames `[2,..]` call, `[3,..]` result, `[4,..]` error. Voltaris VX-22 (Wh, measurand, transaction id); Chargewell CW-11 (kWh, neither, lower-case token, no offset, read as UTC). Both give `RecordMeterValue` 1,210,500 Wh at 15:00Z (note: the opening's clock says 21:14). 31-bit transaction id.
- 16.7: seven asks of 5 s (35 s) vs gateway `CallTimeout` 30 s; dead letter 0.26 s after subscription; gossip about 1 s; tariff `slc-standard`, cap 50; `OHM-SIM-6889`, `-8107`, `-3059`; 12.5 kWh in three readings; amount 5.250.
- 16.8: `NG-VEN-0042` = `slc-depot`; 60 kW; poll 5 s; reflected about 8 s later: version 2, effective 130 kW, curtailment 60; cancelled: version 3, 190 kW, 0. `RecordAndSkip(3)`; table `projection_failures`.
- 16.9: test `Given_a_charger_and_a_driver_then_a_charge_ends_with_a_receipt`; 12.5 kWh, USD 5.25; 35.5 s first run; receipt poll 60 s.
- Test totals s01-s10: 1914, 1923, 1951, 1981, 1991, 2031, 2070, 2090, 2092, 2111.
- 16.10: golden sample: 30 kWh, total 13.60 (12.60 energy + 1 session-fee), 2026-11-04 14:40 to 15:25, `OHM-SLC-0042/1`, token `04A2B3C4D5E6F7`; positions 41-43; unknown fields `roamingPartner`, `price.vatIncluded`.

## 4. Exercises

1. Reflect: should `RemoteStart` carry tariff and spend cap?
2. Reflect: how to publish `connector-faulted.v1` from a second tag.
3. Extend: TallyPay code `19` as `ProviderUnavailable`; should the ledger remember it?
4. Extend: stop a disconnected charger stalling the dispatcher.
5. Break it: remove in-flight request dedup in `ChargerConnectionActor.Ask`.
6. Break it: remove `ON CONFLICT (session_id)` in `InvoiceStore`; what the consumer then does forever.

## 5. Unnamed people

Drivers (16.5, 16.7, 16.9, 16.10); accountants who want rows and an audit trail (16.3); Finance IT, who might ask when a hold was voided (16.3); the Charging team (16.10); "the teams" who must plan releases together (16.7); vendors (16.6). External parties: Northgate, TallyPay, Voltaris, Chargewell (intro, 16.4, 16.6).

## 6. Knowledge state

New here: integration vs domain events; Published Language in code; journal-as-outbox and classic outbox; Open Host feed; inbox, idempotent receiver, tolerant reader; ACLs; "nobody knows" outcome; Customer/Supplier both ways; connection actor, shard proxies, per-charger topic; Aspire system tests; consumer-driven contracts.

Depends on: ch2-5 (actors, unions, subdomains, curtailment story, context map), ch7-9 (decider, meter anomaly, site budget, test layers), ch10-12 (golden files, sharding, idempotency keys, AppHost), ch13-15 (projections, mediator, journey and ports). Forward: ch20, ch21.

## 7. Story openings

1. **The missing receipt** (before 16.1-16.2). Someone wants it wired the quick way: subscribe to `SessionEnded`, or publish right after persisting. A crash or duplicate settles it.
2. **How fancy should Billing be** (before 16.3-16.5). Event-source the money vs plain rows; then a payment timeout nobody can classify (void? capture?).
3. **The vendor's charger lands** (before 16.6-16.7). Chargewell readings look like an anomaly, or a remote start times out though the gateway "is subscribed"; chargers are due live.
4. **Northgate calls** (before 16.8). The depot must shed 60 kW tonight; Site Energy agrees but chargers do not slow. The offline-charger stall can linger unsolved (exercise 4).
5. **The harmless rename** (before 16.9-16.10). `EnergyKwh` tidied to `Energy`, all tests green; a reviewer catches that receipts would show 0 kWh.

## 8. Cuttable prose

A scene can carry: the intro (16 opening); the "Billing must invoice" motivation and crash narrative (16.1); the push-to-Billing paragraph (16.2); the "rules fit on a card" setup and event-sourcing debate (16.3, keep the cost); the "approved, refused, or nobody knows" lead-in (16.4); the long-lived-socket framing and first-run failure story (16.7, keep numbers and rules); the curtailment recap (16.8); the untested-joints and startup-race narrative (16.9); the rename hypothetical (16.10).

Must stay: definitions and canon citations (domain/integration events, outbox, OHS, ACL, Customer/Supplier, consumer contracts); paging/ETag rules, four guarantees, one-writer warning, broker sidebar; pattern-choice costs; unknown-code, rounding and retry rules; "not OCPP" disclaimer and quirk rules; dedup and gossip reasoning; dispatcher failure policy; launch-profile gotcha; system-test warning; the `.v2` rule; all code, diagrams, Try it blocks and Summary.
