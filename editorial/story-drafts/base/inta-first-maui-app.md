# Interlude A. Your First .NET MAUI App

A driver pulls into the bus depot at 07:50 with 15% battery and a meeting at 09:00. She opens Ohmline's app with one hand, sees that bay 3 has two free connectors, taps it and types a spend cap of 40 dollars. Then her phone rings, and Android moves the app to the background. When she comes back four minutes later, the app is either where she left it or starting from scratch, depending on whether Android needed the memory while she talked.

Chapter 1 followed this charge on the server's side. This interlude starts in the driver's hand. Before any of Ohmline's rules can reach her, someone has to build a screen she can read at a glance, with targets her thumb can hit and text a screen reader can speak, inside an app that the operating system may suspend or kill at any moment.

You will build a first attempt: the driver prototype, a .NET MAUI app with two screens, *Find a charger* and *Start charging*, sample data instead of a server, and plain code-behind. It is deliberately smaller than Chapter 19's `Ohmline.Mobile`. Interlude C rebuilds it with view models and bindings, and Interlude E connects it to a server. Section A.5 ends with a checklist for your team's own app.

> **In this interlude you will:**
>
> - install the `maui-android` workload, an Android SDK, a JDK and an emulator from the command line, and run an app on the emulator;
> - name what each part of a new .NET MAUI project does, and explain why the course builds only `net11.0-android`;
> - log every `Window` lifecycle event as a structured log entry and watch Android drive them in `adb logcat`;
> - turn a paper sketch of two screens into XAML with `Grid` and `VerticalStackLayout`;
> - check touch targets, font scaling, contrast and screen reader names, partly with tests that need no emulator.

> **Starting point:** the interlude's code is standalone in `learn/IntA.DriverPrototype/` at tag `int-a`. Run `git checkout int-a`. The code does not depend on the chapter tags around it, and it references no `src/` project.

## A.1 The tool chain: SDK, workload and emulator

### Four pieces besides the SDK

You installed the .NET 11 SDK in section 1.7. A .NET MAUI app for Android needs four more pieces: the **workload** `maui-android`, which adds MAUI's build targets and the .NET for Android runtime; the **Android SDK**, with the platform libraries and tools such as `adb`; a **JDK** for the Java parts of the build; and the **emulator**, a virtual phone.

The workload comes from the .NET CLI. Pin the workload set the sample was verified with, as the front matter does:

```bash
dotnet workload install maui-android --version 11.0.100.1
dotnet workload list
```

```text
$ dotnet workload list
Workload version: 11.0.100.1

Installed Workload Id      Manifest Version      Installation Source
--------------------------------------------------------------------
maui-android               11.0.0/11.0.100       SDK 11.0.100
```

Workload set 11.0.100.1 ships .NET MAUI 11.0.0, the version `Directory.Packages.props` pins. On Linux the workload installs per user, so never run the command with `sudo`.

### The Android SDK and a JDK

.NET for Android can install both for you. The `InstallAndroidDependencies` build target reads a project, works out which Android SDK components it needs, and downloads them, plus a JDK if you name a folder for it:

```bash
dotnet build learn/IntA.DriverPrototype/IntA.DriverPrototype/IntA.DriverPrototype.csproj \
  -t:InstallAndroidDependencies -f net11.0-android \
  -p:AndroidSdkDirectory=$HOME/android-sdk -p:JavaSdkDirectory=$HOME/jdk \
  -p:AcceptAndroidSDKLicenses=True
export ANDROID_HOME=$HOME/android-sdk JAVA_HOME=$HOME/jdk
export PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin
```

Both directories must be absolute paths, so the commands use `$HOME`: the shell does not expand a `~` in the middle of an argument. Put the `export` lines in your shell profile. An Android SDK from Android Studio works as well. If you install a JDK yourself, Microsoft recommends its OpenJDK 21; a Java runtime alone lacks tools such as `jar` that the build needs.

### A virtual phone

Building needs no device, but running does. The emulator and a system image come from `sdkmanager`, and `avdmanager` creates an Android Virtual Device (AVD), a named phone with a screen size and an Android version:

```bash
sdkmanager --install emulator "system-images;android-36;google_apis;x86_64"
avdmanager create avd -n Pixel_8_API_36 -d pixel_8 \
  -k "system-images;android-36;google_apis;x86_64"
emulator -avd Pixel_8_API_36 -no-audio &
adb wait-for-device
adb shell getprop sys.boot_completed
```

