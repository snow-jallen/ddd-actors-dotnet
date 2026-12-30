# Digest: ch15 Process Managers and Sagas

## 1. Opening hook

No day or date. Exact facts:
- "At 07:52 a driver at `slc-west-garage` taps "Start charging" on connector `OHM-SLC-0107/2`."
- Three contexts say yes: Driver Accounts locks her card's token for the new session; the payment side holds USD 50.00 on her card; Site Energy allocates 22 kW.
- "Then nothing happens: the cable is not seated in the car's inlet, and no energy flows."
- "After five minutes she drives to another garage, where the charger refuses her card because its token is still locked to a session that never began."
- At `slc-west-garage`, 22 kW sits on an idle connector "while a delivery van's request waits in the queue, and her bank shows USD 50.00 pending."

Defect: every aggregate kept its rules (token refused a second session, section 12.7; allocations fit capacity, section 7.8). The charge as a whole (steps across three contexts, deadline, way back) has no owner.

## 2. Sections

- **15.1 Saga or process manager? Choreography first.** An ended session keeps connector power and driver token for ever (policy `ReleaseOnSessionEnded` from section 8.5 runs nowhere). Builds `SessionEndedSubscriber` (`session-ended-subscriber-v1`), `CommandId.Derive`, tag `ch15-s01`. Argues against: a process manager for independent reactions; fresh command ids on redelivery.
- **15.2 The charging journey as a pure state machine.** Start-charging is a chain with memory and undo. Builds pure `ChargingJourney.Next`, unions `JourneyInput`, `JourneyState`, `JourneyEffect`, event `JourneyStarted`; tag `ch15-s02`; `ChargingJourneyTests`. Argues against: a closed class hierarchy for inputs; an `IDecider` (journey refuses nothing); a `Started` state.
- **15.3 The journey actor.** Token must not be locked for a journey nobody recorded. Builds `ChargingJourneyActor` (persist before acting, `Resume` on recovery, remember-entities DData, passivate when done), `POST /journeys`; tag `ch15-s03`. Argues against: act-then-store; `DeciderActor`; eventsourced remember store (broke 13 ordering tests); Akka.Reminders (sidebar, deferred). At this tag `POST /journeys` returns 504.
- **15.4 Ports to other contexts.** Payments and chargers are not shard regions. Builds `IPaymentPort`, `IChargerCommandPort`, `InMemoryPaymentPort`, `LoggingChargerCommandPort`, `JourneySessionRelay` (`journey-session-relay-v1`), probe autopilots, `FakeContextTests`; tag `ch15-s04`. Journey captures on normal end; subscriber does release/unlock.
- **15.5 Timeouts and compensation.** The opening driver: silence needs a deadline; failed captures. New rows for energy-flow timer and `CaptureFailed`; `CaptureAttemptFailed`, `DebtRecorded`, `Again`; tag `ch15-s05`. Argues against: compensation as undo; abandoning on failed capture.
- **15.6 Delivery guarantees and idempotency keys.** Lost messages and unknown capture outcomes. Builds `IdempotencyKey`, `Reply` timer, `StepTimeout`, revised `GiveBack` (give back what was asked for, not what was confirmed); tag `ch15-s06`; ADR 0009, 0011. Argues against: exactly-once; `ch15-s05` behaviour (waits for ever); Akka.Delivery. Warning: receiver must not remember transient failures.
- **15.7 Testing time-driven processes.** Deadlines without waiting. `JourneyTransitionTableTests`, `TestScheduler` + `FakeTimeProvider`, `Identify` barrier; tag `ch15-s07`. Argues against: real waiting, shortened timeouts, advancing before the barrier.
- **15.8 Hot and huge aggregates.** 300 buses at shift change on `slc-depot` budget. No code or tag. Argues against redesign before measurement; relaxing a true invariant. Options: split by feeder, scope by time, relax and correct.

No `wrong/` tags.

## 3. Facts a scene may cite

