# Interlude D. Containers and the Cloud

At 06:10 on a Monday, the first bus at Ohmline's Salt Lake City depot backed into its bay and the driver app showed every charge point as "unknown". The charger status service, the small API that reads each vendor's status feed and answers `GET /chargers/{id}`, ran on a mini PC in the depot's electrical room. Over the weekend the PC had installed an operating system update and restarted into a login prompt. Nobody noticed until the buses did, because the service's only logs were on that PC's disk.

Fixing it turned up two more problems. The vendor feed's API key sat in `appsettings.json`, in the team's git history, readable by everyone who had ever cloned it. And the "health check" was a person who walked past the PC and looked at its screen.

The service needs three things the mini PC never gave it: a place to run that restarts it when it stops answering, a secret that never touches the repository, and logs and traces that someone can query from home at 06:15. This interlude gives the API all three on Azure: one image, from your laptop through Azure Container Registry onto Azure Kubernetes Service (AKS), with its secret in Key Vault and its telemetry in Azure Monitor.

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

## D.1 Virtual machines versus containers

A virtual machine (VM) is a whole computer in software. A hypervisor gives it virtual CPUs, memory and disks, and it boots its own kernel and operating system on them. Two VMs on one host share nothing above the hypervisor.

A **container** is an ordinary process on the host's kernel, started with a restricted view of the machine. Linux namespaces give it its own process list, network interfaces, hostname and filesystem root; control groups (cgroups) cap the CPU and memory it may use. There is no second kernel. The image from section D.3, whose files come from Ubuntu, shows it on a Fedora laptop:

```text
$ podman run --rm --entrypoint uname ohmline/intd-api:1.0.1-alpha.0.7 -r
7.3.6-300.fc45.x86_64
$ podman run --rm --entrypoint cat ohmline/intd-api:1.0.1-alpha.0.7 /etc/os-release
PRETTY_NAME="Ubuntu 26.04.1 LTS"
...
```

The user space is Ubuntu's; the kernel is the host's.

### Layers, startup and density

An image is a stack of read-only **layers**, each a set of file changes. The API's image is about 276 MB, but `podman image history` shows that the part section D.3 adds is one layer of 4.8 MB; the rest is the operating system and the ASP.NET Core runtime from `mcr.microsoft.com/dotnet/aspnet:11.0`. A registry stores each layer once, and a node that already has the base layers downloads only the 4.8 MB that changed.

Because nothing boots, a container starts as fast as its process does. On the laptop above, the API answered `/alive` 1,274 ms after `podman run`, and used 26 MB of memory once idle. A VM boots an operating system first and reserves its memory whether the service uses it or not. Because replacing a container costs a second, orchestrators treat containers as disposable and restart a stuck one first.

### What a container does not isolate

The shared kernel is also the weak point:

- **The kernel itself.** A kernel vulnerability reachable from one container is reachable from all of them. Untrusted workloads need a VM boundary.
- **Root.** Without user namespaces, UID 0 in a container is UID 0 on the host. This is why section 21.5 writes `ContainerUser` 1654 into every Ohmline image, and why the manifests in D.5 say `runAsNonRoot: true`.
- **Resources you did not limit.** A container with no memory limit competes with everything else on the node.
- **Time and the kernel's settings.** The clock, loaded kernel modules and most kernel parameters belong to the host.

A container is a packaging and scheduling unit. Treat it as a security boundary only after you have taken away root and set limits.

## D.2 IaaS, PaaS, SaaS and where Kubernetes sits