The last command prints `1` once Android has booted. The emulator needs hardware virtualization to run at a usable speed: KVM on Linux (check that `/dev/kvm` exists), the Windows Hypervisor Platform on Windows.

> **Version note:** on the Fedora laptop used to verify this interlude (emulator 37.2.13), the Android 37 Google APIs image (revision 8) never finished booting, so the course uses API 36. The headless emulator (`-no-window`) also crashed there on a cold boot, while the windowed one worked. If yours misbehaves the same way, try the other image or drop the flag.

On Windows, Visual Studio with its .NET MAUI workload installs the same pieces and adds a graphical Android Device Manager. The book stays with the command line, which works the same in CI, on Linux and on a Mac.

> **Try it**
>
> ```bash
> git checkout int-a
> dotnet build learn/IntA.DriverPrototype/IntA.DriverPrototype/IntA.DriverPrototype.csproj \
>   -t:Run -f net11.0-android
> ```
>
> With the emulator running, the build ends with `0 Warning(s)` and `0 Error(s)`, installs `example.ohmline.prototype` and starts it. The emulator shows *Find a charger* with three cards: bus depot bay 2 and bay 3, and the library car park, whose button is grey.

## A.2 One project, many heads

### What the template gives you

`dotnet new maui -n DriverApp` creates one project that targets several platforms:

- `MauiProgram.cs`, the composition root. `CreateMauiApp` builds a `MauiApp` the way `WebApplication.CreateBuilder` builds an ASP.NET Core host: services, logging, fonts.
- `App.xaml` and `App.xaml.cs`, the application. Its resources (colours and styles) apply to every page, and `CreateWindow` decides what the first window shows.
- `AppShell.xaml`, the **Shell**: the app's navigation frame, holding routes to pages, tabs or a flyout menu.
- `MainPage.xaml`, a sample page with a counter button.
- `Platforms/`, one folder per operating system with the code that starts the app there: `MainActivity` and `MainApplication` on Android, app and scene delegates on iOS and Mac Catalyst, a WinUI `App` on Windows.
- `Resources/`, the icon, splash screen, fonts, images and XAML styles. The build turns one SVG icon into every size each platform needs.

There is no separate Android project, iOS project or shared library, as there was in Xamarin. A **head** is one platform build of the same project, and the target framework picks it. The prototype's project file declares them like this:

```xml
<!-- File: learn/IntA.DriverPrototype/IntA.DriverPrototype/IntA.DriverPrototype.csproj @ int-a -->
<PropertyGroup>
  <TargetFrameworks>net11.0-android</TargetFrameworks>
  <OutputType>Exe</OutputType>
  <RootNamespace>IntA.DriverPrototype</RootNamespace>
  <UseMaui>true</UseMaui>
  <SingleProject>true</SingleProject>
  <ApplicationTitle>Ohmline prototype</ApplicationTitle>
  <ApplicationId>example.ohmline.prototype</ApplicationId>
<!-- ... -->
</PropertyGroup>

<!-- Each OS restores into its own lock file, as in mobile/Ohmline.Mobile (section 21.4). -->
<PropertyGroup Condition="$([MSBuild]::IsOSPlatform('osx'))">
  <TargetFrameworks>$(TargetFrameworks);net11.0-ios;net11.0-maccatalyst</TargetFrameworks>
  <!-- ... -->
</PropertyGroup>
<PropertyGroup Condition="$([MSBuild]::IsOSPlatform('windows'))">
  <TargetFrameworks>$(TargetFrameworks);net11.0-windows10.0.19041.0</TargetFrameworks>
  <!-- ... -->
</PropertyGroup>
```

`SingleProject` tells MSBuild to compile only the matching `Platforms/` folder into each head, so `MainActivity` exists only in the Android build. `ApplicationId` is the package name Android knows the app by; `adb` and the Play Store use it.

### Why the course builds Android only

Every head needs its platform's own tool chain. iOS and Mac Catalyst need Xcode, which runs only on macOS, and the Windows head needs Windows. Android's tool chain runs everywhere, so every student's laptop and every CI runner can build the same head, and the course builds `net11.0-android` only. The conditions above still add the other heads on machines that can build them, so a team with a Mac can try iOS without changing anything.

