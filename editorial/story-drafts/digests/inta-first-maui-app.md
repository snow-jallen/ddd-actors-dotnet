# Digest: Interlude A, Your First .NET MAUI App

## 1. Opening hook

No named day, no incident and no explicit defect. Facts: "A driver pulls into the bus depot at 07:50 with 15% battery and a meeting at 09:00. She opens Ohmline's app with one hand, sees that bay 3 has two free connectors, taps it and types a spend cap of 40 dollars. Then her phone rings, and Android moves the app to the background. When she comes back four minutes later, the app is either where she left it or starting from scratch, depending on whether Android needed the memory while she talked."

The problem posed: "Chapter 1 followed this charge on the server's side. This interlude starts in the driver's hand." Before Ohmline's rules reach her, someone must build a screen readable at a glance, targets a thumb can hit, text a screen reader can speak, in an app the OS may suspend or kill. The only person is an unnamed driver ("she").

Deliverable: "the driver prototype", two screens (*Find a charger*, *Start charging*), sample data, no server, plain code-behind. Deliberately smaller than Chapter 19's `Ohmline.Mobile`. Code is standalone in `learn/IntA.DriverPrototype/`, tag `int-a`, references no `src/` project.

## 2. Sections

- **A.1 Tool chain.** Problem: nothing runs on a phone until tools exist. Artifact: `maui-android` workload (set 11.0.100.1), Android SDK and JDK via `InstallAndroidDependencies`, emulator and AVD `Pixel_8_API_36`. Warnings: never `sudo` the workload on Linux; `~` mid-argument does not expand; a Java runtime alone lacks `jar`. Version note: the Android 37 image never finished booting and headless `-no-window` crashed on cold boot (verification laptop), so API 36, windowed.
- **A.2 One project, many heads.** Problem: one app, several platforms, students without Macs. Artifact: `IntA.DriverPrototype.csproj` (`SingleProject`, `ApplicationId` `example.ohmline.prototype`), `MauiProgram.cs`, `App.xaml(.cs)`, `AppShell.xaml`, `Platforms/`, `Resources/`, and a plain `net11.0` `IntA.DriverPrototype.Core`. Argues: Android only, because its tool chain runs everywhere; no separate platform projects as in Xamarin.
- **A.3 Lifecycle.** Problem: the driver's phone rings mid-charge setup. Artifact: six `Window` events logged in `App.CreateWindow` (`App.xaml.cs`), console logger in `MauiProgram.cs`. Wrong first attempt: the template's `AddDebug()` put nothing in logcat from a command-line run. Argues against interpolated strings (use message template) and against assuming you will be told before a kill (`am kill` shows no `Destroying`).
- **A.4 XAML from paper.** Problem: what the driver needs on screen. Artifact: paper sketch, `FindChargerPage.xaml(.cs)`, `ChargerRow.xaml`, `StartChargingPage.xaml`, `Styles.xaml`, `NearbyChargers.Sample`. Argues against fixed sizes. Admits code-behind strain (rebuilds all rows on one switch, untestable); Interlude C fixes it.
- **A.5 Usability pass.** Problem: driver outdoors, hurried, gloved or using TalkBack. Artifact: 48 dp styles, placeholder colour fix, `SemanticProperties`, `SemanticScreenReader.Announce`, `IntA.DriverPrototype.Tests/Usability/UsabilityTests.cs`, seven-item team checklist. Argues against: template's 44 units (Apple's number), template's light grey `#C8C8C8`, three identical "Charge here" buttons, state by colour alone, `Description` on an Android `Entry`. Tests cannot tell whether a driver finds the right button.

No "wrong/" tags.

## 3. Facts a scene may cite

