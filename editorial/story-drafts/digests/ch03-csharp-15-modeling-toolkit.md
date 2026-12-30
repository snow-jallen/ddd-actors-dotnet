# Digest: Chapter 3, The C# 15 Modeling Toolkit

## 1. Opening hook
- Place: the depot office at `slc-depot`, with its "live board". No day or date.
- "At 07:40 the live board in the depot office at `slc-depot` shows connector `OHM-SLC-0042/1` in green. A van driver from a delivery firm plugs in. At 07:52 the bus due on that connector arrives to find it taken, and leaves for its route twenty minutes late with a third of a battery."
- Defect: "Nothing crashed." The prototype stored connector status as a string; "a month earlier someone had added `"Reserved"` so that fleet buses could hold a connector." The board's rendering code ended in a `default:` branch that painted anything unrecognized as available. The compiler could not object.
- Fix stated: "not more care. It is a type whose cases the compiler knows," so adding `Reserved` breaks the build at every switch that has not decided what a reservation means.
- Unnamed roles: van driver, the bus (its driver is implied), "someone" who added Reserved.
- Starting point: tag `ch02-s09` (section 2.9).

## 2. Sections
- **3.1 Learning tests.** Problem: the language is new and docs thin. Artifact: `learn/Ch03.LanguageLab.Tests` (tag `ch03-s01`), `RecordEqualityTests`, `ChargerInfo` (record class), `ConnectorKey` (readonly record struct), `TariffRates`. Argues against trusting preview-era posts and against `ShouldBe` on records holding `ImmutableArray`.
- **3.2 field keyword.** Problem: a negative kW allocation in the site power budget "quietly frees capacity that does not exist". Artifact: `Kilowatts` with `field`-guarded `init` (`ch03-s02`), `ConnectorNumber` (guard >= 1), `FieldKeywordTests`. Wrong first attempt: `InitializerGuardedKilowatts` (guard in property initializer; `with { Value = -5m }` yields -5). `default` bypasses every accessor.
- **3.3 Unions.** Problem: a connector is available / occupied (session id) / faulted (error code); strings plus nullable fields allow illegal states. Artifact: `union ConnectorStatus(Available, Occupied, Faulted)`, `StatusReport(ConnectorStatus, ChargerOffline)`, `UnionTests`, `UnionCompileErrors.cs`, `Directory.Build.props` `WarningsAsErrors` CS8509;CS8655;nullable (`ch03-s03`). Argues against `_ =>` discards, relying on TreatWarningsAsErrors, conversion chaining, `switch` statements.
- **3.4 Closed hierarchies.** Problem: commands to charge points share `ChargePointId`, cross assemblies, go to actors. Artifact: `learn/Ch03.ClosedLib/ChargerCommand.cs`, `ClosedHierarchyTests`, ADR 0003 `docs/adr/0003-unions-vs-closed-records.md` (`ch03-s04`), union-vs-closed table and flowchart. Argues against open abstract base (`ChargerNotification`, discard swallows `DiagnosticsUploaded`); unsealed leaves.
- **3.5 Result union.** Problem: driver asks for connector 3 of a two-connector charge point; "not a bug; it is Tuesday". Artifact: `src/Ohmline.SharedKernel/Result.cs` (first product code, `ch03-s05`), `Ok<T>`, `Err<E>`, `Unit`, `Map/Bind/Match`, `ResultTests`, `ResultCompileErrors.cs`. Argues against exceptions, `union Result<T,E>(T, E)`, bare case return, `Result.Fail(new ConnectorBusy(1))`.
- **3.6 Static abstract members, generic math.** Problem: a dozen value objects need the same `TryCreate`/`Create`; power allocations must sum. Artifact: `IValueObject<TSelf,TValue>`, `ValidationError`, test `StateOfCharge`, `GenericMath.Sum/Clamp`, `ValueObjectTests`, `GenericMathTests` (`ch03-s06`). Surprise: `StateOfCharge.Create(80)` does not compile (CS1929, misleading message).
- **3.7 Extension members.** Problem: `new Kilowatts(22m)` ceremony; power x time = energy; "what did the register say at 07:53?" Artifact: `ChargingExtensions.cs` (`22m.kW`, `FromWatts`, `*` operator, indexer by time), `ExtensionMemberTests` (`ch03-s07`). Commented-out preview of `IActorRef.Send(ChargerProtocol)`.
- **3.8 Patterns, time, identity.** Problem: meter went backwards; idle fee after more than 15 idle minutes; reservation expires after 15 minutes. Artifact: `PatternTests`, `ReservationTimer`, `TimeTests`, `GuidV7.cs`, `GuidV7Tests` (`ch03-s08`). Argues against `DateTime.UtcNow`, discard arms, assuming Guid v7 order within a millisecond.
- **3.9 Serialization reality check.** Problem: commands cross a cluster, events live in a journal for years, integration events go out as JSON. Artifact: `SerializationRealityTests`, `TariffEvent`, `HandlerReportingActor`, `AkkaUnionTests`, `docs/house-style.md` (`ch03-s09`). Broken variants: union round-trip loses `Value`; closed record without polymorphism loses leaf fields; anti-pattern "persisting or telling a union wrapper"; branch `wrong/ch10-s02-union-on-the-wire`.