Section 5.7 decided which of Ohmline's bounded contexts share a process. Where that process runs is mostly a decision about who does which work. Microsoft's [shared responsibility model](https://learn.microsoft.com/en-us/azure/security/fundamentals/shared-responsibility) states it as a table: you always own your data, your configuration and your identities; Microsoft always owns the physical hosts, network and datacenter; the operating system and the application stack move between you as you go up the stack.

- **Infrastructure as a service (IaaS)** rents you machines. An Azure VM is yours from the operating system up: patching, the container runtime, restarts, log shipping.
- **Platform as a service (PaaS)** runs your code or container. App Service and Container Apps own the operating system and runtime; you supply an image and settings.
- **Software as a service (SaaS)** is a finished application. Microsoft 365 is the usual example; Azure Monitor, where D.8 sends the API's telemetry, is one you will use as an operator.

AKS sits between IaaS and PaaS. Microsoft runs the Kubernetes **control plane** (the API server, etcd and the scheduler), and on the free tier it costs nothing. The **nodes** are VMs in your subscription, in a second resource group that AKS creates for them, and what runs on them is yours to declare: Deployments, Services, probes, identities.

| | VM | Container Apps | AKS |
|---|---|---|---|
| Model | IaaS | PaaS | Managed control plane, your nodes |
| You manage | OS, runtime, restarts, logs | Image, settings, scale rules | Manifests, node pool, upgrades |
| Restarts a stuck API | Only if you script it | Its own health probes | Liveness probe |
| Cost while idle | The VM | Can scale to zero | The nodes, unless stopped |
| What you see | What you install | Its log stream | Pods, events, Container Insights |

This week's assignment asks you to run the same image on all three and fill in that table from experience. On a VM, load the tarball from section 21.5 rather than setting up registry access: create the VM as in Microsoft's [Linux VM quickstart](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/quick-create-cli), copy the tarball over with `scp`, install Podman, and reach the API through an SSH tunnel instead of opening a port:

```bash
az vm create --resource-group "$RG" --name vm-intd --assign-identity \
  --image Canonical:0001-com-ubuntu-minimal-jammy:minimal-22_04-lts-gen2:latest \
  --admin-username azureuser --generate-ssh-keys --public-ip-sku Standard
ssh -L 18080:localhost:8080 azureuser@<public IP>
```

Without `--size` the CLI chose a `Standard_D2s_v5`; pass a smaller size. The VM's network security group opens port 22, the only port the tunnel needs, and Ubuntu's Podman 3.4.4 runs the tarball unchanged.

On Container Apps, follow [image pull with managed identity](https://learn.microsoft.com/en-us/azure/container-apps/managed-identity-image-pull): `az containerapp env create`, `az identity create`, then `az containerapp create` with `--user-assigned`, `--registry-identity`, `--registry-server`, `--image`, `--target-port 8080` and `--ingress external`. The image comes from D.3's registry, and the CLI grants the identity `AcrPull` itself, `env create` makes its own Log Analytics workspace unless you name one, and the app answers at an `https://` address.

## D.3 An image in a registry

Section 21.5 made images a release artifact: `dotnet publish -t:PublishContainer` builds one without a Dockerfile, tags it with MinVer's version and never `latest`, and runs it as UID 1654. The API opts in the same way, so `build/Containers.targets` applies to it unchanged:

```xml
<!-- File: learn/IntD.Cloud/IntD.Api/IntD.Api.csproj @ int-d -->
  <!-- Its container image, ohmline/intd-api, tagged by MinVer (build/Containers.targets, 21.5). -->
  <PropertyGroup>
    <ContainerRepository>ohmline/intd-api</ContainerRepository>
  </PropertyGroup>
```

What changes is the destination. Section 21.5 pushed to `ghcr.io`; AKS pulls most easily from **Azure Container Registry** (ACR), because it can be granted pull access with an Azure role instead of a password (D.4). Following the [ACR quickstart](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-get-started-azure-cli), which uses the Standard tier, create a registry on Basic, the cheapest tier and enough for a course. Registry names are global, so choose your own in place of `ohmlineacr`:

```bash
RG=rg-ohmline-intd LOCATION=westus3 ACR=ohmlineacr
az group create --name "$RG" --location "$LOCATION"
az acr create --name "$ACR" --resource-group "$RG" --sku Basic
```

A subscription must register each Azure service it uses. In the test subscription `az aks create` failed at once with `MissingSubscriptionRegistration`, so register AKS and Key Vault before D.4, and any namespace an error names; each took about 90 seconds:

```bash
az provider register --namespace Microsoft.ContainerService --wait
az provider register --namespace Microsoft.KeyVault --wait
```

### Authentication

Pushing needs a credential the SDK can read. The SDK's container tooling reads Docker's `config.json` and credential helpers, or two environment variables ([registry authentication](https://github.com/dotnet/sdk-container-builds/blob/main/docs/RegistryAuthentication.md)). With Docker installed, [`az acr login --name "$ACR"`](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-authentication) writes a token into Docker's configuration and you are done. With Podman, ask for the token instead and pass it in the variables; the user name is the documented all-zero GUID:

```bash
export DOTNET_CONTAINER_REGISTRY_UNAME=00000000-0000-0000-0000-000000000000
export DOTNET_CONTAINER_REGISTRY_PWORD="$(az acr login --name "$ACR" \
  --expose-token --output tsv --query accessToken)"
dotnet publish IntD.Api -t:PublishContainer -p:ContainerRegistry="$ACR.azurecr.io"
```

`az` warns that this is an ACR *refresh* token; the SDK exchanges it, and publish ends with `Pushed image 'ohmline/intd-api:1.0.1-alpha.0.7' to registry 'ohmlineacr.azurecr.io'.` The token comes from your own Entra sign-in and lasts three hours, so nothing long-lived is stored. ACR's admin account, one shared password with full rights, stays disabled.

The image's tag is the one publish prints. Copy it: the AKS overlay names it in D.5, and a tag that names one build is what makes a rollback mean something.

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

A course team's cluster must be small, cheap and stoppable, with two features D.6 needs switched on at creation. One command does it, following the [AKS quickstart](https://learn.microsoft.com/en-us/azure/aks/learn/quick-kubernetes-deploy-cli), the [pricing tiers](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers) page, [ACR integration](https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration) and [workload identity](https://learn.microsoft.com/en-us/azure/aks/workload-identity-deploy-cluster):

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

Each flag is a decision:

- `--tier free` gives a control plane with no uptime SLA, which Microsoft recommends for development, learning and clusters under ten nodes. Standard adds the SLA and a price.
- `--node-count 1` overrides the default of three. Microsoft asks for at least two system nodes in production; a team skeleton survives on one.
- `--node-vm-size Standard_D2s_v5` is two vCPUs and 8 GiB, which Azure accepted for the system pool in the test run. System node pools may not use B-series VMs, and the [system node pools](https://learn.microsoft.com/en-us/azure/aks/use-system-pools) page suggests four vCPUs; if your region refuses the size, use `Standard_D4s_v5`.
- `--attach-acr` gives the nodes' **kubelet identity** the `AcrPull` role on that one registry. No image pull secret appears anywhere. It needs rights to create role assignments.
- `--enable-oidc-issuer` publishes the cluster's service-account signing keys at a public URL, and `--enable-workload-identity` installs the webhook that injects Azure credentials into opted-in pods. D.6 explains both.

In the test run `az aks create` took just under four minutes and chose Kubernetes 1.36. `az aks get-credentials` writes a context into `~/.kube/config` (add `--file` to keep it elsewhere), and `kubectl get nodes` lists the one node:

```text
NAME                                STATUS   ROLES    AGE   VERSION
aks-nodepool1-41865051-vmss000000   Ready    <none>   94s   v1.36.5
```

`az aks install-cli` installs `kubectl` if you lack it.

### Stop it when you stop working

The free tier's control plane costs nothing; the node VM, its disk and the load balancer cost money every hour they exist. Make [`az aks stop`](https://learn.microsoft.com/en-us/azure/aks/start-stop-cluster) the last command of every working session:

```bash
az aks stop --name "$AKS" --resource-group "$RG"
az aks start --name "$AKS" --resource-group "$RG"
```

Stopping deallocates the control plane and the nodes and keeps every object except standalone pods, which is one more reason to run everything through a Deployment. In the test run, stop took two minutes and start three and a half, and the Deployment rebuilt its pods on a fresh node. Microsoft asks you to wait 15–30 minutes after a stop before starting, and warns that a busy region may refuse a start. The course's sponsorship subscription has no Cost analysis to show what these choices spent, so Interlude F prices them line by line from Azure's public rates.

## D.5 Deployments, services and probes

Kubernetes is declarative: you write down what should exist, and controllers make it so. The API needs three objects.

A **Deployment** says "keep two pods of this template running": its ReplicaSet replaces pods that die, and a changed template rolls them over one at a time. A **Service** gives the pods one stable name and virtual IP, `http://intd-api` inside the namespace, and sends traffic only to pods that are ready. A **ServiceAccount** is the identity the pods run as inside the cluster; D.6 connects it to Azure.

### Two probes, two questions

The probes carry Interlude B's distinction between alive and ready into the orchestrator:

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

When the [liveness probe](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/) fails three times in a row, the kubelet kills the container and starts it again. When the readiness probe fails, the pod is marked unready and receives no traffic through Services, but keeps running. Any status from 200 to 399 counts as success.

That difference decides what each endpoint may check. `/alive` runs only the checks tagged `live`, here a check that always passes: if the process can answer HTTP at all, it is alive. `/health` runs every check, including `StatusFeedKeyCheck`, which fails when `StatusFeed:ApiKey` is missing. A missing key therefore takes a pod out of the Service without restarting it in a loop. A dependency in the liveness probe is the opposite mistake: when it fails, every pod restarts at once. Section 18.5 asks the same two questions of the Akka.NET node, under `/health/live` and `/health/ready`.

Unlike Aspire's template, the API maps both endpoints in every environment, and its tracing filter drops probe requests so they do not fill Application Insights.

### Requests and limits

The [resource requests](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) are what the scheduler reserves when it places the pod: a tenth of a CPU (`100m`) and 128 MiB. The memory limit is a ceiling: a container that goes over it may be killed by the kernel's out-of-memory killer. There is deliberately no CPU limit, because Kubernetes enforces one by throttling, which turns a busy minute into slow responses rather than a visible failure. The local run idled at 26 MB; measure your own service before copying these numbers.

### A base and an overlay

The manifests are split with [kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/), which `kubectl` includes. `k8s/base` names no cloud: a Deployment, a Service and a ServiceAccount that would run on any cluster. `k8s/overlays/aks` adds what only AKS needs, starting with the namespace, the image's real name and the vault's address:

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

The generated ConfigMap's name gets a hash of its contents, so changing the vault's address changes the name, the Deployment's template changes with it, and the pods roll.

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

Once your cluster exists and the placeholders are yours, `kubectl apply -k k8s/overlays/aks` creates the five objects, and `kubectl rollout status deployment/intd-api -n ohmline` waits for the pods. In the test run, after D.6 and D.7, both pods were `1/1 Running` in 14 seconds. `kubectl port-forward -n ohmline service/intd-api 18080:80` lets you curl the Service from your laptop without exposing it to the internet. It connects to a single pod the Service selects, so every request sent that way reaches that pod.

### The routes the driver prototype calls

Interlude E's driver prototype, in week 10, calls three routes, and this API answers them from an in-memory `Depot` of three charge points, so the app has a server before Ohmline's own is deployed: `GET /chargers?lat=&lon=&radiusKm=`, nearest first; `GET /chargers/{id}`; and `POST /journeys`, which starts a charge. Their failures are the ones E.2 maps: a validation problem, 404, 409 with a `code`, and 503 without the feed key. The POST carries the lesson of section 19.3:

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

The command id travels in the body. `Depot.Start` keeps the first outcome for each id, so a resend after a timeout gets the same 202 and nothing starts twice, while a new id for the same connector gets 409 `connector-busy`; `StartChargingTests` checks both with the prototype's body. Each pod keeps its own depot, so a resend that reaches the other replica is decided afresh. Section 12.6 keeps recent command ids inside each aggregate's single actor, which is why Ohmline's real server has no such gap.

## D.6 Workload identity and least privilege

To read Key Vault, the pods must prove to Microsoft Entra ID who they are. The old answer was a client secret in a Kubernetes Secret: one more long-lived password to rotate. **Workload identity** replaces it with a trust relationship between two identity systems that already exist.

Kubernetes already gives every pod a signed token for its service account. `--enable-oidc-issuer` publishes the keys that verify those tokens at a public issuer URL. A **user-assigned managed identity** is an identity in Entra ID that no person signs in as. A **federated credential** on it says: "accept a token from this issuer, for this subject, as me". The subject names one service account in one namespace. The sequence shows a pod's first call to Key Vault:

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

No password crosses the diagram. The pod's token is short-lived and rotated by the kubelet, and Entra ID issues an access token only for the exact service account the federated credential names; a pod in another namespace, or under another service account, gets nothing.

### Creating the trust

Following the [workload identity walkthrough](https://learn.microsoft.com/en-us/azure/aks/workload-identity-deploy-cluster), create the identity and federate it with the cluster's issuer, for the subject `system:serviceaccount:ohmline:intd-api`:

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

The Kubernetes half is two patches in the AKS overlay:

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

Replace the zeros with `$CLIENT_ID`. A client id identifies an identity; it grants nothing by itself, so it may live in the repository. The label `azure.workload.identity/use: "true"` is what makes the webhook mount the token and set `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_FEDERATED_TOKEN_FILE` and `AZURE_AUTHORITY_HOST` in the container.

### Least privilege, scoped narrowly

The cluster now has two identities, and each gets one role on one resource:

| Identity | Role | Scope | Granted by |
|---|---|---|---|
| Kubelet identity of the node pool | `AcrPull` | The registry `ohmlineacr` | `--attach-acr` (D.4) |
| `id-intd-api` | `Key Vault Secrets User` | The vault `ohmline-kv` | `az role assignment create` (D.7) |

Neither is Contributor, neither is scoped to the resource group or the subscription, and the API's identity cannot pull images or touch any other vault. A compromised API yields the right to read one vault's secrets, which argues for one vault per service and environment.

## D.7 Secrets in Key Vault

Two approaches put Key Vault's secrets into a pod on AKS. The [Secrets Store CSI driver](https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver) is a cluster add-on that mounts secrets as files through a `SecretProviderClass`, can sync them into Kubernetes Secrets, and can rotate them; the application only reads files. The [Key Vault configuration provider](https://learn.microsoft.com/en-us/aspnet/core/security/key-vault-configuration) is a NuGet package that makes the vault one more `IConfiguration` source, authenticated with `DefaultAzureCredential`.

The API uses the configuration provider. It needs no add-on and no file paths, and the code that reads `StatusFeed:ApiKey` is the same on a laptop, where the value comes from user secrets or an environment variable, and on AKS. The secret never becomes a Kubernetes object that someone with read access to the namespace could see. The costs: the application depends on the Azure SDK, and keeps the values it read at startup unless you set a reload interval. For a key that changes a few times a year, a rolling restart after rotation is acceptable; a cluster of services in several languages would favour the CSI driver.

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

`ChargerStatusApp.Create` calls it before anything else reads configuration, so the telemetry settings in D.8 can come from the vault as well. Key Vault does not allow `:` in a secret's name, so the provider reads `--` as the separator: the secret `StatusFeed--ApiKey` becomes the setting `StatusFeed:ApiKey`. The provider loads every enabled secret in the vault, another reason for one vault per service. If the identity cannot read the vault, the provider's `Load` throws, the host does not start, and Kubernetes reports the container restarting: a loud failure, which is the right kind. With the federated credential's subject broken on purpose, the test run's new pod went to `CrashLoopBackOff` logging `AADSTS700213: No matching federated identity record found`, and the rollout stopped there with an old pod still serving. `DefaultAzureCredential` also accepts your `az login` on a laptop; Microsoft's page suggests a specific credential such as `ManagedIdentityCredential` once code reaches production.

Create the vault with Azure RBAC, give yourself the right to write secrets and the API's identity the right to read them, and store the key without typing it into your shell history:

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

Role assignments can take up to ten minutes to apply; a `403` straight after one usually means "wait". In the test run a write two seconds after the assignment succeeded.

### What never goes in a manifest or the repository

The AKS overlay holds a registry name, a vault URI and a client id, none of which grants anything. What never goes there: API keys, passwords, connection strings with a password, private keys, storage account keys, and the tokens from D.3. A Kubernetes Secret in a manifest is not an exception, because its values are only base64-encoded. If a secret has ever been committed, removing it from the files is not enough: rotate it, because git history keeps it.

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

Interlude B sent logs, metrics and traces over OTLP to the Aspire dashboard, which forgets everything when it stops. At 06:15 on a Monday you need them somewhere that keeps them. Azure Monitor gives you two routes into one **Log Analytics workspace**, and the API uses both.

### The same signals, one more exporter

The first route is the application's own OpenTelemetry pipeline. The API's copy of Interlude B's service defaults gains one branch:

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

`UseAzureMonitorExporter`, from `Azure.Monitor.OpenTelemetry.Exporter` 1.10.0, adds Application Insights as a destination for all three signals. Everything else, instrumentation, `ILogger` calls and probe filter, stays as Interlude B set it up. Microsoft's [OpenTelemetry page](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable) now recommends its Microsoft OpenTelemetry Distro for new applications. A distro brings its own instrumentation and defaults; adding only the [exporter](https://learn.microsoft.com/en-us/dotnet/api/overview/azure/monitor.opentelemetry.exporter-readme) keeps the service defaults in charge of what is collected, which is the point of having them. The exporter's README says it samples traces at five per second by default.

The connection string comes from the vault as the secret `AzureMonitor--ConnectionString`. Its instrumentation key is not a security token, Microsoft says, but it lets anyone send telemetry to your resource, so it stays out of the overlay. The deployment's `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES` become Application Insights' cloud role name and role instance, so every request is labelled with the pod that served it:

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

The pods read the vault only at startup, so restart them after adding the secret: `kubectl rollout restart deployment/intd-api -n ohmline`.

### What the cluster sees

The second route needs no code. **Container Insights** runs an agent on each node that collects every container's stdout and stderr, Kubernetes events and inventory, into the table `ContainerLogV2`:

```bash
az aks enable-addons --addons monitoring --name "$AKS" --resource-group "$RG" \
  --workspace-resource-id "$WORKSPACE_ID"
```

The base deployment sets `Logging__Console__FormatterName=json`, so each log line on stdout is one JSON object, and `ContainerLogV2`'s `LogMessage` column, which is dynamic, can be queried field by field. The two routes overlap on logs on purpose. Container Insights also catches a crash before any exporter exists, such as the Key Vault failure in D.7.

### A first KQL query

Both routes land in the same workspace, and Kusto Query Language (KQL) reads them. Each query is a pipeline: a table, then filters and aggregations joined by `|`. This one answers "which pods served what, and how fast":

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

And this one finds the charger log line from D.3 as Container Insights collected it:

```text
// File: learn/IntD.Cloud/kql/charger-logs.kql @ int-d
ContainerLogV2
| where TimeGenerated > ago(30m) and PodNamespace == "ohmline"
| where tostring(LogMessage.Category) == "IntD.Api.Chargers"
| project TimeGenerated, PodName, ChargePointId = tostring(LogMessage.State.ChargePointId),
    Message = tostring(LogMessage.Message)
```

Column names come from the [`AppRequests`](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apprequests) and [`ContainerLogV2`](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/containerlogv2) references. Paste the queries into the workspace's **Logs** blade, or run them with `az monitor log-analytics query`. In the test run requests appeared about three minutes after they were sent, and container logs five minutes after `enable-addons`, which took under two:

```text
AppRoleInstance            Name                ResultCode    P95_ms    Requests
intd-api-7fbc46847f-bf2f7  GET /chargers/{id}  200           1.2818    40
intd-api-6f97bb5664-b2gbh  GET /chargers/{id}  200           1.1483    37
intd-api-6f97bb5664-b2gbh  GET /chargers/{id}  404           0.1933    24
intd-api-6f97bb5664-b2gbh  GET /chargers       200           0.4151    22
```

Each burst went through `port-forward`, so it reached one pod. The second, 40 requests over 20 seconds, is all there; the first, 160 requests in a few seconds, shows 83, which is the exporter's five-per-second sampling at work. Interlude F reads what this ingestion costs.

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

## Further reading

- Microsoft Learn, *Shared responsibility in the cloud* (2026), https://learn.microsoft.com/en-us/azure/security/fundamentals/shared-responsibility. The responsibility matrix behind D.2, row by row.
- Microsoft Learn, *Deploy and configure an AKS cluster with Microsoft Entra Workload ID* (2026), https://learn.microsoft.com/en-us/azure/aks/workload-identity-deploy-cluster. Every step of D.6, with a verification pod you can run before your own.
- Microsoft Learn, *Azure Key Vault configuration provider in ASP.NET Core* (2026), https://learn.microsoft.com/en-us/aspnet/core/security/key-vault-configuration. Naming, prefixes, reload and the credential choice behind D.7.
- Microsoft Learn, *Use the Azure Key Vault provider for Secrets Store CSI Driver in an AKS cluster* (2026), https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver. The approach D.7 did not choose, for comparison.
- Kubernetes, *Configure Liveness, Readiness and Startup Probes* (2026), https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/. What the kubelet does with each probe, and startup probes for slow starters.
- Microsoft Learn, *Enable monitoring for Kubernetes clusters* (2026), https://learn.microsoft.com/en-us/azure/azure-monitor/containers/kubernetes-monitoring-enable. Container Insights, managed Prometheus and their data collection settings.
