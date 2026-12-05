# GA update brief (2026-12-03)

The book and its sample move from .NET 11 RC3 to the released .NET 11, and to current library
versions. The author chose to **rewrite the sample's whole history**: every commit, all 175 tags
and all side branches were replayed with the new pins. The old history is kept as local refs
`refs/backup/pre-ga/*` in `sample/` and as `editorial/cleanup/sample-before-ga.bundle`.
Branches were pushed 2026-12-04 and tags 2026-12-05 (`editorial/code-notes/tag-history.md`). Tag names, commit messages, authors and dates are unchanged.

This file is the single source of facts for the manuscript edits. Do not state anything beyond
it without checking the sample (`git -C sample show <tag>:<path>`) or a primary source.

## 1. What changed in the sample, at every commit

| Item | Before | Now |
|---|---|---|
| .NET SDK (`global.json`) | `11.0.100-rc.3.26522.148`, `allowPrerelease: true` | `11.0.100` (GA, released 2026-11-10), `rollForward: latestFeature`, `allowPrerelease: false` |
| `Microsoft.AspNetCore.Mvc.Testing`, `Microsoft.AspNetCore.SignalR.Client`, `Microsoft.Extensions.Logging.Debug` | 11.0.0-rc.3.26522.148 | 11.0.0 |
| `Microsoft.Extensions.Http.Resilience`, `.ServiceDiscovery`, `.Diagnostics.Testing`, `.TimeProvider.Testing` | 10.11.0 | 11.0.1 |
| `Microsoft.Data.Sqlite` | 10.0.14 | 11.0.0 (brings SQLitePCLRaw 3.0.5; NuGet audit clean; the mobile core still builds with `IsAotCompatible` and zero warnings) |
| `Npgsql` | 10.0.3 | 11.0.0 |
| Aspire (`Aspire.Hosting.PostgreSQL`, `Aspire.Hosting.Testing`) | 13.6.4 | 17.0.1 |
| AppHost project | `<Project Sdk="Aspire.AppHost.Sdk/13.6.4">` with a `ProjectReference` per resource | `<Project Sdk="Microsoft.NET.Sdk">` with `PackageReference`s to `Aspire.Hosting.AppHost`, `Aspire.Hosting.Dotnet` and `Aspire.Hosting.PostgreSQL` (all 17.0.1, pinned in `Directory.Packages.props`); no `ProjectReference`s |
| AppHost code | `builder.AddProject<Projects.Ohmline_Node>(name, launchProfileName: null)` | `builder.AddDotnetProject(name, "../Ohmline.Node/Ohmline.Node.csproj", o => o.ExcludeLaunchProfile = true)`; the helper returns `IResourceBuilder<DotnetProjectResource>` (`using Aspire.Hosting.Dotnet;`). Without a launch-profile argument it is `AddDotnetProject("billing", "<path>")` |
| Aspire CLI | 13.6 | 17 (`aspire update --self`) |
| OpenTelemetry (all seven packages) | 1.20.1 | 1.21.0 |
| `xunit.v3` | 4.0.2 | 4.0.3 |
| `Testcontainers.PostgreSql`, `Testcontainers.XunitV3` | 4.16.0 | 4.17.0 |
| `CsCheck` | 5.0.1 | 5.0.2 |
| .NET MAUI (`Microsoft.Maui.Controls`) | 11.0.0-rc.2.26505.5 | 11.0.0, the `$(MauiVersion)` of workload set **11.0.100.1** (.NET for Android 37.2.31). MAUI 11.0.10 exists as a NuGet-only update; the sample follows the workload |
| Akka.NET core (`Akka`, `Akka.Hosting`, `Akka.Cluster.Hosting`, `Akka.Persistence.Hosting`, `Akka.Persistence.Query.InMemory`, `Akka.Hosting.TestKit`, `Akka.TestKit.Xunit`, `Akka.Persistence.TestKit.Xunit`) | 1.5.73 via `$(AkkaVersion)` | **1.5.76** via `$(AkkaVersion)` |
| `Akka.Persistence.Sql.Hosting` | 1.5.73 via `$(AkkaVersion)` | 1.5.73 via a new `$(AkkaPersistenceSqlVersion)` (no newer 1.5 release exists) |
| `Akka.Management`, `Akka.Discovery.KubernetesApi`, `Akka.Coordination.KubernetesApi` | 1.5.73 via `$(AkkaVersion)` | 1.5.73 via a new `$(AkkaManagementVersion)` (no newer 1.5 release exists) |
| Branch `upgrade/akka-1.6` (tag `ch21-s10`) | `AkkaVersion` 1.6.0-beta5 | all three properties 1.6.0-beta5; `docs/upgrade-akka-1.6.md` now says "three lines" and "from 1.5.76" |
| Container base image chosen by SDK publishing | `mcr.microsoft.com/dotnet/aspnet:11.0.0-rc.3` | `mcr.microsoft.com/dotnet/aspnet:11.0` (the floating tag the GA SDK picks) |
| Unchanged | | Shouldly 4.3.0, MinVer 8.0.0, dbup-postgresql 7.0.1, Microsoft.FeatureManagement.AspNetCore 4.8.0, CommunityToolkit.Mvvm 8.4.2, Petabridge.Cmd 1.5.2, Akka.Analyzers 0.3.3 |