- Intro: 07:50, 15% battery, meeting 09:00, bay 3, two free connectors, cap 40 dollars, back after four minutes.
- A.1: .NET 11 SDK (from 1.7); MAUI 11.0.0; workload version 11.0.100.1; `sys.boot_completed` prints `1`; emulator 37.2.13; API 36; KVM (`/dev/kvm`) on Linux; Fedora laptop.
- A.1 Try it: `0 Warning(s)`, `0 Error(s)`; three cards: bus depot bay 2, bay 3, library car park (button grey).
- A.2: TFM `net11.0-android`; four platform folders (Android, iOS, MacCatalyst, Windows), only Android output; `example.ohmline.prototype.apk` and `-Signed.apk`.
- A.3: events `Created`, `Activated`, `Deactivated`, `Stopped`, `Resumed`, `Destroying`; callbacks `OnPostCreate`, `OnResume`, `OnPause`, `OnStop`, `OnRestart`, `OnDestroy`; events followed callbacks within 2 ms (`Destroying` 20 ms; `Created` not confirmed). Log `Window lifecycle {LifecycleEvent}`, logcat tag `DOTNET`, process id 2129, "kill background", adj 700. Home and back logs four entries: Deactivated, Stopped, Resumed, Activated. `Stopped` is the last event to count on; "there's no guarantee that an app will resume from this state".
- A.4: rows `Auto,Auto,*,Auto`; heading "Chargers near you"; filter "Only chargers with a free connector"; caption "Prototype data: these chargers are not live."; charger `OHM-SLC-0042`, connector `OHM-SLC-0042/2 (50 kW)`, the one free connector on bay 2; three `ChargerSummary` records; typing `250` gives "Choose a spend cap from 5 to 200 dollars."; `40` gives "Would start charging on OHM-SLC-0042/2 (50 kW) with a cap of 40.00 USD."
- Note: the intro says bay 3 has two free connectors; the Try it uses bay 2 (one free). Do not merge them.
- A.5: 48 x 48 dp vs 44; font scale 2.0 squeezes charger name into two lines beside the price; contrast minimum 4.5:1; `#C8C8C8` = 1.67:1; `#6E6E6E` = 5.1:1; placeholder "Spend cap in US dollars, such as 40"; tests `total: 18, failed: 0`, under a second, no emulator.

## 4. Exercises

1. Reflect: which lifecycle events to log for 50,000 drivers (incident needs, data cost, privacy).
2. Reflect: paper-test your own app's next screen with an outsider.
3. Extend: move the price to its own row for 200% font scale.
4. Extend: save the typed spend cap to `Preferences` on `Stopped`, restore after `am kill`.
5. Break it: placeholder `Gray200`, contrast test fails (`1.6730922959950039`).
6. Break it: add `Description` to the `Entry`, test fails; try TalkBack.

## 5. Unnamed people

- The driver (intro, A.3 to A.5); "drivers ... sometimes in gloves or with a screen reader" (A.5).
- "A person" who taps the paper prototype; "the team" arguing about what the driver needs (A.4).
- "Every student", "your team" (A.2, A.5); "operations" and "50,000 drivers" (Exercise 1); "someone outside your team" (Exercise 2).

## 6. Knowledge state

New here: MAUI workload, SDK/JDK/emulator; heads and single project; `MauiProgram`/Shell; Window lifecycle and silent process kill; paper prototype; XAML `Grid`/`VerticalStackLayout`; code-behind; touch target, contrast, font scaling, screen reader rules.

Depends on: Chapter 1 (the charge, server side; .NET 11 SDK in 1.7); ASP.NET Core DI and host (assumed background). Message templates are introduced here and built on in Interlude B. Forward references only (characters must not know them yet): outbox (19.6), actors on phones (19.10), core-library split (19.4), view models (Int C), server (Int E).

## 7. Story openings

1. Someone on the team gets the driver story from the depot (07:50, phone rings, half-typed cap gone?) and others argue whether the app "remembers"; precedes A.3 (or opens the interlude, A.1 to A.3).
2. Teammates start building screens in code and argue about XAML; someone insists on paper first and hands the sketch to a colleague to "tap"; precedes A.4 and A.5. A demo where someone outdoors, gloved, or with large text cannot read or hit a button would motivate A.5.

## 8. Cuttable prose

Carry in a scene (cut or shorten):
- Intro paragraphs 1 to 3 (driver vignette, server-vs-hand framing, the plan); keep the "In this interlude you will" and "Starting point" boxes.
- A.3 first paragraph's web-API contrast (keep the kill/no-warning rule).
- A.4 "Start on paper" motivation (keep the definition of paper prototype) and the thumb-reach remark (the rule reappears as checklist item 6); closing "shows the strain" paragraph.
- A.5 opening sentence about drivers outdoors, in a hurry.

Must stay: A.1 definitions of the four pieces, commands, path caveats and version note; A.2 project anatomy, "head" definition, Android-only reasoning, core-library split; A.3 state diagram, mapping table, message template, `AddDebug` pitfall, `Stopped` rule; A.4 layout rules; A.5 four checks with numbers, `Entry` warning, limits of tests, checklist; all code, Try it blocks, Summary, Exercises, Further reading.
