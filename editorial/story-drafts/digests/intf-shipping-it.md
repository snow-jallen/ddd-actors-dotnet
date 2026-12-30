# Digest: Interlude F. Shipping It

## 1. Opening hook

Addressed to "you", the student team, not an Ohmline story.

- Time: "the Wednesday of week 15, two days before the final, where your team demos a signed release build on a physical phone."
- State: "The driver prototype has run on every phone in the room, always from the IDE, in Debug, signed with a key the SDK made on someone's laptop."
- Defect: "Someone builds Release the night before and installs it with `adb`. It installs, and then *Find a charger* spins for ever, because the Release package has no `INTERNET` permission: Debug had been adding it quietly all term."
- Second problem, "The same evening": "the course's Azure sponsorship balance is lower than expected: the Interlude D cluster ran through the Thanksgiving break, and the subscription has no Cost analysis to say which resource spent it."
- Thesis: "treat shipping as engineering. A release build is a different program, a signing key is an identity, a version only goes up, and a credit balance is telemetry that arrives late, so you predict it."

## 2. Sections

Tag `int-f`; code is standalone MAUI head `learn/IntF.Shipping/` with `IntF.slnx` (needs `maui-android` workload, Android SDK, JDK). No chapter-style sub-tags and no `wrong/` tags.

- **F.1 What a release build changes**: driver app behaves differently on the phone. Artifact: property table; `IntF.Shipping.App.csproj` sets `AndroidLinkTool=r8` for Release; `aapt2 dump permissions` Debug vs Release. Argues against trusting Debug; full NativeAOT still experimental for Android.
- **F.2 Signing an Android build**: who may update drivers' apps. Artifacts: `keytool` upload keystore outside the clone; `Signing.targets` (four env vars, `env:` passwords, build fails if keystore missing, default format `aab`); `.gitignore` adds `*.keystore`, `*.jks`; `apksigner` verification. Broken variant: default `aab;apk` leaks password on `bundletool` command line.
- **F.3 Versions a store understands**: store refuses repeats and downgrades. Artifact: `StoreVersion.targets`, target `OhmlineStoreVersion`. Argues against hand-typed template `1.0`/`1`; `AfterTargets="MinVer"` wrong attempt (versionCode came out empty); refuses to sign pre-releases.
- **F.4 Distribution**: getting the app onto the demo phone and drivers' phones. Artifacts: `adb` commands, phone checklist, optional Play internal testing, Data safety form and privacy policy. Argues for `adb` over downloaded APK.
- **F.5 Reading the cloud bill**: the cluster spends credit with no invoice view. Artifacts: retail-prices `curl`+`jq`, monthly estimate table, resource-group/tag attribution, activity log alert. Argues against expecting Cost Management, budgets or 80% emails.
- **F.6 Cutting the bill without cutting corners**: each cut has an operational price. Artifacts: `az aks stop`, Postgres stop, autoscaler min 1 max 2, orphan disk query.

## 3. Facts a scene may cite