`Directory.Packages.props` now opens with:

```xml
<AkkaVersion>1.5.76</AkkaVersion>
<AkkaPersistenceSqlVersion>1.5.73</AkkaPersistenceSqlVersion>
<AkkaManagementVersion>1.5.73</AkkaManagementVersion>
```

(each plugin property appears from the tag where its first package arrives: `ch10-s07` for
Persistence.Sql, `ch21-s06` for Management) and its Akka comment reads "Akka.NET's core packages
share $(AkkaVersion). Akka.Persistence.Sql and Akka.Management ship on their own schedules, so
each has a property of its own (section 21.10)." **The old claim "every `Akka.*` package uses one
property, so an Akka.NET upgrade is a one-line change" is no longer true anywhere.**

Verified at the tip of `main` on the GA SDK: `dotnet build Ohmline.slnx -warnaserror` and
`dotnet build mobile/Ohmline.Mobile.slnx -warnaserror` give 0 warnings and 0 errors, and
`dotnet test --solution Ohmline.slnx` passes 2,664 of 2,664 (the same count as before), including
the Integration and System traits on rootless Podman. Every tag is being re-verified; test counts
are expected to be unchanged, so leave quoted test counts alone unless this brief says otherwise.
Quoted `git diff --stat` lines and the four affected listings have already been corrected by the
lead editor: do not change any `N files changed` string.

## 2. Behaviour changes and new guidance to reflect in the text

**.NET 11 GA.** C# 15 (unions, `closed`, extension members) and System.Text.Json behave exactly as
on RC3: the learning tests (74 in `Ch03.LanguageLab.Tests`) pass and the `DEMO_COMPILE_ERRORS`
diagnostics are the same (CS0029, CS8121, CS8509, CS8655, CS9381, CS9382, CS9384, SYSLIB1227).
Version notes that say "on RC3" become "on .NET 11 (SDK 11.0.100)"; keep the substance. Remove
"release candidate", "go-live", "RC3", "rc.2" wording unless it is describing history.
Sources: https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-15 ,
https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/sdk .

- `dotnet test` on MTP: without the `global.json` `test.runner` setting the GA SDK still fails the
  same way. GA adds `dotnet new xunit --xunit-version v3`, but that template generates
  `xunit.v3.mtp-v2` 3.2.2, older than the sample's 4.x, so the advice to install `xunit.v3.templates`
  stands. New in GA: the `DOTNET_TEST_RUNNER` environment variable, `--timeout`, `--maximum-failed-tests`.
