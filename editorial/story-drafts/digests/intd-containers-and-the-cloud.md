# Digest: Interlude D. Containers and the Cloud

## 1. Opening hook

"At 06:10 on a Monday, the first bus at Ohmline's Salt Lake City depot backed into its bay and the driver app showed every charge point as 'unknown'." The charger status service, "the small API that reads each vendor's status feed and answers `GET /chargers/{id}`, ran on a mini PC in the depot's electrical room. Over the weekend the PC had installed an operating system update and restarted into a login prompt. Nobody noticed until the buses did, because the service's only logs were on that PC's disk."

Two more problems surfaced while fixing it: "The vendor feed's API key sat in `appsettings.json`, in the team's git history, readable by everyone who had ever cloned it. And the 'health check' was a person who walked past the PC and looked at its screen."

Three needs: "a place to run that restarts it when it stops answering, a secret that never touches the repository, and logs and traces that someone can query from home at 06:15." No money or outage duration is given.

## 2. Sections

Code: tag `int-d`, standalone in `learn/IntD.Cloud/`. No "wrong/" tags anywhere.

- **D.1 VMs vs containers**: where the charger API can run. A container is a process on the host's kernel (namespaces, cgroups); layers. Objection: a container is not a security boundary unless root is removed and limits set.
- **D.2 IaaS/PaaS/SaaS**: who patches and restarts Ohmline's service. Table VM / Container Apps / AKS; `az vm create` (`vm-intd`, SSH tunnel rather than an open port); Container Apps managed-identity pull. The week's assignment runs the image on all three.
- **D.3 Image in a registry**: getting one build off the laptop. `ContainerRepository` `ohmline/intd-api` in `IntD.Api.csproj`; `az acr create` (Basic); provider registration; token push with Podman. Argues against ACR's shared admin password and `latest`.
- **D.4 First AKS cluster**: something that restarts the API, cheaply. `az aks create` with free tier, one node, `--attach-acr`, OIDC issuer, workload identity; `az aks stop` ends every session. No standalone pods.
- **D.5 Deployments, services, probes**: replaces the person looking at the screen. `k8s/base/deployment.yaml`, `k8s/overlays/aks/kustomization.yaml`, `/alive` (liveness) and `/health` (readiness, `StatusFeedKeyCheck`), `ManifestTests`; driver prototype routes in `JourneyEndpoints.cs`, `StartChargingTests`. Argues against a dependency in liveness (every pod restarts at once) and a CPU limit (throttling). Admits a per-pod depot gap on resends.
- **D.6 Workload identity**: lets the API read its key with no password. `id-intd-api`, federated credential `fc-intd-api`, two overlay patches, sequence diagram. Argues against a client secret in a Kubernetes Secret, and Contributor or broad scopes.
- **D.7 Secrets in Key Vault**: the leaked feed key. `KeyVaultConfiguration.cs` (`AddKeyVaultIfConfigured`), `ohmline-kv`, secret `StatusFeed--ApiKey`. Rejects the CSI driver for this case (with trade-off). Deliberately broken: federated subject wrong, giving `CrashLoopBackOff`, old pod still serving.
- **D.8 Azure Monitor**: the logs stuck on the PC's disk. `ServiceDefaults.cs` with `UseAzureMonitorExporter`; Application Insights `appi-intd-api`, workspace `law-ohmline`; Container Insights; `kql/requests-by-pod.kql`, `kql/charger-logs.kql`. Prefers the exporter over Microsoft's distro.

## 3. Facts a scene may cite

