# Interlude D. Containers and the Cloud

> **In this interlude you will:**
>
> - explain what a container shares with its host and what it does not isolate;
> - place a VM, Azure Container Apps, AKS and Azure Monitor on the IaaS–PaaS–SaaS map, and say which responsibilities move with each;
> - publish the API as an image to Azure Container Registry and run it on a single-node AKS cluster that you stop when you are not using it;
> - deploy it with a Deployment, a Service and two probes, from a kustomize base and an AKS overlay;
> - give its pods a workload identity that may read one Key Vault and nothing else, and keep every secret out of manifests and the repository;
> - send Interlude B's OpenTelemetry signals to Application Insights and query them, and container logs, with KQL.

> **Starting point:** tag `int-d`. The interlude's code is standalone, in `learn/IntD.Cloud/`, and does not depend on the chapter tags around it.
>
> ```bash
> git checkout int-d
> cd learn/IntD.Cloud
> ```

> **Note:** every `az` and `kubectl` command in this interlude was run end to end on 2026-12-04/05 in a test subscription, in `westus3`, with Azure CLI 2.88.0 and `kubectl` 1.37.3, and checked against the Microsoft Learn or kubernetes.io page it links. The output shown is trimmed from that run; registry, vault and pod names differ in yours. The sample's CI runs none of it. Stop or delete what you create.

::: story

## The story: A login prompt

I was no use to anybody that week. On Monday I was at my desk by seven, writing the rule I had promised Janet in the yard, and it was going so well that I didn't look up until ten. So I have that morning from Matt, who tells nothing twice, and from Rachel, who tells it with the times in.

The clocks had gone back on Sunday, and at 06:10 it was still dark at the depot. The first bus backed into its bay, and its driver came across to the office holding his phone out in front of him. Every charge point in the app said "unknown". Rachel phoned Matt at home.

Matt opened his laptop on the kitchen counter, and there was nothing on it to read. The charger status service, which everybody called the prototype, read each vendor's status feed and told a driver's phone what a charger was doing. It did that from a mini PC on a shelf in the depot's electrical room, and whatever it had to say about its own health it wrote to that PC's disk and nowhere else. The PC wasn't answering him. By 06:15 he had run out of things to try from a kitchen, and he drove.

The electrical room is the size of a cupboard, and warm. The PC sat on its shelf with a strip of tape across the case that said TEMPORARY in Kevin's capitals, and its monitor showed a login prompt. Some time over the weekend it had installed an operating system update and restarted, and it had been waiting politely ever since for somebody to sign in. Nobody had noticed until the buses did.

"Who checks on it?" Matt asked.

"I look in when I walk past," Rachel said. "I check the screen's on." They both looked at the screen, which was on. "Nobody said what it should say."

She went back out to her buses. He signed in at the PC's own keyboard and started the service by hand, and that was how he found the other thing. The vendor's feed wants a key. The key was in `appsettings.json`, in full, in the team's git history, where anybody who had ever cloned the repository could read it.

By then Doug and Kevin had arrived, and Janet was on Matt's phone, propped against the monitor. Three men don't fit in that room. Doug took the doorway.

"So turn the updates off," Doug said. "It ran for months. Then it improved itself."

Kevin couldn't see what the meeting was for. "Start it and go home. It's being replaced. That's what the tape means."

"Matt," Janet said from the phone. "What do you want?"

Matt speaks last in any room, and he'd had the drive to think. He wanted three things. Somewhere to run it that would restart it when it stopped answering. No secret in a repository again. And logs he could read from home at 06:15, with his shoes off.

"Kevin. When does the rebuild put a charger on a driver's phone?"

"Months."

"How many?"

"I can't give you the number."

"Then for months this is what the drivers have." The phone slid a little way down the monitor and nobody straightened it. "Matt's list. What does it cost?"

"A week of me. Then rent."

"You have the week."

That made twice since September that Janet had sided with Matt over Kevin's shrug, and I had enjoyed the first time. Kevin, to be fair to him, didn't sulk. On Tuesday he went over to Matt's corner and offered to delete the line with the key in it, and Matt asked him who had a copy. Kevin started writing down everybody who had ever cloned the repository. He got to five names and couldn't say the list ended there. So the key had to be changed at the vendor, and Kevin made that call himself. It cost him two forms and most of an afternoon, and he didn't pass either form to anybody else.

