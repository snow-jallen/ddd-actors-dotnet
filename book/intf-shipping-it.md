# Interlude F. Shipping It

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

::: story

## The story: A different program

I was in another part of the building for all of this, the part with a long wall. I have it from Nicole, who told it to me on Thursday over lunch, and the lunch was her idea.

Late on Tuesday the drawer of test phones in the Mobile corner stood open, and she had the floor to herself. Every phone in that drawer had run the driver prototype, and every one had been given it the same way: from Nicole's laptop, in Debug, down a cable. The trial drivers' phones had gotten their builds by cable too. On Friday she was to show the board and the delivery firm a signed release build on a real phone. So that night, with three days in hand, she built Release for the first time and installed it with `adb`.

It installed, and it opened. "Find a charger" showed a circle, and the circle went on turning.

She gave it a full minute before she believed it. She had changed no line between the two builds, so the difference had to be in the packages, and she asked each of them what it was allowed to do. Debug's answer had a line that Release's lacked: `android.permission.INTERNET`. Debug had been adding it for her all year and had never mentioned it.

"Release is a different program with the same icon," she told me, and pointed her fork at me as if I'd had a hand in it.

By midday on Wednesday the manifest had the line, and a second Release build was waiting for the key she had made that morning. The key was one file and one password, on her laptop and nowhere else. Sam was at Nicole's desk by then. Sam plays the driver on Friday, and had come to rehearse asking questions, which Sam does not need to rehearse.

"Who builds it if Nicole is ill?"

"Kevin," Nicole said. "As of ten minutes ago."

Kevin was at the next desk with a JDK on his laptop at last. He hadn't taken her word that it built, she said. He had built it, and then he believed her. I told her that sounded like him. I admit I felt something as well, hearing about the two of them at one desk, and I ate some bread until it passed.

"Put the key in the shared folder," he said. "Password in a note beside it." Then, according to Nicole, he stopped with the next word already in his mouth, and it was some time before he used it.

"Twenty months ago I committed a vendor's key in a settings file. It was for a service that was temporary. Matt found it and asked me who had a copy. I got to five names and couldn't finish the list. Changing it took two forms and an afternoon."

"Who does Nicole phone to change hers?" Sam asked.

She had no name to give. She had made the thing herself, before her first coffee.

"Then find that out before there's a second copy," Kevin said. "I did it in the other order."

Sam picked a phone out of the drawer and turned it over. "Which version am I holding?"

"1.0. Since September of last year. The template typed it."

"It's held up well." Sam set the phone down on the desk. "Who decides what comes after it?"

Nicole says she looked at Kevin, and Kevin looked into the drawer.

After that she went to Matt's corner for a spare cable, and stayed because of his whiteboard. There were two figures on it with a gap between them: what he had expected the cloud balance to say, and what it said. Under them he had listed everything the account runs, and he had stopped at one line.

"This one I'd forgotten I owned." It was a small cluster with one node, at USD 0.096 an hour. "The prototype's on it."

He meant Kevin's, the depot's old charger status service, the one that was built to last a few weeks.

"Doug unplugged that last week. It was on your runbook."

"He unplugged the part with a plug."

Since November of last year it had run there as two pods. Through the holiday it had served nobody, at the same price an hour. Nicole told him to delete it. Matt finished his coffee and stopped it, and did not delete it. A week ago, he said, he'd have told her that nobody was running it.

Low on the board was an old line of his: somebody has to stop this on the day the rebuild takes over the depot. He had written his own name after "somebody". Where the date should have been there was one word, in Kevin's capitals. TEMPORARY.

"There was never a day," Matt said, when he saw her reading it.

He left the old line where it was and wrote a new one beneath it. The balance is read every Monday, by Matt.

"Who else can sign in and read it?" Nicole asked.

She had finished her lunch by this point in the story, and most of mine, and I had let her. I couldn't have said when the two of us had last sat over one. She says he looked at the board for a long moment. Then he wrote "and" after his own name, and left a blank.

:::

## F.1 What a release build changes

`dotnet msbuild -getProperty:...`, run on the head, shows the Release values. An ABI is the native-code format of one processor type:

