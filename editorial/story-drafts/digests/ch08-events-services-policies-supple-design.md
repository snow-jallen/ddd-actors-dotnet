# Digest: Chapter 8, Domain Events, Services, Policies and Supple Design

## 1. Opening hook

- On **2026-11-05** "a support ticket reaches the Charging team". Roles: a fleet driver, a support agent, the Charging team.
- "A fleet driver plugged in at the bus depot at 07:52 the day before [2026-11-04], and her receipt shows 45 minutes of idle fees."
- "She says she was never idle: at 08:15 Northgate Grid asked the depot to shed load, and the charge point paused her car until the curtailment ended."
- "She also asks why she paid USD 0.42 per kWh when the depot's sign has shown USD 0.45 since 08:00 that morning."
- The agent needs four facts: "which tariff version the session used, when the charge was paused, who paused it, and which command caused each step."
- Chapter 7's decider records none reliably. `SessionStarted` holds a tariff id and one price; some events have timestamps, others none; a suspension does not say who suspended. Pricing has no home; "whenever charging pauses, warn the driver" is a reaction, not an invariant; the sign's bands are in depot wall-clock time, which jumps twice a year.
- Starting tag `ch07-s08`.

## 2. Sections

- **8.1 Domain events.** Ticket: nobody can tell when or why anything happened, or whether a retried `SuspendCharging` was one request or two. Built (`ch08-s01`): `CommandId` (version 7 Guid, created by the sender) in the shared kernel; first positional member of every command base; `CommandId` and `OccurredAt` on event bases, stamped by `Stamp` wrapping `DecisionTable`; `DomainEventTests`. Argues against: a `SessionUpdated` state dump, too-fine or too-coarse events, clock reads, per-row stamping.
- **8.2 Tariffs as Knowledge Level.** The pricing analyst wants grid-following prices changed without a release; the driver keeps the price in force at plug-in (hotspot H9). Built (`ch08-s02`): closed records `TariffComponent` (`EnergyRate`, `TimeRate`, `SessionFee`, `IdleFee`), `TimeOfUseBand`, `Tariff` with `TryCreate`, `Revise`, `Snapshot()`, `TariffSnapshot`. Argues against: unions in persisted data (ADR 0003), a reference instead of a copy. `SessionTerms.CostOf` estimates high because Charging cannot call Tariffs.Domain; a session can cost more than its hold, then P6 records a debt (H3).
- **8.3 Price calculator.** Session knows energy, tariff knows rules, neither prices. Built (`ch08-s03`): pure domain service `PriceCalculator.Price(TariffSnapshot, SessionUsage)`, `PriceBreakdown` (total is computed sum), `PriceCalculatorProperties` (CsCheck). Argues against: I/O in a "service" (a TallyPay check is a port), a "service actor" god object, rounding only the total.
- **8.4 Specifications.** Operations' idle-fee and pre-authorization sentences would be copied as `if`s and drift. Built (`ch08-s04`): `ISpecification<in T>`, `And/Or/Not` combinator records, `SessionPredicates` (`IdleFeeApplies`, `RequiresPreAuthorization`, `EndedWithoutEnergy` = policy P7), specification records, a router test for fees starting within five minutes. Argues against: objects for every rule; warns `is` patterns are not exhaustiveness-checked.
- **8.5 Policies.** Ending a session must release power (P1) and unlock the token (P5); the spend cap must stop the charger; a suspended driver should be warned. Built (`ch08-s05`): union `ChargingIntent` (`ReleaseSiteAllocation`, `UnlockToken`, `StopCharging`, `WarnOfIdleFee`), `ReleaseOnSessionEnded`, `SpendCapPolicy`, `IdleFeePolicy`, `SessionPolicies.For(terms)`. Argues against: emitting other contexts' commands; reacting inside `Decide`.
- **8.6 Who suspended the charge?** The driver's ticket: at `ch08-s05` a curtailment pause starts the idle fee (hotspot H2, most-voted: no idle fee when Ohmline paused). Built (`ch08-s06`): `SuspendedBy` (`ByEv`, `ByCharger`) on `SuspendCharging`; events `ChargingSuspendedByEv/ByCharger`; states `SuspendedByEv/ByCharger`. Argues against: a flag inside `Suspended`; keeping the old case "for compatibility". Broken variant: `#if DEMO_COMPILE_ERRORS` `Describe(SessionState)`. Catch-all row in `Evolve` hides new events; guarded by test.
- **8.7 Time and DST.** Bands are wall-clock; a bus charging midnight to 04:00 gets 3 real hours in March, 5 in November. Built (`ch08-s07`): `SiteLocalTime` (kernel, `TryCreate`/`Of`, no local-to-instant API), `DaylightSavingTests` with `FakeTimeProvider` as charge point and oracle. The calculator was already right; this names and proves it.
- **8.8 Supple design checklist.** No new code: table mapping eight patterns to Ohmline artifacts. Cost: contour-following models must be refactored, more expensive under event sourcing.

## 3. Facts a scene may cite

