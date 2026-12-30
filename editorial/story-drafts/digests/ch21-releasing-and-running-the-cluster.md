# Digest: Chapter 21. Versioning, Releasing and Running the Cluster

## 1. Opening hook
"The first rollout of a new build onto Ohmline's staging cluster took eleven minutes, and two things went wrong in them, neither in the domain." No day or time of day given; place: staging cluster.
- Defect 1: "Every node reported version `1.0.0`, old and new alike, so sharding started freshly woken charge points on whichever node had the fewest shards, including the one about to be replaced."
- Defect 2: "the old gateway pod stopped, and its four hundred simulated chargers reconnected to the remaining gateway in the same second, each with a boot notification, a status per connector and a session lookup. Command latency went to four seconds for a minute."
- "At the review, someone proposed blue/green 'to be safe'": a second cluster on the same journal, which "would have given every charge point two live actors, each deciding on its own copy of the state."
- Second mini-scene (21.1): "The evening before Ohmline's first numbered release, the team cannot agree whether a new field in `SessionStarted` makes the node 2.0.0, whether the team that sends Charging's commands must upgrade `Ohmline.Charging.Contracts`, or whether the driver app builds in the stores are now 'old'."

Starting tag `ch20-s10`; ends shipping `v1.0.0`, then the platform upgrade.

