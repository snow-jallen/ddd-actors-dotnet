# Digest: Chapter 6, Value Objects and Entities (first chapter of Part III)

## Opening hook

Exact text: "At 18:05 on a Tuesday, a driver at the West Garage forwards her receipt to support. It charges her for 22 kWh at 0.42 USD per kWh; her car says it took 11.3. A method `PriceEnergy(decimal kilowattHours, decimal rate)` was called with `connector.MaxPower`, a `decimal` that held 22, the connector's rating in kilowatts. Both values were `decimal`, so the compiler had nothing to say, and the unit test passed because its fixture used 22 for the rating and for the energy."

- "not a typo but a model that exists only in variable names. Nobody at Ohmline confuses a kilowatt with a kilowatt-hour ... the code gave both one type and asked every caller to remember."
- Starting point `ch05-s09`; Chapter 7 builds aggregates from these types. No `wrong/` tags.

## Sections

- **6.1 kW vs kWh vs A.** Problem: every number (200 kW grid limit, 19.753 kWh session, 32 A at 230 V) is `decimal`. Artifact (`ch06-s01`): `Energy`, `Power`, `Current`, `Voltage` readonly record structs in `src/Ohmline.SharedKernel/Units`; `Dimensions` with C# 14 `extension` operators; `UnitCompileErrors.cs` under `DEMO_COMPILE_ERRORS`. Argues against primitive obsession (Mars Climate Orbiter 1999) and `double` `TotalHours`. Guards throw (caller bugs).
- **6.2 Smart constructors.** Problem: Ogden library operator types `22 kW` into the site settings form; a confused charger sends meter value `-5`; both throw. Artifact (`ch06-s02`): `union ValidationError(OutOfRange, Malformed, Missing)`, `TryCreate` returning `Result<T, ValidationError>`, `Bind` chain (`SmartConstructorTests`). Argues against `catch` around every constructor flattening failures, and validators that answer yes/no.
- **6.3 Money and rounding.** Problem: West Garage receipt 8.29626 USD shows 8.30 and nobody can point to the deciding line; `Math.Round(8.285m, 2)` = 8.28; 3 EUR + 5 USD adds silently. Artifact (`ch06-s03`): `Currency`, `Money` (`TryAdd`, operators throw), `CurrencyMismatch`, `RoundingPolicy.Cents` in `Monetary/`. Argues against implicit rounding, `IAdditiveIdentity` on Money, folder named `Money` (CS0118), `[InlineData]` doubles.
- **6.4 Typed identifiers.** Problem: `ReserveConnector(string chargePointId, int connector, string token)` accepts swapped arguments; support types `ohm-slc-0042` from a ticket; two RFID readers report `04a2b3c4` and `04A2B3C4`. Artifact (`ch06-s04`): `ChargePointId`, `SiteId`, `ConnectorId`, `SessionId`, `JourneyId`, `TokenUid` in `Identity/`, `GuidV7.Check`. Argues against `\d` (Unicode digits); trade-off natural vs generated keys; struct default hole.
- **6.5 Meter readings.** Problem: register is an odometer; meter swapped mid-session sends 50 Wh; gateway after reconnect forwards an older reading. Artifact (`ch06-s05`): `MeterReading.EnergySince`, `union MeterError(RegisterWentBackwards, ReadingOutOfOrder)`, `MeterHistory.Check`/`EnergyDelivered` with list patterns; new `Ohmline.Charging.Domain.Tests`. Wrong approach: last minus first only (hides down-and-up); rejecting the reading (discards evidence).
- **6.6 Connector entity.** Problem: connector 1 on `OHM-SLC-0042` occupied at 07:52, a week later derated 22 to 11 kW after a cable fault. Artifact (`ch06-s06`): `Connector(ConnectorId Id, Power MaxPower, ConnectorState State)`, placeholder `ConnectorState`, `ConnectorComparer.ById`. Argues against Chapter 2's actor-per-connector (anti-pattern "one actor per database row": each check becomes an `Ask`, commands interleave).
- **6.7 ACL over AssetTrack.** Problem: Site Energy needs every site's config; only source is the export: `SLC-DEPOT`, `slc depot`, `SLC_DEPOT`; `200 kW`, `200000W`, `0.4 MW`; priority `F`, blank, `Pubic`. Artifact (`ch06-s07`): `SiteConfiguration`, `ConnectorConfiguration`, `closed record PriorityClass` (`Fleet`, `Public`); project `Ohmline.SiteEnergy.Acl.AssetRegistry`; `union AssetRowTranslation(Translated, Skipped, Rejected)`; rules 1-8 per row, 9-11 via three `Overrule` passes. Argues against parsing in the model's constructor and guessing (a guess "would one day serve a public driver before a fleet"; `3,7 kW` rejected).
- **6.8 Property tests.** Problem: examples only cover what someone thought of. Artifact (`ch06-s08`): CsCheck 5.0.2, `Generators.cs`, `UnitPropertyTests`, `MoneyPropertyTests`. Deliberately broken variant: exact equality for energy/duration fails.

## Facts a scene may cite