| Property | Release value | Effect |
|---|---|---|
| runtime | CoreCLR | The .NET 11 default; Mono is rejected (NETSDK1242) |
| `PublishTrimmed`, `TrimMode` | `true`, `partial` | Removes unused framework code, not yours |
| `PublishReadyToRun` | `true` | Precompiles IL; the JIT handles the rest |
| `RuntimeIdentifiers` | `android-arm64;android-x64` | Native code for two ABIs |
| `DebugSymbols` | `false` | Not debuggable |
| `AndroidLinkTool` | empty | R8, the Java shrinker, is off |

ReadyToRun compiles the app and framework together, guided by MAUI's startup profiles ([runtimes and compilation](https://learn.microsoft.com/en-us/dotnet/maui/deployment/runtimes-compilation)). NativeAOT (`PublishAot`) is experimental on Android ([build properties](https://learn.microsoft.com/en-us/dotnet/android/building-apps/build-properties); section 19.10).

**Trimming** removes unreferenced code, including framework members that serializers reach only by reflection (section 19.2). Test after publishing.

**R8** does the same for Java bytecode (DEX). From February 2027, Google Play expects at least 25% optimization, shrinking and obfuscation above 10 MB of DEX ([MAUI's Play guide](https://learn.microsoft.com/en-us/dotnet/maui/android/deployment/publish-google-play)); this app has 17.6 MB, so turn R8 on:

```xml
<!-- File: learn/IntF.Shipping/IntF.Shipping.App/IntF.Shipping.App.csproj @ int-f -->
  <PropertyGroup Condition="'$(Configuration)' == 'Release'">
    <AndroidLinkTool>r8</AndroidLinkTool>
  </PropertyGroup>
```

The DEX fell to 5.2 MB and the default APK from 27.8 to 23.4 MB. R8 also renames Java members and records the new names in `mapping.txt`; keep that file and the `.pdb` files with each release, or crash reports lack line numbers.

Only debuggable packages [get the `INTERNET` permission automatically](https://learn.microsoft.com/en-us/dotnet/android/building-apps/build-properties#debugsymbols). This head's manifest declares none, so its Release package has no network access:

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

Declare `INTERNET` in your manifest, and keep any plain-HTTP exception inside `#if DEBUG` (section 19.4).

## F.2 Signing an Android build

Android installs only signed packages, and updates only with the same key ([*Sign your app*](https://developer.android.com/studio/publish/app-signing)). Stores refuse the SDK's insecure debug key.

**Play App Signing**, required for new Play apps, uses two keys. You sign uploads with an **upload key**, which Google can reset if you lose it. Google then re-signs the app with an irreplaceable **app signing key** that it holds.

```mermaid
flowchart LR
    CI["dotnet publish"] -->|upload key| AAB["App Bundle"]
    AAB --> Play["Google Play"]
    Play -->|app signing key| Phone["Driver's phone"]
    CI -->|upload key| APK["APK"]
    APK -->|adb install| Demo["Your demo phone"]
```

Create the upload key once, in a keystore file outside the clone, and back up the file and password together:

```bash
mkdir -p ~/keys
keytool -genkeypair -v -keystore ~/keys/ohmline-upload.keystore -alias ohmline-upload \
  -keyalg RSA -keysize 4096 -validity 10000
```

The default PKCS12 keystore uses one password for the store and the key. Google asks for at least 25 years' validity (10,000 days is about 27), ending after 22 October 2033.

`Signing.targets` reads four environment variables, which CI sets from its secret store:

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

Without `OHMLINE_UPLOAD_KEYSTORE` the build stays debug-signed; if the variable names a missing file, the build fails.

> **Version note:** the documentation says `env:` is unsupported for `aab`. With .NET for Android 37.2.31, `aab`-only and `apk`-only builds signed this way worked and left no password in a replayed binlog; the default `aab;apk` logged `--ks-pass pass:<password>` from `bundletool build-apks`. Re-test after SDK updates.

**APK or AAB.** An APK installs directly; Play requires an App Bundle and builds per-device APKs from it. In CI, decode the keystore from a base64 secret into a temporary folder, then delete it. Copy the `*.keystore` and `*.jks` lines of `learn/IntF.Shipping/.gitignore` into your repository.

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

`versionName` (MAUI's `ApplicationDisplayVersion`) is a string for people. `versionCode` (`ApplicationVersion`) is a positive integer that blocks downgrades; Google Play accepts each value once, up to 2,100,000,000 ([*Version your app*](https://developer.android.com/studio/publish/versioning)).

Both derive from the `vX.Y.Z` release tag MinVer reads (section 21.3), with `versionCode = MAJOR * 1,000,000 + MINOR * 1,000 + PATCH`:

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

The target must run after MinVer and before the SDK-internal `_GetAndroidPackageName` copies both values (`AfterTargets="MinVer"` left `versionCode` empty); after SDK updates, re-check with `aapt2 dump badging`. The file also sets `MinVerMinimumMajorMinor` to `1.0`, because without a tag MinVer says `0.0.0-alpha.0.N`, and a code of 0 is invalid.

A pre-release shares its release's code (`1.0.1-alpha.0.2` gives `1000001`), so the `Error` refuses to sign it. A release version passes, and this command prints both values:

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

With no `v` tag, as at `int-f`, and no override, a signed publish stops (your height, 175 here, will differ):

```text
$ dotnet publish -f net11.0-android -c Release
... StoreVersion.targets(39,5): error : 1.0.0-alpha.0.175 is a pre-release, and only a
  release is signed for the store.
```

## F.4 Distribution: testing tracks and sideloading

For the final, **sideload** your upload-signed APK: install it directly on a physical phone, without a store.

### Installing the release build on a phone

Tap **Build number** (**About phone**) seven times, enable **USB debugging** in **Developer options**, connect the phone and trust the computer ([MAUI device setup](https://learn.microsoft.com/en-us/dotnet/maui/android/device/setup); Linux also needs [udev rules](https://developer.android.com/studio/run/device)). From `IntF.Shipping.App`:

```bash
adb devices -l
adb -d shell pm uninstall example.ohmline.shipping
adb -d install -r bin/Release/net11.0-android/publish/example.ohmline.shipping-Signed.apk
```

The phone should show as `device`. `-d` before the command picks the hardware device; after `install` it allows a downgrade ([adb](https://developer.android.com/tools/adb)). Uninstall first: the APK cannot update a debug-signed copy.

Prefer `adb` to opening a downloaded APK, which needs **Install unknown apps** ([alternatives](https://developer.android.com/distribute/marketing-tools/alternative-distribution)). Google's [developer verification](https://developer.android.com/developer-verification), global in 2027, exempts ADB installs ([FAQ](https://developer.android.com/developer-verification/guides/faq)); a downloaded unregistered APK will need a one-time advanced flow with a one-day wait, or a free limited distribution account.

### What the phone tests that the emulator did not

A week before the final, check:

- **Architecture.** The phone runs the `android-arm64` code, not the emulator's `android-x64`.
- **Network.** A phone cannot reach `10.0.2.2`, and Android blocks plain HTTP from API 28 ([network security](https://developer.android.com/privacy-and-security/security-config)): use your HTTPS AKS endpoint, on Wi-Fi and mobile data.
- **Location.** Try the permission prompt, a denial, location off and real GPS.
- **Release-only failures.** Look for a missing `INTERNET` permission, or code that trimming or R8 removed; `adb logcat` shows the crash.
- **The room.** Try a cold start and battery saver, and bring a cable and a second phone with the APK.

### Optional: a Play internal testing track

A Play developer account needs $25 once (per the verification FAQ), identity verification and, if new and personal, proof of a real Android device ([MAUI's Play guide](https://learn.microsoft.com/en-us/dotnet/maui/android/deployment/publish-google-play)). An internal test reaches up to 100 testers within minutes; new personal accounts need a 14-day closed test before production ([testing tracks](https://support.google.com/googleplay/android-developer/answer/9845334)). Nothing here was uploaded; policies change.

Every app needs a **Data safety** form and privacy policy ([User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311)). Location is sensitive: declare it, disclose it prominently before the system prompt, and collect it only while the screen is open.

## F.5 Reading the cloud bill

The course's **Azure Sponsorship** subscription (MS-AZR-0036P) has no Cost Management: no Cost analysis, budgets, exports or cost APIs ([*Understand Cost Management data*](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-cost-mgt-data); [Cost analysis quickstart](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/quick-acm-cost-analysis)).

### Where the numbers are

The sponsorship's holder sees **Check Your Balance** and **Usage Details** in the [Azure Sponsorships portal](https://www.microsoftazuresponsorships.com/); ask them for your resource groups' usage. The [offer terms](https://azure.microsoft.com/en-us/pricing/offers/ms-azr-0036p/) charge flat, untiered pay-as-you-go rates and convert the subscription to pay-as-you-go at the usage cap or end date.

### Estimating before you spend

List your resources and price them yourself. The [pricing calculator](https://azure.microsoft.com/pricing/calculator/) builds a shareable estimate; the [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices) needs no sign-in:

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

The table estimates one team's Interlude D cluster plus a PostgreSQL Flexible Server, at West US 3 retail prices (USD, 2026-12-04), for a 730-hour month. "Weekdays" runs the node and database for 220 hours (08–18):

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

The totals are about $4.31 or $2.42 a day; compare that with the balance's daily fall. A second node adds $88.00 a month, including a managed P10 because the D2s v5 has no local disk ([AKS storage](https://learn.microsoft.com/en-us/azure/aks/concepts-storage)). Extra logs cost $2.30 per GB ([Azure Monitor costs](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/cost-logs)).

Check these assumptions against real usage. Flat rates may remove the free tiers, making logs $9.20 and egress, including every response to a phone, $0.087 per GB. Disk, load balancer and IP are assumed to bill while stopped. An unexplained AKS meter, `FreeTierInfrastructureCost` at $0.05 an hour since 2026-10-01, would add $36.50 a month.

### Attributing spend and raising alerts

AKS spends in your resource group and the **node resource group** (default `MC_<resource group>_<cluster>_<region>`), which holds the scale set, disks, load balancer and IP ([AKS FAQ](https://learn.microsoft.com/en-us/azure/aks/faq)). One resource group per team attributes every usage line. `az aks update --tags` replaces all tags and reaches the load balancer and IP; node pools need `--nodepool-tags` ([AKS tags](https://learn.microsoft.com/en-us/azure/aks/use-tags)).

No budget will email you, so name who reads the balance weekly. An Azure Monitor [activity log alert](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-create-activity-log-alert-rule) reports operations such as creating a disk, not dollars.

## F.6 Cutting the bill without cutting corners

**Stop what nobody uses.** `az aks stop` deallocates control plane and nodes but keeps cluster state up to 12 months ([stop and start](https://learn.microsoft.com/en-us/azure/aks/start-stop-cluster)). The price is 15–30 minutes before a restart, no guaranteed capacity, perhaps a new API server IP, and lost standalone pods. Stopped PostgreSQL restarts itself after seven days ([stop a server](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/how-to-stop-server)).

```bash
az aks stop --name "$AKS" --resource-group "$RG"
az postgres flexible-server stop --resource-group "$RG" --name "$PG"
```

**Right-size nodes.** System node pools exclude B-series VMs ([system pools](https://learn.microsoft.com/en-us/azure/aks/use-system-pools)); `Standard_D2as_v5` costs $0.086 an hour against $0.096. The price is headroom: rolling updates must fit old and new pods (section 21.7).

**Set autoscaler minimums deliberately.** A second node exists only while pods need it ([cluster autoscaler](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler)):

```bash
az aks nodepool update --resource-group "$RG" --cluster-name "$AKS" --name nodepool1 \
  --update-cluster-autoscaler --min-count 1 --max-count 2
```

The price is minutes to add a node, and shard handoff on scale-down. Raise the minimum before the final.

**Ingest less, not shorter.** Ingestion includes 31 days' retention, so shortening saves nothing ([retention](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure)). Raise log levels, collect fewer container logs, sample traces (section 19.8). The price is missing evidence.

**Delete orphans.** A deleted VM or `Retain` volume leaves a disk billing ([unattached disks](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/find-unattached-disks)); orphaned public IPs bill too. Deletion is irreversible: back up first (section 20.10). This lists unattached disks:

```bash
az disk list --query '[?managedBy==`null`].[id]' -o tsv
```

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