## 2. Sections
- **21.1** (`ch21-s01`): what a version promises operators, other teams, events, the app. ADR `0016-versioning-policy.md`; package validation on the four contract/kernel packages; `PackagingTests.cs`. Against one number for everything; a new event version is not MAJOR.
- **21.2** (`ch21-s02`): all 1.x builds look identical to the cluster. MinVer, `OhmlineAppVersion`, `AppVersionTests`. Broken: default assembly version; `wrong/ch21-s02-minver-appversion` (full `MinVerVersion`, node won't start).
- **21.3** (`ch21-s03`): guessing on release day what was breaking. `contributing.md`, release-please workflow and config, manifest `0.9.0`, `Release-As:`. Against hand-typed versions.
- **21.4** (`ch21-s04`): release tags are rollback targets and must still build. Lock files, `--locked-mode`, `ci.yml` (six jobs incl. `vulnerabilities`, `verify-tags`), `LockFileTests`. Against floating packages and audit-in-build.
- **21.5** (`ch21-s05`): an image must name its release. `build/Containers.targets`, `ohmline/node|gateway|billing|migrator`, `ContainerTests`, publish via `workflow_call`. Against `latest`, moving tags, `on: push: tags`.
- **21.6** (`ch21-s06`): pods have no lasting addresses. `union ClusterFormation(...)`, `deploy/k8s`, headless service `ohmline-akka` with `publishNotReadyAddresses`, lease-majority, `KubernetesClusterTests`. Against StatefulSet, database in liveness, `LeaseMajorityOption` without `WithKubernetesLease` (crash at start).
- **21.7** (`ch21-s07`): two releases in one cluster; reconnection storm. `rolling-update.md`, `ShutdownBudget`, `DrainPlan`, `ConnectionDrain`, `ReconnectHint`, `GatewayDrainTests`. Against Akka's default 75 s and draining after the web server stops (all chargers cut at once).
- **21.8** (`ch21-s08`): idle-fee pilot without a release. `FeatureFlags` in `DecisionContext`, `PricingModel`, `IFeatureFlagSource`, ADR `0017-never-two-writers.md`, `blue-green.md`. Against flags in `Evolve`/projections and overlapping blue/green.
- **21.9** (`ch21-s09`): one change from commit to pods: idle fee cap (`IdleFee(..., Money? Cap = null)`), `v1.0.0`. Admits: cap reader should ship before writers; constructor change is package-breaking.
- **21.10** (`ch21-s10`, branch `upgrade/akka-1.6`): upgrade without changing journal, wire or placement. `UpgradePins`, `UpgradePinTests`, `learn/Ch21.SerializationV2.Tests`, `upgrade-akka-1.6.md`. Green tests are "necessary, not sufficient"; Artery never rolls; journal stays off V2.

## 3. Facts a scene may cite
- Opening: 11 minutes; 400 simulated chargers; latency 4 s for 1 minute (intro).
- 21.1: `/app/v1`, `/app/v2`; manifests `.vN`; full run 2,599 tests.
- 21.2: assembly version `MAJOR.0.0.0`; two commits after `v1.0.0` builds `1.0.1-alpha.0.2`; parser accepts `1.4.3-rc1`, throws on `1.4.3-alpha.0.1`; wrong branch: 13 of 144 `Ohmline.Node.Tests` fail; 2,613 tests.
- 21.3: release-please-action `v5.0.0`; manifest `0.9.0`; 40 commits.
- 21.4: 73 lock files; ~30,000 lines; Monday 04:17; timeout 360 min; 2,615 tests; CI never run on GitHub (no remote).
- 21.5: UID 1654; port 8080; 2,623 tests; nothing pushed to ghcr.io.
- 21.6: 3 nodes, 2 gateways (prod); management port 8558; lease `ohmline-akka-sbr`; grace 35 s; Akka 1.5.76 quarantine fix; 15 resources; migrator Job `ttlSecondsAfterFinished: 600`; 2,632 tests; never applied to a real cluster.
- 21.7: budget 30 s of phases, 35 s grace, Akka defaults 75 s; `service-unbind` 10 s, hand-off 6 s; close status 1012 `retry-after=N`; 503 `Retry-After: 5`; batches of 25 over 8 s; waits 5-30 s; laptop run: 6 chargers (e.g. `OHM-SIM-6486`), 18:19:22 to 18:19:41, closed in 3.67 s, returns spread over 19 s; command `Ask` timeout gives 504; unknown manifest throws `SerializationException`, message dropped; 2,651 tests.
- 21.8: grace halved for pilot; flags refreshed every 10 s; `Microsoft.FeatureManagement` 4.8.0; values `standard`, `dynamic-idle-fee`; 2,661 tests; section 10.9 two-writers collision.
- 21.9: commits `50fc3ca`, `0aa829a`, `4591cf5`, `a55fa7b`; changelog `## 1.0.0 (2026-11-05)`; USD 0.40/min, 10 idle minutes, cap USD 2.50, total USD 15.09 instead of USD 16.59; stop criteria: Unreachable > 20 s, new pod not ready after 3 min, p99 > 2 s for 1 min, `SerializationException` for a message 0.9.0 had, gateway connections not back in 2 min; rollback `kubectl rollout undo` then revert deploy commit; 2,664 tests.
- 21.10: December 2026; 1.6.0-beta5 (2026-11-04), newest beta8; 1.5.76, persistence/management 1.5.73; `rebalance-absolute-limit` 0 to 20; serializer ids 17, 16, 9100, 9101, range 9105-9199; Artery port 25520; errors `AKKASG033`, `AKKASG026`, `AKKASG051`; 2,680 tests.

## 4. Exercises
1. Reflect: exact image tag vs a moving `1.0` tag.
2. Reflect: per-node flags vs per-driver evaluation at the edge.
3. Extend: set package validation baseline `1.0.0`, add test, make pack fail.
4. Extend: gateway readiness unhealthy while draining.
5. Break it: pass flags for every command; watch the recovery test fail.
6. Break it: `service-unbind.timeout = 40s`; explain what Kubernetes cuts off.

## 5. Unnamed people
- "someone" proposing blue/green at the review (intro).
- "the team" arguing about version numbers; "another team" sending Charging's commands; driver-app users (21.1).
- Commit authors (21.3); "a reader" checking out tags (21.4).
- Cluster administrator who installs the lease CRD (21.6).
- Operator (21.7, 21.8, `Op`); Ohmline's operations team wanting the pilot; drivers at busy sites (21.8); operators who publish tariffs (21.9).

## 6. Knowledge state
New here: versioning per public API; package validation; MinVer and app version; Conventional Commits and release-please; lock files and tag verification; SDK container images; Deployment vs StatefulSet, cluster bootstrap, lease-majority; app-version effects on sharding; coordinated-shutdown budget; connection drain with reconnect hints; feature flags as `Decide` input; blue/green as cut-over; upgrade pins; Serialization.V2.
Depends on: 3.4/3.9 (closed hierarchies, union emptied by serializer), 7.4-7.5 (`Decide`/`Evolve`), 8.3 (charge example), 9.1, 10.3, 10.9 (two writers, unique index), 12.1, 12.5-12.6 (504, idempotent retry), 12.10 (Aspire seed, same-address restart), 15.3, 16.7, 17.5, 18.5, 18.7, 19.2/19.4, 20 (upcasting, tolerant reader, expand, golden corpus, migrator, projection versions). Split-brain keep-majority is already known.

## 7. Story openings
1. The staging rollout goes wrong and the review turns into blame and a "let's just do blue/green" proposal: precedes 21.1-21.2 (and seeds 21.7, 21.8).
2. Evening before the first numbered release, argument over whether it is 2.0.0, then who decides: precedes 21.1, 21.3-21.5.
3. Moving off the laptop: pods will not form a cluster, or someone insists on a StatefulSet, then the gateway restart storm returns: precedes 21.6-21.7.
4. Operations demands the idle-fee pilot "this week, no release", someone wants an `if` wherever the fee is computed: precedes 21.8.
5. Release day with the runbook open and a nervous operator watching stop criteria, followed by the temptation to upgrade Akka because "it's only three lines and tests pass": precedes 21.9, then 21.10.

Caution: the sample has no remote and no live Kubernetes cluster; scenes must not claim CI ran on GitHub, images were pushed, or manifests were applied there. 

## 8. Cuttable prose
Story can carry: the intro; opening motivation of 21.1-21.5, 21.6 ("Under Aspire..."), 21.7 draining, 21.8 pilot, 21.9 first line; 21.1 "Consequences".
Must stay: ADR 0016 table; package validation; AppVersion mechanics; commit mapping and bootstrap settings; lock/audit, image tag/user and `GITHUB_TOKEN` rules; Deployment rationale, bootstrap, probes, lease; sharding steering, shutdown budget, unknown-message rule, drain ordering; Decide/Evolve rule and anti-pattern box; two-writers reasoning; rollback caveats and stop criteria; upgrade pins; all version notes, "unverified/never run" caveats, Try it, Summary, Exercises.