- Ticket (opening): 2026-11-05; 07:52 on 11-04; 45 idle minutes; 08:15 shed load; 08:00 sign; USD 0.42 vs 0.45.
- 8.1: 573 tests.
- 8.2: USD 0.60/kWh 16:00 to 21:00; USD 0.25 night (22:00 to 06:00 is the example night band); USD 0.42 otherwise; cap USD 60; tariff name `slc-standard` v2/v3; 601 tests, 27 in `Ohmline.Tariffs.Domain.Tests`.
- 8.3: primer charge 27.6 kWh at 0.42 = 11.59; session fee 1.00; ten idle minutes at 0.40 = 4.00; total USD 16.59. 15.9 idle minutes on a 15-minute grace cost nothing, 16 cost one. 616 tests; `..._then_it_costs_16_dollars_59`.
- 8.4: `CS8980` (two slices in a list pattern); router looks five minutes ahead; 636 tests.
- 8.5: 643 tests; primer replay yields `WarnOfIdleFee`, `ReleaseSiteAllocation`, `UnlockToken`. Grace example: fifteen minutes.
- 8.6: OCPP 1.6J statuses `SuspendedEV`/`SuspendedEVSE` in `StatusNotification`; first step two `CS8509` (decision table, `Evolve`); second step 19 errors (`CS0246`, `CS8121`); 654 tests; case `("suspended by charger", 25, false)`; test `Given_a_curtailment_and_then_a_full_car_then_the_driver_is_idle_from_when_full`.
- 8.7: `America/Denver`; 2026-03-08 jumps 02:00 to 03:00; 2026-11-01 falls 02:00 to 01:00; test tariff base 0.42, band 01:00 to 03:00 at 0.10, time rate 0.01/min. March: 3 h, 60 kWh base, 30 band, time USD 1.80. November (00:00 to 03:00): 4 h, 30 base, 90 band, USD 2.40. Test charger reads 0.5 kWh per minute. 662 tests.

Inference (not stated in text): she plugged in at 07:52, before the 08:00 sign change, so a locked snapshot explains 0.42.

## 4. Exercises (do not solve in story)

1. Reflect: high-estimate spend cap vs real pricing after every reading.
2. Reflect: `SuspendedBy` field vs two commands (e.g. a driver pausing from the app).
3. Extend: test a night band across midnight (16 kWh night, 2 kWh base).
4. Break it: add `ParkingFee` component; see which switches fail and which `is not` silently accepts it.
5. Break it: remove the `Map`/stamp and watch tests fail.

## 5. Unnamed people

Fleet driver (opening, 8.2, 8.6); support agent (opening, 8.1); Charging team (opening); pricing analyst (8.2, 8.3); operations team (8.4, 8.6). Organizations: Northgate Grid, TallyPay.

## 6. Knowledge state

New here: every section's idea (domain events through supple design), including EV-vs-charger suspension in the model.

Depends on: ch4 (H2, H3, H9; settle-session board; P1, P5, P6, P7), ch5 (contracts, context map, Cohesive Mechanism), ch6 (smart constructors, rounding, CsCheck), ch7 (decider, `DecisionContext`, `Suspended`, `SpendCapReached`, allocator). Not known yet: journal (10), schema evolution (20), duplicate detection (12.6), shell and ports (15), charging journey (15, 16).

## 7. Story openings

1. The ticket lands (2026-11-05): support agent cannot answer the driver; blame over the 45 minutes. Precedes 8.1.
2. Pricing analyst demands new bands now without a release, while someone defends "one price on the session"; the sign-vs-receipt 0.45/0.42 quarrel. Precedes 8.2 and 8.3.
3. Someone has pasted the idle-fee `if` into a second or third place and they disagree; then nobody releases power or warns drivers. Precedes 8.4 and 8.5.
4. Operations insists "she wasn't idle, we paused her": a refund dispute, H2 ignored since the workshop; temptation to add a flag or keep the old event. Precedes 8.6.
5. Overnight bus charging near the fall-back night (2026-11-01 is just before the ticket): a finance or dispatcher worry about a repeated or missing hour. Precedes 8.7; 8.8 works as a closing retrospective.

## 8. Cuttable prose

Can be carried by a scene:
- Opening ticket narrative and the "Aggregates protect invariants" bridge.
- First (problem lead-in) paragraphs of 8.1 to 8.7; keep the price numbers in 8.2 and the arithmetic in 8.3.
- Restatements: 8.2 "The analyst edits the left side..."; 8.6 "Here the phrase is..."; 8.8 closing takeaway.

Must stay:
- Definitions and citations: domain event, causation, command id (8.1); Knowledge Level, TOU band, snapshot, unions-not-persisted rule (8.2); domain service's three marks and the I/O rule (8.3); specification and pattern-vs-object table (8.4); policy, intents, not an invariant, idempotent receivers (8.5); deeper insight, conceptual contours, compiler-guided two steps, never-delete-an-event warning (8.6); instant/wall-clock direction rule and DST table (8.7); checklist table and cost (8.8).
- All code, diagrams, Try it blocks and end matter.