On Linux the template itself lists only `net11.0-android`. The prototype adds the split of section 19.4: logic that needs no phone, such as validating a spend cap, lives in a plain `net11.0` library, `IntA.DriverPrototype.Core`, whose tests run without the workload. The head holds pages, wiring and platform code.

> **Try it**
>
> ```bash
> ls learn/IntA.DriverPrototype/IntA.DriverPrototype/Platforms
> ls learn/IntA.DriverPrototype/IntA.DriverPrototype/bin/Debug/net11.0-android/*.apk
> ```
>
> After the build of section A.1 you see four platform folders, `Android  iOS  MacCatalyst  Windows`, but only Android output: `example.ohmline.prototype.apk` and `example.ohmline.prototype-Signed.apk`.

## A.3 The app lifecycle

### The operating system is in charge

A web API runs until someone stops it. A phone app does not decide when it runs. Android pauses it when a dialog covers it, stops it when the driver goes home or takes a call, and may kill the stopped process at any time to free memory for the app in front. A killed process gets no warning and runs no more code; next time, the app starts from nothing.

.NET MAUI reports these transitions as six events on `Window`: `Created`, `Activated`, `Deactivated`, `Stopped`, `Resumed` and `Destroying`. The state diagram shows how they connect, including the one transition that raises no event at all.

```mermaid
stateDiagram-v2
    [*] --> Running: Created, Activated
    Running --> Deactivated: Deactivated
    Deactivated --> Running: Activated
    Deactivated --> Stopped: Stopped
    Stopped --> Running: Resumed, Activated
    Stopped --> [*]: Destroying (activity finished)
    Stopped --> [*]: process killed (no event)
```

A stopped app either comes back through `Resumed` or ends. It ends with `Destroying` when the activity finishes, for example when the driver presses Back on the first page. When Android kills the process to reclaim memory, nothing is raised: the arrow exists, but your code never sees it.

### Logging each event

The prototype subscribes to all six in `App.CreateWindow` and writes each one as a log entry:

```csharp
// File: learn/IntA.DriverPrototype/IntA.DriverPrototype/App.xaml.cs @ int-a
protected override Window CreateWindow(IActivationState? activationState)
{
    var window = new Window(new AppShell());
    window.Created += (_, _) => LogLifecycle(nameof(Window.Created));
    window.Activated += (_, _) => LogLifecycle(nameof(Window.Activated));
    window.Deactivated += (_, _) => LogLifecycle(nameof(Window.Deactivated));
    window.Stopped += (_, _) => LogLifecycle(nameof(Window.Stopped));
    window.Resumed += (_, _) => LogLifecycle(nameof(Window.Resumed));
    window.Destroying += (_, _) => LogLifecycle(nameof(Window.Destroying));
    return window;
}

// A message template, not an interpolated string: LifecycleEvent stays a named field that a
// log backend can filter on (Interlude B).
private void LogLifecycle(string lifecycleEvent) =>
    _logger.LogInformation("Window lifecycle {LifecycleEvent}", lifecycleEvent);
```

`App` receives `ILogger<App>` through its constructor, because `UseMauiApp<App>()` resolves it from the dependency injection container you know from ASP.NET Core. The message is a **message template**: `{LifecycleEvent}` names a field, so a log backend stores `LifecycleEvent = Stopped` as data it can count or filter by, where an interpolated string would bake the value into text. Interlude B builds on this difference.

The template's `AddDebug()` writes only while a debugger is attached; in a run from the command line it put nothing in logcat. The prototype adds a console logger, because .NET for Android writes standard output to logcat under the tag `DOTNET`:

```csharp
// File: learn/IntA.DriverPrototype/IntA.DriverPrototype/MauiProgram.cs @ int-a
#if DEBUG
        // The debugger's output window, when one is attached.
        builder.Logging.AddDebug();
#endif
        // Standard output, which .NET for Android writes to logcat: one plain line per entry.
        builder.Logging.AddSimpleConsole(console =>
        {
            console.SingleLine = true;
            console.ColorBehavior = LoggerColorBehavior.Disabled;
        });
```

`Microsoft.Extensions.Logging.Console` 11.0.0 is pinned in the interlude's own `Directory.Packages.props`. Its text shows the message but not the fields; Interlude B sends the entries to a backend that keeps them.

### What Android does underneath

