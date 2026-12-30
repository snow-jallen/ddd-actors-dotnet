# Interlude F. Shipping It

It is the Wednesday of week 15, two days before the final, where your team demos a signed release build on a physical phone. The driver prototype has run on every phone in the room, always from the IDE, in Debug, signed with a key the SDK made on someone's laptop. Someone builds Release the night before and installs it with `adb`. It installs, and then *Find a charger* spins for ever, because the Release package has no `INTERNET` permission: Debug had been adding it quietly all term.

The same evening, the course's Azure sponsorship balance is lower than expected: the Interlude D cluster ran through the Thanksgiving break, and the subscription has no Cost analysis to say which resource spent it.

Both problems have one cure: treat shipping as engineering. A release build is a different program, a signing key is an identity, a version only goes up, and a credit balance is telemetry that arrives late, so you predict it.

> **In this interlude you will:**
>
> - Build a Release APK and App Bundle, and name what trimming, ReadyToRun and R8 changed.
> - Sign them with an upload key whose path and passwords come from the environment, and verify the signature with `apksigner`.
> - Derive `versionName` and `versionCode` from MinVer, and refuse to sign a pre-release.
> - Install the signed APK on a physical phone with `adb`, check what the emulator could not show, and weigh the optional Play internal track.
> - Estimate a month of your team's Azure stack from retail prices, and follow it on a sponsorship without Cost Management.
> - Choose cost cuts and state what each costs you operationally.

> **Starting point:** tag `int-f`. The code is a standalone MAUI head in `learn/IntF.Shipping/` with its own `IntF.slnx`; it does not depend on the chapter tags around it. It needs the `maui-android` workload, an Android SDK and a JDK (see the front matter).
>
> ```bash
> git checkout int-f
> dotnet build learn/IntF.Shipping/IntF.slnx -warnaserror
> ```

## F.1 What a release build changes

Release is optimized for the phone, and the toolchain rewrites the app. `dotnet msbuild -getProperty:...` on the head shows its values:

| Property | Release value | Effect |
|---|---|---|
| runtime | CoreCLR | The .NET 11 default; Mono is rejected (NETSDK1242) |
| `PublishTrimmed`, `TrimMode` | `true`, `partial` | Removes unused framework code, not yours |
| `PublishReadyToRun` | `true` | Precompiles IL; the JIT handles the rest |
| `RuntimeIdentifiers` | `android-arm64;android-x64` | Native code for two ABIs |
| `DebugSymbols` | `false` | Not debuggable |
| `AndroidLinkTool` | empty | R8, the Java shrinker, is off |

Release uses composite ReadyToRun with MAUI's startup profiles ([runtimes and compilation](https://learn.microsoft.com/en-us/dotnet/maui/deployment/runtimes-compilation)); full NativeAOT (`PublishAot`) is still experimental for Android ([build properties](https://learn.microsoft.com/en-us/dotnet/android/building-apps/build-properties)), and section 19.10 explains why the driver app avoids it.

**Trimming** keeps what it sees referenced, and reflection hides references, so a reflection-based serializer can lose framework members it needs at run time; section 19.2 generates serializers at compile time partly for that reason. The publish warns: `Optimizing assemblies for size may change the behavior of the app. Be sure to test after publishing.`