- Starting tag `ch14-s07`.
- 15.1: diff 11 files, 360+, 1-; 1669 tests; ask timeout 5 s; `RecordAndSkip(MaxRetries: 5)` into `projection_failures`; kernel 2.8.0; fifth stream in `ChargingReadModelsExtensions.Streams`; commands `ReleaseAllocation`, `UnlockFromSession`; event `SessionEnded`.
- 15.2: states NotStarted, AwaitingTokenLock, AwaitingHold, AwaitingAllocation, AwaitingEnergyFlow, Charging, Settling, Completed, Abandoned. Effects LockToken, PlaceHold, RequestAllocation, StartCharger, StartTimer, CancelTimer, ReleaseAllocation, VoidHold, CapturePayment, UnlockToken. Events JourneyStarted, TokenSecured, HoldSecured, PowerSecured, EnergyFlowStarted, SettlementDue. Replies PowerAllocated, QueuedForPower. SessionId equals journey's Guid. 23 files, 1002+, 6-; 1699 tests; 18 of 30 new in `ChargingJourneyTests`. ADR 0003.
- 15.3: hold USD 50 (`ChargingApiOptions.HoldAmount`); `CommandAccepted(1)`; 52 files (19 golden JSON), 1428+, 12-; 1830 tests; failing tests `[1L, 2L, 3L] but was [1L, 3L, 4L]`; Akka.NET 1.5.75 (Reminders official, 16 November 2026), 1.5.76.
- 15.4: allocation 22 kW; session 30 kWh; capture USD 19.60 = 30 x USD 0.62 + USD 1.00 fee; completed at version 7, seven events; ADR 0005, 0009; 14 files, 742+, 12-; 1838 tests.
- 15.5: energy-flow timeout 2 minutes; reason `energy-flow-timed-out`; compensation order: cancel timer, release, void, unlock; 4 capture attempts; backoff 30, 60, 120 s; fourth failure records `DebtRecorded`, logged Warning; 13 files, 287+, 10-; 1859 tests.
- 15.6: `Reply` timer 10 s; `StepTimeout` 1 minute; reason `no-reply`; keys `{JourneyId}-{step}`, steps lock, hold, allocation, charger, release, capture, unlock; code `port-failed`; `unknown-hold`, `exceeds-hold`; `X-Idempotency-Key` (16.4); 22 files, 586+, 129-; 1871 tests. `Tell` is at most once.
- 15.7: 28 transition rows, each decided ten seconds into its step; recovery test: stop after 1 virtual minute, still waits 59 s later, abandons 1 s after; 7 files, 468+, 81-; 1905 tests.
- 15.8: 300 buses; 1+2+...+300 = 45,150 requests examined; curtailment from Northgate Grid; `AllocationsRebalanced`; key `slc-depot/feeder-2`; `fleet-statement-{fleet}-{2026-11}`; "Fleet before public" vs the capacity invariant.

## 4. Exercises (do not solve)

1. Reflect: should the journey, not the subscriber, release and unlock on entering `Settling`?
2. Reflect: a delayed `RequestAllocation` arriving after release grants power nobody releases; what guards it?
3. Extend: on `exceeds-hold`, capture the hold and record only the remainder as debt (domain story 03).
4. Extend: recovered `Settling` waits only the time left of its capture pause.
5. Break it: act before `PersistAll` and watch a token stranded.
6. Break it: replace derived command id with a fresh one in the subscriber.

## 5. Unnamed people

- "a driver" (female, "her card") at `slc-west-garage` (opening; 15.5 "The driver in the opening").
- A delivery van's request (opening; its driver not mentioned).
- "a product owner" who can check the transition table (15.7).
- "the billing specialist", who captures what the hold allows and records the rest (15.5).
- "the domain experts" who decide if eventually consistent site total is acceptable (15.8).
- "the business", whose numbers are 2 minutes and 4 attempts (15.5).
- Public-car driver (15.8).

## 6. Knowledge state

New here: choreography vs orchestration; saga vs process manager; subscriber as projection with no table; derived command ids; journey as pure `Next` with effects as data; union of foreign input types; persist before acting; remember-entities on; durable reminders; ports/adapters for partners; probe autopilots; compensation as new fact; debt as event; at-most-once delivery, idempotent receiver, idempotency keys, outcomes vs transient failures; virtual time and barrier; hot vs huge aggregates and the three remedies.

Depends on: 1 (Helland activity), 2.8 (PipeTo), 3.3 (unions), 4.3 (start-charging board), 7.1/7.6/7.8 (aggregate design, decider, budget invariant), 8.5 (policy), 10.5/10.10 (PersistAll, DeciderActor), 11.2/11.4/11.6/11.8 (snapshots, timers from state, stash, failing journal), 12.4/12.6/12.7 (sharding, command dedup, token), 13.4/13.6/13.7 (projections), 14 (start). Forward: 16 (Billing, gateway, TallyPay, ACL), 17.6 (stash spans).

## 7. Story openings

1. **The stranded driver** (07:52; support ticket: card refused elsewhere, USD 50.00 pending). Argument over whose bug it is when every aggregate was correct. Precedes 15.1-15.2.
2. **Over-engineering fight**: someone wants one big saga for everything, another a subscriber for session end. Precedes 15.1.
3. **Node restart or rebalance mid-charge**: a journey that sent but did not store, or slept and never woke; argument about order and remember-entities. Precedes 15.3-15.4.
4. **Silence**: cable unseated again, or a capture timed out and nobody knows if money moved; finance asks "did we charge them?", someone proposes "just retry" or "just delete the hold". Precedes 15.5-15.7.
5. **Depot shift change**: 300 buses plus a Northgate Grid curtailment; someone wants to split the budget immediately, another says measure first. Precedes 15.8.

## 8. Cuttable prose

A scene can carry: the three opening paragraphs; 15.1 "A session ends..." and its closing line on flows that must wait; 15.2 "A chain with memory"; 15.3 the crash narrative (keep the rule and price); 15.5 "When the answer is silence"; 15.6 the lost-message story (keep at-most-once and citation); 15.7 the slow-versus-shortened-tests opening; 15.8 the shift-change setup (keep arithmetic and measurement list).

Must stay: definitions and comparison table (15.1); decide/evolve/enter and start-event completeness (15.2); persist-before-acting, remember-entities trade-off, note, sidebar (15.3); port definition (15.4); compensation rules and known simplifications (15.5); idempotent receiver, key scheme, give-back rule, Warning, Akka.Delivery rationale (15.6); barrier and three testing rules (15.7); three remedies and invariant test (15.8); Summary, canon, Exercises, Further reading, code and Try it blocks.
