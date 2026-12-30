# Chapter 21. Versioning, Releasing and Running the Cluster

> **In this chapter you will:**
>
> - give the services, the contract packages, the manifests and the client API each a version with its own meaning, and check the packages' API on every pack;
> - derive every version from a git tag, and give Akka.NET an app version it can parse and that differs between releases;
> - release from Conventional Commits through a release PR, and build every tag, image and lock-file-pinned restore in CI;
> - run the cluster on Kubernetes with cluster bootstrap and a lease-based split-brain resolver, and stop a node or a gateway inside a 35-second budget without a reconnection storm;
> - change behaviour with a feature flag that never touches replay, and explain why blue/green must be a cut-over, never an overlap;
> - ship `v1.0.0` end to end, and move the sample to Akka.NET 1.6 without changing what is written to the journal or the wire.

> **Starting point:** `ch20-s10`, the end of Chapter 20.
>
> ```bash
> git checkout ch20-s10
> ```

## 21.1 SemVer at three layers

### Four readers of one number

[Semantic Versioning 2.0.0](https://semver.org/#semantic-versioning-specification-semver) requires that software "MUST declare a public API" (item 1). Ohmline has several, each with its own reader and version (`docs/adr/0016-versioning-policy.md`, tag `ch21-s01`, condensed):

| Layer | Version | MAJOR | MINOR | PATCH |
|---|---|---|---|---|
| Service image | `vX.Y.Z` git tag | Cannot roll from N−1: blue/green or a full stop | New capability, rolls | Fix, rolls |
| Contract package | SemVer 2 of the .NET API | A type or member removed or changed | A type or member added | No API change |
| Event or message | `.vN` in each manifest | Never: a new `.vN+1` plus an upcaster | An optional field | — |
| Client contract | the `v1` in `/app/v1` | `/app/v2` served beside `/app/v1` | Optional field, endpoint or rejection code | — |

The rows are independent: a new event version is no MAJOR node release, because both versions stay readable for ever (section 20.3), and a MAJOR node release touches no stored byte.

### Contracts are a Published Language with a compiler

A **Published Language** is a well-documented shared exchange format; an **Open Host Service (OHS)** serves it to many consumers (Evans, [*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217), 2003, ch. 14; [*DDD Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=42), pp. 35–36). An OHS can expose several versions, so consumers move at their own pace (Khononov, [*Learning Domain-Driven Design*](https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/ch04.html), 2021, ch. 4, "Open-Host Service").

Ohmline's Published Language also ships as .NET packages, whose API the build validates:

```xml
<!-- File: src/Charging/Ohmline.Charging.Contracts/Ohmline.Charging.Contracts.csproj @ ch21-s01 -->
  <!--
    A package for the teams that send these commands (ADR 0016): strict SemVer on its public API,
    which package validation checks on every pack against the last published version.
  -->
  <PropertyGroup>
    <IsPackable>true</IsPackable>
    <EnablePackageValidation>true</EnablePackageValidation>
    <Description>Commands, replies and integration events of Ohmline's Charging.</Description>
  </PropertyGroup>
```

`EnablePackageValidation` makes `dotnet pack` check the package against itself and, once `PackageValidationBaselineVersion` names a published version (after `v1.0.0`), fail on a breaking change from it. Three more projects carry the block. `Ohmline.Tariffs.Contracts` must, because `StartSession` carries its `TariffSnapshot`, and an unpublished dependency makes a package unusable. A test guards the list:

```csharp
// File: tests/Ohmline.ArchitectureTests/PackagingTests.cs @ ch21-s01
    private static readonly string[] Published =
    [
        "Ohmline.Charging.Client.Contracts",
        "Ohmline.Charging.Contracts",
        "Ohmline.SharedKernel",
        "Ohmline.Tariffs.Contracts",
    ];

    [Fact]
    public void Only_the_published_contracts_and_their_kernel_are_packable()
    {
        var packable = Repository.ProjectFiles
            .Where(project => Property(project, "IsPackable") == "true")
            .Select(Path.GetFileNameWithoutExtension)
            .Order(StringComparer.Ordinal);

        packable.ShouldBe(Published);
    }
```

### Consequences

The baseline needs maintaining. A field, or all of `/app/v1`, leaves the server only after the last app build that uses it is unsupported.

> **Try it**
>
> ```bash
> git checkout ch21-s01
> git diff ch20-s10 ch21-s01 --stat
> git show ch21-s01:docs/adr/0016-versioning-policy.md
> dotnet pack src/Charging/Ohmline.Charging.Contracts -warnaserror
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `7 files changed, 157 insertions(+)`. The pack succeeds; NuGet prints an informational line that the package is missing a readme, which is not a warning. The full run reports 2,599 tests passing.

## 21.2 Versions from git with MinVer, and the AppVersion trap

### A release is a tag, never an edit

[MinVer](https://github.com/adamralph/minver#how-it-works), an MSBuild package, computes the version from the latest SemVer git tag. The tagged commit gets that version, a later one the next patch as a pre-release with the *height*, the commits since the tag: `1.0.1-alpha.0.2` is two after `v1.0.0`. With no tag, it starts from `0.0.0-alpha.0`.

```xml
<!-- File: Directory.Build.props @ ch21-s02 -->
  <!--
    Versions come from git (section 21.2): MinVer reads the latest vX.Y.Z tag, so a release is a
    tag and never an edit. The book's chNN-sMM tags have no v, and MinVer ignores them.
  -->
  <PropertyGroup>
    <MinVerTagPrefix>v</MinVerTagPrefix>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="MinVer" PrivateAssets="all" />
  </ItemGroup>
```

Just before `ch21-s02` was committed, with no `v` tag yet, a build printed:

```text
$ dotnet build src/Ohmline.Node -v n
...
MinVer: No commit found with a valid SemVer 2.0 version prefixed with 'v'. Using default ...
...
MinVer: Calculated version 0.0.0-alpha.0.164.
```

### The trap: two versions, and Akka.NET reads the wrong one

MinVer puts the whole SemVer in `AssemblyInformationalVersion` and sets `AssemblyVersion` to `{Major}.0.0.0` ([README](https://github.com/adamralph/minver#version-numbers)), which suits libraries, because .NET binds by `AssemblyVersion`.

A cluster member's **app version**, however, defaults to its entry assembly's `AssemblyVersion` ([reference configuration](https://github.com/akkadotnet/akka.net/blob/v1.5/src/core/Akka.Cluster/Configuration/Cluster.conf#L80-L105)), so every 1.x release reports `1.0.0`. In a rolling update, sharding sends new shards to the *highest* app version and pauses rebalancing while versions differ (section 21.7); if old and new report the same one, both protections silently stop.

MinVer's whole version works only on a release commit: Akka.NET's parser accepts `1.4.3-rc1` but throws on a dotted pre-release, and the actor system never starts.

### Three numbers, written by the build

So a build target that runs after MinVer's stores exactly `MAJOR.MINOR.PATCH` in the assembly:

```xml
<!-- File: Directory.Build.targets @ ch21-s02 -->
  <!--
    The version a node gives the cluster (section 21.2): MAJOR.MINOR.PATCH of the release. Not
    the assembly version, which MinVer sets to MAJOR.0.0.0, so that every 1.x release would look
    the same to Akka.NET; and never the pre-release part, because Akka.NET cannot parse a dotted
    one such as 1.4.3-alpha.0.1 and the node would not start. OhmlineAppVersion reads it.
  -->
  <Target Name="OhmlineAppVersion" AfterTargets="MinVer">
    <ItemGroup>
      <AssemblyMetadata Include="OhmlineAppVersion"
                        Value="$(MinVerMajor).$(MinVerMinor).$(MinVerPatch)" />
    </ItemGroup>
  </Target>
```

The code that reads it refuses anything else:

```csharp
// File: src/Ohmline.ActorShell/Clustering/OhmlineAppVersion.cs @ ch21-s02
public static class OhmlineAppVersion
{
    public const string MetadataKey = "OhmlineAppVersion";

    // ...
    public static string Of(Assembly assembly)
    {
        var version = assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
            .LastOrDefault(metadata => metadata.Key == MetadataKey)?.Value;

        return IsMajorMinorPatch(version)
            ? version
            : throw new InvalidOperationException(
                $"{assembly.GetName().Name} has the app version '{version}', not " +
                "MAJOR.MINOR.PATCH. Directory.Build.targets writes it from MinVer's version.");
    }

    /// <summary>Three numbers, and no fourth part, pre-release or build metadata.</summary>
    public static bool IsMajorMinorPatch([NotNullWhen(true)] string? version) =>
        Version.TryParse(version, out var parsed) && parsed is { Build: >= 0, Revision: -1 };
}
```

`WithOhmlineCluster` sets `ClusterOptions.AppVersion` from its last argument:

```csharp
// File: src/Ohmline.Node/Program.cs @ ch21-s02
    .WithOhmlineCluster(
        builder.Configuration,
        builder.Environment,
        ClusterRoles.Charging,
        OhmlineAppVersion.Of(typeof(Program).Assembly))
```

Tests pin what Akka.NET's parser refuses and how it orders versions:

```csharp
// File: tests/Ohmline.ActorShell.Tests/Clustering/AppVersionTests.cs @ ch21-s02
    [Theory]
    [InlineData("1.4.3-alpha.0.1")]
    [InlineData("2.0.0-rc.1")]
    public void Given_a_dotted_pre_release_then_akka_cannot_parse_it(string version)
    {
        Should.Throw<ArgumentOutOfRangeException>(() => AppVersion.Create(version));
    }
    // ...
    [Fact]
    public void Akka_orders_app_versions_by_number_not_by_text()
    {
        AppVersion.Create("1.10.0").ShouldBeGreaterThan(AppVersion.Create("1.4.3"));
        AppVersion.Create("1.4.3").ShouldBeGreaterThan(AppVersion.Create("1.4.3-rc1"));
    }
```

### Consequences

Untagged builds all report `0.0.0` before the first release and `1.0.1` after `v1.0.0`, until the next tag. A staging cluster rolled between two is back in the trap, so tag release candidates. Without `.git`, a build gets `0.0.0-alpha.0` and a MinVer warning, which `-warnaserror` likely makes an error (untested).

> **Try it**
>
> ```bash
> git checkout ch21-s02
> git diff ch21-s01 ch21-s02 --stat
> dotnet test --solution Ohmline.slnx
> git checkout wrong/ch21-s02-minver-appversion
> git diff ch21-s02 wrong/ch21-s02-minver-appversion --stat
> dotnet run --project src/Ohmline.Node
> ```
>
> The first diff ends `10 files changed, 169 insertions(+), 5 deletions(-)`, and the run reports 2,613 tests passing. The side branch feeds Akka.NET `$(MinVerVersion)` unchecked (`3 files changed, 19 insertions(+), 9 deletions(-)`). It builds with no warning, but the node stops at startup:
>
> ```text
> crit: Akka.Hosting.AkkaHostedService[0]
>       Unable to start AkkaHostedService - shutting down application
>       System.ArgumentOutOfRangeException: Specified argument was out of the range of valid ...
>       ... (Parameter 'Only 3 digits separated with '.' are supported. [0.0.0-alpha.0.165]')
> ```
>
> Built from the committed branch, the height in brackets is one higher. On the branch, `Demonstrates_minver_s_whole_version_is_not_an_app_version_akka_can_parse` fails, and so do 13 of the 144 tests in `Ohmline.Node.Tests`, every one that starts the node's cluster.

## 21.3 Conventional Commits and release-please

### Who decides that it is 1.5.0

The commit's author decides, in a [**Conventional Commits 1.0.0**](https://www.conventionalcommits.org/en/v1.0.0/#summary) message: a subject `type(scope): description`, body and footers. A `feat` maps to MINOR, a `fix` to PATCH, and a `!` after the scope or a `BREAKING CHANGE:` footer to MAJOR. Scopes are Ohmline's bounded contexts and deployables (`docs/contributing.md`); "breaking" means unable to roll over the previous release, never a new event version, optional field or endpoint.

### The release PR

On every push, [**release-please**](https://github.com/googleapis/release-please#whats-a-release-pr) updates one *release PR* with the next version and its `CHANGELOG.md` section. Merging it commits both and tags the merge commit `vX.Y.Z`, which MinVer reads.

```yaml
# File: .github/workflows/release-please.yml @ ch21-s03
name: release-please

on:
  push:
    branches: [main]

permissions:
  contents: write
  pull-requests: write

jobs:
  release-please:
    runs-on: ubuntu-latest
    steps:
      - uses: googleapis/release-please-action@v5.0.0
        id: release
        with:
          config-file: release-please-config.json
          manifest-file: .release-please-manifest.json
```

v5's only breaking change from v4 is its Node.js 24 runtime ([changelog](https://github.com/googleapis/release-please-action/blob/main/CHANGELOG.md)). release-please has no .NET release type; `simple` writes the changelog.

*File: release-please-config.json @ ch21-s03*

```json
{
  "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json",
  "bootstrap-sha": "2e99eb4e5171994a766e36e00b6ac2483a8716a5",
  "include-component-in-tag": false,
  "include-v-in-tag": true,
  "packages": {
    ".": {
      "release-type": "simple",
      "package-name": "ohmline",
      "changelog-path": "CHANGELOG.md"
    }
  }
}
```

The two tag settings give `v1.0.0`, not `ohmline-v1.0.0`. The setup is unverified: with no GitHub remote, release-please has never run.

### Bootstrapping a history that was not conventional

release-please ignores non-conventional subjects. `bootstrap-sha`, the `ch21-s02` commit, stops it reading earlier history, and the manifest holds the starting version:

*File: .release-please-manifest.json @ ch21-s03*

```json
{
  ".": "0.9.0"
}
```

A [`Release-As:` footer](https://github.com/googleapis/release-please#how-do-i-change-the-version-number) overrides the rules: `Release-As: 1.0.0` sets the next release PR to that version, once.

### Consequences

Keep one scope and kind of change per commit, and use the format for squash-merged pull request titles too.

> **Try it**
>
> ```bash
> git checkout ch21-s03
> git diff ch21-s02 ch21-s03 --stat
> git show ch21-s03:docs/contributing.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `4 files changed, 116 insertions(+)`: two workflow and configuration files, the manifest and `docs/contributing.md`. The run still reports 2,613 tests passing.

## 21.4 CI that builds every tag

### A tag that built in March must build in November

**Continuous Integration** keeps one bounded context's model whole: "merging all code and other implementation artifacts frequently, with automated tests to flag fragmentation quickly" (Evans, [*Domain-Driven Design Reference*](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf#page=12), 2015, "Continuous Integration", p. 5). Old tags must also keep building, because a release tag is a rollback target.

Two things break an unchanged tag: a floating package version that resolves differently later, and a build-time audit that fails on a newly published vulnerability. So the build gets **lock files** and loses the audit:

```xml
<!-- File: Directory.Build.props @ ch21-s04 -->
    <!-- Reproducible old tags: the vulnerability audit runs as a separate CI job (ch21-s04),
         not in every build. -->
    <NuGetAudit>false</NuGetAudit>
    <!-- Every project's resolved package graph, committed as packages.lock.json: CI restores in
         locked mode and fails if a restore would resolve anything else (section 21.4). -->
    <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>
```

Every project commits a `packages.lock.json` (`LockFileTests` fails when one is missing), and `dotnet restore --locked-mode` fails if it would resolve a different graph. The MAUI head's graph depends on the operating system (section 19.4), so only its Linux lock file, the one CI restores, is committed.

### The workflow

The build job, with the settings all six jobs share:

```yaml
# File: .github/workflows/ci.yml @ ch21-s04
  build:
    if: github.event_name != 'schedule'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0 # MinVer reads the version from the latest vX.Y.Z tag.
      - uses: actions/setup-dotnet@v6.1.0
        with:
          global-json-file: global.json
          cache: true
          cache-dependency-path: "**/packages.lock.json"
      - run: dotnet restore Ohmline.slnx --locked-mode
      - run: dotnet build Ohmline.slnx -warnaserror --no-restore
```

A shallow clone would give MinVer no tag, hence `fetch-depth: 0`. The `unit` job runs the fast loop of section 9.1, `integration` the integration and system tests against the runner's Docker, and `android` builds the mobile solution in locked mode. The last two look after old tags:

```yaml
# File: .github/workflows/ci.yml @ ch21-s04
  # NuGetAudit is off in Directory.Build.props, so that an advisory published tomorrow never
  # breaks the build of an old tag. The audit runs here instead, on today's advisories.
  vulnerabilities:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-dotnet@v6.1.0
        with:
          global-json-file: global.json
      - run: dotnet restore Ohmline.slnx --locked-mode
      - run: |
          dotnet list Ohmline.slnx package --vulnerable --include-transitive | tee audit.txt
          if grep -q "has the following vulnerable packages" audit.txt; then exit 1; fi

  # Every section of the book still builds and passes its tests, from a clean checkout of its
  # tag (tools/verify-tags.sh). Hours, not minutes: weekly and on demand only.
  verify-tags:
    if: github.event_name == 'schedule' || github.event_name == 'workflow_dispatch'
    runs-on: ubuntu-latest
    timeout-minutes: 360
    # ...
      - run: tools/verify-tags.sh
```

The audit fails *today's* main when a package it uses becomes vulnerable; old tags keep building. `verify-tags` runs on demand and every Monday at 04:17, when `build` and the test jobs are skipped.

### Consequences

Every package change now costs a lock-file diff, often a large one. The workflow passes `actionlint` and its commands ran locally, but the sample has no remote, so it has never run on GitHub.

> **Try it**
>
> ```bash
> git checkout ch21-s04
> git diff ch21-s03 ch21-s04 --stat -- . ':!*.lock.json'
> dotnet restore Ohmline.slnx --locked-mode
> dotnet list Ohmline.slnx package --vulnerable --include-transitive
> dotnet test --solution Ohmline.slnx
> ```
>
> Without lock files the diff ends `4 files changed, 166 insertions(+)`; with them, `77 files changed, 30197 insertions(+)`. The locked restore succeeds, every project "has no vulnerable packages given the current sources", and the run reports 2,615 tests passing.

## 21.5 Container images from the SDK

### An image is a release artifact

The .NET SDK builds an image without a Dockerfile: `dotnet publish -t:PublishContainer` layers the project onto a Microsoft base image (`mcr.microsoft.com/dotnet/aspnet` for a web project) and writes an OCI image to a registry, a local daemon, or with `ContainerArchiveOutputPath` a tarball that needs no daemon.

The SDK's default tag, `latest`, moves, so it cannot be rolled back to. One imported file sets the container rules:

```xml
<!-- File: build/Containers.targets @ ch21-s05 -->
  <!-- The base images' non-root user, app, written down: an image never runs as root. -->
  <PropertyGroup Condition="'$(ContainerRepository)' != ''">
    <ContainerUser>1654</ContainerUser>
  </PropertyGroup>

  <!--
    The image is tagged with MinVer's version and nothing else: 1.0.0 for a release,
    1.0.1-alpha.0.3 between releases. Never latest, which names a different image every day,
    and never a tag that moves. A property set in the project file would be read before MinVer
    runs, so the tag is set by a target after it.
  -->
  <Target Name="OhmlineImageTags"
          AfterTargets="MinVer"
          Condition="'$(ContainerRepository)' != ''">
    <PropertyGroup>
      <ContainerImageTags>$(MinVerVersion)</ContainerImageTags>
    </PropertyGroup>
  </Target>
```

UID 1654 is the `app` user that Microsoft's .NET 8 and later images define ([Richard Lander, "Secure your .NET cloud apps with rootless Linux Containers"](https://devblogs.microsoft.com/dotnet/securing-containers-with-rootless/), .NET Blog, 2023). `MinVerVersion` omits the `+metadata` part, which is not legal in an image tag. Each deployable opts in by naming its repository:

```xml
<!-- File: src/Ohmline.Node/Ohmline.Node.csproj @ ch21-s05 -->
  <!-- Its container image, ohmline/node (section 21.5, build/Containers.targets). -->
  <PropertyGroup>
    <ContainerRepository>ohmline/node</ContainerRepository>
  </PropertyGroup>
```

The gateway, Billing and the migrator name `ohmline/gateway`, `ohmline/billing` and `ohmline/migrator`; these names are now durable.

### Publishing on release

CI builds the images from the release tag after the tests pass. By a [GitHub rule](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow), a tag that a workflow creates with its own `GITHUB_TOKEN`, as release-please does, starts no other workflow, so an `on: push: tags` trigger would never fire. `release-please.yml` therefore calls `ci.yml` itself:

```yaml
# File: .github/workflows/release-please.yml @ ch21-s05
  # The release PR was merged and tagged: build and test the tag, then publish its images to
  # ghcr.io (section 21.5).
  release:
    needs: release-please
    if: needs.release-please.outputs.release-created == 'true'
    uses: ./.github/workflows/ci.yml
    with:
      release-tag: ${{ needs.release-please.outputs.tag-name }}
    permissions:
      contents: read
      packages: write
```

`ci.yml` gains a `workflow_call` trigger and an `images` job that needs `unit` and `integration`, checks out the tag and publishes each deployable to `ghcr.io`.

> **Version note:** the .NET 11 SDK (11.0.100) picks `aspnet:11.0`, the floating tag for the project's runtime, so a later publish of the same commit may sit on a newer servicing release. The same SDK can build multi-architecture images with Podman, and setting `SOURCE_DATE_EPOCH`, for example to the commit's time, makes publishes of the same inputs produce the same digest ([What's new in the SDK for .NET 11](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/sdk)). The sample uses neither.

Nothing has been pushed to `ghcr.io`: the release path is checked only by `actionlint` and local runs.

> **Try it**
>
> ```bash
> git checkout ch21-s05
> git diff ch21-s04 ch21-s05 --stat
> dotnet publish src/Ohmline.Node -t:PublishContainer \
>   -p:ContainerArchiveOutputPath="$PWD/node-image.tar.gz"
> podman load -i node-image.tar.gz
> podman run --rm --entrypoint id ohmline/node:<tag printed by publish>
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `9 files changed, 233 insertions(+)`. Publish prints `Building image 'ohmline/node' with tags '0.0.0-alpha.0.N'`, a pre-release because no `v` tag exists yet. The container prints `uid=1654(app) gid=1654(app) groups=1654(app)`, and the run reports 2,623 tests passing.

## 21.6 Kubernetes topology for an Akka cluster

### Pods have no addresses worth remembering

A pod's IP dies with the pod, so static seed addresses (section 12.10) do not work.

Use a **Deployment**, not a StatefulSet. A StatefulSet's stable names are useless here, since an aggregate's identity is its persistence id; it stops a pod before starting its successor, so shards move twice, and a failed health check halts its update. A Deployment with `maxSurge: 1` and `maxUnavailable: 0` stops an old pod only once a new one is ready, so shards move once (Aaron Stannard, ["Akka.NET + Kubernetes: Everything You Need to Know"](https://petabridge.com/blog/akkadotnet-guide-to-kubernetes/#our-recommendation-use-deployments), 2025).

### How a node finds the cluster

Configuration decides how a node joins:

```csharp
// File: src/Ohmline.ActorShell/Clustering/ClusterFormation.cs @ ch21-s06
public union ClusterFormation(StaticSeedNodes, SelfJoin, KubernetesBootstrap)
{
    // ...
    public static ClusterFormation From(IConfiguration configuration, IHostEnvironment environment)
    {
        if (configuration.GetValue<bool>(KubernetesVariable))
        {
            return configuration.GetSection(KubernetesBootstrap.Section).Get<KubernetesBootstrap>()
                   ?? new KubernetesBootstrap();
        }

        var seedNodes =
            configuration.GetSection("Akka:Cluster:SeedNodes").Get<string[]>() ?? [];
        return seedNodes switch
        {
            [] when environment.IsDevelopment() => new SelfJoin(),
            [] => throw new InvalidOperationException(
                "Akka:Cluster:SeedNodes is empty. Only a development node may form a " +
                $"cluster on its own; on Kubernetes, set {KubernetesVariable}=true."),
            _ => new StaticSeedNodes([.. seedNodes]),
        };
    }
}
```

`OHMLINE_KUBERNETES=true` selects `KubernetesBootstrap` (defaults: service name `ohmline`, two required contact points, management port 8558), for which `WithOhmlineCluster` adds:

```csharp
// File: src/Ohmline.ActorShell/Clustering/ClusterExtensions.cs @ ch21-s06
                .WithKubernetesDiscovery(discovery =>
                    discovery.PodLabelSelector = "akka-cluster={0}")
                // The lease's own settings. LeaseMajorityOption only names the implementation;
                // without these the downing provider cannot create the lease, and the cluster
                // daemon fails to start with a NullReferenceException in LeaseProvider.GetLease.
                .WithKubernetesLease(new KubernetesLeaseOption())
                .WithClusterBootstrap(
                    options =>
                    {
                        options.ContactPointDiscovery.ServiceName = bootstrap.ServiceName;
                        options.ContactPointDiscovery.PortName = "management";
                        options.ContactPointDiscovery.RequiredContactPointsNr =
                            bootstrap.RequiredContactPoints;
                        options.ContactPointDiscovery.ContactWithAllContactPoints = true;
                        options.ContactPointDiscovery.StableMargin = TimeSpan.FromSeconds(5);
                    },
                    autoStart: true);
```

Above the excerpt, `WithAkkaManagement` starts Akka.Management's HTTP endpoint on port 8558; it and remoting bind `0.0.0.0` and advertise the pod's IP. **Kubernetes API discovery** lists the pods labelled `akka-cluster=ohmline`, and [**cluster bootstrap**](https://github.com/akkadotnet/Akka.Management/blob/dev/src/management/Akka.Management/README.md#how-it-works) probes each one, a *contact point*, on that port. If one is a member, the node joins its cluster; if none is, and enough contact points agree, the lowest-addressed pod forms a new one:

```mermaid
flowchart LR
    API["Kubernetes API"]
    LEASE["Lease ohmline-akka-sbr (leases.akka.io)"]
    HL["Service ohmline-akka (headless)"]
    subgraph Cluster["Akka.NET cluster ohmline (label akka-cluster=ohmline)"]
        N["Deployment node x3 (role charging)"]
        G["Deployment gateway x2 (role gateway)"]
    end
    PG["PostgreSQL: journal, read models"]
    CP["Charge points (WebSocket)"]
    CP -->|"Service gateway"| G
    N -->|"list pods (Role ohmline-akka)"| API
    G -->|"list pods"| API
    N -->|"SBR takes lease"| LEASE
    HL --- N
    HL --- G
    N --> PG
```

The gateway's pods are contact points too, but host no shard (section 16.7).

### The manifests that matter

Without `publishNotReadyAddresses` on the headless service, which publishes the pods' addresses, a new cluster never forms:

```yaml
# File: deploy/k8s/base/node-headless-svc.yaml @ ch21-s06
# The cluster's pods, the nodes' and the gateway's, by address: no virtual IP and no load
# balancing. publishNotReadyAddresses, because a pod becomes ready only once it has joined the
# cluster, and it can join only once the others can reach it: without it, the first pods of a
# new cluster would wait for each other for ever.
apiVersion: v1
kind: Service
metadata:
  name: ohmline-akka
spec:
  clusterIP: None
  publishNotReadyAddresses: true
```

The node's Deployment sets strategy, grace period and probes (section 18.5):

```yaml
# File: deploy/k8s/base/node-deployment.yaml @ ch21-s06
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
# ...
      serviceAccountName: ohmline-akka
      terminationGracePeriodSeconds: 35
# ...
          # Ready: an Up member of the cluster that reaches the journal's database. Live: the
          # actor system runs; never a dependency, or a database outage restarts every pod.
          readinessProbe:
            httpGet: { path: /health/ready, port: http }
# ...
          livenessProbe:
            httpGet: { path: /health/live, port: http }
```

`rbac.yaml` lets the service account only read pods and maintain `leases`. `pdb.yaml` limits voluntary disruption to one node pod and one gateway pod at a time. The migrator is a `Job` (section 20.8). The `prod` overlay requires three contact points and names the image tags, the only lines a release changes.

> **Note:** the migrator `Job` has a fixed name, and a Job's pod template cannot be changed in place. `ttlSecondsAfterFinished: 600` deletes a finished job after ten minutes, so the next release can apply its own; applying a new release's overlay while the previous job still exists is likely to be refused by the API server. Check `kubectl get job migrator` before an apply.

### Downing with a lease

Keep-majority (section 12.1) counts members. With [**lease-majority**](https://getakka.net/articles/clustering/split-brain-resolver.html#lease-majority), the side of a split that acquires a Kubernetes lease survives and the other downs itself, so at most one side stays up, even with equal halves. Kubernetes restarts the downed pods, which rejoin. The lease's custom resource definition (CRD) is cluster-wide: the administrator installs it once, never Ohmline's overlays.

> **Version note:** the guarantee needs Akka.NET 1.5.76 or later. Before it, a node that froze or paused while the rest of the cluster downed and removed it never learned it was down, and with lease-majority it could take the released lease and run on as a cluster of one that new nodes could join. 1.5.76 downs such a node as soon as a cluster member quarantines it, under a new setting, `akka.cluster.split-brain-resolver.down-self-when-quarantined-by-member`, on by default ([#9003](https://github.com/akkadotnet/akka.net/pull/9003)).

A node in this mode cannot start outside Kubernetes. The overlays render and validate but have never been applied: how pods form a cluster rests on Akka.Management's [documented behaviour](https://github.com/akkadotnet/Akka.Management/blob/dev/src/management/Akka.Management/README.md#how-it-works).

> **Try it**
>
> ```bash
> git checkout ch21-s06
> git diff ch21-s05 ch21-s06 --stat -- . ':!*.lock.json'
> kubectl kustomize deploy/k8s/overlays/prod | grep -E '^kind:|image:'
> dotnet test --solution Ohmline.slnx
> ```
>
> Without lock files the diff ends `23 files changed, 841 insertions(+), 25 deletions(-)`; with them, `50 files changed, 2863 insertions(+), 25 deletions(-)`. The 27 lock files change because every project that references `Ohmline.ActorShell` now pulls in the Kubernetes client. The prod overlay renders 15 resources, with the four images at tag `0.9.0`. The run reports 2,632 tests passing.

## 21.7 Anatomy of a rolling update

### Two releases in one cluster

During a rolling update, two releases share the cluster. Here one node pod is replaced (`docs/runbooks/rolling-update.md`):

```mermaid
sequenceDiagram
    participant K as Kubernetes
    participant New as node 1.0.0
    participant Old as node 0.9.0
    participant C as ShardCoordinator
    participant J as Journal
    K->>New: start surge pod
    New->>C: join as Up member (app version 1.0.0)
    Note over C: app versions differ: no rebalancing
    C->>New: allocate shards that start now (highest app version)
    K->>Old: SIGTERM
    Old->>Old: service-unbind (gateways drain here)
    Old->>C: hand off its shards (cluster-sharding-shutdown-region)
    Old->>C: leave (cluster-leave, cluster-exiting)
    C->>New: next message for a handed-off shard: allocate
    New->>J: recover the entity
    Note over C: once all app versions match, rebalancing resumes
```

Sharding ([`AbstractLeastShardAllocationStrategy`](https://github.com/akkadotnet/akka.net/blob/v1.5/src/contrib/cluster/Akka.Cluster.Sharding/Internal/AbstractLeastShardAllocationStrategy.cs)) gives new shards to the non-leaving nodes with the highest app version. While versions differ it does not rebalance, since entities moved onto an old node would move twice, so the cluster looks lopsided until the last old pod goes.

### Thirty-five seconds

Kubernetes kills a pod `terminationGracePeriodSeconds`, here 35 s, after SIGTERM. Inside that runs the .NET host's `HostOptions.ShutdownTimeout`, 30 s on both hosts, leaving 5 s to exit, and inside that Akka.NET's **coordinated shutdown**, ordered phases each with a timeout. The defaults total 75 s, so node and gateway share a smaller budget:

```csharp
// File: src/Ohmline.ActorShell/Clustering/ShutdownBudget.cs @ ch21-s07
    /// <summary>Every phase's timeout, in the order the phases run: 30 seconds in all.</summary>
    public const string Hocon = """
        akka.coordinated-shutdown.phases {
          before-service-unbind.timeout = 1s
          service-unbind.timeout = 10s
          service-requests-done.timeout = 2s
          service-stop.timeout = 1s
          before-cluster-shutdown.timeout = 1s
          cluster-sharding-shutdown-region.timeout = 6s
          cluster-leave.timeout = 2s
          cluster-exiting.timeout = 2s
          cluster-exiting-done.timeout = 1s
          cluster-shutdown.timeout = 1s
          before-actor-system-terminate.timeout = 1s
          actor-system-terminate.timeout = 2s
        }
        """;
```

### A message the old node cannot read

An old node's serializer throws `SerializationException` for a manifest only the new release knows (section 10.3). Remoting logs it and drops the message; any other exception tears down the connection between nodes ([Serialization, "Serializer with String Manifest"](https://getakka.net/articles/serialization/serialization.html#serializer-with-string-manifest)), so every Ohmline serializer throws that type.

The sender's `Ask` times out, the edge answers 504 (section 12.5), and the client can safely retry with the same command id (section 12.6). A few drops of a type the release adds are normal; one of an older type is a reason to stop. Stored events are not exposed: the release that *reads* a new shape precedes the one that *writes* it (section 20.2). Otherwise an old node that recovers the entity, during the update or after a rollback, could not replay it.

### Draining the chargers without a storm

If a gateway closes all its WebSockets at once, every charger reconnects in the same second, a reconnection storm. So `DrainPlan`, a pure function, closes them in shuffled batches, with status 1012, *Service Restart* ([IANA registry](https://www.iana.org/assignments/websocket/websocket.xhtml#close-code-number)), and the reason `retry-after=N`, Ohmline's own convention; a charger that ignores it still sees a clean close.

```csharp
// File: src/DeviceGateway/Ohmline.DeviceGateway/Draining/DrainPlan.cs @ ch21-s07
        var shuffled = connections.ToArray();
        random.Shuffle(shuffled);
        var batches = shuffled.Chunk(options.DrainBatchSize).ToArray();
        var slot = options.DrainWindow / batches.Length;
        var spread = options.ReconnectAfterMax - options.ReconnectAfterMin;
        // ...
        for (var batch = 0; batch < batches.Length; batch++)
        {
            // Somewhere in the first half of the batch's slot: batches never overlap.
            var closeAt = slot * batch + slot * (random.NextDouble() / 2);
            foreach (var connection in batches[batch])
            {
                var reconnectAfter = options.ReconnectAfterMin + spread * random.NextDouble();
                steps.Add(new DrainStep<TConnection>(
                    connection, closeAt, WholeSeconds(reconnectAfter)));
            }
        }
```

The defaults are batches of 25 over 8 s and waits of 5 to 30 s. `ConnectionDrain` refuses new sockets (503 with `Retry-After: 5`), closes each batch on time and waits for all to close. It must start before the web server stops:

```csharp
// File: src/DeviceGateway/Ohmline.DeviceGateway/Draining/DrainExtensions.cs @ ch21-s07
        /// <summary>
        /// The drain as a coordinated-shutdown task in <c>service-unbind</c>, and coordinated
        /// shutdown started as soon as the host begins to stop. The order matters: the web
        /// server stops first, and it waits for every open request, a WebSocket among them,
        /// until the host's shutdown timeout. Were coordinated shutdown left to start after it,
        /// as Akka.Hosting starts it, every charger would wait 30 seconds and then be cut off
        /// at the same moment: the reconnection storm the drain is there to prevent.
        /// </summary>
        public AkkaConfigurationBuilder WithConnectionDrain() =>
            akka.WithActors((system, _, resolver) =>
            {
                var drain = resolver.GetService<ConnectionDrain>();
                var shutdown = CoordinatedShutdown.Get(system);
                shutdown.AddTask(
                    CoordinatedShutdown.PhaseServiceUnbind,
                    "drain-charger-connections",
                    () => drain.DrainAsync());
                resolver.GetService<IHostApplicationLifetime>().ApplicationStopping.Register(
                    () => shutdown.Run(CoordinatedShutdown.ClrExitReason.Instance));
            });
```

`CoordinatedShutdown.Run` is idempotent, so Akka.Hosting's later call joins the same run. Here a gateway with six simulated chargers is sent SIGTERM and restarted:

```text
$ dotnet Ohmline.Simulator.dll --chargers 6 --scenario reconnect-storm --duration 75
...
18:19:22 OHM-SIM-6486 reconnected, as asked, after 10 s
18:19:22 OHM-SIM-8472 reconnected, as asked, after 10 s
18:19:22 OHM-SIM-7326 reconnected, as asked, after 10 s
18:19:27 OHM-SIM-6775 reconnected, as asked, after 15 s
18:19:38 OHM-SIM-7241 reconnected, as asked, after 26 s
18:19:41 OHM-SIM-8701 reconnected, as asked, after 29 s
```

All six closed in one batch; the hints spread their return over 19 s.

> **Version note:** this gateway came back on the same host and port, the case section 12.10 describes: before Akka.NET 1.5.76 a peer could drop such a node's new incarnation ([#8995](https://github.com/akkadotnet/akka.net/pull/8995), [#8997](https://github.com/akkadotnet/akka.net/pull/8997)). It is one reason the sample pins 1.5.76.

> **Try it**
>
> ```bash
> git checkout ch21-s07
> git diff ch21-s06 ch21-s07 --stat
> git show ch21-s07:docs/runbooks/rolling-update.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `25 files changed, 931 insertions(+), 5 deletions(-)`, and the run reports 2,651 tests passing, among them `GatewayDrainTests`, where three test WebSockets each receive status 1012 and a hint between 5 and 30 s when the gateway's host stops.

## 21.8 Feature flags without breaking replay; blue/green done right

### A pilot that must not rewrite history

A **feature flag** switches behaviour without a release. Ohmline's pilot is a *dynamic idle fee*, which starts after half the tariff's grace period.

`Decide` may depend on anything the shell passes in, `Evolve` only on events (sections 7.4 and 7.5). A flag is therefore an input to `Decide`, and the event records the outcome: `SessionStarted` gains an optional `PricingModel` with two durable values, `standard` and `dynamic-idle-fee`:

```csharp
// File: src/Charging/Ohmline.Charging.Domain/Sessions/ChargingSession.cs @ ch21-s08
                start.PhaseCount,
                features.IsEnabled(ChargingFeatures.DynamicIdleFee)
                    ? PricingModel.DynamicIdleFee
                    : PricingModel.Standard)),
        };
        // ...
    /// <summary>
    /// The terms the session started with. A session stored before the phase count or the
    /// pricing model was recorded has none, and gets the assumed one: Evolve fills the gap,
    /// Decide never sees it. Never a feature flag: the event says what the flag decided.
    /// </summary>
    private static SessionTerms Terms(SessionStarted started) =>
        new(started.SessionId, started.SiteId, started.ConnectorId, started.TokenUid,
            started.Tariff, started.SpendCap)
        {
            PhaseCount = started.PhaseCount ?? SessionTerms.AssumedPhaseCount,
            PricingModel = started.PricingModel ?? PricingModel.Standard,
        };
```

Older sessions replay as `standard` (section 20.2).

### Evaluated in the shell, without waiting

Microsoft.FeatureManagement 4.8.0 evaluates flags asynchronously, and awaiting in an actor's handler would suspend the mailbox and break the consumer span (section 17.5). So the host evaluates them before the actor system starts and then every 10 s, and entities read the outcome synchronously, in a `DeciderActor` hook called only for commands, never during recovery:

```csharp
// File: src/Charging/Ohmline.Charging.Actors/Sessions/ChargingSessionActor.cs @ ch21-s08
    protected override DecisionContext ContextFor(
        SessionCommand command, DecisionContext context) =>
        command is StartSession ? context with { Features = _features.Current } : context;
```

Tracing a flag needs `telemetry.enabled` on it and the `Microsoft.FeatureManagement` activity source (Microsoft Learn, [".NET Feature Flag Management", "Telemetry"](https://learn.microsoft.com/en-us/azure/azure-app-configuration/feature-management-dotnet-reference#telemetry)).

> **Anti-pattern: feature flags evaluated during replay**
>
> A flag read in `Evolve`, in a recovery handler or in a projection makes history depend on today's configuration. Read it in the shell, pass it to `Decide`, and record the outcome in the event.

Flags are evaluated per node per refresh, so a percentage filter splits the fleet's *time*, not its drivers, and nodes may disagree for up to 10 s. Targeting a driver needs evaluation at the edge, the outcome carried in the command.

### Blue/green is a cut-over

**Blue/green deployment** runs the new release (green) beside the old (blue) and moves the load balancer: safe for a stateless service. Ohmline would have two clusters on one journal, each with a live actor for the same charge point. Both write sequence number n + 1, the unique index refuses the second, and that actor stops without answering (section 10.9): timing, not the rules, picks the winner. Without the index, the histories would interleave. An entity is consistent only because one place updates it (Helland, ["Life beyond Distributed Transactions"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf), CIDR 2007, section 2).

So never run two clusters on one journal at once (ADR 0017). For a MAJOR release, which cannot roll, blue/green is a cut-over with a short, announced write outage (`docs/runbooks/blue-green.md`):

```mermaid
sequenceDiagram
    participant Op as Operator
    participant In as Ingress
    participant B as Blue cluster
    participant G as Green cluster
    participant J as Journal
    Op->>G: apply overlay, nodes and gateway at 0 replicas
    Op->>In: chargers, /app/v1, operator API: 503 with Retry-After
    Op->>B: scale gateway, then nodes, to 0
    B->>J: last events, shards handed off, cluster left
    Op->>B: check no pod labelled akka-cluster=ohmline is left
    Op->>G: scale nodes, then gateway, up (label ohmline-green)
    G->>J: recover aggregates on first command
    Op->>In: traffic to green
```

Green's own discovery label and service name keep the clusters apart. Only what does not write aggregates may overlap: projections under a new version (section 20.9), Billing, and the gateway's connections.

> **Try it**
>
> ```bash
> git checkout ch21-s08
> git diff ch21-s07 ch21-s08 --stat
> git show ch21-s08:docs/adr/0017-never-two-writers.md
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff ends `38 files changed, 729 insertions(+), 42 deletions(-)`, and the run reports 2,661 tests passing. The golden files for `charging.session-started.v1` and the session snapshot now show `"pricingModel": "dynamic-idle-fee"`, while the corpus keeps the first shapes unchanged.

## 21.9 Release day, end to end

The release is four commits:

```text
$ git log --format='%h %s' ch21-s08..ch21-s09
a55fa7b docs: Chapter 21 in the tag index
4591cf5 chore(deploy): ohmline 1.0.0 to production
0aa829a chore(main): release 1.0.0
50fc3ca feat(charging): idle fee cap per tariff
```

The dashed steps need GitHub or Kubernetes, which the sample lacks:

```mermaid
flowchart LR
    F["feat(charging): idle fee cap"] --> PR["release PR: CHANGELOG, manifest 1.0.0"]
    PR -->|merge| T["tag v1.0.0"]
    T -.-> CI["ci.yml via workflow_call: tests, then images"]
    CI -.-> IMG["ghcr.io/snowse/ohmline/*:1.0.0"]
    IMG --> O["chore(deploy): prod overlay newTag 1.0.0"]
    O -.-> R["kubectl apply -k: migrator, then rolling update"]
```

**The feature.** `50fc3ca` lets a tariff cap the idle fee: `IdleFee(Money PricePerMinute, TimeSpan GracePeriod, Money? Cap = null)`. In section 8.3's charge, with ten idle minutes at USD 0.40, a USD 2.50 cap cuts the total from USD 16.59 to USD 15.09. The field is optional, so stored tariffs and sessions read as uncapped. The footer says `Release-As: 1.0.0`.

**The release PR.** `0aa829a`, written by hand, is what merging release-please's PR would commit. Its tag `v1.0.0` gives app version and image tag `1.0.0`.

**The deploy commit.** `4591cf5` sets the prod overlay's four `newTag` lines to `1.0.0`.

**Watching it.** Stop if a member is Unreachable for more than 20 s, a new pod is not ready after three minutes, p99 command latency exceeds 2 s for a minute, a `SerializationException` names a message 0.9.0 already had, or gateway connections are not back within two minutes (dashboards of section 18.7). Then run `kubectl rollout undo` for the node and gateway deployments, and revert the deploy commit.

Rolling back is mechanically safe: 0.9.0's tolerant reader (section 20.2) ignores the cap, but its nodes then price the idle fee without it. Strictly, the cap's reader should ship one release before any writer; in practice, publish no capped tariff while a 0.9.0 node is left.

> **Note:** the cap changed the public constructor of `IdleFee` in `Ohmline.Tariffs.Contracts`, one of the packages of section 21.1. Adding a positional parameter removes the old two-parameter constructor and `Deconstruct`, which is a breaking change for a compiled consumer. Here it rides on the move to 1.0.0; after it, with `PackageValidationBaselineVersion` set to `1.0.0` as ADR 0016 plans, `dotnet pack` should refuse the same change in a MINOR release. That check has not been run against the sample, because no baseline package exists.

> **Try it**
>
> ```bash
> git checkout ch21-s09
> git diff ch21-s08 ch21-s09 --stat
> git show v1.0.0 --stat
> git checkout v1.0.0
> dotnet publish src/Ohmline.Node -t:PublishContainer \
>   -p:ContainerArchiveOutputPath="$PWD/node-image.tar.gz"
> git checkout ch21-s09
> dotnet test --solution Ohmline.slnx
> ```
>
> The diff from `ch21-s08` is `20 files changed, 109 insertions(+), 25 deletions(-)` over four commits. At `v1.0.0` the publish prints `Building image 'ohmline/node' with tags '1.0.0' on top of base image 'mcr.microsoft.com/dotnet/aspnet:11.0'.`, and at `ch21-s09` the run reports 2,664 tests passing.

## 21.10 Upgrading the platform: Akka.NET 1.5 to 1.6

### Three lines, and what they must not change

At the time of writing (December 2026), Akka.NET 1.6 is in beta: 1.6.0 has not shipped, and the newest prerelease is 1.6.0-beta8. The sample's `main` stays on 1.5.76; the upgrade is tag `ch21-s10` on the branch `upgrade/akka-1.6`. Three version properties move together:

```diff
# git diff ch21-s09 ch21-s10 -- Directory.Packages.props
-    <AkkaVersion>1.5.76</AkkaVersion>
-    <AkkaPersistenceSqlVersion>1.5.73</AkkaPersistenceSqlVersion>
-    <AkkaManagementVersion>1.5.73</AkkaManagementVersion>
+    <AkkaVersion>1.6.0-beta5</AkkaVersion>
+    <AkkaPersistenceSqlVersion>1.6.0-beta5</AkkaPersistenceSqlVersion>
+    <AkkaManagementVersion>1.6.0-beta5</AkkaManagementVersion>
```

1.6 targets `net10.0`, which a `net11.0` project loads. With nothing else changed, all 2,664 tests passed on 1.6.0-beta5. That is necessary, not sufficient: tests run one version at a time, a rolling upgrade runs two and may roll back. The upgrade must change nothing in the journal, on the wire or in shard placement.

> **Version note:** 1.6.0-beta5 [shipped on 2026-11-04](https://www.nuget.org/packages/Akka/1.6.0-beta5), and the branch stays on it. Re-run this branch's tests against every later 1.6 build before merging; a beta may still change its defaults and its APIs. [1.6.0-beta6](https://github.com/akkadotnet/akka.net/releases/tag/1.6.0-beta6) already did: sharding's `state-store-mode` now defaults to `ddata`, and with remember-entities on, the store follows `remember-entities-store` ([#8905](https://github.com/akkadotnet/akka.net/pull/8905)). Ohmline sets both explicitly (sections 12.2 and 15.3), so the change passes it by, which is what pinning a default buys.

### Pinning what 1.6 would decide for you

Two 1.6 changes matter to a running cluster. Akka.NET's own serializers are now registered in code rather than in Akka.Remote's HOCON ([#8702](https://github.com/akkadotnet/akka.net/pull/8702)). The effective bindings agree today on both versions, but a later release may change that code, and after a rollback a 1.5 process that does not load Akka.Remote's configuration may be unable to read rows that 1.6 wrote with the `primitive` serializer. And `rebalance-absolute-limit` changes its default from 0 to 20, selecting a new rebalance algorithm ([#8445](https://github.com/akkadotnet/akka.net/pull/8445)); since the coordinator runs on the oldest node, it would switch at an unpredictable moment of the upgrade. `UpgradePins` writes the 1.5 behaviour down:

```csharp
// File: src/Ohmline.ActorShell/Clustering/UpgradePins.cs @ ch21-s10
    public const string Hocon = """
        akka.actor {
          serializers {
            primitive = "Akka.Remote.Serialization.PrimitiveSerializers, Akka.Remote"
            akka-misc = "Akka.Remote.Serialization.MiscMessageSerializer, Akka.Remote"
          }
          serialization-bindings {
            "System.String" = primitive
            "System.Int32" = primitive
            "System.Int64" = primitive
            "Akka.Actor.IActorRef, Akka" = akka-misc
            "Akka.Actor.Status+Success, Akka" = akka-misc
            "Akka.Actor.Status+Failure, Akka" = akka-misc
            "Akka.Actor.Identify, Akka" = akka-misc
            "Akka.Actor.ActorIdentity, Akka" = akka-misc
          }
        }
        akka.cluster.sharding.least-shard-allocation-strategy {
          rebalance-absolute-limit = 0
          rebalance-relative-limit = 0.1
        }
        """;
```

The pins must also *define* the two serializers, because 1.6's HOCON no longer does. `UpgradePinTests` passes on both versions, and the golden corpus (section 20.5) shows both reading the same bytes.

The TestKit's `IAsyncLifetime` change ([#8545](https://github.com/akkadotnet/akka.net/pull/8545)) was already [backported to 1.5.72](https://github.com/akkadotnet/akka.net/blob/v1.5/RELEASE_NOTES.md). 64-bit system UIDs stay off until no 1.5 node is left. The new **Artery** transport (`akka://`, port 25520) is experimental and [not wire-compatible with classic remoting](https://github.com/akkadotnet/akka.net/blob/dev/RELEASE_NOTES.md), so switching transports is never a rolling update: it is a MAJOR, deployed through section 21.8's cut-over.

### Unions and closed hierarchies with Akka.Serialization.V2

1.6 also brings `Akka.Serialization.V2`, a source-generated MessagePack serializer. Unlike 1.5's default serializer, which section 3.9 showed silently emptying a union, it round-trips a C# 15 union *as a field*:

```csharp
// File: learn/Ch21.SerializationV2.Tests/Authorizations.cs @ ch21-s10
public union Authorization(RfidCard, AppToken);
// ...
[AkkaSerializable(Manifest = "learn.charging-authorized.v1")]
public sealed record ChargingAuthorized(
    [property: AkkaField(0)] string SessionId,
    [property: AkkaField(1)] Authorization By) : IAuthorizationMessage;
// ...
[AkkaSerializer<IAuthorizationMessage>("learn-authorizations", 9199)]
public sealed partial class AuthorizationSerializer : AkkaSerializer
{
    public static partial SerializerDetails CreateSerializerDetails(ExtendedActorSystem system);
}
```

The manifest and field indexes are the wire contract; the id comes from Ohmline's reserved range (9105 to 9199).

V2 also supports C# 15's `closed` modifier: a field typed as a closed base is written as a union over that hierarchy's leaves, each under its own manifest. The serializer's protocol type must be an interface (`AKKASG033`), and every `[AkkaField]` belongs to a leaf, which is rebuilt from its own constructor. Section 3.4's positional `ChargerCommand(string ChargePointId)` breaks that second rule (`AKKASG026`), so the base declares the shared member abstract:

```csharp
// File: learn/Ch21.SerializationV2.Tests/ChargerCommands.cs @ ch21-s10
public closed record ChargerCommand : IChargerMessage
{
    public abstract string ChargePointId { get; init; }
}
// ...
[AkkaSerializable(Manifest = "learn.remote-stop.v1")]
public sealed record RemoteStop(
    [property: AkkaField(0)] string ChargePointId,
    [property: AkkaField(1)] string SessionId) : ChargerCommand;
// ...
[AkkaSerializable(Manifest = "learn.command-sent.v1")]
public sealed record CommandSent(
    [property: AkkaField(0)] string CorrelationId,
    [property: AkkaField(1)] ChargerCommand Command) : IChargerMessage;
```

Each leaf, sent alone or as a field, reads back as the same leaf.

> **Version note:** on 1.6.0-beta5 a union cannot be the message itself: `[AkkaSerializable]` on a union stops the build with `AKKASG051`, and a union not bound to V2 still goes to the default serializer and arrives empty, as in section 3.9. [1.6.0-beta6](https://github.com/akkadotnet/akka.net/pull/8908) accepts a top-level union under its own manifest. The house rule against telling a union stays until this branch moves to such a build and a test shows it.

The journal does not move to V2: a new serializer for a persisted type means a new id for new rows and the old one kept for old rows for ever (section 20.1). Ship the bump with the pins as an ordinary rolling release, then adopt each 1.6 default in a release of its own (`docs/upgrade-akka-1.6.md`).

> **Try it**
>
> ```bash
> git checkout ch21-s10
> git diff ch21-s09 ch21-s10 --stat -- . ':!*.lock.json'
> dotnet test --solution Ohmline.slnx
> ```
>
> Without lock files the diff ends `12 files changed, 447 insertions(+), 4 deletions(-)`; with its 40 lock files, `52 files changed, 6110 insertions(+), 4293 deletions(-)`. The run reports 2,680 tests passing on 1.6.0-beta5: the 2,664 of `ch21-s09` plus `UpgradePinTests`, `UnionFieldTests` and `ClosedHierarchyTests`.

## Summary

- A version is a promise about one public API, so services, contract packages, manifests and the client API each have their own; a service's MAJOR means "cannot roll", and an event never has one.
- Versions come from `v` tags through MinVer; Akka.NET gets `MAJOR.MINOR.PATCH` from the build, because the assembly version names only the major and a dotted pre-release stops the node.
- Commit messages record the kind of change, and a release PR turns them into a version, a changelog and a tag nobody types.
- Every tag stays buildable through lock files, locked restores, an audit beside the build rather than in it, and a weekly rebuild of every tag; each image carries exactly one version and runs as non-root.
- On Kubernetes, a surging Deployment, API discovery, a headless service that publishes not-ready pods and a lease-based split-brain resolver form the cluster, and a 35-second grace period holds a 30-second coordinated shutdown.
- During a rolling update, the app version steers new shards and pauses rebalancing, unknown messages are dropped rather than fatal, and the gateway drains connections with jitter and a reconnect hint.
- A feature flag is an input to `Decide` whose outcome the event records; blue/green on one journal is a cut-over, never an overlap.
- A platform upgrade pins whatever the new version would change on the wire, in the journal or in shard placement, and adopts new defaults later, one release at a time.

## DDD canon covered

Continuous Integration; Published Language; OHS; Ubiquitous Language; Event Sourcing (snapshots, upcasting); Functional core / actor shell; Split-brain resolver and the single-writer guarantee; Serialization strategy and serializer IDs; Idempotency and delivery semantics; Anti-pattern catalog.

## Exercises

1. **Reflect.** The sample tags images with the exact version only. Some teams also push a moving `1.0` tag. Weigh what an overlay that names `1.0` makes easier against what it makes impossible: reproducing an incident, rolling back to a known image, and knowing which app version a pod reports.
2. **Reflect.** `FeatureManagementFlags` evaluates flags per node every 10 s. Compare it with evaluating `DynamicIdleFee` at the HTTP edge per driver and carrying the outcome in `StartSession`: think about targeting, about who may set the outcome, and about what the event records in each case.
3. **Extend.** Starting from `ch21-s09`, set `PackageValidationBaselineVersion` to `1.0.0` in the four packable projects, as ADR 0016 plans. Add `Every_packable_project_names_its_baseline` to `PackagingTests`. To see the check work, pack `v1.0.0` into a local folder feed first, then add a parameter to a record in `Ohmline.Tariffs.Contracts` and expect `dotnet pack` to fail.
4. **Extend.** Starting from `ch21-s07`, make the gateway's readiness report unhealthy while `OpenConnections.Accepting` is false, so Kubernetes stops sending chargers to a draining pod before it closes them. Test it in `GatewayDrainTests`: after the host begins to stop, `/health/ready` no longer answers 200.
5. **Break it.** At `ch21-s08`, change `ChargingSessionActor.ContextFor` to pass `_features.Current` for every command. Run `ChargingSessionActorTests`: expect `Given_a_pilot_session_when_it_recovers_and_meters_then_no_flag_is_read` to fail, because the actor now reads the flags for a meter value and `UnreadableFlags` throws "Only a session that starts reads the flags."
6. **Break it.** At `ch21-s07`, raise `service-unbind.timeout` in `ShutdownBudget.Hocon` to `40s`. Expect `Every_phase_of_coordinated_shutdown_fits_in_the_host_s_shutdown_timeout` to fail with a worst case of 60 s, and explain which part of a gateway's shutdown Kubernetes would cut off.

## Further reading

- Eric Evans, [*Domain-Driven Design Reference*](https://www.domainlanguage.com/ddd/reference/) (2015; [PDF](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)). Continuous Integration (p. 5), Open-host Service (p. 35) and Published Language (p. 36), in their shortest form.
- Pat Helland, ["Life beyond Distributed Transactions: an Apostate's Opinion"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007), section 2, "Entities". Why one entity must have exactly one place that updates it.
- Tom Preston-Werner, [*Semantic Versioning 2.0.0*](https://semver.org/). The public-API rule (item 1) and the pre-release grammar (item 9) that Akka.NET's parser only half accepts.
- [*Conventional Commits 1.0.0*](https://www.conventionalcommits.org/en/v1.0.0/). The commit format release-please reads.
- Aaron Stannard, ["Akka.NET + Kubernetes: Everything You Need to Know"](https://petabridge.com/blog/akkadotnet-guide-to-kubernetes/) (Petabridge, 2025). Deployments over StatefulSets, cluster bootstrap and the headless service.
- Akka.NET, ["Split Brain Resolver"](https://getakka.net/articles/clustering/split-brain-resolver.html). Keep-majority, lease-majority and their timings.
- Pete Hodgson, ["Feature Toggles (aka Feature Flags)"](https://martinfowler.com/articles/feature-toggles.html) (martinfowler.com, last revised 2017). Kinds of flags ("Categories of toggles") and where to decide them ("Where to place your toggle").
- Akka.NET, [`BREAKING_CHANGES_V1.6.md`](https://github.com/akkadotnet/akka.net/blob/dev/BREAKING_CHANGES_V1.6.md). Every behaviour and wire change behind section 21.10.