By Thursday the prototype was running as two pods on a small cloud cluster, with the new key in a vault and in no file. Matt stopped the service on the mini PC and asked Kevin what else that PC did.

"I had two weeks to build it. I'd have to look."

So the PC stayed plugged in, humming on its shelf with the tape still on.

On Friday I came up for air and went to see what I had missed. Matt had written on his whiteboard that the cluster cost money every hour it existed, and that somebody had to stop it on the day the rebuild took over the depot. After "somebody" he had put his own name.

"Put a date on it," I said.

"Give me one."

I didn't have one. Kevin took the pen and wrote one word where the date should have gone, in capitals.

:::

## D.1 Virtual machines versus containers

A virtual machine (VM) is a computer in software: a hypervisor supplies virtual hardware, and the VM boots its own kernel, sharing nothing above the hypervisor.

A **container** is a process on the host's kernel with a restricted view of the machine. Linux namespaces give it its own processes, network interfaces, hostname and filesystem root; control groups (cgroups) cap CPU and memory. The charger status API's image, built in D.3, holds Ubuntu's files but reports its Fedora host's kernel:

```text
$ podman run --rm --entrypoint uname ohmline/intd-api:1.0.1-alpha.0.7 -r
7.3.6-300.fc45.x86_64
$ podman run --rm --entrypoint cat ohmline/intd-api:1.0.1-alpha.0.7 /etc/os-release
PRETTY_NAME="Ubuntu 26.04.1 LTS"
...
```

### Layers, startup and density

An image is a stack of read-only **layers**, each a set of file changes, stored and downloaded once: the API adds 4.8 MB to an image of about 276 MB.

A container starts as fast as its process (the API answered in 1,274 ms, idling at 26 MB); a VM first boots an operating system and reserves memory, used or not.

### What a container does not isolate

- **The kernel.** A kernel vulnerability reachable from one container is reachable from all; untrusted workloads need a VM.
- **Root.** Without user namespaces, UID 0 inside is UID 0 on the host. Ohmline's images run as UID 1654 (section 21.5), and D.5's manifests say `runAsNonRoot: true`.
- **Resources you did not limit.** Without a memory limit, a container competes with the whole node; D.5 sets one.
- **Kernel settings.** The clock, kernel modules and most parameters are the host's.

A container is a security boundary only with root removed and limits set.

## D.2 IaaS, PaaS, SaaS and where Kubernetes sits

In Microsoft's [shared responsibility model](https://learn.microsoft.com/en-us/azure/security/fundamentals/shared-responsibility), you always own data, configuration and identities; Microsoft always owns the physical hosts, network and datacenter. The operating system and application stack vary:

- **Infrastructure as a service (IaaS)** rents machines; you own everything from the operating system up.
- **Platform as a service (PaaS)** runs your code or container and owns the operating system and runtime.
- **Software as a service (SaaS)** is a finished application, such as Azure Monitor.

Azure Kubernetes Service (AKS) sits between IaaS and PaaS: Microsoft runs the **control plane** (API server, etcd, scheduler); the **nodes** are VMs in a second resource group AKS creates in your subscription, and you declare what runs on them.

| | VM | Container Apps | AKS |
|---|---|---|---|
| Model | IaaS | PaaS | Managed control plane, your nodes |
| You manage | OS, runtime, restarts, logs | Image, settings, scale rules | Manifests, node pool, upgrades |
| Restarts a stuck API | Only if you script it | Its own health probes | Liveness probe |
| Cost while idle | The VM | Can scale to zero | The nodes, unless stopped |
| What you see | What you install | Its log stream | Pods, events, Container Insights |

For a VM ([quickstart](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/quick-create-cli)), create it in D.3's `$RG`, install Podman, copy and load section 21.5's tarball, and tunnel to the API over SSH:

```bash
az vm create --resource-group "$RG" --name vm-intd --assign-identity \
  --image Canonical:0001-com-ubuntu-minimal-jammy:minimal-22_04-lts-gen2:latest \
  --admin-username azureuser --generate-ssh-keys --public-ip-sku Standard
ssh -L 18080:localhost:8080 azureuser@<public IP>
```

Pass a smaller `--size` than the default, `Standard_D2s_v5`.