- Opening: Monday; 06:10 first bus; 06:15 query from home; Salt Lake City depot; mini PC in electrical room.
- D.1: image about 276 MB, app layer 4.8 MB; `/alive` answered 1,274 ms after `podman run`; 26 MB idle; Ubuntu 26.04.1 user space on Fedora kernel 7.3.6; UID 1654.
- D.3: `rg-ohmline-intd`, `westus3`, `ohmlineacr`; tag `1.0.1-alpha.0.7`; error `MissingSubscriptionRegistration` (about 90 s per registration); token lasts three hours; user name all-zero GUID. Charger `OHM-SLC-0042`, "Bus depot, public bays", `Available`, `feedKeyFingerprint` `sha256:ed5a18fb8f80`; local key `local-dev-key`.
- D.4: `aks-ohmline`; `Standard_D2s_v5` (2 vCPU, 8 GiB); default 3 nodes, here 1; create just under 4 min; Kubernetes 1.36.5; stop 2 min, start 3.5 min; wait 15-30 min between stop and start; sponsorship subscription has no Cost analysis.
- D.5: two pods; liveness every 10 s, 3 failures; readiness every 5 s, 2 failures; requests `100m` CPU, `128Mi`; limit `256Mi`; five objects (Namespace `ohmline`, ServiceAccount, ConfigMap `intd-api-settings-6c57thmkcf`, Service `intd-api`, Deployment); placeholder tag `0.0.0-replace-me`; 20 tests passing, 2 in `ManifestTests`; both pods `1/1 Running` in 14 s. Routes: `GET /chargers?lat=&lon=&radiusKm=`, `GET /chargers/{id}`, `POST /journeys`; three in-memory charge points; 202, 404, 409 `connector-busy` / `connector-reserved`, 503.
- D.6: subject `system:serviceaccount:ohmline:intd-api`; audience `api://AzureADTokenExchange`; roles `AcrPull` and `Key Vault Secrets User`; client id is not a secret.
- D.7: `--` reads as `:`; error `AADSTS700213: No matching federated identity record found`; role assignment up to 10 min (2 s in test run); keyless pod: `Healthy 200`, `Unhealthy 503`, "The status feed's key is not configured." Rule: a committed secret must be rotated.
- D.8: secret `AzureMonitor--ConnectionString`; exporter 1.10.0 samples 5 traces/s; 160-request burst showed 83, 40-request burst all 40; requests appear in about 3 min, container logs about 5 min; p95 about 1.3 ms; tables `AppRequests`, `ContainerLogV2`; restart via `kubectl rollout restart deployment/intd-api -n ohmline`.

## 4. Exercises (story must not solve)

1. Fill the D.2 table from real VM, Container Apps and AKS deployments; choose a platform for the status API and for stateful Akka.NET nodes.
2. Add a `prod` overlay (3 replicas, 192 Mi, other vault) and a no-`latest` test.
3. Expose the Service as `LoadBalancer`, price it, decide between that and ingress.
4. Break the federated subject (`default` namespace), find `AADSTS700213` with KQL, fix.
5. Point liveness at `/health`, watch `ManifestTests` fail, explain a deleted key on restart.
6. Compare read-once secrets with CSI rotation and `ReloadInterval`.

## 5. Unnamed people

- "a person who walked past the PC and looked at its screen" (opening).
- "the team" whose git history holds the key; "everyone who had ever cloned it" (opening).
- "someone" querying from home at 06:15 (opening; recalled D.8).
- Drivers: driver app (opening), "the driver prototype" and "the app" (D.5), "the mobile app" (Exercises).
- "A course team" (D.4) and the operator of Azure Monitor (D.2, "you").

## 6. Knowledge state

New here: containers versus VMs and isolation limits; IaaS/PaaS/SaaS and shared responsibility; ACR; AKS, stop/start; Deployment, Service, ServiceAccount, requests/limits, kustomize; workload identity, federated credential; Key Vault configuration provider; Azure Monitor, Container Insights, KQL.

Depends on: Interlude B (alive vs ready, OpenTelemetry, service defaults, Aspire dashboard); 21.5 (SDK container publish, MinVer, UID 1654) and 5.7 (which contexts share a process); 12.6 and 19.3 (command ids, idempotent resend); 18.5 (Akka health checks, a forward or parallel reference). Forward: Interlude E (driver prototype, week 10; error mapping in E.2), Interlude F (costs).

## 7. Story openings

1. **06:10 Monday, every charge point "unknown"** (mini PC at a login prompt, nobody can see logs): precedes D.1-D.2; an argument over VM versus container versus "just fix the PC".
2. **The key in git history** is found while recovering; someone wants to delete the line and move on: precedes D.6-D.7.
3. **A bill or a budget worry** about a cluster left running overnight, with no Cost analysis to check: precedes D.3-D.4. Keep amounts unstated; the interlude gives none.
4. **"Who is checking it?"** the walk-past health check, or a proposal to make liveness check the vendor feed or key, causing a restart storm: precedes D.5.
5. **A rollout stuck in `CrashLoopBackOff`** or a "where did my requests go?" (sampling, ingestion delay) under deadline: precedes D.7-D.8.

## 8. Cuttable prose

A scene can carry: the three opening paragraphs (keep the one-image path sentence); D.1's closing remark on disposability; D.2's opening link back to 5.7; D.4's "must be small, cheap and stoppable" and the exhortation to stop the cluster (keep commands and what stop preserves); D.5's "write down what should exist" motivation; D.6's "old answer" sentences; D.8's "forgets everything / 06:15 on a Monday" lead-in.

Must stay: the "you will" list, starting point and run-date note; D.1 definitions and non-isolation list; D.2 service-model definitions, responsibility rule and table; D.3 authentication; D.4 flag-by-flag decisions; D.5 probe rules, requests/limits, per-pod depot caveat; D.6 federation definitions and role table; D.7 CSI versus provider trade-off, failure behaviour, never-commit list; D.8 exporter versus distro, sampling, overlap rationale; summary, exercises, further reading.
