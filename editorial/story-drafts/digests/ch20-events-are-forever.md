# Digest: Chapter 20. Events Are Forever: Evolving Schemas, Snapshots and Read Models

## 1. Opening hook

- When and where: "On a Tuesday afternoon in staging, a one-line change stopped every charging session that had started before lunch."
- Roles: "Site Energy had asked how many phases each car charges on, so a developer added `int? PhaseCount` to `SessionStarted`."
- Defect: "The build was green and the new golden file was accepted. Then the first node restarted, and System.Text.Json refused every `SessionStarted` already in the journal: the new property was missing from all of them, and a nullable constructor parameter without a default is still required."
- "Nobody had touched a stored byte; only the code that reads them had changed."
- Follow-up: "When operations later asked to stop saying 'fault' and say 'out of order', the same developer hesitated before renaming `ConnectorFaulted`, and was right to."
- Thesis: every stored event is a message to every future version of the code. "This chapter changes Ohmline's model ten ways and does not rewrite one row of history."
- Starting point: tag `ch19-s08` (driver app with end-to-end trace).

## 2. Sections

- **20.1** (`ch20-s01`): depot charger refuses a driver; on-call must read what `OHM-SLC-0042` stored. `docs/contracts-that-never-die.md`, `tools/Ohmline.JournalInspect`, `JournalInspectTests`. Against trusting today's code to read old bytes.
- **20.2** (`ch20-s02`): phase count per session. `PhaseCount = null`, `SessionTerms.AssumedPhaseCount` = 3, ADR 0015, `OlderShapeTests`. Against bare `int? PhaseCount`, sending in the release that first reads, defaults buried in JSON.
- **20.3** (`ch20-s03`): charger register in `long RegisterWh` becomes `Energy`. `Upcaster`, `MeterValueRecordedV1`, `.v2`, `UpcastReplayTests`. Against changing units in place and impure upcasters.
- **20.4** (`ch20-s04`): depot pilot's `ReservationTakenOver` (one row, two events) and `ChargePointHeartbeatRecorded` (none). `LegacyEventsReadAdapter`, `LegacyReplayTests`. Branch `alt/ch20-s04-adapter-only` (not "wrong/") is rejected because the old type stays public.
- **20.5** (`ch20-s05`): can today's build read everything stored? `tests/golden/corpus/`, `CorpusTests`. Against golden files alone, and unregistered events failing in production.
- **20.6** (`ch20-s06`): charge point cannot start after rollback meets unknown snapshot. Snapshot `.v2`, `OptionalSnapshots`, `RecoveredWholeHistory`, `UnreadableSnapshotTests`. Against optional snapshots without a whole-history check.
- **20.7** (`ch20-s07`): technicians' "out of order". `ConnectorOutOfOrder`, `Upcaster.Alias<T>()`, `RenamedEventTests`, `docs/glossary.md`. Against same-release new manifest (sample does it; production must split) and changing shard counts, id formats, serializer ids.
- **20.8** (`ch20-s08`): nodes race to create tables and can drop them. `Ohmline.Migrator` (DbUp), roles `ohmline_app`/`billing_app`, `MigrationTests`, `LeastPrivilegeTests`.
- **20.9** (`ch20-s09`): Finance wants site in session history; Billing wants charge point and connector separate. `session_history_v2`, `session-completed.v2`, `BillingReadsTheFeedTests`. Against migrating a read model or replacing a contract.
- **20.10** (`ch20-s10`): driver asks for deletion; bad bulk command forces restore. `PersonalDataTests`, `retention.md`, `backup-restore.md`; crypto-shredding not implemented.

## 3. Facts a scene may cite

- 20.1: serializer ids 9100-9104 (ADR 0007); `maxNumberOfShards` = 100; persistence id `{shard type name}-{entity id}`; manifests `ohmline.trace-envelope.v1`, `charging.charge-point-registered.v1`, `charging.connector-reserved.v1`; 9101 = ChargingSerializer, 9100 = envelope; test id `charge-point-OHM-ITG-7273`, site `slc-depot`, maxPowers [22,22], token `04A2B3C4D5E6F7`; "18 files changed, 884 insertions(+)"; 8 tool tests.
- 20.2: one phase draws about a third of three-phase power; "thousands" of stored `SessionStarted`; test record `Gong(string Text, int? Volume)`; error "...was missing required properties including: 'volume'."; `charging.session-started.v1`.
- 20.3: `registerWh` 18210350 vs `register` 18210.35; `UpcastReplayTests` yields 7.4 kWh.
- 20.4: pilot rows: registration seq 1, takeover seq 2, heartbeat seq 3 on `OHM-SLC-0042`; recovery version 3, connector 1 reserved for second driver; events `ReservationExpired`, `ConnectorReserved`.
- 20.5: 119 JSON files, 120 entries; 122 filtered tests.
- 20.6: unreadable `.v9`; charge point with 100 events recovered in 53 ms; listing's events start at 3, not 1; shard path `charge-point/67/OHM-SLC-0042`; skip logged at INFO, not WARNING; Akka.NET 1.5.76.
- 20.7: manifest `charging.connector-out-of-order.v1`, old `charging.connector-faulted.v1`; wire values `connector-faulted`, `"faulted"` kept; dashboard `command.type` series `ReportConnectorFault` stops at deploy; connector 2.
- 20.8: error `23505` with three nodes racing; SQL state 42501 on refused `CREATE TABLE`; Aspire 17; feed 503.
- 20.9: migration `0006`; offsets reach 3; `StopAfterRetries(MaxRetries: 5)`; CS8509 in `OutboxTables.WireNameOf`.
- 20.10: restore to 06:00; false positive `SessionStarted.Tariff.Components.Band.Name`; 12 filtered tests; TallyPay payments, `setval` on outbox sequences. Restore drill commands are not run by tests.
- Full-run passing tests, s01 to s10: 2,394; 2,402; 2,412; 2,428 (alt branch 2,433); 2,550; 2,557; 2,561; 2,569; 2,585; 2,597.

