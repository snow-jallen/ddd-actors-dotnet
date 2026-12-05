# Code notes: Interlude D (Containers and the Cloud)

Tag: `int-d` (not yet created; the instructor commits and tags). Local work was run on the working
tree on 2026-12-04 with SDK 11.0.100 (`~/.dotnet/dotnet`), Linux x64, Podman 6.2.1 (the `docker`
command on this machine is a Podman alias). **The Azure steps were run end to end on 2026-12-04/05
(UTC 04:09 to 04:59 on 12-05, deletion included) in the instructor's personal test subscription, in one resource
group in `westus3`, and then deleted** (see "Azure dry run" and "Cleanup"). Azure CLI 2.88.0,
`kubectl` 1.37.3 / Kustomize v5.8.1 (scratchpad copy, not installed). Registry, vault, IP and
identity values below are redacted to the book's placeholders.

## Files

`sample/learn/IntD.Cloud/` (standalone; references nothing in `src/`; not in `Ohmline.slnx`):

- `Directory.Packages.props`: imports the root file, then adds three versions the root does not
  pin: `Azure.Extensions.AspNetCore.Configuration.Secrets` 1.5.2, `Azure.Identity` 1.21.0,
  `Azure.Monitor.OpenTelemetry.Exporter` 1.10.0 (current stable on nuget.org on 2026-12-04).
- `IntD.slnx`: `IntD.Api`, `IntD.Api.Tests`.
- `IntD.Api/` (Sdk.Web, `ContainerRepository` `ohmline/intd-api`, so `build/Containers.targets`
  from 21.5 applies: UID 1654, MinVer tag):
  - `Program.cs`, `ChargerStatusApp.cs` (`Create(args, configure?)`; Key Vault source first, then
    service defaults, the `status-feed-key` health check, the `Depot` singleton, then the charger
    and journey endpoints).
  - `ServiceDefaults.cs` (C# 15 `extension<TBuilder>` block): Interlude B's shape, `/alive` (checks
    tagged `live`) and `/health` (all checks) mapped in every environment, probe paths filtered
    out of traces, OTLP exporter when `OTEL_EXPORTER_OTLP_ENDPOINT` is set,
    `UseAzureMonitorExporter` when `AzureMonitor:ConnectionString` is set.
  - `KeyVaultConfiguration.cs`: `AddAzureKeyVault(uri, new DefaultAzureCredential())` only when
    `KeyVault:Uri` is set.
  - `StatusFeed.cs` (`StatusFeed:ApiKey`, SHA-256 fingerprint, `StatusFeedKeyCheck`, untagged so it
    gates readiness only), `appsettings.json` (no secrets).
  - **New 2026-12-04:** `Depot.cs` (in-memory: `OHM-SLC-0042` 2 connectors, /1 Available, /2
    Occupied; `OHM-SLC-0043` 2 connectors, /1 Occupied, /2 Reserved; `OHM-PVU-0007` 1 connector,
    ~60 km away, to exercise the radius; haversine distance; first outcome per command id under a
    `Lock`; `ChargePointSummary` record with E's names), `ChargerEndpoints.cs` (now
    `GET /chargers` and `GET /chargers/{id}`, `NoFeedKey()` 503 problem), `JourneyEndpoints.cs`
    (`POST /journeys`, `StartChargingRequest`, `StartAccepted`).
- `IntD.Api.Tests/`: `RunningApp.cs` (real Kestrel host on 127.0.0.1:0, in-memory settings, Azure
  Monitor offline storage disabled), `ChargerStatusAppTests.cs` (7 facts; the single-charger body
  assertion updated to the new shape), `ManifestTests.cs` (theory, 2 cases), **new**
  `NearbyChargersTests.cs` (4 facts) and `StartChargingTests.cs` (6 methods, 7 cases).
- `k8s/base/`, `k8s/overlays/aks/`, `kql/`: unchanged (placeholders only; no secrets).

No secrets, keystores, kubeconfigs or keys in the folder. The tests use the literal
`local-dev-key`. `bin/`, `obj/` and `TestResults/` are ignored by `sample/.gitignore`.

## The driver prototype's contract (Task: extend D for Interlude E)