Each event mirrors a callback on Android's `Activity`. Microsoft's lifecycle documentation gives the mapping. On the emulator, Android's event log (`adb logcat -b events`, the `wm_on_*_called` lines) confirmed it for every event but `Created`: each `Window` event followed its callback within 2 ms, and `Destroying` within 20 ms.

| `Window` event | Android `Activity` callback | Typical cause |
|---|---|---|
| `Created` | `OnPostCreate` | The app starts |
| `Activated` | `OnResume` | The app is in front and has focus |
| `Deactivated` | `OnPause` | A dialog covers it, or it is leaving |
| `Stopped` | `OnStop` | No longer visible: home screen, a call |
| `Resumed` | `OnRestart` | The driver comes back to a stopped app |
| `Destroying` | `OnDestroy` | The activity finishes, for example Back |

`Stopped` is the last event a backgrounded app can count on. Microsoft's documentation says to cancel long-running work there, because "there's no guarantee that an app will resume from this state". Anything the driver asked for that matters must already be saved. Section 19.6 builds Ohmline's answer, a durable outbox drained only while the window is in the foreground, and section 19.10 returns to suspension when it asks whether a phone should run actors.

> **Try it**
>
> ```bash
> git checkout int-a
> adb logcat -c
> adb shell input keyevent KEYCODE_HOME
> adb shell monkey -p example.ohmline.prototype -c android.intent.category.LAUNCHER 1
> adb logcat -d -v brief -s DOTNET
> ```
>
> With the prototype running, the `monkey` command brings it back as a tap on its icon would. Going home and coming back logs four entries:
>
> ```text
> $ adb logcat -d -v brief -s DOTNET
> --------- beginning of main
> I/DOTNET  ( 2129): info: IntA.DriverPrototype.App[0] Window lifecycle Deactivated
> I/DOTNET  ( 2129): info: IntA.DriverPrototype.App[0] Window lifecycle Stopped
> I/DOTNET  ( 2129): info: IntA.DriverPrototype.App[0] Window lifecycle Resumed
> I/DOTNET  ( 2129): info: IntA.DriverPrototype.App[0] Window lifecycle Activated
> ```
>
> Now clear the log, go home again, and run `adb shell am kill example.ohmline.prototype`, which kills a background app the way Android does when memory runs short. Add `ActivityManager` to the tags you read:
>
> ```text
> $ adb logcat -d -v brief -s DOTNET ActivityManager
> I/DOTNET  ( 2129): info: IntA.DriverPrototype.App[0] Window lifecycle Deactivated
> I/DOTNET  ( 2129): info: IntA.DriverPrototype.App[0] Window lifecycle Stopped
> I/ActivityManager(  713): Killing 2129:example.ohmline.prototype/u0a217 (adj 700): kill background
> ...
> ```
>
> There is no `Destroying`. Launch the app again and it logs `Created` and `Activated` from a new process id.

## A.4 XAML layouts from a paper prototype

### Start on paper

A **paper prototype** is a sketch of each screen, drawn before any code and tested by asking a person to "tap" it with a finger. It is cheap to throw away, which is the point: the team argues about what the driver needs, not about XAML. The diagram records the prototype's sketch from top to bottom.

```mermaid
flowchart TB
    subgraph find["Find a charger"]
        h1["Heading: Chargers near you"]
        f["Filter: only chargers with a free connector"]
        card["Card per charger: name, distance, availability, price, Charge here"]
        note["Caption: prototype data, not live"]
        h1 --> f --> card --> note
    end
    subgraph start["Start charging"]
        h2["Heading: charger name"]
        c["Connector picker"]
        cap["Spend cap entry and error line"]
        btn["Start charging button, at the bottom"]
        h2 --> c --> cap --> btn
    end
    card -->|"Charge here"| h2
```

Each card leads to *Start charging* for that charger. The start button sits at the bottom of the screen on purpose: on a tall phone held in one hand, the bottom third is where the thumb reaches.

### From boxes to layouts

XAML describes the same tree. Read the sketch as rows: a `Grid` with `RowDefinitions="Auto,Auto,*,Auto"` gives the heading, the filter and the caption their natural height (`Auto`) and the list everything left (`*`). Inside a row, a `VerticalStackLayout` stacks children with a fixed spacing, and a nested `Grid` with `ColumnDefinitions="*,Auto"` puts a label and a switch side by side.