- F.1: CoreCLR (.NET 11; Mono rejected, NETSDK1242); trim `partial`; ReadyToRun; ABIs `android-arm64;android-x64`; R8 off by default. Play expects 25% optimization from February 2027 for apps over 10 MB DEX. DEX 17.6 MB to 5.2 MB; APK 27.8 MB to 23.4 MB; `mapping.txt`, `.pdb`. Package `example.ohmline.shipping`. Ohmline's real head declares `INTERNET` (19.4); plain-HTTP exception only `#if DEBUG`. Trim warning: "Optimizing assemblies for size may change the behavior of the app. Be sure to test after publishing." This Release package was "built and inspected, not run."
- F.2: keystore `~/keys/ohmline-upload.keystore`, alias `ohmline-upload`, RSA 4096, validity 10000 days (about 27 years; Google needs 25 years, ending after 22 October 2033). Env vars `OHMLINE_UPLOAD_KEYSTORE`, `OHMLINE_UPLOAD_KEY_ALIAS`, `OHMLINE_UPLOAD_STORE_PASS`, `OHMLINE_UPLOAD_KEY_PASS`. Upload key is resettable; app signing key held by Google. .NET for Android 37.2.31. Cert `CN=Ohmline Shipping (throwaway), O=Example, C=US`; debug is `CN=Android Debug`. Without the keystore variable the build stays debug-signed.
- F.3: `versionCode = MAJOR*1,000,000 + MINOR*1,000 + PATCH`; max 2,100,000,000; `1.4.2` gives `1004002`; `2.10.0` gives `2010000`; `1.0.1-alpha.0.2` gives `1000001`. `MinVerMinimumMajorMinor` `1.0`; no tag gives `0.0.0-alpha.0.N`. Error: "1.0.0-alpha.0.175 is a pre-release, and only a release is signed for the store." Tags `vX.Y.Z` from release-please (21.3).
- F.4: tap Build number seven times; USB debugging; `adb -d shell pm uninstall` then `install -r`; `INSTALL_FAILED_UPDATE_INCOMPATIBLE` (Ex. 4). Developer verification expands globally in 2027; ADB exempt; unregistered download needs one-time advanced flow with one-day wait, or limited account. `10.0.2.2` unreachable from a phone; HTTP blocked from API 28; install a week before the final; bring a cable and a second phone with the APK. Play: $25 once, up to 100 testers within minutes, 14-day closed test for new personal accounts. Location is sensitive: declare, disclose before prompt, collect only while screen open. Nothing run on a device or uploaded.
- F.5: subscription "Azure Sponsorship" (MS-AZR-0036P), no Cost Management. Sponsorships portal: Check Your Balance, Usage Details; signs in with the account the sponsorship was issued to. Converts to pay-as-you-go at cap or end date. West US 3, 2026-12-04, 730 h vs 220 h (weekdays 08-18). Totals $131.21 / $73.58 per month, about $4.31 / $2.42 a day. Node D2s_v5 $0.096/h ($70.08 / $21.12); P10 disk $17.92; LB+IP $21.90; Postgres B1ms $16.09 / $7.42; ACR $5.07; Key Vault $0.15; second node +$88.00/month; logs $2.30/GB after 5 GB ($9.20 if no free tier); egress $0.087/GB; `FreeTierInfrastructureCost` $0.05/h since 2026-10-01, $36.50/month. Spot $0.017798/h. Node resource group `MC_<rg>_<cluster>_<region>`; tags `team`, `env`.
- F.6: AKS stop keeps state up to 12 months; 15-30 minutes before restart; API server IP may change; standalone pods deleted. Postgres restarts itself after seven days stopped. D2as_v5 $0.086/h; B-series not allowed in system pools. Log retention under 31 days saves nothing; trace sampling one in ten (19.8).

## 4. Exercises

1. Compare the versionCode formula with CI run number and date.
2. Extend: allow signing `v1.1.0-rc.N` with ordered codes.
3. Break it: remove `AndroidPackageFormats`, find password in binlog.
4. Break it: install upload-signed over debug-signed app; explain refusal.
5. Extend: rebuild F.5 table with real usage, add a missed row and one priced cut.

## 5. Unnamed people

"your team" (opening, F.5); "Someone" who builds Release, "someone's laptop" (opening); "the account the sponsorship was issued to" / "its holder" (F.5, Ex. 5); whoever reads the balance weekly (F.5); Play "Reviewers", "up to 100 testers", "Driver" (F.2, F.4).

## 6. Knowledge state

New here: everything in sections F.1-F.6 above about Release builds, signing, store versions, sideloading/Play, sponsorship billing and pricing cuts.

Depends on: 19.2 (source-generated serializers), 19.4 (INTERNET, HTTP exception), 19.8 (sampling), 19.10 (NativeAOT); 20.10 (backup); 21.2 (MinVer, hand-typed version removed), 21.3 (release-please tags), 21.7 (rolling updates); Interlude D (AKS cluster, requests/limits, own cluster per team); Interlude E (location, `geo fix`, `10.0.2.2`). Akka.NET shard handoff assumed (F.6).

## 7. Story openings

1. The spinning *Find a charger*: someone's Release install the night before the demo fails; an argument between "it works on my machine" and "did anyone ever run Release?". Precedes F.1 (and sets up F.4's phone checklist).
2. Someone proposes copying the keystore and password into the repo or chat so anyone can build, or the key lives on one laptop whose owner is unavailable. Precedes F.2 and F.3.

Alternative if the second should be money: the balance is lower than expected after Thanksgiving, and nobody can say who left the cluster running or even who holds the portal login. Precedes F.5 and F.6.

## 8. Cuttable prose

Can be carried by a scene: the three opening paragraphs; F.1's first sentence; F.3's restatement that the release already has a version; F.4's "a week before the final" framing; the motivational lines in F.5 ("name who reads the balance", "a forgotten cluster shows up that day") and F.6's lead "Every cut trades money for something operational". Parts of the Summary restate.

Must stay: the F.1 property table, trimming/R8 definitions and INTERNET output; F.2 Play App Signing keys, signing commands, `Signing.targets`, version note on `env:`; F.3 versionName/versionCode rules, formula, target-ordering explanation, pre-release rule; F.4 adb commands, verification policy, phone checklist, Data safety and location rules; F.5 offer terms, price table, assumptions, attribution and alert limits; F.6 every cut with its price and commands; the "checked, not run" disclaimers (F.1, F.4, F.5, final Note).