Taken from `learn/IntE.DriverConnected/IntE.DriverConnected.Core/Api/` (`DriverApiClient`,
`ChargePointSummary`, `StartCharging`, `Problem`, `ApiText`) and its tests. E sends
`Accept: application/json`, requires a 2xx body's media type to be exactly `application/json`,
reads problem details for non-2xx, and carries the command id **in the body** (no idempotency or
command-id header).

| Route | D answers | E's case |
|---|---|---|
| `GET /chargers?lat=&lon=&radiusKm=` | 200 `application/json` array of `{id,name,latitude,longitude,availableConnectors,connectors}`, nearest first, within the radius | `Ok<List<ChargePointSummary>>` |
| same, radius <= 0 or > 50 km, or lat/lon out of range | 400 `application/problem+json` with `errors.radiusKm` | `Invalid` |
| `GET /chargers/{id}` | 200 with the six summary fields plus `status` and `feedKeyFingerprint` (superset, E ignores the extras) | `Ok<ChargePointSummary>` |
| unknown id | 404 | `NotFound` |
| `POST /journeys` `{commandId,connectorId,spendCapAmount,currency}` | 202 `{commandId,version:1}`; connector goes to Charging | `Ok<StartAccepted>` |
| same command id again | its first answer again (202, or the first 409/404) | same case |
| connector Occupied/Charging | 409 problem, `title` "Connector busy", `code` `connector-busy` | `Refused` -> "Another car is charging at this connector." |
| connector Reserved | 409 problem, `code` `connector-reserved` | `Refused` -> reserved sentence |
| unknown connector | 404 | `NotFound` |
| empty command id, no connector, cap outside 1..500 or currency not USD | 400 validation problem, keys `CommandId`, `ConnectorId`, `SpendCapAmount` ("The spend cap must be between 1 and 500 USD.", E's exact text) | `Invalid` |
| any route without `StatusFeed:ApiKey` | 503 problem | `Unreachable` |

**Shape change to the existing route:** `GET /chargers/{id}` used to answer
`{"chargePointId":...,"status":...,"feedKeyFingerprint":...}`. E's client deserializes it as
`ChargePointSummary`, so it now answers `{"id","name","latitude","longitude",
"availableConnectors","connectors","status","feedKeyFingerprint"}`. D's text and its test were
updated. `status` is `Available` when any connector is available, else `Occupied`; the log line
(`IntD.Api.Chargers`, `State.ChargePointId`) is unchanged, so the KQL is unaffected.

**Known limit, stated in D.5:** the depot and the command-id memory are per process, so with two
replicas a resend that lands on the other pod is decided afresh (reasoned from the code; not
exercised on the cluster, where `port-forward` reaches one pod).

### End-to-end check with E's real client

A throwaway console in the session scratchpad (not in either repo) referenced
`IntE.DriverConnected.Core` unchanged, registered it with `AddDriverApi(new Uri(...))`, and called
D running locally (`StatusFeed__ApiKey=local-dev-key dotnet run --project IntD.Api
--no-launch-profile --urls http://localhost:5180`, E's Debug port):

```text
nearby: Ok ChargePointSummary { Id = OHM-SLC-0042, ..., AvailableConnectors = 1, Connectors = 2 },
        ChargePointSummary { Id = OHM-SLC-0043, ..., AvailableConnectors = 0, Connectors = 2 }
one: Ok { Value = ChargePointSummary { Id = OHM-SLC-0042, Name = Bus depot, public bays, ... } }
unknown: NotFound { } | Ohmline no longer lists this charge point.
start: Ok { Value = StartAccepted { CommandId = 01a2446a-..., Version = 1 } }
resend: Ok { Value = StartAccepted { CommandId = 01a2446a-..., Version = 1 } }
other tap: Refused { Status = 409, Code = connector-busy, Detail =  } | Another car is charging at this connector.
reserved: Refused { Status = 409, Code = connector-reserved, Detail =  } | This connector is reserved for another driver.
cap 900: Invalid { ... } | The spend cap must be between 1 and 500 USD.
no connector: NotFound { } | Ohmline no longer lists this charge point.
nearby after: Ok ... OHM-SLC-0042 ... AvailableConnectors = 0 ...
```

Building the console restored and built E's Core into E's ignored `bin/`/`obj/`; E's
`packages.lock.json` files were not rewritten (mtimes unchanged).

## Commands run locally and observed output

- `dotnet build IntD.slnx`: 0 warnings, 0 errors.
- `dotnet test --solution IntD.slnx`: `Passed! total: 20 failed: 0 succeeded: 20 skipped: 0`
  (was 9; +4 `NearbyChargersTests`, +7 `StartChargingTests`). All `.cs` lines are at most 100
  characters.
- `kubectl kustomize k8s/overlays/aks`: unchanged, 5 resources, ConfigMap
  `intd-api-settings-6c57thmkcf`, image `ohmlineacr.azurecr.io/ohmline/intd-api:0.0.0-replace-me`.
- `dotnet publish IntD.Api -t:PublishContainer` then a local container with the key: `/alive`
  `Healthy`; `/chargers/OHM-SLC-0042`
  `{"id":"OHM-SLC-0042","name":"Bus depot, public bays","latitude":40.7612,"longitude":-111.8905,"availableConnectors":1,"connectors":2,"status":"Available","feedKeyFingerprint":"sha256:ed5a18fb8f80"}`;
  the nearby list as in the table; `POST /journeys` 202
  `{"commandId":"019a4f6e-1c00-7d2a-9b3e-5c0a00000042","version":1}`, same again 202 with the
  same body, a new id 409
  `{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.10","title":"Connector busy","status":409,"code":"connector-busy"}`;
  `id` -> `uid=1654(app) gid=1654(app) groups=1654(app)`; 30.7 MB in `podman stats` after
  requests. Top layer 4.82 MB, image 275,768,474 bytes (D.1's "4.8 MB" and "about 276 MB" hold).
- **MinVer tag moved during the session.** Up to about 04:16 UTC publish tagged
  `0.0.0-alpha.0.175` (that image went to ACR, AKS and the VM, and the text quotes it). By 04:21
  the sample's history had `v1.0.0` and later commits, and publish tagged `1.0.1-alpha.0.2`. The
  text already says the number depends on the commit; at `int-d` it will be something else again.
- Kernel demo, size and startup numbers in D.1 are from the earlier run and were not changed
  (a warm re-run answered `/alive` after 366 ms; the text keeps the cold 1,274 ms).

## Azure dry run (2026-12-04/05)

Pre-check: `az account show --subscription <sub> --query tenantId -o tsv` returned the expected
personal tenant before the first create. Every `az` command carried `--subscription`; no
`az account set`, no `azd`. Everything lived in one new group, `rg-intd-dryrun`, `westus3`.
kubectl used a kubeconfig in the scratchpad (`az aks get-credentials ... --file`), never
`~/.kube/config`. `--generate-ssh-keys` was run with `HOME` pointed at a scratch directory (and
`AZURE_CONFIG_DIR` at the real one) so the generated `id_rsa` landed in scratch, not `~/.ssh`.
Names used: registry `acrintddry<5 digits>`, vault `kv-intd-dry<5 digits>` (redacted below to
`ohmlineacr` / `ohmline-kv`); AKS `aks-ohmline`; identities `id-intd-api`, `id-intd-aca`.

### Step by step

| Step (section) | Command as in the text | Result | Time |
|---|---|---|---|
| Group (D.3) | `az group create` | pass | 2 s |
| ACR Basic (D.3) | `az acr create --sku Basic` | pass, `adminUserEnabled: false` | 9 s |
| AKS (D.4), 1st try | `az aks create ... --tier free --node-count 1 --node-vm-size Standard_D2s_v5 --attach-acr --enable-oidc-issuer --enable-workload-identity --generate-ssh-keys` | **FAIL** at once: `(MissingSubscriptionRegistration) The subscription is not registered to use namespace 'Microsoft.ContainerService'.` | 3 s |
| Providers (text fix) | `az provider register --namespace Microsoft.ContainerService --wait`; same for `Microsoft.KeyVault` | pass | 84 s; 94 s |
| AKS (D.4), retry | same command | pass; K8s 1.36 (1.36.5), Free tier, 1 x Standard_D2s_v5 System pool, 128 GB managed OS disk, node RG `MC_rg-intd-dryrun_aks-ohmline_westus3`. Warned that SSH key files were generated under `~/.ssh` | **3 min 47 s** |
| Identity (D.6) | `az identity create --name id-intd-api` | pass | 3 s |
| Vault (D.7) | `az keyvault create --enable-rbac-authorization` | pass; RBAC on, soft delete on, 90-day retention, purge protection off | 38 s |
| Roles (D.7) | Secrets Officer for the signed-in user; Secrets User for the identity's principal | pass | 5 s; 3 s |
| Secret (D.7) | `az keyvault secret set ... StatusFeed--ApiKey` (value from a generated dummy, not typed) | pass on the first attempt, 2 s after the role assignment (no 403) | 2 s |
| Workspace (D.8) | `az monitor log-analytics workspace create` | pass, PerGB2018, 30 days | 33 s |
| Extension (D.8) | `az extension add -n application-insights` | already installed (1.2.3), warning only | 2 s |
| App Insights (D.8) | `az monitor app-insights component create --workspace` | pass, `ingestionMode: LogAnalytics` | 4 s |
| Secret (D.8) | `AzureMonitor--ConnectionString` | pass | 1 s |
| Push (D.3) | `DOTNET_CONTAINER_REGISTRY_UNAME=0000...`, `PWORD=$(az acr login --expose-token ...)`, `dotnet publish -t:PublishContainer -p:ContainerRegistry=...` | pass. `az` warns: "The token in both the accessToken and refreshToken fields is an ACR Refresh Token, not an ACR Access Token ... cannot be used directly"; the SDK exchanged it. `Pushed image 'ohmline/intd-api:0.0.0-alpha.0.175' to registry 'ohmlineacr.azurecr.io'.` | 5 s (cached build) |
| Credentials (D.4) | `az aks get-credentials --file <scratch>` | pass | 2 s |
| Nodes (D.4) | `kubectl get nodes` | `aks-nodepool1-41865051-vmss000000 Ready <none> 94s v1.36.5` | |
| Federation (D.6) | `az aks show --query oidcIssuerProfile.issuerUrl`; `az identity federated-credential create --subject system:serviceaccount:ohmline:intd-api --audience api://AzureADTokenExchange` | pass (issuer host `westus3.oic.prod-aks.azure.com`) | 1 s |
| Apply (D.5) | copy of `k8s/` in scratch with the 3 placeholders and the tag filled; `kubectl apply -k overlays/aks`; `kubectl rollout status` | pass: namespace, serviceaccount, `configmap/intd-api-settings-798dgc97h8`, service, deployment created; both pods `1/1 Running` | **14 s** to ready |
| Port-forward (D.5) | `kubectl port-forward -n ohmline service/intd-api 18080:80` | `/alive` `Healthy 200`, `/health` `Healthy 200`, charger 200 with `feedKeyFingerprint` equal to the SHA-256 prefix of the vault's dummy key (so workload identity -> Key Vault worked), nearby list 200, `POST /journeys` 202 | |
| Webhook env (D.6) | `kubectl exec ... printenv` | `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_FEDERATED_TOKEN_FILE=/var/run/secrets/azure/tokens/azure-identity-token`, **`AZURE_AUTHORITY_HOST=https://login.microsoftonline.com/`** (text listed 3; fixed to 4), `KeyVault__Uri`, `OTEL_SERVICE_NAME=intd-api`, `OTEL_RESOURCE_ATTRIBUTES=service.instance.id=<pod>`; `id` -> uid 1654 | |
| Break it (Ex. 4 / D.7 claim) | `az identity federated-credential update --subject system:serviceaccount:default:intd-api`; `kubectl rollout restart` | new pod `CrashLoopBackOff` (3 restarts in 75 s), log: `Unhandled exception. Azure.Identity.AuthenticationFailedException: ClientAssertionCredential authentication failed ... AADSTS700213: No matching federated identity record found for presented assertion subject 'system:serviceaccount:ohmline:intd-api'`. Rollout stalled; an old pod kept serving. One new pod started cleanly because it exchanged its token before the change propagated. Subject restored, rollout 13 s. | |
| Container Insights (D.8) | `az aks enable-addons --addons monitoring --workspace-resource-id` | pass, `ama-logs` pods running | **103 s** |
| `AppRequests` (D.8) | `kql/requests-by-pod.kql` via `az monitor log-analytics query` | rows about 3 min after traffic; `AppRoleInstance` = pod name. Output in D.8 | |
| `ContainerLogV2` (D.8) | `kql/charger-logs.kql` | first rows about 5.5 min after `enable-addons` (04:24:38, agent from ~04:19), including lines logged before the agent started: `OHM-SLC-0042  Status of OHM-SLC-0042 read: Available  intd-api-6f97bb5664-b2gbh` | |
| Stop (D.4) | `az aks stop` | pass, `Stopped` | **125 s** |
| Start (D.4) | `az aks start` (started immediately, not after the 15-30 min Microsoft asks for) | pass; the node came back as a new VM (`vmss000001`), the Deployment recreated both pods, pulled from ACR in 3.9 s, and they were `1/1 Running` about 30 s after the start returned (readiness failed once while Kestrel started) | **215 s** |
| VM (D.2) | tarball via `-p:ContainerArchiveOutputPath`; `az vm create ... --assign-identity --image Canonical:0001-com-ubuntu-minimal-jammy:minimal-22_04-lts-gen2:latest --admin-username azureuser --generate-ssh-keys --public-ip-sku Standard` | pass. Default size **Standard_D2s_v5**, Premium_LRS OS disk, system-assigned identity; warnings about Trusted Launch and "No access was given yet ... because '--scope' was not provided". NSG opens 22 | **65 s** |
| VM run (D.2) | `scp` (109 MB tarball, 3 s), `apt-get install podman` (Podman 3.4.4, 27 s), `podman load`, `podman run -p 127.0.0.1:8080:8080`, `ssh -L 18080:localhost:8080` | pass; `/alive` `Healthy 200`, charger and nearby list as locally | |
| Container Apps (D.2) | `az containerapp env create`; `az identity create`; `az containerapp create --user-assigned --registry-identity --registry-server --image --target-port 8080 --ingress external` | pass. Env warned "No Log Analytics workspace provided" and **created its own workspace**; the CLI **added the AcrPull assignment** for the identity itself (two AcrPull on the registry afterwards). HTTPS FQDN on `azurecontainerapps.io`. Without a key: `/alive` `Healthy 200`, `/health` `Unhealthy 503`, charger 503 problem (traffic still served: no readiness probe was configured) | env **158 s**, app **17 s** |

Whole run, first create to the end of the checks: about 35 minutes of wall time, most of it
waiting on AKS, Container Apps, provider registration and log ingestion.

### Slow steps, for week 5 planning

| Step | Observed |
|---|---|
| Provider registration (only if not registered) | 84 s (ContainerService), 94 s (KeyVault) |
| `az aks create` (1 node, free tier) | 3 min 47 s |
| `az containerapp env create` | 2 min 38 s |
| `az aks enable-addons --addons monitoring` | 1 min 43 s |
| `az aks stop` | 2 min 5 s |
| `az aks start` (pods ready ~30 s later) | 3 min 35 s |
| `az vm create` | 1 min 5 s |
| `az keyvault create` | 38 s |
| `az monitor log-analytics workspace create` | 33 s |
| First `AppRequests` rows after traffic | ~3 min |
| First `ContainerLogV2` rows after `enable-addons` | ~5.5 min |
| `az group delete` (everything; the Container Apps environment was last) | 26 min 8 s |

Budget a 75-minute lab for D.3 to D.8 with a margin for a slow region or role propagation.
Provider registration is per subscription, so on a shared course subscription the instructor
can do it once beforehand.

## What was wrong or unobserved in the text, and what changed

1. **Missing provider registration** (real failure): D.3 now registers `Microsoft.ContainerService`
   and `Microsoft.KeyVault` before D.4, and says to register any namespace an error names.
2. **Webhook variables:** four, not three (`AZURE_AUTHORITY_HOST`). Fixed in D.6.
3. **`port-forward` to a Service reaches one pod.** Added to D.5; it also explains D.8's
   single-pod `AppRequests` rows.
4. **D.4 system-pool size:** `Standard_D2s_v5` was accepted for the one-node system pool. The
   bullet now says so; the `quotas-skus-regions` link was dropped to save words.
5. **ACR push:** the refresh-token warning is now mentioned and the real push line quoted.
6. **D.2:** VM default size, port 22, Podman 3.4.4; Container Apps grants AcrPull itself and
   creates its own workspace. (The text was right that no manual AcrPull step is needed.)
7. **Hedged/unobserved output replaced** with trimmed real output: `kubectl get nodes`, apply and
   readiness, the D.7 crash loop (`AADSTS700213`, rollout stalls, old pod serves), role
   assignment timing, and the `requests-by-pod` result table with ingestion delays and the
   exporter's sampling (160 requests in a burst -> 83 rows; 40 slower requests -> 40 rows).
8. **Exercise 4** now points at the observed `AADSTS700213` error.
9. **Cost wording (coordinator request):** Exercise 1's "a day's cost" now says to estimate from
   the pricing calculator or Retail Prices API (as F.5 does) or read the Sponsorships portal,
   because the sponsorship has no Cost analysis; D.4's "Interlude F reads the bill" now says F
   prices the choices from public rates for that reason; Exercise 3 prices the load balancer in
   the pricing calculator. No other Cost Management, Cost analysis or budget mention is in D.
10. **The Note** now says the commands were run end to end on 2026-12-04/05 in a test
    subscription (no names).

Not run: `az aks install-cli` (kubectl was already available), `az acr login` without
`--expose-token` (needs Docker), Exercise 2, 3, 5, 6. The D.7 "Try it" (no key, locally) was run
in the earlier session.

## Cleanup

- `az group delete -n rg-intd-dryrun --subscription <sub> --yes`: rc 0 after 1,568 s (04:32:31 to
  04:58:39 UTC). It removed the registry, AKS cluster, both managed identities, Key Vault, both
  Log Analytics workspaces (`law-ohmline` and the one `containerapp env create` made), App
  Insights, the Container Insights data collection rule, the VM with its NIC, disk, public IP, NSG
  and VNet, the Container Apps environment and app. The AKS node group
  `MC_rg-intd-dryrun_aks-ohmline_westus3` was already gone at 04:42.
- `az group exists` for both `rg-intd-dryrun` and `MC_rg-intd-dryrun_aks-ohmline_westus3`:
  `false`, `false`. No group or resource with `intd` or `ohmline` in its name remains.
- `az keyvault purge --name <vault> --location westus3`: rc 0 (17 s); `list-deleted` no longer
  shows it.
- Not purged: Log Analytics workspaces deleted with a group stay recoverable for 14 days by
  default; they are not billed and only matter if the same name is reused.

Side effect on the workstation: `az monitor data-collection rule list` (used once to inspect the
Container Insights DCR) auto-installed the `monitor-control-service` CLI extension;
it was removed again with `az extension remove -n monitor-control-service` (extensions now:
`application-insights`, `log-analytics`, `scheduled-query`, as before). `kubectl` created
`~/.kube/cache` (discovery cache only, despite `KUBECONFIG` pointing at the scratch file); the
directory did not exist before the session and was deleted. The scratch kubeconfig, generated SSH
key, known_hosts and dummy feed key were deleted from the scratchpad. `learn/IntD.Cloud`'s `bin/`,
`obj/` and `TestResults/` were deleted. Two resource-provider registrations
(`Microsoft.ContainerService`, `Microsoft.KeyVault`) remain on the subscription; they cost nothing
and are needed for any AKS or Key Vault use.

## Assumptions about Interlude B

Same `/alive` and `/health` paths, the `live` tag, endpoints mapped in every environment, and
service defaults that own the instrumentation. Checked against `learn/IntB.Telemetry` as it stood
on 2026-12-04.

## For the instructor to decide

1. **Exporter vs. distro.** Learn recommends the Microsoft OpenTelemetry Distro for new apps; the
   sample adds only `Azure.Monitor.OpenTelemetry.Exporter` so service defaults keep control.
2. **`GET /chargers/{id}` shape change.** It now answers E's `ChargePointSummary` fields plus
   `status` and `feedKeyFingerprint` (was `chargePointId`/`status`/`feedKeyFingerprint`), so E's
   `GetChargePointAsync` works unchanged. Revert if you prefer D's original minimal body and accept
   that E's single-charger call would get nulls.
3. **Per-pod state.** The depot and the command-id memory are per process; D.5 says so and points
   at section 12.6. A shared store would be more code than an interlude needs.
4. **MinVer tag at `int-d`.** The run used `0.0.0-alpha.0.175` (stale tags at the time). After the
   2026-12-05 retag and the interlude commits, `int-d` is `v1.0.0-7-g0353f20`, so the text now
   quotes `1.0.1-alpha.0.7`, and says the number depends on the commit.
5. **ACR SKU** Basic (quickstart uses Standard); **solution membership** (IntD only in its own
   `IntD.slnx`); **forward references** to 12.6, 18.5, 21.6.
6. **Word count.** 5,997 (whitespace split of the whole file; was 5,454; ceiling 5,999).