- 6.1: 7.4 kW for 90 s = 185 Wh. Errors CS0019, CS0029, CS0019. 201 tests, 17 new.
- 6.2: inputs `"22"`, `null`, `"  "`, `"22 kW"`, `"-5"`; kernel version 2.0.0 (`GOVERNANCE.md`); 216 tests. ADR 0003 makes never-serialized errors a union.
- 6.3: 19.753 x 0.42 = 8.29626; 8.285 is 8.29 under `Cents`, 8.28 under ToEven; 243 tests, 27 new.
- 6.4: `OHM-SLC-0042/1`; regex `^OHM-[A-Z]{3}-[0-9]{4}$`; `OHM-SLC-00٤2` (Arabic-Indic four); bad `OHM-42/1`; `slc-depot`; test clock 2026-11-04 07:52 UTC; 292 tests, 49 new.
- 6.5: 07:52 register 1,200,000 Wh; 08:31 1,219,753 Wh; history 1,200,000 / 50 / 1,201,230 gives 1.23 kWh last-minus-first; `MeterAnomalyDetected` (7.7); 302 tests, 10 in new project.
- 6.6: set keeps the first (22 kW) connector; 306 tests, 4 new; .NET SDK 11.0.100.
- 6.7: 19 translated, 5 skipped, 16 rejected, four sites; eleven rules (`docs/acl/assettrack.md`); `Priority 'Pubic' is neither Fleet nor Public`; plug `#2`; 381 tests (11 domain, 63 ACL, 1 architecture).
- 6.8: seed `4tjsd61cRvP6`; `(41.03 kW, 23:58:27)` gave `41.029999999999999999999999999 kW`; tolerance a milliwatt; 393 tests, 12 property tests.

## Exercises (do not solve in story)

1. Bidirectional charging: negative `Energy`, a flow type, or one amount per direction?
2. Charge point moves West Garage to depot and gets a new label: natural key vs generated id plus label.
3. Add `MeterHistory.Anomalies` returning every broken step.
4. `ConnectorId` generator and `ToString`/`TryCreate` round-trip property.
5. Restore exact equality in the milliwatt property and test `CsCheck_Seed` replay (sample has not tried it).
6. Change `connector?.Id` to `connector.Id`; expect CS8602.

## Unnamed people

- Driver at the West Garage; support (opening).
- Operator at the Ogden library (6.2).
- "The finance team" (6.3).
- A support agent typing from a ticket (6.4).
- A technician who derates the connector (6.6).
- "The people who fix AssetTrack"; "a person" who fixes rejected rows (6.7); public driver and fleet (6.7).
- "Operations" wanting a new label (Exercise 2).

## Knowledge state

New here: unit types and dimensional analysis; smart constructors with `ValidationError`; `Bind` chains in product code; `Money` with `RoundingPolicy`; typed identifiers; meter history checking; connector as entity, not actor; the ACL as code; property-based testing.

Depends on: Ch 2 (`ConnectorActor`); Ch 3 (unions, `Result`, `IValueObject`, `GuidV7`, ADR 0003); Ch 4 (glossary, `ChargePoint` aggregate, stable ids); Ch 5 (Shared Kernel 5.5, AssetTrack and ACL contract 5.6, layers 5.9). Forward: 7.1, 7.3, 7.7-7.9, 8.3, 9.4, 10.3.

## Story openings

1. **The receipt** (before 6.1, 6.2): support has the driver's 22 kWh receipt; someone insists it is a typo, or points at the green test; another argues the model never existed. Then the `22 kW` form entry and the `-5` reading lead into 6.2.
2. **The unexplained cent** (before 6.3, 6.4): finance asks which line turned 8.29626 into 8.30 and nobody can say; a support call with a lowercase id or swapped arguments bridges to 6.4.
3. **The register that went backwards** (before 6.5, 6.6): a meter swap leaves a 50 Wh reading mid-session and someone wants to delete it as junk; then the derated connector prompts "give every connector its own actor" (6.6).
4. **The spreadsheet from AssetTrack** (before 6.7): the depot needs configurations now; someone proposes guessing that blank or `Pubic` means Fleet (or Public); 16 rows land on somebody's desk.
5. **"It passed on my machine for every case I tried"** (before 6.8): a skeptic challenges whether the examples prove anything; the exact-equality property fails at 41.03 kW and someone wants to call it a CsCheck bug.

## Cuttable prose

Story can carry: the two opening paragraphs; the opening scenario paragraph of each of 6.2-6.8; 6.1's first paragraph, the Mars Orbiter anecdote and "The receipt bug from the opening now fails the build."; 6.6 Consequences (restatement).

Must stay: definitions and sources (value object, Whole Value, Closure, Standalone Classes, dimensional analysis, smart constructor, parse vs validate, Money, implicit concepts, entity and the identity table, the never-decreases invariant, aggregate root reference rule, actor anti-pattern note, ACL, property-based testing); trade-offs (throw vs `Result`, version bump, folder naming, struct default, natural-key risk, span, comparer vs record equality, private constructors, time-zone asterisk, 16-row cost, decimal precision, rounding bounds); all code, diagrams, Try it blocks, Summary, Exercises, Further reading. Every comment line in the 6.3 `Money` listing must be preserved exactly.