**R8** does for Java bytecode (DEX) what the trimmer does for IL. From February 2027, Google Play expects at least 25% optimization, shrinking and obfuscation in apps with more than 10 MB of DEX ([MAUI's Play guide](https://learn.microsoft.com/en-us/dotnet/maui/android/deployment/publish-google-play)). This one-page app has 17.6 MB without R8, so the head turns it on:

```xml
<!-- File: learn/IntF.Shipping/IntF.Shipping.App/IntF.Shipping.App.csproj @ int-f -->
  <PropertyGroup Condition="'$(Configuration)' == 'Release'">
    <AndroidLinkTool>r8</AndroidLinkTool>
  </PropertyGroup>
```

With it, `classes.dex` fell to 5.2 MB and the default build's APK from 27.8 MB to 23.4 MB. R8 renames private Java members and writes `mapping.txt`; keep it with each release, together with the `.pdb` files that stay in `bin/`. Without them, a Release crash report has no line numbers.

Debug also adds things. A debuggable package [gets the `INTERNET` permission automatically](https://learn.microsoft.com/en-us/dotnet/android/building-apps/build-properties#debugsymbols); this head's manifest declares none:

```text
$ aapt2 dump permissions bin/Debug/net11.0-android/example.ohmline.shipping-Signed.apk
package: example.ohmline.shipping
uses-permission: name='android.permission.INTERNET'
...
$ aapt2 dump permissions bin/Release/net11.0-android/publish/example.ohmline.shipping-Signed.apk
package: example.ohmline.shipping
permission: example.ohmline.shipping.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
...
```

Ohmline's head declares `INTERNET` (section 19.4), and its plain-HTTP exception exists only `#if DEBUG`. Test the signed Release package on your demo phone (F.4); this one was built and inspected, not run.

## F.2 Signing an Android build

Android installs only signed packages and accepts an update only if it carries the installed app's key ([*Sign your app*](https://developer.android.com/studio/publish/app-signing)). The SDK's debug key is insecure by design, and stores refuse it. The key is the app's identity.

With **Play App Signing**, required for new apps on Google Play, that identity has two keys. You sign uploads with an **upload key**; Google re-signs what it delivers with an **app signing key** it holds. A lost upload key can be reset in Play Console; a lost app signing key could not be.

```mermaid
flowchart LR
    CI["dotnet publish"] -->|upload key| AAB["App Bundle"]
    AAB --> Play["Google Play"]
    Play -->|app signing key| Phone["Driver's phone"]
    CI -->|upload key| APK["APK"]
    APK -->|adb install| Demo["Your demo phone"]
```

On the sideloading path (F.4), your upload key's signature reaches the phone unchanged.

Create the key once, outside the clone, and back up the file and password together:

```bash
mkdir -p ~/keys
keytool -genkeypair -v -keystore ~/keys/ohmline-upload.keystore -alias ohmline-upload \
  -keyalg RSA -keysize 4096 -validity 10000
```

The default PKCS12 keystore uses one password for the store and the key. Google asks for at least 25 years of validity, ending after 22 October 2033; 10,000 days is about 27 years.

The project needs four values and holds none of them. `Signing.targets` reads them from environment variables, which you export in a shell and CI sets from its secret store:

```xml
<!-- File: learn/IntF.Shipping/IntF.Shipping.App/Signing.targets @ int-f -->
  <PropertyGroup Condition="'$(OHMLINE_UPLOAD_KEYSTORE)' != ''">
    <AndroidKeyStore>true</AndroidKeyStore>
    <AndroidSigningKeyStore>$(OHMLINE_UPLOAD_KEYSTORE)</AndroidSigningKeyStore>
    <AndroidSigningKeyAlias>$(OHMLINE_UPLOAD_KEY_ALIAS)</AndroidSigningKeyAlias>
    <!-- env: makes the signing step read the variable itself, so the password is not a
         property value that a log or a binlog records. -->
    <AndroidSigningStorePass>env:OHMLINE_UPLOAD_STORE_PASS</AndroidSigningStorePass>
    <AndroidSigningKeyPass>env:OHMLINE_UPLOAD_KEY_PASS</AndroidSigningKeyPass>
    <!--
      One format per signed build: the bundle for the store, unless the command line asks for
      apk to sideload. With both, .NET for Android 37.2.31 makes the APK from the bundle with
      bundletool and puts both passwords on its command line, where a binlog records them.
    -->
    <AndroidPackageFormats Condition="'$(AndroidPackageFormats)' == ''">aab</AndroidPackageFormats>
  </PropertyGroup>
```

MSBuild sees environment variables as properties, and `env:` hands the signing tool a variable's name instead of a password. Without `OHMLINE_UPLOAD_KEYSTORE` the build stays debug-signed, so anyone can still build Release. A target in the same file fails the build if the keystore is missing.

> **Version note:** the documentation says `env:` is unsupported for `aab`. With .NET for Android 37.2.31, `aab`-only and `apk`-only builds signed this way worked and left no password in a replayed binlog; the default `aab;apk` logged `--ks-pass pass:<password>` from `bundletool build-apks`. Re-test after SDK updates.

**APK or AAB.** An APK installs as it is; Play requires an App Bundle and builds per-device APKs from it. In CI, keep the keystore as a base64 secret, decode it into the runner's temporary folder, and delete it afterwards. The sample's `.gitignore` covers `*.pfx` but not `*.keystore` or `*.jks`, so `learn/IntF.Shipping/.gitignore` adds them; copy those lines into your team's repository.

> **Try it**
>
> ```bash
> git checkout int-f
> cd learn/IntF.Shipping/IntF.Shipping.App
> export OHMLINE_UPLOAD_KEYSTORE=~/keys/ohmline-upload.keystore
> export OHMLINE_UPLOAD_KEY_ALIAS=ohmline-upload
> read -rs OHMLINE_UPLOAD_STORE_PASS && export OHMLINE_UPLOAD_STORE_PASS
> export OHMLINE_UPLOAD_KEY_PASS="$OHMLINE_UPLOAD_STORE_PASS"
> dotnet publish -f net11.0-android -c Release -p:MinVerVersionOverride=1.4.2 \
>   -p:AndroidPackageFormats=apk
> $ANDROID_HOME/build-tools/37.0.0/apksigner verify --print-certs \
>   bin/Release/net11.0-android/publish/example.ohmline.shipping-Signed.apk
> ```
>
> F.3 explains the override. The publish reports no warnings, and `apksigner` prints your certificate rather than `CN=Android Debug` (newer JDKs first print four `WARNING: A restricted method` lines):
>
> ```text
> V3.0 Signer: certificate DN: CN=Ohmline Shipping (throwaway), O=Example, C=US
> V3.0 Signer: certificate SHA-256 digest: a19a7389b8e3a810577cca6c712001b398610a60ebb95ed59f...
> ...
> ```
>
> `apksigner verify --verbose` adds that the v2 and v3 schemes verified. Without `-p:AndroidPackageFormats=apk` you get the bundle, and `jarsigner -verify` on `example.ohmline.shipping-Signed.aab` prints `jar verified.`

## F.3 Versions a store understands

Android reads two numbers from the manifest ([*Version your app*](https://developer.android.com/studio/publish/versioning)). `versionName` is a string for people. `versionCode` is a positive integer that blocks downgrades; Google Play accepts each value once, up to 2,100,000,000. MAUI's `ApplicationDisplayVersion` becomes `versionName` and `ApplicationVersion` becomes `versionCode`. The template's `1.0` and `1` are the hand-typed version that section 21.2 removed from the server.

The release already has a version: the `vX.Y.Z` tag that release-please creates (section 21.3) and MinVer reads. The head derives both numbers from it, as `Directory.Build.targets` derives `OhmlineAppVersion`, with `versionCode = MAJOR * 1,000,000 + MINOR * 1,000 + PATCH`, which grows with every release and reads back by eye:

```xml
<!-- File: learn/IntF.Shipping/IntF.Shipping.App/StoreVersion.targets @ int-f -->
  <Target Name="OhmlineStoreVersion"
          DependsOnTargets="MinVer"
          BeforeTargets="_GetAndroidPackageName">
    <PropertyGroup>
      <_Release>$(MinVerMajor).$(MinVerMinor).$(MinVerPatch)</_Release>
      <_MajorPart>$([MSBuild]::Multiply($(MinVerMajor), 1000000))</_MajorPart>
      <_MinorPart>$([MSBuild]::Multiply($(MinVerMinor), 1000))</_MinorPart>
      <ApplicationVersion>$([MSBuild]::Add($(_MajorPart), $(_MinorPart)))</ApplicationVersion>
      <ApplicationVersion
        >$([MSBuild]::Add($(ApplicationVersion), $(MinVerPatch)))</ApplicationVersion>
      <ApplicationDisplayVersion>$(_Release)</ApplicationDisplayVersion>
      <ApplicationDisplayVersion Condition="'$(MinVerPreRelease)' != ''"
        >$(_Release)-$(MinVerPreRelease)</ApplicationDisplayVersion>
    </PropertyGroup>
    <!-- ... -->
    <Error Condition="'$(AndroidKeyStore)' == 'true' and '$(MinVerPreRelease)' != ''"
           Text="$(MinVerVersion) is a pre-release, and only a release is signed for the store." />
```

It is a target because MinVer's properties exist only after MinVer runs (section 21.2), and it runs early because the Android targets copy both values in `_GetAndroidPackageName`; with `AfterTargets="MinVer"` the `versionCode` came out empty. That underscore name is an SDK internal, so re-check the manifest after SDK updates. The file also sets `MinVerMinimumMajorMinor` to `1.0`: with no tag, MinVer says `0.0.0-alpha.0.N`, and a code of 0 is invalid.

A pre-release such as `1.0.1-alpha.0.2` shares its code with the release after it, so the `Error` refuses to sign one: every store build is a tag from a merged release PR.

```text
$ dotnet msbuild IntF.Shipping.App.csproj -p:TargetFramework=net11.0-android \
    -t:OhmlineStoreVersion -p:MinVerVersionOverride=1.4.2 \
    -getProperty:ApplicationDisplayVersion -getProperty:ApplicationVersion
{
  "Properties": {
    "ApplicationDisplayVersion": "1.4.2",
    "ApplicationVersion": "1004002"
  }
}
```

`2.10.0` gives `2010000`, and `1.0.1-alpha.0.2` gives `1000001`. `aapt2 dump badging` on the signed APK shows `versionCode='1004002' versionName='1.4.2'`. With no `v` tag behind the checkout, as at `int-f`, a signed publish without the override stops:

```text
$ dotnet publish -f net11.0-android -c Release
... StoreVersion.targets(39,5): error : 1.0.0-alpha.0.175 is a pre-release, and only a
  release is signed for the store.
```

The height, 175 here, depends on your checkout.

## F.4 Distribution: testing tracks and sideloading

In this course the baseline is **sideloading**: the final demo runs your upload-signed APK on a physical Android phone. Google Play is optional.

### Installing the release build on a phone

Tap **Build number** seven times under **About phone** to unlock **Developer options**, turn on **USB debugging**, connect the cable and trust the computer ([MAUI device setup](https://learn.microsoft.com/en-us/dotnet/maui/android/device/setup); Linux also needs [udev rules](https://developer.android.com/studio/run/device)). Then, from `IntF.Shipping.App`:

```bash
adb devices -l
adb -d shell pm uninstall example.ohmline.shipping
adb -d install -r bin/Release/net11.0-android/publish/example.ohmline.shipping-Signed.apk
```

The phone should show as `device`. A `-d` before the command picks the hardware device when an emulator also runs; after `install` it would allow a downgrade ([adb](https://developer.android.com/tools/adb)). Uninstall a debug-signed copy first: Android refuses an update signed with another key. With no phone attached, these commands were checked, not run.

A phone can also open a downloaded APK once you allow **Install unknown apps** ([alternatives](https://developer.android.com/distribute/marketing-tools/alternative-distribution)), but prefer `adb`. Google's [developer verification](https://developer.android.com/developer-verification) "will be expanded globally for all apps on certified Android devices in 2027", and its [FAQ](https://developer.android.com/developer-verification/guides/faq) exempts ADB installs. Once it reaches your phone, a downloaded unregistered APK needs a one-time advanced flow with a one-day wait, or a free limited distribution account.

### What the phone tests that the emulator did not

Install on the phone a week before the final and check:

- **Architecture.** The emulator ran the `android-x64` code; a phone runs `android-arm64`.
- **Network.** A phone cannot reach `10.0.2.2` (Interlude E), and Android blocks plain HTTP from API 28 ([network security](https://developer.android.com/privacy-and-security/security-config)): use your AKS endpoint over HTTPS, on Wi-Fi and mobile data.
- **Location.** The real permission prompt, a denial, location off, real GPS instead of `geo fix`.
- **Release-only failures.** F.1's missing `INTERNET`, and what trimming or R8 removed; `adb logcat` shows the crash.
- **The room.** A cold start, battery saver, a cable, and a second phone with the APK installed.

None of this was observed on a device here.

### Optional: a Play internal testing track

Play needs your own developer account: a one-time $25 fee (per the verification FAQ), identity verification and, for new personal accounts, proof of a real Android device ([MAUI's Play guide](https://learn.microsoft.com/en-us/dotnet/maui/android/deployment/publish-google-play)). An internal test reaches up to 100 testers within minutes; a new personal account needs a 14-day closed test before production ([testing tracks](https://support.google.com/googleplay/android-developer/answer/9845334)). Nothing here was uploaded, and these policies change.

**Reviewers check more than the binary.** Every app completes a **Data safety** form and links a privacy policy ([User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311)). *Find a charger* uses location (Interlude E), which is sensitive: declare it, show a prominent disclosure before the system prompt, and collect it only while the screen is open.

## F.5 Reading the cloud bill

Your team's resources run on the course's **Azure Sponsorship** subscription, which Cost Management does not cover. [*Understand Cost Management data*](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-cost-mgt-data) lists *Microsoft Azure Sponsorship* (MS-AZR-0036P) among unsupported offers, and the [Cost analysis quickstart](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/quick-acm-cost-analysis) says Cost Management "isn't available for classic Cloud Solution Provider and sponsorship subscriptions". Cost analysis, budgets, exports and the cost APIs all belong to it; Learn names no exception.

### Where the numbers are

The [Azure Sponsorships portal](https://www.microsoftazuresponsorships.com/) has **Check Your Balance** and **Usage Details** pages. It signs in with the account the sponsorship was issued to; if that is not yours, ask its holder for your resource groups' usage weekly. Their contents were not observed here. The [offer terms](https://azure.microsoft.com/en-us/pricing/offers/ms-azr-0036p/) say usage draws the credit at standard pay-as-you-go rates, that "Tiered pricing does not apply to sponsorship", and that at the usage cap or end date the subscription converts to pay-as-you-go.

### Estimating before you spend

The public price list is therefore your rate card. The [pricing calculator](https://azure.microsoft.com/pricing/calculator/) builds a shareable estimate, and the [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices) needs no sign-in:

```text
$ curl -sG https://prices.azure.com/api/retail/prices --data-urlencode \
    "\$filter=armRegionName eq 'westus3' and armSkuName eq 'Standard_D2s_v5'" \
  | jq -r '.Items[] | select(.type == "Consumption")
      | select(.productName == "Virtual Machines Dsv5 Series")
      | "\(.meterName): $\(.retailPrice) per \(.unitOfMeasure)"'
D2s v5: $0.096 per 1 Hour
D2s v5 Low Priority: $0.0192 per 1 Hour
D2s v5 Spot: $0.017798 per 1 Hour
```

The table estimates one team's stack, each team running its own cluster, as Interlude D builds it plus a PostgreSQL Flexible Server. Prices are West US 3 retail in USD from that API on 2026-12-04, for a 730-hour month and for one where node and database run 220 hours (weekdays 08–18):

| Line (estimate) | Unit price | Always on | Weekdays |
|---|---|---|---|
| AKS control plane, Free tier | $0 | $0.00 | $0.00 |
| 1 × `Standard_D2s_v5` node | $0.096/h | $70.08 | $21.12 |
| Its P10 OS disk, 128 GiB | $17.92/mo | $17.92 | $17.92 |
| Standard load balancer + IP | $0.025/h + $0.005/h | $21.90 | $21.90 |
| PostgreSQL B1ms + 32 GB | $0.017/h + $0.115/GB | $16.09 | $7.42 |
| ACR Basic | $0.1666/day | $5.07 | $5.07 |
| Logs, 4 GB ingested | first 5 GB free | $0.00 | $0.00 |
| Key Vault, 50,000 operations | $0.03/10,000 | $0.15 | $0.15 |
| Egress under 100 GB | first 100 GB free | $0.00 | $0.00 |
| **Total** | | **$131.21** | **$73.58** |

That is about $4.31 or $2.42 a day, the rate to compare with the balance. Nodes dominate, with what they drag along: the D2s v5 has no local disk for an ephemeral OS disk, so AKS gives it a managed P10 ([AKS storage](https://learn.microsoft.com/en-us/azure/aks/concepts-storage)), and a second node adds $88.00 a month. Logs bill $2.30 per GB after 5 GB ([Azure Monitor costs](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/cost-logs)).

Check three assumptions against your first weeks of usage. The flat-rate clause may remove the free tiers, making logs $9.20 and egress, which includes every response to a phone, $0.087 per GB. The weekday column assumes the disk, load balancer and IP bill while stopped. And an unexplained AKS meter, `FreeTierInfrastructureCost` at $0.05 an hour since 2026-10-01, would add $36.50 a month.

### Attributing spend and raising alerts

An AKS cluster spends in two resource groups: yours, and the **node resource group**, by default `MC_<resource group>_<cluster>_<region>`, holding the scale set, disks, load balancer and IP ([AKS FAQ](https://learn.microsoft.com/en-us/azure/aks/faq)). With one resource group per team, every usage line names its team. Tags (`team`, `env`) add detail: `az aks update --tags` replaces the whole set and reaches the node resource group's load balancer and IP, while node pools take `--nodepool-tags` ([AKS tags](https://learn.microsoft.com/en-us/azure/aks/use-tags)).

No budget will email you at 80%, so name who reads the balance each week. An Azure Monitor [activity log alert](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-create-activity-log-alert-rule) on your resource groups can report an administrative operation such as creating a disk: it watches events, not dollars, but a forgotten cluster shows up that day.

## F.6 Cutting the bill without cutting corners

Every cut trades money for something operational; name the trade in your report.

**Stop what nobody uses.** `az aks stop` deallocates the control plane and nodes and keeps the cluster's state for up to 12 months ([stop and start](https://learn.microsoft.com/en-us/azure/aks/start-stop-cluster)). The price: 15–30 minutes before a restart, no guaranteed capacity, a possibly new API server IP, and deleted standalone pods. A PostgreSQL server restarts itself after seven days stopped ([stop a server](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/how-to-stop-server)).

```bash
az aks stop --name "$AKS" --resource-group "$RG"
az postgres flexible-server stop --resource-group "$RG" --name "$PG"
```

**Right-size nodes.** B-series VMs are not supported in system node pools ([system pools](https://learn.microsoft.com/en-us/azure/aks/use-system-pools)), but a `Standard_D2as_v5` costs $0.086 an hour against $0.096. The price is headroom: during a rolling update, old and new pods run side by side (section 21.7) and must fit within Interlude D's requests and limits.

**Set autoscaler minimums deliberately.** With a minimum of one and a maximum of two, the second node exists only while pods cannot be scheduled ([cluster autoscaler](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler)):

```bash
az aks nodepool update --resource-group "$RG" --cluster-name "$AKS" --name nodepool1 \
  --update-cluster-autoscaler --min-count 1 --max-count 2
```

The price is minutes to add a node, and a scale-down evicts pods, which for Akka.NET means shard handoff. Raise the minimum before the final.

**Ingest less, not shorter.** Retention below 31 days saves nothing, because it is included in the ingestion price ([retention](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure)). The levers are log levels, which container logs are collected, and trace sampling like section 19.8's one in ten. The price is evidence you cannot query at the final.

**Delete orphans.** A deleted VM or a volume with a `Retain` policy leaves a disk billing on its own ([unattached disks](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/find-unattached-disks)):

```bash
az disk list --query '[?managedBy==`null`].[id]' -o tsv
```

Public IPs left by deleted `LoadBalancer` services bill too. Deleting is irreversible, so back up first (section 20.10).

> **Note:** the `az` and `adb` commands in this interlude, and F.5's statements about sponsorships and Cost Management, were checked against the linked pages on 2026-12-04. The commands were not run against a subscription or a phone, and the sample's CI does not run them; only F.5's `curl` query was run.

## Summary

- A Release build is a different program: ReadyToRun, partial trimming, two ABIs, no debugger, and none of the permissions Debug added.
- R8 cut this app's DEX from 17.6 MB to 5.2 MB; keep `mapping.txt` and the `.pdb` files per release.
- Play App Signing separates a recoverable upload key from the app signing key that Google holds.
- Signing configuration lives in the project and every secret in the environment; `env:` keeps passwords out of logs, except in a combined `aab;apk` build.
- A `versionCode` derived from MinVer grows with every release; refusing to sign pre-releases keeps codes unique.
- The final demo sideloads the signed APK onto a physical phone with `adb`, which developer verification exempts; Play is optional.
- A sponsorship has no Cost Management: estimate from retail prices, read the balance in the Sponsorships portal, attribute by resource group, and price every cut operationally.

## Exercises

1. **Reflect.** Compare the `MAJOR * 1,000,000 + MINOR * 1,000 + PATCH` code with a CI run number and with a date for readability, uniqueness across branches, and order after a hotfix to an older minor version.
2. **Extend.** From `int-f`, let `v1.1.0-rc.1` be signed by reserving the code's last digits for the stage, so that `1.1.0-rc.1 < 1.1.0-rc.2 < 1.1.0`. Prove the order with three `-getProperty` runs, then do the same in your own system's head.
3. **Break it.** Remove the `AndroidPackageFormats` line from `Signing.targets`, publish a signed build with `-bl`, replay it with `dotnet msbuild <file>.binlog -v:diag`, and search for your throwaway password. Expect it on the `bundletool build-apks` line.
4. **Break it.** Install your upload-signed APK with `adb install -r` over the debug-signed app on your demo phone or an emulator. Expect `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, and explain the refusal from F.2.
5. **Extend.** Take a week of your own system's usage from the Sponsorships portal, or from the sponsorship's holder, and rebuild the F.5 table with real numbers. Say whether the free tiers applied, and add a missed row and one F.6 cut with its price.

## Further reading

- Microsoft, *Publish an Android app using the command line* (2026), https://learn.microsoft.com/en-us/dotnet/maui/android/deployment/publish-cli. Signing properties, `env:` and `file:`, and R8.
- Android Developers, *Sign your app* (2026), https://developer.android.com/studio/publish/app-signing. Upload keys and Play App Signing.
- Android Developers, *Run apps on a hardware device* (2026), https://developer.android.com/studio/run/device. Setting up the demo phone.
- Android Developers, *Android developer verification FAQ* (2026), https://developer.android.com/developer-verification/guides/faq. Sideloading from 2027, and the `adb` exemption.
- Microsoft, *Understand Cost Management data* (2026), https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-cost-mgt-data. The offers Cost Management supports, and the sponsorship it does not.
- Microsoft, *Azure Retail Prices REST API* (2026), https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices. The source of F.5's prices.