```xaml
<!-- File: learn/IntA.DriverPrototype/IntA.DriverPrototype/Pages/FindChargerPage.xaml @ int-a -->
<!-- Paper sketch, top to bottom: heading, a filter, the list, where the data came from. -->
<Grid RowDefinitions="Auto,Auto,*,Auto" RowSpacing="12" Padding="16">

  <Label Text="Chargers near you"
         Style="{StaticResource Headline}"
         SemanticProperties.HeadingLevel="Level1" />

  <Grid Grid.Row="1" ColumnDefinitions="*,Auto" ColumnSpacing="12">
    <Label Text="Only chargers with a free connector"
           VerticalOptions="Center" />
    <Switch x:Name="OnlyFree"
            Grid.Column="1"
            Toggled="OnOnlyFreeToggled"
            SemanticProperties.Description="Only chargers with a free connector" />
  </Grid>

  <ScrollView Grid.Row="2">
    <VerticalStackLayout x:Name="ChargerList" Spacing="12" />
  </ScrollView>

  <Label Grid.Row="3"
         Text="Prototype data: these chargers are not live."
         Style="{StaticResource Caption}" />
</Grid>
```

No element sets a size: rows and columns size themselves from content and screen, so the page works on any phone and with large text. Colours and fonts come from named styles in `Resources/Styles/Styles.xaml`. The prototype declares the XAML namespaces explicitly; the .NET 11 template leaves them implicit, which compiles the same way.

Each card is its own `ContentView`, `ChargerRow.xaml`, with a two-column `Grid` for name and distance, availability and price, and a full-width button. *Start charging* is a `Grid` with two rows, `*,Auto`: a `ScrollView` holding the form, and the button pinned below it.

### Plain code-behind, for now

The page fills its list in its code-behind file, the C# partial class compiled together with the XAML:

```csharp
// File: learn/IntA.DriverPrototype/IntA.DriverPrototype/Pages/FindChargerPage.xaml.cs @ int-a
private void OnOnlyFreeToggled(object? sender, ToggledEventArgs e) => ShowChargers();

private void ShowChargers()
{
    ChargerList.Children.Clear();
    foreach (var charger in NearbyChargers.Sample)
    {
        if (OnlyFree.IsToggled && charger.AvailableConnectors == 0)
            continue;
        var row = new ChargerRow(charger);
        row.ChargeRequested += async (_, chosen) =>
            await Navigation.PushAsync(new StartChargingPage(chosen));
        ChargerList.Children.Add(row);
    }
}
```

`x:Name="ChargerList"` in the XAML becomes the field `ChargerList` here. `NearbyChargers.Sample` lives in the core library, three `ChargerSummary` records for charge points such as `OHM-SLC-0042` with connectors like `OHM-SLC-0042/2`. `Navigation.PushAsync` puts *Start charging* on top of the Shell's navigation stack, and the system back button pops it.

This works for two screens and already shows the strain: the page creates views by hand, rebuilds them all when one switch changes, wires events between views, and cannot be tested without a running app. Interlude C moves this logic into a view model with data binding, starting from a page just like this one.

> **Try it**
>
> ```bash
> git checkout int-a
> dotnet build learn/IntA.DriverPrototype/IntA.DriverPrototype/IntA.DriverPrototype.csproj \
>   -t:Run -f net11.0-android
> ```
>
> Tap *Charge here* on bus depot bay 2. *Start charging* shows `OHM-SLC-0042/2 (50 kW)`, the one free connector. Type `250` and press *Start charging*: a red line reads "Choose a spend cap from 5 to 200 dollars." Change it to `40` and the prototype answers "Would start charging on OHM-SLC-0042/2 (50 kW) with a cap of 40.00 USD."

## A.5 A usability pass

### Four checks for a phone in a car park

A driver uses the app outdoors, in a hurry, sometimes in gloves or with a screen reader. Four checks catch most of what goes wrong.

**Touch targets.** Android's accessibility guidance asks for touch targets of at least 48 × 48 dp, and MAUI's device-independent units are dp on Android. The template's styles use 44, Apple's number. The prototype raises them to 48:

```xaml
<!-- File: learn/IntA.DriverPrototype/IntA.DriverPrototype/Resources/Styles/Styles.xaml @ int-a -->
<!-- 48 x 48 is Android's minimum touch target; the template's 44 is Apple's (section A.5). -->
<Style TargetType="Button">
  <!-- ... -->
  <Setter Property="MinimumHeightRequest" Value="48" />
  <Setter Property="MinimumWidthRequest" Value="48" />
```

