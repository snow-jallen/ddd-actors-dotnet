# Digest: Chapter 9, Unit Testing the Domain

## 1. Opening hook
No weekday or date is given in the opening. (Examples are dated 2026-11-04.) Place: the bus depot, connector 1. Roles: a driver, a public driver, the operations lead.

"A driver reserves connector 1 at the bus depot at 07:52. Traffic is bad, and at 08:10, three minutes after the reservation ran out, she taps *Reserve* again in the driver app. The answer is "nothing changed", so she drives on, sure that the connector is hers. At 08:11 a public driver reserves the same connector, and the charge point, seeing an expired reservation, gives it to him."

"None of the 662 tests at `ch08-s07` failed, because none of them asked." Tests speak the developers' language (`Decide(With("reserved"), ...)` over hand-built state). The operations lead cannot check whether her sentence, "a lapsed reservation is gone, whoever asks", is in there. Two test projects each grew their own decision-checking helper.

Defect (9.3): since `ch07-s04` the decision table checked "same token" before "expired".

## 2. Sections
- **9.1 Test pyramid.** Problem: from Ch 10, testing a reservation rule through `ChargePointActor` needs actor system, journal, timeout. Artifact: `docs/testing-strategy.md` (tag `ch09-s01`), layer table, three rules; xUnit v3 4.0.3 on Microsoft.Testing.Platform; fast loop filters out Integration and System traits. Argues against: testing rules through actors; the `dotnet new xunit` default.
- **9.2 Given-When-Then harness.** Problem: tests write down private state shape; two weak `DecisionAssertions` helpers. Artifacts: `tests/Ohmline.Testing`, `DeciderSpec` (`Given/At/With/When/Then/ThenNothingChanges/ThenRejects`), aliases in `Specs.cs`, `DeciderSpecTests` (tag `ch09-s02`). Argues against: asserting/arranging state; a hidden default time.
- **9.3 Scenario tables.** Problem: operations lead's examples are scattered over 37 test methods; lapsed-reservation question (Ch 7 Exercise 1) open. Artifacts: `ReservationScenarioTests`, `SessionStopScenarioTests`, `pricing-examples.csv`, `PriceCalculatorExampleTests` (tag `ch09-s03`). Wrong order of two guarded rows found and fixed (four-line swap in `ChargePoint.cs`). Trade-off: no compile-time checking.
- **9.4 Property tests.** Problem: one busy depot morning (17 commands) is one ordering; allocator bugs hide in others. Artifacts: `DeciderProperties` (`Run`, `AfterEveryDecision`, `Invariant`, `Monotonic`, `EvolveIsTotal`, `EveryEventChangesTheState`), `AllocationsFit`, `SitePowerBudgetProperties`, `ChargingSessionProperties`, `ChargePointProperties` (tag `ch09-s04`). Deliberately broken: `Evolve` ignoring `AllocationsRebalanced` (shrunk to 5 commands); rounding shares up (never reached `AllocationsFit`; `Power`'s guard threw first).
- **9.5 Testing time.** Problem: 15-minute reservations, idle fee, night band, DST. Artifacts: `ReservationExpiryTests`, `IdleFeeGraceTests`, `TouBoundaryTests` with `FakeTimeProvider` (tag `ch09-s05`). Argues against: `DateTime.UtcNow` (passes 10:00, fails 23:55); `SetUtcNow` backwards throws.
- **9.6 Translators, policies, smells.** Problem: AssetTrack CSV rows; policies ignoring events. Artifacts: `AssetTrackTranslationTableTests`, `PolicyTableTests` with reflection guard, `tests/README.md` (tag `ch09-s06`). Smells: asserting state not events; mocking a nonexistent `IChargePointRepository`; testing through actors; plus expected value from production formula, wall clock, code-language names, unfailable property.

## 3. Facts a scene may cite
- 9.1/opening: reserve 07:52, expiry 08:07 (15 min), retry 08:10, public driver 08:11; 662 tests at `ch08-s07`. `ch09-s01`: 1 file, 114 insertions; 662 tests.
- 9.2: charger `OHM-SLC-0042`; token `04A2B3C4D5E6F7`, other `04FFEEDDCC`; events `ConnectorReserved`, `ConnectorOccupied`, `ConnectorFaulted` ("GroundFailure"), `ConnectorMadeUnavailable`, `ChargePointRegistered`; error `ReservedForAnotherToken`. Rebalance: four cars charging, fifth request, all five get 38 kW of the depot's 190 kW. 668 tests (6 new); 15 files, 679+/297-.
- 9.3: operations lead: "Someone else asks at 08:06, they're told it's held until 08:07. They ask at 08:07, it's theirs until 08:22." Driver at 08:10 gets "expired; reserved for driver until 08:25"; failing output was "nothing changes". Lapsed holder may still plug in if nobody else took it ("other plugs in at 08:10": "expired; occupied by other"). Pricing analyst has 12 examples (e.g. unplugged 09:45, $5.20; "Fractions of a cent" 7.123 kWh, $3.99; peak 17:00-18:00, 30 kWh, $19.00). 37 test methods; 7 stop rows; 19 reservation rows; 2 new facts. 708 tests; 9 files, 381+/3-.
- 9.4: CsCheck 5.0.2; 1,000 scripts per property; default 100 shrank to 15 decisions, 1,000 to 5; seed "bxNWyR17oznb", 7 shrinks, 946 skipped; curtailment 159 kW, requests 16.176 and 58.974 kW on `OHM-SLC-0042/1` and `/2`; commands `ConfigureSite`, `ReleaseAllocation`, `ApplyCurtailment`, `RequestAllocation`; 0-6 fleet connectors, max 60 commands, requests 0-60 kW, curtailments 0-200 kW. Eight Charging properties take about 2 s. 723 tests; 11 files, 548+/4-.
- 9.5: reservation at 01:50 MDT 1 Nov 2026 expires 01:05 MST; idle fee false at 14:59, true at 15:00; 60 kW charger = 1 kWh/min; bands 16:00, 21:00, 22:00, 00:00, 06:00; fall-back night band 9 h = 540 kWh (120 kWh unbanded, 11 h charge); spring-forward 7 h = 420 kWh. 746 tests; 4 files, 344+.
- 9.6: "0.2MW" = 200 kW; "1,000 kW" rejected; MIN_PWR "11" rejected (11 W); "Mountain Standard Time" rejected; "Flet" rejected. 37 translation rows (all passed first run), 24 policy rows; 809 tests; 6 files, 319+/1-.

## 4. Exercises (do not solve in story)
1. Weigh string tables vs C# tests: who reviews, typo cost, parsing, which for the operations lead.
2. Add property `An_ended_session_records_nothing_more` and explain why it passes (total 724).
3. Add CSV row: unplugged 09:47, expected idle fee 0.80, USD 6.00.
4. Swap the two `ReserveConnector` rows back and watch "driver reserves at 08:10" fail.
5. Make `AllocationsFit` return true; only the assertion's own test fails.

## 5. Unnamed people
- "A driver" (she) who re-taps Reserve: opening.
- "A public driver" (him) who takes the connector: opening.
- "The operations lead who owns the reservation rules" (her): opening, 9.3.
- "The pricing analyst" (her), spreadsheet of 12 examples: 9.3.
- "The experts" and developers, generically: opening, 9.3, 9.6.

## 6. Knowledge state
New here: test pyramid as layer assignment; "test a rule where it lives"; MTP/xUnit v3 consequences; Given events/When command/Then events-or-refusal harness; specification by example, tables and CSV; model-based property tests on aggregates, shrinking, invariant as named state member (`AllocationsFit`); monotonic and totality properties; `FakeTimeProvider` boundary testing; translator/policy tables with reflection guard; the DDD test smells.
Depends on: Ch 1 (1.7 `global.json`), Ch 3 (value types), Ch 4 (lilac stickies, glossary 4.5, pattern choice 4.8), Ch 6 (6.2 `Power` guard, 6.7 AssetTrack ACL, 6.8 CsCheck), Ch 7 (pure deciders, `IDecider`, `Fold`, `DecisionContext`, totality, 7.8 busy morning, Ex. 1), Ch 8 (event stamps, 8.4 idle fee, 8.5 policies, 8.7 local time). Actors and journals are forward references only.

## 7. Story openings
1. The complaint: the 07:52 driver arrives to find her connector gone though the app said "nothing changed"; developers insist all 662 tests pass. Precedes 9.1-9.2.
2. The operations lead asks "show me where my rule is tested", cannot read `With("reserved")`; a developer proposes testing it through actors (or mocking a repository) and is argued down. Precedes 9.2-9.3 (and sets up 9.6 smells).
3. The argument over whether "nothing changes" is right for the lapsed holder, settled by writing her examples in a table that fails on first run; the pricing analyst offers her spreadsheet and refuses to learn C#. Precedes 9.3.
4. A skeptic: "you tested one morning"; a depot curtailment scenario or worry about overloading the 190 kW feed before an overnight run. Precedes 9.4.
5. The DST weekend (1 November) or a build that passes at 10:00 and fails at 23:55, with an invoice dispute over the longer night. Precedes 9.5. (The AssetTrack typo "Flet" can open 9.6.) (2026-11-04 is after 1 November: treat DST as a look-back or test worry.)

## 8. Cuttable prose
Can be carried by a scene: the chapter's opening and second paragraphs; 9.1 lead paragraph; 9.2 lead paragraph; 9.3 lead paragraph and the narrative part of "The table finds a rule in the wrong order" (keep the failure output, diff and the plug-in decision); 9.4 lead paragraph; 9.5 first paragraph; 9.6 lead paragraph and closing "takeaway" paragraph (restatement); Summary bullets are standard apparatus.
Must stay: pyramid definition, layer table, three layer rules, MTP consequences and version note, naming convention (9.1); Given/When/Then meaning, no default time, stamping, `CaseOf` unwrapping, harness cost (9.2); specification-by-example definition, table/CSV trade-offs (9.3); four properties, stateful-testing explanation, shrinking, generator and always-true-assertion caveats (9.4); instant vs wall clock, `SetUtcNow` limit, time-zone-data dependency (9.5); smells list and reflection guard (9.6); all code, citations, Try it boxes and exercises.