On Container Apps, follow [image pull with managed identity](https://learn.microsoft.com/en-us/azure/container-apps/managed-identity-image-pull): `az containerapp env create` (creates a Log Analytics workspace unless you name one), `az identity create`, then `az containerapp create` with `--user-assigned`, `--registry-identity`, `--registry-server`, `--image` (from D.3), `--target-port 8080` and `--ingress external`. The CLI grants the identity `AcrPull`, the role for pulling images.

## D.3 An image in a registry

`dotnet publish -t:PublishContainer` builds the image without a Dockerfile, tagged with MinVer's version, never `latest` (section 21.5). One property opts in:

```xml
<!-- File: learn/IntD.Cloud/IntD.Api/IntD.Api.csproj @ int-d -->
  <!-- Its container image, ohmline/intd-api, tagged by MinVer (build/Containers.targets, 21.5). -->
  <PropertyGroup>
    <ContainerRepository>ohmline/intd-api</ContainerRepository>
  </PropertyGroup>
```

AKS can pull from **Azure Container Registry** (ACR) with a role instead of a password. The [quickstart](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-get-started-azure-cli) uses Standard; Basic, the cheapest tier, is enough. Registry names are global; choose your own:

```bash
RG=rg-ohmline-intd LOCATION=westus3 ACR=ohmlineacr
az group create --name "$RG" --location "$LOCATION"
az acr create --name "$ACR" --resource-group "$RG" --sku Basic
```

Subscriptions must register each service they use, or commands fail with `MissingSubscriptionRegistration`. Register these before D.4, and any other an error names (about 90 seconds each):

```bash
az provider register --namespace Microsoft.ContainerService --wait
az provider register --namespace Microsoft.KeyVault --wait
```

### Authentication

The SDK pushes with Docker's credentials, which [`az acr login`](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-authentication) stores, or [two environment variables](https://github.com/dotnet/sdk-container-builds/blob/main/docs/RegistryAuthentication.md). With Podman, set the variables, using the documented all-zero user name:

```bash
export DOTNET_CONTAINER_REGISTRY_UNAME=00000000-0000-0000-0000-000000000000
export DOTNET_CONTAINER_REGISTRY_PWORD="$(az acr login --name "$ACR" \
  --expose-token --output tsv --query accessToken)"
dotnet publish IntD.Api -t:PublishContainer -p:ContainerRegistry="$ACR.azurecr.io"
```

Ignore `az`'s *refresh* token warning; the SDK exchanges the three-hour token. Leave ACR's admin account, one shared password with full rights, disabled.

Copy the printed tag into the AKS overlay (D.5); rollback needs a tag naming one build.

> **Try it**
>
> ```bash
> git checkout int-d
> cd learn/IntD.Cloud
> dotnet publish IntD.Api -t:PublishContainer
> podman run -d --rm --name intd-api -p 18080:8080 \
>   -e StatusFeed__ApiKey=local-dev-key ohmline/intd-api:<tag printed by publish>
> curl -s localhost:18080/alive; echo
> curl -s localhost:18080/chargers/OHM-SLC-0042; echo
> podman exec intd-api id
> podman stop intd-api
> ```
>
> Publish prints `Building image 'ohmline/intd-api' with tags '1.0.1-alpha.0.7' on top of base image 'mcr.microsoft.com/dotnet/aspnet:11.0'` (the number after `alpha.0` depends on your commit) and `Pushed image ... to local registry via 'Podman'`. `/alive` answers `Healthy`, the charger answers `{"id":"OHM-SLC-0042","name":"Bus depot, public bays",...,"status":"Available","feedKeyFingerprint":"sha256:ed5a18fb8f80"}`, and `id` prints `uid=1654(app) gid=1654(app) groups=1654(app)`.

## D.4 A first AKS cluster

One command creates the cluster ([quickstart](https://learn.microsoft.com/en-us/azure/aks/learn/quick-kubernetes-deploy-cli), [pricing tiers](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers), [ACR integration](https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration), [workload identity](https://learn.microsoft.com/en-us/azure/aks/workload-identity-deploy-cluster)):

```bash
AKS=aks-ohmline
az aks create --resource-group "$RG" --name "$AKS" \
  --tier free --node-count 1 --node-vm-size Standard_D2s_v5 \
  --attach-acr "$ACR" \
  --enable-oidc-issuer --enable-workload-identity \
  --generate-ssh-keys
az aks get-credentials --resource-group "$RG" --name "$AKS"
kubectl get nodes
```

- `--tier free`: the control plane is free, with no uptime SLA; it suits development, learning and clusters under ten nodes. Standard adds the SLA, at a price.
- `--node-count 1`: the default is three; Microsoft asks for at least two system nodes in production.
- `--node-vm-size`: two vCPUs, 8 GiB. [System node pools](https://learn.microsoft.com/en-us/azure/aks/use-system-pools) bar B-series VMs, and Microsoft suggests four vCPUs. If your region refuses this size, use `Standard_D4s_v5`.
- `--attach-acr`: gives `AcrPull`, on that registry only, to the **kubelet identity**, used by each node's Kubernetes agent, so no pull secret is needed. You need rights to create role assignments.
- `--enable-oidc-issuer`: publishes the service-account signing keys at a public URL (D.6).
- `--enable-workload-identity`: installs the webhook that gives opted-in pods Azure credentials.

`get-credentials` configures `kubectl` (`az aks install-cli` installs it) in `~/.kube/config`, and `kubectl get nodes` lists the one node:

```text
NAME                                STATUS   ROLES    AGE   VERSION
aks-nodepool1-41865051-vmss000000   Ready    <none>   94s   v1.36.5
```

### Stop it when you stop working

The node VM, disk and load balancer cost money hourly, so end every session with [`az aks stop`](https://learn.microsoft.com/en-us/azure/aks/start-stop-cluster):

```bash
az aks stop --name "$AKS" --resource-group "$RG"
az aks start --name "$AKS" --resource-group "$RG"
```

Stopping deletes standalone pods, so run everything through a Deployment. Wait 15–30 minutes before restarting, as Microsoft asks; a busy region may refuse.

## D.5 Deployments, services and probes

You declare what should exist; Kubernetes controllers make it so. A **Deployment** keeps two pods of a template running: its ReplicaSet replaces dead pods, and a changed template rolls them one at a time. A **Service** gives the pods one name (`http://intd-api` inside the namespace) and virtual IP, and sends traffic only to ready pods. A **ServiceAccount** is the pods' identity inside the cluster.

### Two probes, two questions

The probes are Interlude B's alive and ready:

```yaml
# File: learn/IntD.Cloud/k8s/base/deployment.yaml @ int-d
          # Live: the process answers, nothing else; a failure restarts the container.
          livenessProbe:
            httpGet: { path: /alive, port: http }
            periodSeconds: 10
            failureThreshold: 3
          # Ready: it can do its work; a failure only takes the pod out of the Service.
          readinessProbe:
            httpGet: { path: /health, port: http }
            periodSeconds: 5
            failureThreshold: 2
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
```

Only consecutive [probe](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/) failures count; any status from 200 to 399 is success. A pod that fails readiness keeps running and gets traffic again once the probe passes.

`/alive` runs only the checks tagged `live`, here one that always passes; `/health` runs every check, including `StatusFeedKeyCheck`, which fails without the vendor feed's key, `StatusFeed:ApiKey`. Never tag a dependency `live`: when it fails, every pod restarts at once, mending nothing.

Unlike Aspire's template, the API maps both endpoints in every environment; traces omit probe requests.

### Requests and limits

The scheduler reserves a pod's [resource requests](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/); `100m` is a tenth of a CPU. The kernel may kill a container exceeding its memory limit. There is no CPU limit: it would throttle, giving slow responses, not a visible failure. Measure your own service before copying these numbers.

### A base and an overlay

[kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/), included in `kubectl`, splits the manifests: `k8s/base` runs on any cluster; `k8s/overlays/aks` adds what only AKS needs:

```yaml
# File: learn/IntD.Cloud/k8s/overlays/aks/kustomization.yaml @ int-d
namespace: ohmline
resources:
  - namespace.yaml
  - ../../base
images:
  - name: ohmline/intd-api
    newName: ohmlineacr.azurecr.io/ohmline/intd-api # placeholder: your registry
    newTag: 0.0.0-replace-me # the tag dotnet publish printed; never latest
configMapGenerator:
  - name: intd-api-settings
    literals:
      - KeyVault__Uri=https://ohmline-kv.vault.azure.net/ # placeholder: your vault
```

The ConfigMap's name includes a hash of its contents, so changing a setting rolls the pods.

> **Try it**
>
> ```bash
> git checkout int-d
> cd learn/IntD.Cloud
> kubectl kustomize k8s/overlays/aks | grep -E '^kind:|image:|name: intd-api-settings'
> dotnet test --solution IntD.slnx
> ```
>
> With `kubectl` 1.37.3 (kustomize v5.8.1) the overlay renders five resources, `Namespace`, `ServiceAccount`, `ConfigMap`, `Service` and `Deployment`. The ConfigMap is named `intd-api-settings-6c57thmkcf`, the Deployment refers to it by that name, and its image is `ohmlineacr.azurecr.io/ohmline/intd-api:0.0.0-replace-me`. The run reports 20 tests passing, two of them in `ManifestTests`, which fail if a probe stops naming the path the app maps.

After D.6 and D.7, replace the placeholders, run `kubectl apply -k k8s/overlays/aks` and wait with `kubectl rollout status deployment/intd-api -n ohmline`. To curl the Service without exposing it publicly, use `kubectl port-forward -n ohmline service/intd-api 18080:80`, which reaches only one pod.

### The routes the driver prototype calls

Interlude E's driver prototype calls three routes over an in-memory `Depot`: `GET /chargers?lat=&lon=&radiusKm=`, nearest first; `GET /chargers/{id}`; and `POST /journeys`, which starts a charge. Failures are a validation problem, 404, 409 with a `code`, or 503 without the feed key:

```csharp
// File: learn/IntD.Cloud/IntD.Api/JourneyEndpoints.cs @ int-d
    private static Results<Accepted<StartAccepted>, ValidationProblem, NotFound, ProblemHttpResult>
        Start(StartChargingRequest start, IConfiguration configuration, Depot depot)
    {
        // ...
        return depot.Start(start.CommandId, start.ConnectorId!) switch
        {
            StartOutcome.Started =>
                TypedResults.Accepted((string?)null, new StartAccepted(start.CommandId, 1)),
            StartOutcome.UnknownConnector => TypedResults.NotFound(),
            StartOutcome.Reserved => Refused("Connector reserved", "connector-reserved"),
            _ => Refused("Connector busy", "connector-busy"),
        };
    }
```

`Depot.Start` keeps the first outcome for each command id, so a resend gets the same 202 and nothing starts twice (section 19.3). Each pod has its own depot, so a resend to the other replica is decided afresh; section 12.6 closes that gap.

## D.6 Workload identity and least privilege

**Workload identity** lets pods prove who they are to Microsoft Entra ID, Azure's identity service, without a client secret, a long-lived password to rotate.

Kubernetes gives every pod a signed token for its service account; the cluster's issuer URL (D.4) holds the keys that verify it. A **user-assigned managed identity** is an Entra ID identity no person signs in as. Its **federated credential** accepts tokens only from one issuer and for one subject, a service account in a namespace. This is a pod's first call to Key Vault, Azure's secret store:

```mermaid
sequenceDiagram
    participant Pod as intd-api pod
    participant Kubelet as kubelet
    participant Entra as Microsoft Entra ID
    participant Vault as Key Vault ohmline-kv
    Kubelet->>Pod: projected token for ohmline/intd-api
    Pod->>Entra: exchange token (client id from the annotation)
    Entra->>Entra: issuer and subject match the federated credential?
    Entra-->>Pod: access token for id-intd-api
    Pod->>Vault: list and get secrets
    Vault-->>Pod: allowed: Key Vault Secrets User on this vault
```

The kubelet rotates the short-lived pod token.

### Creating the trust

Create the identity and credential ([walkthrough](https://learn.microsoft.com/en-us/azure/aks/workload-identity-deploy-cluster)):

```bash
ISSUER="$(az aks show --name "$AKS" --resource-group "$RG" \
  --query "oidcIssuerProfile.issuerUrl" --output tsv)"
az identity create --name id-intd-api --resource-group "$RG" --location "$LOCATION"
CLIENT_ID="$(az identity show --name id-intd-api --resource-group "$RG" \
  --query clientId --output tsv)"
az identity federated-credential create --name fc-intd-api \
  --identity-name id-intd-api --resource-group "$RG" --issuer "$ISSUER" \
  --subject system:serviceaccount:ohmline:intd-api \
  --audience api://AzureADTokenExchange
```

Then, in the AKS overlay's patches, replace the zeros with `$CLIENT_ID`:

```yaml
# File: learn/IntD.Cloud/k8s/overlays/aks/kustomization.yaml @ int-d
patches:
  # Workload identity (section D.6): the service account names the managed identity ...
  - target: { kind: ServiceAccount, name: intd-api }
    patch: |-
      - op: add
        path: /metadata/annotations
        value:
          azure.workload.identity/client-id: 00000000-0000-0000-0000-000000000000
  # ... and the pods opt in, so the webhook injects the token and AZURE_* variables.
  - target: { kind: Deployment, name: intd-api }
    patch: |-
      - op: add
        path: /spec/template/metadata/labels/azure.workload.identity~1use
        value: "true"
# ...
```

### Least privilege, scoped narrowly

Each identity gets one role on one resource:

| Identity | Role | Scope | Granted by |
|---|---|---|---|
| Kubelet identity of the node pool | `AcrPull` | The registry `ohmlineacr` | `--attach-acr` (D.4) |
| `id-intd-api` | `Key Vault Secrets User` | The vault `ohmline-kv` | `az role assignment create` (D.7) |

A compromised API yields only one vault's secrets, so use one vault per service and environment.

## D.7 Secrets in Key Vault

The [Secrets Store CSI driver](https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver), a cluster add-on, mounts secrets as files and can sync them into Kubernetes Secrets and rotate them. The [Key Vault configuration provider](https://learn.microsoft.com/en-us/aspnet/core/security/key-vault-configuration), a NuGet package, makes the vault one more `IConfiguration` source.

The API uses the provider: no add-on, the same code on AKS and a laptop, and no Kubernetes object a namespace reader could see. The costs: an Azure SDK dependency, and values read only at startup unless you set a reload interval. For a key that rarely changes, a rolling restart is acceptable; services in several languages would favour the CSI driver. This method adds the vault when its address is configured:

```csharp
// File: learn/IntD.Cloud/IntD.Api/KeyVaultConfiguration.cs @ int-d
        public IHostApplicationBuilder AddKeyVaultIfConfigured()
        {
            if (builder.Configuration[VaultUriKey] is not { Length: > 0 } vaultUri)
            {
                return builder;
            }

            // On AKS, DefaultAzureCredential finds the workload identity the webhook put in the
            // pod: AZURE_CLIENT_ID, AZURE_TENANT_ID and AZURE_FEDERATED_TOKEN_FILE (section D.6).
            // The secrets are read once, here, at startup, and kept for the life of the process.
            builder.Configuration.AddAzureKeyVault(new Uri(vaultUri), new DefaultAzureCredential());
            return builder;
        }
```

The API calls it before anything else reads configuration, and it loads every enabled secret. Secret names cannot contain `:`, so `StatusFeed--ApiKey` becomes `StatusFeed:ApiKey`.

If the identity cannot read the vault, the host does not start: a loud failure, which is the right kind. With the federated subject broken, a new pod went to `CrashLoopBackOff` (its container kept exiting and restarting), logging `AADSTS700213: No matching federated identity record found`; an old pod kept serving. `DefaultAzureCredential` also accepts your `az login`; for production, Microsoft suggests a specific credential such as `ManagedIdentityCredential`.

Create the vault, let yourself write secrets and the API's identity read them, and keep the key out of shell history:

```bash
KV=ohmline-kv
az keyvault create --name "$KV" --resource-group "$RG" --location "$LOCATION" \
  --enable-rbac-authorization
KV_ID="$(az keyvault show --name "$KV" --resource-group "$RG" --query id --output tsv)"
az role assignment create --assignee "$(az ad signed-in-user show --query id -o tsv)" \
  --role "Key Vault Secrets Officer" --scope "$KV_ID"
az role assignment create --assignee-principal-type ServicePrincipal \
  --assignee-object-id "$(az identity show --name id-intd-api --resource-group "$RG" \
    --query principalId --output tsv)" \
  --role "Key Vault Secrets User" --scope "$KV_ID"
read -rs STATUS_FEED_KEY
az keyvault secret set --vault-name "$KV" --name StatusFeed--ApiKey --value "$STATUS_FEED_KEY"
```

Role assignments can take ten minutes; an early `403` usually means "wait".

### What never goes in a manifest or the repository

Registry names, vault URIs and client ids grant nothing and may be committed. Never commit API keys, passwords, connection strings with a password, private keys, storage account keys or D.3's tokens, even in a Kubernetes Secret, whose values are only base64-encoded. Rotate any secret ever committed: git history keeps it.

> **Try it**
>
> ```bash
> git checkout int-d
> cd learn/IntD.Cloud
> dotnet publish IntD.Api -t:PublishContainer
> podman run -d --rm --name intd-nokey -p 18081:8080 ohmline/intd-api:<tag printed by publish>
> curl -s -w ' %{http_code}\n' localhost:18081/alive
> curl -s -w ' %{http_code}\n' localhost:18081/health
> curl -s -w ' %{http_code}\n' localhost:18081/chargers/OHM-SLC-0042
> podman stop intd-nokey
> ```
>
> Without a key the API is alive but not ready: `Healthy 200`, then `Unhealthy 503`, then a problem response with `"detail":"The status feed's key is not configured."` and status `503`. On AKS that pod would stay running and receive no traffic.

## D.8 Logs in Azure Monitor

Azure Monitor keeps telemetry after the Aspire dashboard stops, by two routes into one **Log Analytics workspace**.

### The same signals, one more exporter

The first route sends the API's signals to Application Insights, through one more branch in Interlude B's service defaults:

```csharp
// File: learn/IntD.Cloud/IntD.Api/ServiceDefaults.cs @ int-d
            // On a laptop: the Aspire dashboard, over OTLP (Interlude B).
            if (!string.IsNullOrWhiteSpace(builder.Configuration[OtlpEndpointKey]))
            {
                telemetry.UseOtlpExporter();
            }

            // In the cloud: the same signals, to Application Insights (section D.8).
            if (builder.Configuration[AzureMonitorKey] is { Length: > 0 } connectionString)
            {
                telemetry.UseAzureMonitorExporter(azureMonitor =>
                    azureMonitor.ConnectionString = connectionString);
            }
```

Microsoft [recommends its distro](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable) for new applications, but a distro brings its own instrumentation and defaults; the [exporter](https://learn.microsoft.com/en-us/dotnet/api/overview/azure/monitor.opentelemetry.exporter-readme) alone leaves the service defaults in charge; it samples traces at five per second by default.

Microsoft says the connection string's instrumentation key is no security token, but it lets anyone send telemetry to your resource, so keep it in the vault:

```bash
az monitor log-analytics workspace create --resource-group "$RG" --workspace-name law-ohmline
WORKSPACE_ID="$(az monitor log-analytics workspace show --resource-group "$RG" \
  --workspace-name law-ohmline --query id --output tsv)"
az extension add -n application-insights
az monitor app-insights component create --app appi-intd-api --location "$LOCATION" \
  --resource-group "$RG" --kind web --application-type web --workspace "$WORKSPACE_ID"
az keyvault secret set --vault-name "$KV" --name AzureMonitor--ConnectionString \
  --value "$(az monitor app-insights component show --app appi-intd-api \
    --resource-group "$RG" --query connectionString --output tsv)"
```

To read it, restart the pods: `kubectl rollout restart deployment/intd-api -n ohmline`.

### What the cluster sees

The second route, **Container Insights**, needs no code: an agent on each node collects Kubernetes events, inventory and every container's output (table `ContainerLogV2`), even from a crash before any exporter exists, such as D.7's:

```bash
az aks enable-addons --addons monitoring --name "$AKS" --resource-group "$RG" \
  --workspace-resource-id "$WORKSPACE_ID"
```

The base sets `Logging__Console__FormatterName=json`, so `LogMessage` can be queried by field.

### A first KQL query

A Kusto Query Language (KQL) query is a table, then filters and aggregations joined by `|`. This one asks which pods served what, and how fast:

```text
// File: learn/IntD.Cloud/kql/requests-by-pod.kql @ int-d
// Application Insights' requests, as the API's OpenTelemetry traces sent them (section D.8).
// AppRoleName is OTEL_SERVICE_NAME; AppRoleInstance is service.instance.id, the pod's name.
AppRequests
| where TimeGenerated > ago(30m) and AppRoleName == "intd-api"
| summarize requests = count(), p95_ms = percentile(DurationMs, 95)
    by Name, ResultCode, AppRoleInstance
| order by requests desc
```

This one finds the API's charger log lines:

```text
// File: learn/IntD.Cloud/kql/charger-logs.kql @ int-d
ContainerLogV2
| where TimeGenerated > ago(30m) and PodNamespace == "ohmline"
| where tostring(LogMessage.Category) == "IntD.Api.Chargers"
| project TimeGenerated, PodName, ChargePointId = tostring(LogMessage.State.ChargePointId),
    Message = tostring(LogMessage.Message)
```

Columns: [`AppRequests`](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apprequests), [`ContainerLogV2`](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/containerlogv2). Run queries in the workspace's **Logs** blade or with `az monitor log-analytics query`. Requests took about three minutes to appear, container logs five. The first query returned:

```text
AppRoleInstance            Name                ResultCode    P95_ms    Requests
intd-api-7fbc46847f-bf2f7  GET /chargers/{id}  200           1.2818    40
intd-api-6f97bb5664-b2gbh  GET /chargers/{id}  200           1.1483    37
intd-api-6f97bb5664-b2gbh  GET /chargers/{id}  404           0.1933    24
intd-api-6f97bb5664-b2gbh  GET /chargers       200           0.4151    22
```

`port-forward` sent each burst to one pod. All 40 requests sent over 20 seconds appear; of 160 sent in a few seconds, sampling kept 83.

## Summary

- A container is a process on the host's kernel with its own view of the machine; it starts in about a second and shares image layers, but it does not isolate the kernel, root or unlimited resources.
- IaaS, PaaS and SaaS differ in who owns the operating system and the application stack; you always own data, configuration and identities. AKS manages the control plane and leaves the nodes and every manifest to you.
- The .NET SDK pushes an image straight to Azure Container Registry with a short-lived Entra token, and `--attach-acr` lets the nodes pull it with a role instead of a password.
- A free-tier, single-node AKS cluster with the OIDC issuer and workload identity is enough for a team skeleton, and `az aks stop` is part of every working session.
- Liveness asks only whether the process answers and restarts it; readiness asks whether it can work and only withholds traffic. Requests place a pod; a memory limit caps it.
- Workload identity federates a Kubernetes service account with a managed identity, so pods get Azure tokens without any stored secret, and each identity gets one role on one resource.
- Key Vault's secrets join `IConfiguration` through the configuration provider; manifests and the repository hold names and URIs, never secrets.
- The same OpenTelemetry signals reach Application Insights through one more exporter, Container Insights collects stdout beside them, and KQL queries both in one workspace.

## Exercises

1. **Reflect.** Fill in the D.2 table from your own deployments of the image to a VM, Container Apps and AKS. For each, record the commands, a day's cost, what happened without a key, and where you saw it. The course's sponsorship has no Cost analysis: estimate the cost from the [pricing calculator](https://azure.microsoft.com/pricing/calculator/) or the Retail Prices API, or read it in the Sponsorships portal. Which platform would you choose for Ohmline's charger status API, and which for a cluster of long-running Akka.NET nodes that hold state and must find one another?
2. **Extend.** Add a `prod` overlay beside `aks` that runs three replicas, raises the memory request to 192 Mi and sets a different vault. Diff the two renderings, then add a test to `ManifestTests` that fails if any overlay uses the tag `latest`.
3. **Extend.** Expose the API outside the cluster by patching the Service to `type: LoadBalancer` in the AKS overlay only. Find its public IP with `kubectl get service -n ohmline` and price the load balancer and its IP in the pricing calculator. For your own system, decide whether the mobile app should reach your server this way or through an ingress.
4. **Break it.** Change the federated credential's subject to `system:serviceaccount:default:intd-api` and restart the pods. Find D.7's `AADSTS700213` error with a `ContainerLogV2` query, then fix the subject.
5. **Break it.** Point the liveness probe at `/health` in the base, render the overlay, and run `ManifestTests`: expect `Given_the_base_deployment_then_each_probe_targets_its_endpoint` to fail. Then explain what would happen on AKS if the key were deleted from the vault and every pod restarted.
6. **Reflect.** The API reads the vault once at startup. Compare that with the CSI driver's rotation and with `ReloadInterval` for your own system's secrets: how often does each change, who notices a rotation, and what does a restart cost a pod that holds actors?