**Font scaling.** Android lets users enlarge text, and MAUI scales font sizes with it by default (`FontAutoScalingEnabled` is true). The danger is a page that cannot grow: fixed heights clip text, and a row that only fits at 100% spills off screen. At a font scale of 2.0 on the emulator, the prototype's labels wrap and the list scrolls, but the price column squeezes the charger's name into two lines. Android 14 and later [scale large text less than small text](https://developer.android.com/about/versions/14/features#non-linear-font-scaling), so test at the largest setting rather than assuming everything doubles.

**Contrast.** The Web Content Accessibility Guidelines (WCAG) 2.2 ask for a contrast ratio of at least 4.5:1 for normal text. The template's placeholder colour, light grey `#C8C8C8` on white, reaches 1.67:1. Bright sunlight makes it worse. The prototype uses `#6E6E6E`, at 5.1:1.

**Screen reader names.** TalkBack, Android's screen reader, speaks a control's text when it receives focus. Controls without text need `SemanticProperties.Description`, headings need `SemanticProperties.HeadingLevel` so TalkBack users can jump between them, and state must never be shown by colour alone: the cards say "No connector free" as well as greying the button. Two details are less obvious. Three buttons that all say "Charge here" sound identical, so each card's button gets a description naming its charger. And on Android an `Entry` must not get a `Description`, because it stops TalkBack's editing actions:

```xaml
<!-- File: learn/IntA.DriverPrototype/IntA.DriverPrototype/Pages/StartChargingPage.xaml @ int-a -->
<!-- No SemanticProperties.Description on an Entry: on Android it stops TalkBack's
     editing actions. TalkBack reads the placeholder instead. -->
<Entry x:Name="SpendCapEntry"
       Keyboard="Numeric"
       Placeholder="Spend cap in US dollars, such as 40" />
```

When validation fails, the page also calls `SemanticScreenReader.Announce` with the error, because a new red line is invisible to someone who cannot see it.

### Checks a test can make

Half of these checks need only the XAML. `IntA.DriverPrototype.Tests` reads the head's XAML files as plain XML, without loading MAUI, and fails when an input style is under 48 units, a page sets a fixed font size or turns off scaling, an input has no name, or a text colour misses 4.5:1 in either theme:

```csharp
// File: learn/IntA.DriverPrototype/IntA.DriverPrototype.Tests/Usability/UsabilityTests.cs @ int-a
foreach (var style in Styles().Root!.Elements(Maui + "Style"))
{
    var background = SetterValue(style, "BackgroundColor") is { } b
        ? ColorKey(b, theme)!
        : page;
    foreach (var property in (string[])["TextColor", "PlaceholderColor", "TitleColor"])
    {
        if (SetterValue(style, property) is not { } value)
            continue;
        var text = ColorKey(value, theme)!;
        Contrast.Ratio(colors[text], colors[background]).ShouldBeGreaterThanOrEqualTo(
            Contrast.MinimumForText,
            $"{Describe(style)}.{property}: {text} on {background} ({theme})");
    }
}
```

Each style's text colours are checked against its own background, or the page's. `Contrast.Ratio` implements the WCAG luminance formula, and disabled states are skipped because WCAG exempts inactive controls. The tests run in under a second on any machine and guard against regressions. They cannot tell you whether a driver finds the right button; only a person can.

### The checklist for your team's app

Apply this to your own app this week, and record what you find in your team's repository:

1. Every tappable thing is at least 48 × 48 dp, including icons and list rows.
2. No page sets a font size or a fixed height on text; with the font scale at its maximum, nothing is clipped and everything can still be reached.
3. Every text colour reaches 4.5:1 on its background, in light and dark theme.
4. With TalkBack on, every control announces a name that makes sense on its own, and headings are marked.
5. No state is shown by colour alone.
6. The main action sits where a thumb reaches it.
7. Errors are written in the driver's words and announced to the screen reader.

> **Try it**
>
> ```bash
> git checkout int-a
> dotnet test --project learn/IntA.DriverPrototype/IntA.DriverPrototype.Tests
> ```
>
> The run reports `total: 18, failed: 0`: spend cap and availability tests from the core library, and the usability checks. No emulator or workload is needed.

## Summary

- A .NET MAUI app for Android needs the `maui-android` workload (pinned to set 11.0.100.1), an Android SDK, a JDK and an emulator; `InstallAndroidDependencies` installs the SDK and JDK.
- One project produces one head per target framework. The course builds `net11.0-android` because its tool chain runs everywhere, and keeps logic that needs no phone in a plain `net11.0` library.
- The operating system drives the app through `Created`, `Activated`, `Deactivated`, `Stopped`, `Resumed` and `Destroying`, which map to Android's activity callbacks. A process killed in the background raises no event, so anything that matters must be saved by `Stopped`.
- A message template keeps log values as named fields, and on Android a console logger is a way to see them in logcat.
- A paper sketch becomes XAML row by row: `Grid` rows for structure, `VerticalStackLayout` for stacks, no fixed sizes, and styles for colours and fonts.
- Usability for drivers means 48 dp targets, text that scales, 4.5:1 contrast and names a screen reader can speak; tests over the XAML catch regressions, and people with phones catch the rest.

## Exercises

1. **Reflect.** The prototype logs every lifecycle event. A production app with 50,000 drivers would send these entries somewhere. Decide which events deserve a log entry and which deserve none, weighing what operations needs during an incident, the cost of every phone sending data, and the driver's privacy.
2. **Reflect.** Sketch your own app's next screen on paper and test it with someone outside your team. Decide what changed between the sketch and what you would have built directly in XAML, and what that test cost.
3. **Extend.** At 200% font scale, a card's price column squeezes the charger's name. Starting from `int-a`, change `ChargerRow.xaml` so the price moves to its own row, run it on the emulator with `adb shell settings put system font_scale 2.0`, and keep `dotnet test` green. Set the scale back to `1.0` afterwards.
4. **Extend.** Starting from `int-a`, keep unfinished input across a kill: when the window raises `Stopped`, write the spend cap the driver has typed to `Preferences`, and restore it in the page's constructor. Prove it works by typing a value, going home, running `adb shell am kill` and launching the app again.
5. **Break it.** In `Resources/Styles/Styles.xaml`, change the `Entry` style's light `PlaceholderColor` from `Gray500` to `Gray200`, the template's colour. Expect `Every_text_colour_meets_the_contrast_minimum(theme: "Light")` to fail with a ratio of `1.6730922959950039` and the message `Entry.PlaceholderColor: Gray200 on White (Light)`.
6. **Break it.** Add `SemanticProperties.Description="Spend cap"` to the `Entry` on *Start charging*. Expect `Every_input_has_a_name_a_screen_reader_can_say` to fail with "use a Placeholder, not a Description", then turn on TalkBack on the emulator and try to edit the field to see why the rule exists.

## Further reading

- Microsoft, [*App lifecycle*](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/app-lifecycle?view=net-maui-11.0) (.NET MAUI, 2026). The six `Window` events, their mapping to Android, iOS and Windows, and what to do in each.
- Android Developers, [*The activity lifecycle*](https://developer.android.com/guide/components/activities/activity-lifecycle) (2026). Android's account of `onPause`, `onStop` and process death.
- Microsoft, [*Install .NET for Android dependencies*](https://learn.microsoft.com/en-us/dotnet/android/getting-started/installation/dependencies) (2026). `InstallAndroidDependencies`, its properties, and installing the SDK and JDK by hand.
- Microsoft, [*Build accessible apps with semantic properties*](https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/accessibility?view=net-maui-11.0) (.NET MAUI, 2026). Semantic properties, the Android `Entry` warning and a checklist.
- Android Developers, [*Make apps more accessible*](https://developer.android.com/guide/topics/ui/accessibility/apps) (2026). Touch target size, contrast and testing with TalkBack and Accessibility Scanner.
- W3C, [*Web Content Accessibility Guidelines (WCAG) 2.2*](https://www.w3.org/TR/WCAG22/) (2023), success criterion 1.4.3 "Contrast (Minimum)". The 4.5:1 rule and the relative luminance formula the tests implement.
- Jakob Nielsen, ["Paper Prototyping: Getting User Data Before You Code"](https://www.nngroup.com/articles/paper-prototyping/) (Nielsen Norman Group, 2003). Why testing a paper mock-up with users finds problems while changing them is still cheap.
