# Digest: Chapter 7, Aggregates and the Decider

## 1. Opening hook

"At 08:07 on a Wednesday at the bus depot, three things arrive within a second."

1. "A driver's reservation on connector 1 of `OHM-SLC-0042`, made at 07:52, reaches its fifteenth minute as a van driver plugs into that connector; the timer that should expire the reservation has not fired yet."
2. "Two bays away, a fifth car asks the site for 50 kW while four others already share the 190 kW the site may draw."
3. "a charge point that lost its connection for ten minutes reconnects and sends its buffered meter values, one of them with a register lower than the one before."

"The operations team can answer each case in a sentence. The van may charge, because a reservation protects a connector up to its expiry time and not at it. All five cars get 38 kW. The low register is kept for someone to investigate, and the session keeps counting energy from the last good reading."

No bug has happened: these are three edge cases with no decided home. Chapter 6 gave the nouns (`Power`, `TokenUid`, `MeterReading`) but not where each rule lives, which data it may consult, or what orders two simultaneous requests.

## 2. Sections

- **7.1 Aggregate Design Canvas** (`ch07-s01`): should charge points own sessions, the budget hold them? Four canvases in `docs/canvases/`. Against piling every rule into one aggregate, and rules that only sound like invariants.
- **7.2 Commands and events** (`ch07-s02`): which connector, which token, until when? `ChargePointCommand.cs`, `ChargePointEvent.cs`, `PersistedShapeTests` (ADR 0003). Against unions in persisted shapes, addressing by `ConnectorId`, an unreachable *Unavailable*.
- **7.3 State as a union** (`ch07-s03`): what each connector remembers. `ConnectorState`, `ChargePointState`, `ChargePointStateTests`. Against illustrative `ConnectorRow` (enum plus four nullables) and discard arms.
- **7.4 Decide** (`ch07-s04`): van at a reserved connector; 5 states x 9 commands = 45 pairs. `DecisionContext`, `ChargePoint.Decide`, `ChargePointError`, `ChargePointDecideTests`. Against `if`s scattered in handlers, discards, reading the clock.
- **7.5 Evolve** (`ch07-s05`): a restart replays the reservation. `Evolve`, `Next`, `Fold`, `ChargePointEvolveTests`, compile-error demo file. Against an `Evolve` that validates, throws or reads the clock (poison event).
- **7.6 Decider** (`ch07-s06`): one shell, one harness. `IDecider`, `Decider.Fold`, `DeciderTests`; `ChargePoint` becomes a sealed class.
- **7.7 ChargingSession** (`ch07-s07`): meter values, backwards reading, double `StopSession`, spend cap. `SessionState`, `ChargingSession`, `ChargingSessionTests`. Against refusing a meter reading; a type named `Charging`.
- **7.8 SitePowerBudget** (`ch07-s08`): depot sharing, curtailment, fleet first. `SitePowerBudget`, `FairShareAllocator`. Against plain `break` (public car overtakes a waiting bus) and recomputing on replay.
- **7.9 Vernon's rules**: no tag. Anti-patterns: anemic actor/logic in `Receive`; one actor per database row.

The chapter has no "wrong/" tags.

## 3. Facts a scene may cite

- 7.1: canvases diff `4 files changed, 403 insertions(+)`; tests `total: 393`. Throughput/size/snapshot: charge point a few commands a minute, ~10,000 events a year, every 100; session burst of buffered values, 60 to 600 events then none; site budget tens of requests a minute at shift change, tens of thousands a year, "100, smaller at the depot"; id token two taps within a minute, a few hundred a year. Reconnects can send a few hundred values. Site budget is the "hot aggregate". Start tag `ch06-s08`.
- 7.1 charge point rules: one session per connector; reservation holder only until expiry; faulted or unavailable connector takes nothing; registered once.
- 7.2: commands `RegisterChargePoint`, `ReserveConnector`, `ExpireReservation`, `MakeConnectorUnavailable`/`Available` (added late: nothing could reach *Unavailable*); events `ChargePointRegistered`, `ConnectorReserved(..., ExpiresAt)`. Test totals 407; `Contraband`/`Smuggler` planted type. Field renames are later schema migrations (Ch 20).
- 7.3: states `Available, Reserved, Occupied, Faulted, Unavailable`; `Unregistered, Registered`. `HasExpiredAt(now) => now >= ExpiresAt`. No arrow Occupied to Unavailable. Error `CS9373`, `SwitchExpressionException`. Total 413.
- 7.4: connector table 32 rows; 57 test cases from 37 methods; total 470. Error cases: `NotRegistered, AlreadyRegistered, UnknownConnector, ConnectorUnavailable, ReservedForAnotherToken (Until), ConnectorFaulted`. Expired reservation plug-in records `ReservationExpired` then `ConnectorOccupied`. Test names: `Given_an_expired_reservation_when_another_driver_plugs_in_then_they_may_charge` (expiry + 3 minutes; `DriversCard`, `SomeoneElsesCard`); noon gives 12:15 expiry. Hold is 15 minutes.
- 7.5: reserved 07:52, expires 08:07, restart at 10:00. Total 486, 16 new cases. Demo error `CS8509` naming `(Unavailable, ReleaseConnector)`. Six commands, one refused, five journal events.
- 7.6: `EnergyTally` cap 100 kWh; fed 60, 50, 40; keeps 60 and 40, refuses 50. Total 493.
- 7.7: spend cap 40 USD; states `NoSession, Active, Suspended, Ended`; `MeterAnomalyDetected`, `SpendCapReached`, hotspot H4. Test folds anomaly, finds 15 kWh, 50 Wh register ignored. 31 new cases; total 524.
- 7.8: grid 200 kW, margin 10 kW, available 190; four cars at 47.5; fifth asks 50, all get 38; 08:15 Northgate Grid asks to shed 40 kW, each drops to 30. 100 kW with caps 10/50/50 gives 10, 45, 45. 200 kW / 3 = 66.666 each, 199.998 total. 300 buses at shift change. 17-command "busy morning" test; 42 new tests (13 + 29); total 566; diff `24 files, 1187 insertions`. `AllocationGranted`, `AllocationQueued`, `AllocationsRebalanced`, `CurtailmentApplied`, `ApplyCurtailment`, `ConfigureSite`, `PriorityClass`.
- 7.9: `slc-depot`; policy `ReleaseOnSessionEnded`, `ReleaseAllocation`, `UnlockFromSession`.