- SDK container publishing on GA picks `aspnet:11.0`; it can build multi-arch images with Podman,
  and `SOURCE_DATE_EPOCH` gives reproducible digests (sdk what's-new page above).
- OpenTelemetry 1.21.0: the SDK now processes sources enabled through
  `services.AddTracing(b => b.AddConfiguration(section))`, but `DisableTracing` rules still do not stop
  SDK export: all five `AddTracingTests` pass unchanged on 1.21.0. ADR 0013's condition is half met
  (enabling works, disabling does not). 1.22.0-rc.1 changes `ExportProcessorType.Simple` to export on a
  processor thread (tests would need `ForceFlush`); the sample stays on 1.21.0.
  Source: https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/RELEASENOTES.md
- ASP.NET Core 11 emits the HTTP semantic-convention tags on its own activity; the instrumentation
  package skips duplicates (optional mention in 17.2):
  https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/11/http-activity-otel-semconv
- MAUI: the XAML incremental hot reload CS0200 bug was found on rc.2; no MAUI 11.0.0 or 11.0.10
  release note says it is fixed, so `mobile/Directory.Build.props` still turns it off. Minimum
  Android API stays 24.
- Aspire 17: `Aspire.AppHost.Sdk` is obsolete (ASPIRE012), `AddProject<T>` is obsolete (CS0618,
  "Use AddDotnetProject(name, path) from the Aspire.Hosting.Dotnet package instead"), only the latest
  Aspire release is supported and 13.6's support ended 2026-11-18, minimum .NET is 10, the default
  PostgreSQL image is now 18.6 (the sample pins `WithImageTag("19")` since the GA edition's third pass). The §16.9 system
  test still uses `DistributedApplicationTestingBuilder.CreateAsync<Projects.Ohmline_AppHost>()`
  unchanged. Sources: https://aspire.dev/whats-new/aspire-17/ ,
  https://github.com/microsoft/aspire/releases/tag/v17.0.0 , https://aspire.dev/support/

**Akka.NET 1.5.74 – 1.5.76** (sources: https://github.com/akkadotnet/akka.net/releases/tag/1.5.74 ,
.../1.5.75 , .../1.5.76):

1. **13.3 version note is now wrong.** 1.5.74 backported #8886: `Dispose()` on the shared
   `system.Materializer()` is ignored on 1.5 too. Rewrite as "Up to Akka.NET 1.5.73 … since 1.5.74
   (and in 1.6) …". The sample never disposes it either way.
2. **11.6 "A rejected write" and its Exercise 6 are now wrong.** The book says Akka.NET calls
   `OnPersistRejected` and then still runs `PersistAll`'s completion callback. 1.5.75 fixed that
   (#8950, fixing #8948): the callback no longer runs when the journal rejects the batch; the
   release notes call it a defect present since 1.5.57. Describe it as a defect in 1.5.57–1.5.74 that
   the sample's "answer once, from whichever callback comes first" design tolerated, and that the
   design is still right. Read the sample's `PersistenceFailureTests` (and the shell code) at the
   chapter's tags before rewriting, and make the text match what the code does on 1.5.76 (the tests
   pass on 1.5.76). Exercise 6's expected outcome must match 1.5.76: with the fix, removing the
   rejection reply means no reply arrives at all and the test fails with an ask timeout instead of
   receiving `CommandAccepted` — check this against the code before you state it, and phrase it
   carefully if you cannot be sure.
3. **21.6 "Downing with a lease"** says "at most one side stays up". 1.5.76 (#9003) closes a hole:
   a node that froze or paused could take the released lease and run on as a cluster of one that new
   nodes could join. The fix adds `akka.cluster.split-brain-resolver.down-self-when-quarantined-by-member`,
   on by default. Add a version note naming 1.5.76 as the minimum for the guarantee.
4. **Restarting on the same host:port** (12.10, 12.11 or 21.7 — wherever the fixed-port local cluster
   or restarts are discussed): before 1.5.76 a node restarting on the same host:port could lose its
   new incarnation. 1.5.76 publishes `MemberRemoved` before the new member's event (#8995) and the
   DistributedData replicator keys members by `UniqueAddress` (#8997), which matters for the
   sample's DData sharding state and remember-entities stores. One sentence as a reason the sample
   pins 1.5.76 is enough.
5. **15.3 Akka.Reminders sidebar**: 1.5.76 adds `ReminderRetryPolicy.UntilAcknowledged` on
   `ScheduleSingleReminderAsync` (a new `retry_policy` column; every scheduler-capable node must be
   upgraded before anyone uses it). Add Petabridge's launch post to Chapter 15's Further reading:
   Petabridge, "Akka.Reminders v1" (2026-11-17), https://petabridge.com/blog/akka-reminders-v1/ — it
   frames Reminders as fixing three limits of `IWithTimers` (they live only while the actor does, run
   on fixed intervals only, and deliver at most once with no retry) and recommends keeping
   `autoInitialize` off in production and applying the SQL scripts by hand.
6. **21.10**: 1.6.0-beta6 changed sharding defaults (#8905: `state-store-mode` defaults to `ddata`;
   with remember-entities on, the store follows `remember-entities-store`). The sample sets both
   explicitly (12.2, 15.3), so it is unaffected: a one-line example of why pinning defaults pays.
   Source: https://github.com/akkadotnet/akka.net/releases/tag/1.6.0-beta6 . 1.6.0 stable has not
   shipped (newest prerelease 1.6.0-beta8); the branch stays on beta5.
7. Optional (12.5, ask timeouts): Petabridge, "Expiring Messages" (2026-09-29),
   https://petabridge.com/blog/akkadotnet-expiring-messages/
8. Phobos is still 2.12.1 (17.9 stays accurate). Akka.Analyzers has no release after 0.3.3.

## 3. Rules for editors

- Follow `editorial/style-guide.md` (voice, no hype, short paragraphs, version notes as
  `> **Version note:** …`). Read the paragraphs around each edit; keep edits minimal and local.
- Only edit the files you were assigned. Never edit `book/98-references.md`, the sample, or any
  `N files changed` string.
- Every new external link or attributed claim you add must also get an entry in that chapter's
  ledger `editorial/references/<chapter-file-stem>.json` (same fields as the existing entries:
  `id` continuing the numbering, `section`, `kind`, `text` = the exact sentence fragment from the
  book, `author`, `title`, `edition`, `url`, `locator`, `verification`, `evidence`, `action`).
  Fetch the source to confirm the claim before writing `verification` and `evidence`.
- When an existing ledger entry's `text` quotes a sentence you changed, update its `text` to the
  new wording (and its `edition`/`url` if it pointed at a version that changed).
- Where text quotes a listing (`File: … @ tag`), check it with `git -C sample show <tag>:<path>`.
- Finish by grepping your files for `rc\.3|RC3|rc\.2|release candidate|go-live|13\.6|1\.5\.73|1\.20\.1|10\.11\.0|10\.0\.14|AddProject<|Aspire\.AppHost\.Sdk|one-line`
  and justify each remaining hit (e.g. historical statements, Persistence.Sql/Management really
  being 1.5.73, section numbers like "13.6").