## 4. Exercises (do not solve in story)

1. Reflect: copy-and-transform the journal instead of upcasting on every read; weigh cost, risk, rollback.
2. Reflect: who decides to stop publishing `session-completed.v1`, and when.
3. Extend (`ch20-s04`): add pilot event `ConnectorBlocked`, adapted to `ConnectorMadeUnavailable`.
4. Extend (`ch20-s10`): run AppHost nodes as `ohmline_app`, not superuser.
5. Break it (`ch20-s07`): delete the alias line for `connector-faulted.v1`.
6. Break it (`ch20-s08`): remove `.WithVariablesDisabled()`.

## 5. Unnamed people

- "a developer" who added `PhaseCount`, and "the same developer" at the rename (opening).
- "Site Energy" (team) asking for phase count (opening, 20.2).
- "operations" asking for "out of order" (opening, 20.7); "operators" reading snapshots (20.6) and flipping the read model version (20.9).
- "a driver" refused at the depot; "the on-call engineer" (20.1).
- "Field technicians" (20.7); "whoever owns the dashboards" (20.7).
- "Finance" and "the Billing team" (20.9).
- "a driver" asking to be deleted ("she"); the "owner" of a purge decision (20.10).
- "consumers" of the Published Language (20.2, 20.9).
- Keep every footnote in 20.5 with its wording intact, and do not reference footnotes in the story.

## 6. Knowledge state

New here (unknown to characters before): three schemas of an event; permanent-contracts list; tolerant reader as a stated rule, the required-nullable-parameter trap; expand/contract and read-before-write; upcasting; read event adapters; golden corpus (vs golden files); optional snapshots with whole-history check; renaming with manifest aliases; migrator and least-privilege roles; side-by-side read model and contract versions, consumer-driven contracts; PII build check, crypto-shredding, restore vs outside world.

Depends on: ch. 3 (exhaustiveness), 7.7 (`MeterValueRecorded`), 10.3 (serializer, golden files), 10.8 (SQLite journal tour), 11.2 (snapshots are a cache, optional off), 11.3 (poison events, `UnknownManifestException`), 11.7 (delete keeps last row), 12.2/12.6/12.10 (sharding warning, recent commands, PostgreSQL race), 13 (tags, projections), 14.8 (rebuild preview, feed epoch), 16 (Published Language, outbox, idempotency keys), 17.7 (trace envelope), 18.1 (`command.type`), 19 (driver app contracts). Forward: 21.6 (migrator as K8s Job), 21.7 (rolling update).

## 7. Story openings

1. The staging restart: green build, approved golden file, then every morning's session refuses to load; someone insists nothing in the data changed. Precedes 20.1-20.2 (the chapter's own hook).
2. A tidy-minded teammate wants to "just fix" the stored units or run an UPDATE over the pilot's odd depot rows; an argument over rewriting history. Precedes 20.3-20.5.
3. A release must be rolled back and a charge point will not start because of a newer snapshot; or operations demands "out of order" on the board by a deadline and the developer balks. Precedes 20.6-20.7.
4. Deploy day where nodes race on an empty database, or someone with app credentials drops or could drop a table. Precedes 20.8.
5. The same week: Billing and Finance each want a change, a driver asks to be erased, and a bad bulk command forces a 06:00 restore while payments and receipts have already left. Precedes 20.9-20.10 (restore fits best last).

## 8. Cuttable prose

Story can carry or trim:
- Opening three paragraphs, except the technical cause and the thesis sentence.
- Problem paragraphs: "The incident view", "The phase count", start of 20.3, "Rows that do not fit" (keep why an upcaster cannot help), "What golden files stopped proving", "Two reasons", "The language moved" (keep Evans quote), "Three stopgaps", "Two new questions", "Forgotten, and restored".

Must stay: all definitions and citations (Tolerant Reader, parallel change, upcasting, read adapter, golden corpus, Ubiquitous Language, Published Language, consumer-driven contracts, crypto-shredding); the three-schemas table and permanent list; ADR 0015 five rules; strict/lenient asymmetry; the upcaster-vs-adapter table and Warning; Version note and Tip; snapshot safety rule (whole history); two-release rename rule, anti-pattern, telemetry leak; migrator behaviour and tested/untested caveats; projection-id rebuild rule; retention and restore runbook facts; all code, diagrams, Try it blocks, test output, Summary, Exercises, Further reading, footnote.