## 3. Facts a scene may cite
- 3.1: C# 15 / .NET 11 SDK `11.0.100`, November 2026; `installed with { Model = "VX-50" }`; prices 0.42m, 0.30m; total 54 tests (46 + 8).
- 3.2: `with { Value = -5m }`; `default(ConnectorNumber).Value` is 0; total 61 (7 new); 22m.
- 3.3: `Occupied("session-a")`; `SwitchExpressionException`; CS0029, CS8121, CS8509, CS8655; total 71 (10 UnionTests).
- 3.4: `RemoteStart`, `RemoteStop`, `ChargingProfileCommand`, `SetChargingProfile`, `ClearChargingProfile`; OCPP 1.6J style; CS9382, CS9381, CS9384; total 75 (4 tests).
- 3.5: "Connector 3 does not exist; the charge point has 2."; `StartError(ConnectorBusy, TokenRejected)`; CS1061 note; total 84 (9 tests).
- 3.6: allocations 38, 38, 22 kW = 98 kW; clamp 5 to 50 kW (2 becomes 5, 80 becomes 50); SoC 0 to 100 %; total 96.
- 3.7: `FromWatts(7_400m)`; 38 kW x 30 min = 19 kWh; total 101 (5 tests).
- 3.8: idle 16 min charges, exactly 15 does not; first fault `OHM-SLC-0042/1` after 3 connectors, `OHM-SLC-0043` never reached; tokens "04A1B2C3"/"04a1b2c3"; capacity 60; fake clock 2026-11-04 07:52 UTC, +14 min not expired, +1 expired; total 121 (12, 5, 3).
- 3.9: Akka.NET 1.5.76, `NewtonSoftJsonSerializer`, `akka.actor.serialize-messages = on`; `{"SessionId":"session-a"}`; actor replies `Receive<ConnectorStatus>: empty`; `{"ChargePointId":"OHM-SLC-0042"}` (session id gone); `LimitKw` 32; `tariffs.tariff-published.v1`, peak 0.42; SYSLIB1227; total 137 (10 + 6); Akka 1.6.0-beta5/beta6, PR #8908, `upgrade/akka-1.6`.

## 4. Exercises
1. Reflect: board read model status as union or closed record.
2. Reflect: `TokenUid` (eight upper-case hex digits) as struct vs sealed record.
3. Extend: add `MapError<ENext>` to `Result.cs` at `ch03-s05`.
4. Break it: add `Reserved(string TokenUid)` case at `ch03-s03`; CS8509 at both switches. (This is the hook's bug; do not show this exact resolution.)
5. Break it: remove `InferClosedTypePolymorphism` from `ConnectorEvent` at `ch03-s09`; token UID vanishes.

## 5. Unnamed people
Van driver (delivery firm) and "someone" who added `"Reserved"` (intro); "most developers" with the initializer guard (3.2); "a developer" disabling `TreatWarningsAsErrors` locally (3.3); "a driver" asking for connector 3 (3.5); "domain experts" stating rules (3.8); "a reader" meeting `power * duration` (3.7).

## 6. Knowledge state
New here: learning tests; `field` keyword guard and `default` bypass; value object / constrained type; unions; exhaustiveness as build error; closed hierarchies; ADR 0003 (union stays in process, closed record travels); `Result<T,E>`; static abstract members; generic math; extension blocks/indexers; list patterns, labeled break, collection expression args; `TimeProvider`/`FakeTimeProvider`; Guid v7; serialization failure of unions and lossy closed records; shared kernel (project starts).
Depends on: Chapter 2 (hosted actor `ch02-s09`, `Tell`/`Receive`, learning projects, xUnit v3, `Directory.Build.props`, 46 tests). Forward only (not yet known): 5.5 Shared Kernel, 6.x value objects, 7.4 deciders, 8.6 Suspended split, 10.2 typed Send, 10.3 manifests, 10.4 serialize-messages rule.

## 7. Story openings
1. The morning after the late bus: the depot manager wants "be more careful" or a quick `"Reserved"` colour patch; a developer argues the string is the bug. Precedes 3.3-3.4 (with 3.1 as the way into the new language).
2. Someone's "tests pass, it's fine" guard lets a negative allocation into the power budget via `with`, and the site appears to have spare capacity. Precedes 3.2 and 3.6.
3. Disagreement over errors: a driver picks a nonexistent connector, a stack trace reaches support, and a teammate insists exceptions are fine. Precedes 3.5.
4. Deadline to demo timed rules (reservation expiry, idle fee): someone is literally waiting 15 minutes to test. Precedes 3.7-3.8.
5. Confident "unions everywhere, we're done" claim just before a two-node or `serialize-messages` run shows an empty status, or a lost session id in JSON. Precedes 3.9 (and ADR review at 3.4).

## 8. Cuttable prose
Cuttable or shortenable (story can carry): intro paragraphs 1-3 (incident and fix); 3.1 remarks on preview posts and thin docs (keep the learning-test definition and citations); 3.2 why negative power is bad; 3.3 "Back to the depot board" restatement; 3.4 first paragraph and "Two constructs cost one more question"; 3.5 driver scenario and library remarks; the motivating openings of 3.6, 3.7, 3.8 and 3.9; parts of Summary.

Must stay:
- Definitions: value object, constrained type, union lowering, closed modifier, static abstract/virtual, extension blocks, Guid v7.
- Rules: struct vs sealed record (3.2); `null =>` never `_ =>` (3.3); switch expressions only (3.3); seal leaves/close levels (3.4); table, ADR 0003 quote, flowchart (3.4); `Ok`/`Err` rationale and explicit hop (3.5); CS1061 version note; no order within a millisecond (3.8); serialization warnings, anti-pattern, house-style quote, Akka 1.6 version note (3.9).
- All code blocks, compiler output, Try-it blocks with counts, exercises, canon list, further reading.