## 4. Exercises (story must not solve)

1. Should a holder re-reserving after expiry renew the hold rather than get `NoChange`?
2. Catch-all `Evolve` versus exhaustive list for the site power budget.
3. First meter value measured 30 s before `StartedAt` yields an anomaly; propose a fix to `StartSession` (charger clock versus context time).
4. Add `Emergency` priority class; expect CS8509 in `Rank`.
5. Replace `break admission;` with `break;`; CS0164, then one test fails. (7.8 already states this result.)

## 5. Unnamed people

- Driver who reserved, van driver (opening, 7.4, 7.7); fifth car (opening, 7.8).
- Operations team (opening); operators who close a bay or repair (7.2, 7.3).
- "The business" (7.4, 7.9); "someone to investigate" the anomaly (opening, 7.7).
- Fleet operators and public drivers (7.8); Northgate Grid (named organisation, 7.8).

## 6. Knowledge state

New here: aggregate as invariant boundary, Vernon's four rules, Aggregate Design Canvas, hot aggregate; command/event payloads; union state; checked decision table; `DecisionContext`; NoChange idempotency; non-validating `Evolve` and fold; `IDecider`; facts recorded, not refused; max-min fairness; record, never recompute.

Depends on: Ch 1 (clock as input, primer's 38 kW); Ch 3 (closed hierarchies, unions, `Result`, CS8509, serialization 3.9); Ch 4 (design-level board, anemic actor, H4); Ch 5 (cohesive mechanisms); Ch 6 (value objects, connector entity, `EnergySince`). Not yet known: actors (10), policies (8.5), tariffs (8.2), test harness (9), snapshots (11), dedup window (12.6), sagas (15).

## 7. Story openings

1. A depot argument over whether the van driver should have been allowed to charge, with nobody able to say which code decides: precedes 7.1 to 7.3.
2. Someone proposes one big charge-point (or site) object holding everything; a buffered-meter burst blocks a reservation on a whiteboard walkthrough: precedes 7.1.
3. A review finds an unanswered state/command pair, or a "whatever" default arm, before a demo deadline: precedes 7.3 to 7.5.
4. A restart at 10:00 threatens to rewrite history (rule tightened, reservation recomputed): precedes 7.5 (and 7.6).
5. A disputed bill: a charger sends a backwards register, someone wants to reject it: precedes 7.7.
6. Depot shift change plus Northgate's 08:15 shed request; a fleet contract says buses first and a public car nearly jumps the queue: precedes 7.8 and 7.9.

## 8. Cuttable prose

Scene can carry: the opening three paragraphs; the recaps opening 7.4, 7.5, 7.7 and 7.8 (keep the numbers); motivating first paragraphs of 7.1, 7.2, 7.3, 7.6; part of 7.4's business reading of `OccupyConnector`; the hot-aggregate narrative in 7.8 "Consequences".

Must stay: definitions, four rules, "whose job" test and canvas fields (7.1); command/event and union-persistence rules (7.2); null-arm rule (7.3); guard/discard habits, row order (7.4); total/deterministic/never-validating and warning (7.5); why a sealed class (7.6); facts-not-refused, idempotency, catch-all trade-off (7.7); invariant, fairness, no-overtake, rounding, record-not-recompute (7.8); 7.9 checks and anti-patterns; all code, "Try it" boxes, summary, canon, exercises, reading.
