# Interlude C. MVVM, Binding and Navigation

Your team has a rule to add to the driver prototype. Ohmline will not hold more than USD 150 on a driver's card, and a hold under USD 5 costs more in card fees than it is worth, so the spend cap on *Start charging* must lie between the two. The change is three lines in the page's click handler. Checking it takes longer. Someone boots the emulator, deploys the app, opens *Find a charger*, taps a charge point at the bus depot, types `4.99` and taps the button. Then `151`, then `forty`, then an empty box. A quarter of an hour later the rule works, and nothing will tell you when someone breaks it next month.

The same afternoon a classmate notices that the page sends an empty connector id to the server when nobody picked a connector. The fix is one more `if`, and one more round on the emulator.

Both problems have one cause. In the code-behind pages from Interlude A, a screen's rules, its state and its controls live in one class, and only a running app can create that class. This interlude moves the rules and the state into **view models**, plain C# classes in a core library like the one in section 19.4. The pages bind to them, and a test project checks them in about a second.

> **In this interlude you will:**
>
> - move the *Start charging* rules out of a click handler into a view model that a plain `net11.0` test can create;
> - declare observable properties and async commands with CommunityToolkit.Mvvm 8.4.2, so the *Start charging* button is enabled only for valid input;
> - bind both pages with compiled bindings, and watch the build reject a misspelled property name;
> - show nearby charge points in a `CollectionView` fed by one `ObservableCollection`, with an empty view;
> - navigate from *Find a charger* to *Start charging* through a Shell route, behind a navigation port the core declares;
> - run 16 view-model tests without MAUI, an emulator or a server.

> **Starting point:** the code-behind pages from Interlude A. This interlude's code is a standalone copy of the driver prototype in `learn/IntC.DriverMvvm/`, at tag `int-c`. It does not depend on Interlude A's folder or on the chapter tags around it.
>
> ```bash
> git checkout int-c
> ```
>
> The core and its tests need only the .NET 11 SDK. The head needs the `maui-android` workload, an Android SDK and a JDK (section A.1).

| Project | Target | Holds |
|---|---|---|
| `IntC.DriverMvvm.Core` | `net11.0` | `NearbyCharger`, two view models, the ports `IChargingApi` and `INavigator` |
| `IntC.DriverMvvm.Core.Tests` | `net11.0` | xUnit v3 and Shouldly tests with two fakes |
| `IntC.DriverMvvm.App` | `net11.0-android` | Pages, `AppShell`, `MauiProgram`, two adapters |

## C.1 Code-behind and why it does not scale

The head keeps one code-behind page, `Before/CodeBehindPage`, that no route opens. It is *Start charging* as Interlude A left it, with the spend-cap rule added in the obvious place:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/Before/CodeBehindPage.xaml.cs @ int-c
private async void OnStartClicked(object? sender, EventArgs e)
{
    var connectorId = ConnectorEntry.Text?.Trim() ?? "";
    if (!decimal.TryParse(SpendCapEntry.Text, NumberStyles.Number,
            CultureInfo.InvariantCulture, out var spendCap)
        || spendCap is < 5m or > 150m)
    {
        MessageLabel.Text = "Enter a spend cap from 5 to 150 USD.";
        return;
    }

    StartButton.IsEnabled = false;
    try
    {
        var accepted = await _api.StartChargingAsync(connectorId, spendCap, default);
        // ...
    }
    // ...
    finally
    {
        StartButton.IsEnabled = true;
    }
}
```

The handler reads controls, applies a business rule, calls the server, and manages the button and the message. Together these cause three problems.

**The rule cannot be tested.** To run `OnStartClicked`, a test must create the page, and a page needs MAUI's runtime, which runs only in an app. A plain `net11.0` test project cannot even reference a head that targets `net11.0-android`.

**The state lives in the controls.** The spend cap is `SpendCapEntry.Text`, and whether the button works is `StartButton.IsEnabled`. No object describes what the screen shows.

**Every rule needs more wiring.** Enabling the button only for a valid cap means another handler on the entry's `TextChanged`, and the empty connector id slips through. An exception other than `HttpRequestException` escaping this `async void` handler crashes the app.

**Model-View-ViewModel** (MVVM) splits a screen in three. The *model* is the data and the server behind it: `NearbyCharger` and `IChargingApi`. The *view* is the XAML page. The *view model* holds the screen's state as properties and its actions as commands, and knows no controls. **Data binding** connects view and view model: the page declares that an `Entry` shows `SpendCapText`, and the binding engine copies values between them. The view models go into the core, the split section 19.4 made for `Ohmline.Mobile`:

```mermaid
flowchart LR
    subgraph head["IntC.DriverMvvm.App (net11.0-android)"]
        page["StartChargingPage.xaml"]
        nav["ShellNavigator"]
        api["PrototypeChargingApi"]
    end
    subgraph core["IntC.DriverMvvm.Core (net11.0)"]
        vm["StartChargingViewModel"]
        inav["INavigator"]
        iapi["IChargingApi"]
    end
    tests["IntC.DriverMvvm.Core.Tests"]
    page -- "bindings" --> vm
    vm --> iapi
    nav -. "implements" .-> inav
    api -. "implements" .-> iapi
    tests --> vm
```

Arrows point from the code that depends to the code it depends on. The head's adapters implement ports the core declares, so tests reach the view model without MAUI. The cost is more files and one more indirection between a control and the code behind it, and a binding to the wrong name fails quietly unless the build checks it (section C.3).

## C.2 Observable properties and commands

A binding can only follow a value that announces its changes. In .NET the announcement is `INotifyPropertyChanged`: one event, `PropertyChanged`, carrying the name of the property that changed. Written by hand, each property needs a backing field, an equality check and a call that raises the event.

CommunityToolkit.Mvvm 8.4.2 writes them for you. `ObservableObject` implements the interface, and **source generators**, compiler plugins that add code during the build, expand short declarations:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core/Charging/StartChargingViewModel.cs @ int-c
public sealed partial class StartChargingViewModel(IChargingApi api) : ObservableObject
{
    // ...
    [ObservableProperty]
    public partial NearbyCharger? Charger { get; set; }

    /// <summary>The free connectors' ids, for the picker.</summary>
    public ObservableCollection<string> Connectors { get; } = [];

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(StartChargingCommand))]
    public partial string? SelectedConnector { get; set; }

    /// <summary>What the driver typed, in USD; checked by <see cref="CanStartCharging"/>.</summary>
    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(StartChargingCommand))]
    public partial string SpendCapText { get; set; } = "40";
```

Each `[ObservableProperty]` sits on a **partial property**: you declare it, and the generator writes its body. The generated setter returns if the value is unchanged. Otherwise it stores the value through the `field` keyword of section 3.2, calls `OnSpendCapTextChanged` and raises `PropertyChanged`.

> **Version note:** CommunityToolkit.Mvvm 8.4 added partial properties, which need C# 13 or later. With `net11.0`'s default of C# 15 they build with no warnings under the sample's `TreatWarningsAsErrors`; with `LangVersion` 12 the same code fails with CS8703. The older field form, `[ObservableProperty] private string? _message;`, also built without warnings in a scratch project with the same settings, and the toolkit's documentation still shows it.

### Commands

A button executes an `ICommand`, which has three members: `Execute`, `CanExecute` and the event `CanExecuteChanged`. The button disables itself while `CanExecute` returns false, and asks again whenever the event fires. `[RelayCommand]` generates the command from a method:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core/Charging/StartChargingViewModel.cs @ int-c
[RelayCommand(CanExecute = nameof(CanStartCharging))]
private async Task StartChargingAsync(CancellationToken cancellationToken)
{
    var connectorId = SelectedConnector!;
    var spendCap = ReadSpendCap()!.Value;
    try
    {
        var accepted = await api.StartChargingAsync(connectorId, spendCap, cancellationToken);
        Message = accepted
            ? $"Charging requested on {connectorId}, up to USD {spendCap:0.00}."
            : $"{connectorId} cannot start right now. Try another connector.";
    }
    catch (HttpRequestException)
    {
        Message = "Ohmline cannot be reached. Check your connection and try again.";
    }
}

private bool CanStartCharging() => SelectedConnector is not null && ReadSpendCap() is not null;
```

The generator drops `Async`, so the page binds to `StartChargingCommand`. The method returns a `Task`, so the command is an `IAsyncRelayCommand` that passes a `CancellationToken` through. Its `AllowConcurrentExecutions` option defaults to false, so `CanExecute` stays false while one execution is pending: a second tap cannot start a second request. `IsRunning` is true meanwhile, and the page binds a spinner to it.

`CanExecute` names the guard, but a command cannot know when the guard's answer might change. `[NotifyCanExecuteChangedFor]` makes the setters of `SelectedConnector` and `SpendCapText` raise the command's `CanExecuteChanged`, so the button asks again as the driver types. Both rules from the opening now sit in `CanStartCharging` and `ReadSpendCap`, and the view model never mentions a button.

> **Try it**
>
> ```bash
> git checkout int-c
> dotnet build learn/IntC.DriverMvvm/IntC.DriverMvvm.Core -p:EmitCompilerGeneratedFiles=true
> find learn/IntC.DriverMvvm/IntC.DriverMvvm.Core/obj -path '*generated*' -name '*.g.cs'
> ```
>
> The build reports `0 Warning(s)`, and `find` lists seven generated files, among them `IntC.DriverMvvm.Core.Charging.StartChargingViewModel.StartChargingAsync.g.cs`. In the generated `StartChargingViewModel.g.cs`, the `SpendCapText` setter ends with `StartChargingCommand.NotifyCanExecuteChanged();`.

## C.3 Bindings: one-way, two-way and compiled

A binding connects a **target**, a bindable property of a control such as `Entry.Text`, to a **source**, a property of the object in the control's `BindingContext`. Controls inherit the page's `BindingContext`, so the page sets it once, in its constructor, to the view model that dependency injection hands it. Here is *Start charging*, with no `x:Name` and no event handler:

```xaml
<!-- File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/Pages/StartChargingPage.xaml @ int-c -->
<ContentPage
  x:Class="IntC.DriverMvvm.App.Pages.StartChargingPage"
  xmlns:charging="clr-namespace:IntC.DriverMvvm.Core.Charging;assembly=IntC.DriverMvvm.Core"
  x:DataType="charging:StartChargingViewModel"
  Title="Start charging">

  <VerticalStackLayout Padding="16" Spacing="12">
    <Label Text="{Binding Charger.ChargePointId}" FontSize="22" FontAttributes="Bold" />
    <Label Text="{Binding Charger.SiteName}" />

    <Picker Title="Connector"
            ItemsSource="{Binding Connectors}"
            SelectedItem="{Binding SelectedConnector}" />

    <Label Text="Spend cap in USD (5 to 150)" />
    <Entry Text="{Binding SpendCapText}" Keyboard="Numeric" />

    <Button Text="Start charging" Command="{Binding StartChargingCommand}" />
    <ActivityIndicator IsRunning="{Binding StartChargingCommand.IsRunning}" />
    <Label Text="{Binding Message}" />
  </VerticalStackLayout>

</ContentPage>
```

The page declares neither MAUI's default XML namespace nor `x:`. MAUI 11's implicit XAML namespaces supply both, as in the pages `dotnet new maui` creates.

A binding's mode sets which way data flows. A `Label`'s `Text` is **one-way**: the target is updated whenever `PropertyChanged` names the source. `Entry.Text`, `Switch.IsToggled` and `Picker.SelectedItem` default to **two-way**: when the driver types, the binding writes the text back into `SpendCapText`, whose setter raises `CanExecuteChanged`. **One-time** bindings read the source only when the binding context changes, and **one-way-to-source** bindings only write back.

### Compiled bindings

Without type information, a binding path is a string that the engine looks up by reflection at run time. A wrong name leaves the control empty, with a message in the debug output that nobody reads on a phone. `x:DataType` tells the XAML compiler the binding context's type, so it resolves every path at build time and generates code that reads the property directly. Microsoft's documentation measures such bindings at about eight times faster to resolve.

The head keeps a demonstration page, `Demos/MisspelledBindingPage.xaml`, compiled only on request. It binds an `Entry` to `SpendCap`, which `StartChargingViewModel` does not have:

```text
$ dotnet build learn/IntC.DriverMvvm/IntC.DriverMvvm.App/IntC.DriverMvvm.App.csproj -f net11.0-android -p:DemoCompileErrors=true
...
.../IntC.DriverMvvm.App/Demos/MisspelledBindingPage.xaml(8,11): error MAUIG2045: Binding: Property "SpendCap" not found on "global::IntC.DriverMvvm.Core.Charging.StartChargingViewModel". The binding will use slower reflection-based binding at runtime. ...
    0 Warning(s)
    1 Error(s)
```

Read to the end: the binding "will use slower reflection-based binding at runtime". MAUIG2045 is a warning, and the sample's `TreatWarningsAsErrors` makes it an error. With `-p:TreatWarningsAsErrors=false` the build succeeds with `1 Warning(s)`, and the broken binding ships.

> **Version note:** Microsoft's compiled-bindings page says invalid binding expressions are reported as build errors, and lists warnings XC0022 to XC0025 for bindings that cannot be compiled. With MAUI 11.0.0 and its XAML source generator, the sample's builds report a misspelled path as warning MAUIG2045 instead. Keep warnings as errors in your own system's head.

> **Try it**
>
> ```bash
> git checkout int-c
> export ANDROID_HOME=$HOME/Android/Sdk
> dotnet build learn/IntC.DriverMvvm/IntC.DriverMvvm.App/IntC.DriverMvvm.App.csproj \
>   -f net11.0-android -warnaserror
> dotnet build learn/IntC.DriverMvvm/IntC.DriverMvvm.App/IntC.DriverMvvm.App.csproj \
>   -f net11.0-android -p:DemoCompileErrors=true
> ```
>
> The first build ends with `0 Warning(s)` and `0 Error(s)` and writes `example.ohmline.intc-Signed.apk`. The second fails with the single MAUIG2045 error above.

## C.4 Collections and templates

*Find a charger* shows a list that changes: the first load fills it, and the *Only show free connectors* switch hides charge points whose connectors are all in use. `PropertyChanged` fires when a property is assigned a new list, not when items are added to the list it holds. `ObservableCollection<T>` raises a second event, `CollectionChanged`, for every `Add`, `Remove` and `Clear`, and a list control updates only the rows that changed. So the view model keeps one collection for its whole life and refills it in place:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core/Chargers/FindChargerViewModel.cs @ int-c
/// <summary>What the list shows. The page binds to it once; only its contents change.</summary>
public ObservableCollection<NearbyCharger> Chargers { get; } = [];

/// <summary>Hide charge points whose connectors are all in use.</summary>
[ObservableProperty]
public partial bool OnlyAvailable { get; set; }
// ...
partial void OnOnlyAvailableChanged(bool value) => Show();

/// <summary>Refills the list in place, so the page keeps its one collection.</summary>
private void Show()
{
    Chargers.Clear();
    foreach (var charger in _nearby.Where(c => c.IsAvailable || !OnlyAvailable))
    {
        Chargers.Add(charger);
    }
}
```

The generated setter calls the partial method `OnOnlyAvailableChanged`, so toggling the switch refilters. `Clear` and one `Add` per item raise one event each, which costs nothing for a dozen charge points; for hundreds, assign a new collection and raise `PropertyChanged` once. Collection changes belong on the UI thread. In the app a command starts there and each `await` resumes there, as long as no view model adds `ConfigureAwait(false)`.

`CollectionView` draws each item with a `DataTemplate`, whose binding context is the item, so the template declares its own `x:DataType`:

```xaml
<!-- File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/Pages/FindChargerPage.xaml @ int-c -->
<CollectionView Grid.Row="3" ItemsSource="{Binding Chargers}"
                EmptyView="No charge points nearby yet. Tap Search again.">
  <CollectionView.ItemTemplate>
    <DataTemplate x:DataType="chargers:NearbyCharger">
      <Grid ColumnDefinitions="*,Auto" Padding="0,8">
        <VerticalStackLayout>
          <Label Text="{Binding ChargePointId}" FontAttributes="Bold" />
          <Label Text="{Binding SiteName}" />
          <Label Text="{Binding AvailabilityText}" />
          <Label Text="{Binding DistanceText}" FontSize="12" />
        </VerticalStackLayout>
        <Button Grid.Column="1" Text="Choose" VerticalOptions="Center"
                Command="{Binding ChooseCommand, Source={RelativeSource
                          AncestorType={x:Type chargers:FindChargerViewModel}}}"
                CommandParameter="{Binding .}" />
      </Grid>
    </DataTemplate>
  </CollectionView.ItemTemplate>
</CollectionView>
```

Without its `x:DataType`, the template would inherit the page's type, `FindChargerViewModel`, and resolve its paths against the wrong class. Removing it gives four MAUIG2045 warnings, one per label, such as `Property "ChargePointId" not found on "global::IntC.DriverMvvm.Core.Chargers.FindChargerViewModel"`. The labels bind to computed properties of the `NearbyCharger` record, such as `AvailabilityText` (`1 of 2 connectors available`); a value converter in the head would do the same job where no test reaches it.

The *Choose* button needs the page's view model, not the row's item, so its `RelativeSource` walks up to the nearest ancestor whose binding context is a `FindChargerViewModel`. MAUI 11 compiles such a binding when its `AncestorType` resolves, and the head builds with no XC0025 warning. `{Binding .}` passes the row's `NearbyCharger` as the command's parameter.

`EmptyView` is shown when `ItemsSource` is null or empty: before the first load, and when the filter hides everything. A view or a template can replace the string when the empty state needs a button. How the list, its empty view and the spinner look on a phone was not checked on an emulator for this interlude; the [EmptyView documentation](https://learn.microsoft.com/en-us/dotnet/maui/user-interface/controls/collectionview/emptyview) shows the expected results.

## C.5 Shell routes and navigation parameters

**Shell** gives a MAUI app URI-based navigation: each page has a **route**, and `Shell.Current.GoToAsync(route)` pushes the page registered for it. The root page is a `ShellContent` in `AppShell.xaml` with the route `Routes.FindCharger`. *Start charging* is a detail page, never shown on its own, so it is registered in code:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/AppShell.xaml.cs @ int-c
public AppShell()
{
    InitializeComponent();
    // A detail page: pushed on top of Find a charger, never shown on its own.
    Routing.RegisterRoute(Routes.StartCharging, typeof(StartChargingPage));
}
```

`MauiProgram` registers both pages and view models as transient services. According to the .NET MAUI dependency-injection documentation, during Shell navigation MAUI "will create that page and inject any dependencies into its constructor", so each visit gets a new `StartChargingViewModel`.

Primitive values can travel in the query string, but the next screen needs the whole `NearbyCharger`. `GoToAsync` also accepts objects. A `Dictionary<string, object>` is kept for the page's lifetime and applied again when the driver navigates back to it; a `ShellNavigationQueryParameters` is single use. The receiving page, or its `BindingContext`, gets the values through `[QueryProperty]`, which the documentation says is not trim safe, or through `IQueryAttributable`.

`Shell` and `IQueryAttributable` are MAUI types, which the core may not reference. So the core declares the port it needs, and the view model navigates through it:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core/Navigation/INavigator.cs @ int-c
public interface INavigator
{
    Task GoToAsync(string route, IReadOnlyDictionary<string, object> parameters);
}
```

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core/Chargers/FindChargerViewModel.cs @ int-c
[RelayCommand(CanExecute = nameof(CanChoose))]
private Task ChooseAsync(NearbyCharger? charger) =>
    navigator.GoToAsync(
        Routes.StartCharging,
        new Dictionary<string, object> { [Routes.Charger] = charger! });

private static bool CanChoose(NearbyCharger? charger) => charger is { IsAvailable: true };
```

This command and its guard take the row's charge point as a parameter, so a full charge point's *Choose* button is disabled. `Routes` keeps route names and parameter keys as constants in the core. The head's adapter chooses the single-use form:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/Platform/ShellNavigator.cs @ int-c
public sealed class ShellNavigator : INavigator
{
    public Task GoToAsync(string route, IReadOnlyDictionary<string, object> parameters) =>
        Shell.Current.GoToAsync(route, new ShellNavigationQueryParameters(parameters));
}
```

`StartChargingPage` implements `IQueryAttributable` with one line that passes the values to `StartChargingViewModel.ApplyParameters`. That method fills `Connectors` with the free connectors' ids, such as `OHM-SLC-0042/1`, and selects the first. The path from tap to filled screen:

```mermaid
sequenceDiagram
    participant FindChargerViewModel
    participant ShellNavigator
    participant Shell
    participant StartChargingPage
    participant StartChargingViewModel
    FindChargerViewModel->>ShellNavigator: GoToAsync("start-charging", parameters)
    ShellNavigator->>Shell: GoToAsync(route, ShellNavigationQueryParameters)
    Shell->>StartChargingPage: resolve from the container
    Shell->>StartChargingPage: ApplyQueryAttributes(query)
    StartChargingPage->>StartChargingViewModel: ApplyParameters(query)
```

Only the middle three participants depend on MAUI, so everything a test needs to check happens in the view models at either end. The diagram follows the Shell documentation; this navigation has not been tapped through on an emulator. Passing the whole record is convenient, but it does not survive Android ending the app's process in the background, which passing an id and reloading would (exercise 5).

## C.6 Testing a view model without an emulator

`IntC.DriverMvvm.Core.Tests` is a plain `net11.0` project; `learn/Directory.Build.props` makes it an xUnit v3 test executable with Shouldly. `FakeChargingApi` stands in for the server: two charge points, or an `HttpRequestException`, and a `TaskCompletionSource` that holds a start request open. `RecordingNavigator` stands in for Shell:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core.Tests/RecordingNavigator.cs @ int-c
internal sealed class RecordingNavigator : INavigator
{
    public List<(string Route, IReadOnlyDictionary<string, object> Parameters)> Calls { get; } = [];

    public Task GoToAsync(string route, IReadOnlyDictionary<string, object> parameters)
    {
        Calls.Add((route, parameters));
        return Task.CompletedTask;
    }
}
```

The tests check three things the page relies on. First, change notifications, because a binding updates only when `PropertyChanged` names its property:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core.Tests/FindChargerViewModelTests.cs @ int-c
var screen = ScreenFor(new FakeChargingApi());
await screen.LoadCommand.ExecuteAsync(null);
var changed = new List<string?>();
screen.PropertyChanged += (_, e) => changed.Add(e.PropertyName);

screen.OnlyAvailable = true;

changed.ShouldBe([nameof(FindChargerViewModel.OnlyAvailable)]);
screen.Chargers.ShouldBe([FakeChargingApi.Depot]);
```

Second, `CanExecute`. A theory feeds six spend caps, from `40` to `forty`, to `StartChargingCommand.CanExecute`; another test counts `CanExecuteChanged` events; and this one checks that a second tap cannot start a second request:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core.Tests/StartChargingViewModelTests.cs @ int-c
var first = screen.StartChargingCommand.ExecuteAsync(null);

screen.StartChargingCommand.IsRunning.ShouldBeTrue();
screen.StartChargingCommand.CanExecute(null).ShouldBeFalse();
_api.StartAnswer.SetResult(true);
await first;
screen.StartChargingCommand.CanExecute(null).ShouldBeTrue();
_api.StartRequests.ShouldBe([("OHM-SLC-0042/1", 40m)]);
```

Third, navigation, checked by route and parameter rather than by what appears on screen:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core.Tests/FindChargerViewModelTests.cs @ int-c
await screen.ChooseCommand.ExecuteAsync(FakeChargingApi.Depot);

var (route, parameters) = _navigator.Calls.ShouldHaveSingleItem();
route.ShouldBe(Routes.StartCharging);
parameters[Routes.Charger].ShouldBe(FakeChargingApi.Depot);
```

These tests leave out whether a binding names the *right* property, whether Shell shows the page, and how the screen looks. Those need the app on an emulator or device, as in Interlude A. The split puts most of the risk where the fast tests reach it.

> **Try it**
>
> ```bash
> git checkout int-c
> dotnet test --project learn/IntC.DriverMvvm/IntC.DriverMvvm.Core.Tests
> ```
>
> The run reports `total: 16` and `failed: 0` in under a second: six tests for `FindChargerViewModel` and ten for `StartChargingViewModel`, six of them from the spend-cap theory.

## Summary

- Code-behind puts a screen's rules, state and controls in one class that only a running app can create. A view model holds the state and actions as plain C#, and the page binds to it.
- `[ObservableProperty]` on a partial property (C# 13 or later) generates the notifying setter; `[RelayCommand]` turns a method into a command, disabled while an async one runs, and `[NotifyCanExecuteChangedFor]` makes the button ask `CanExecute` again.
- Labels bind one-way and input controls two-way by default. `x:DataType` makes bindings compiled; with MAUI 11.0.0 a misspelled path is warning MAUIG2045, which stops the build only when warnings are errors.
- Every `DataTemplate` needs its own `x:DataType`, and a list is one `ObservableCollection` refilled in place on the UI thread.
- Shell resolves routed pages from the container and passes objects as navigation parameters, which the core sees only through its own `INavigator` port.
- With the server and Shell behind ports, a plain test project checks notifications, `CanExecute` and navigation in about a second.

## Exercises

1. **Reflect.** The spend-cap range lives in `ReadSpendCap`, in the view model. It could instead live in a type that every screen taking a spend cap shares, and the server has to check it again either way. For one screen of your own system, decide where each rule should live, weighing how fast the driver gets feedback, whether two screens need it, and which copy wins when the range changes.
2. **Extend.** When the filter hides every charge point, the empty view still says to tap *Search again*. Add an observable `EmptyMessage`, bind `EmptyView` to it, and test that toggling `OnlyAvailable` over full charge points changes it.
3. **Extend.** After the server accepts a start, navigate to a new *Session* route with the connector id, and prove it with a `RecordingNavigator` test. Then move one code-behind page of your own system to a view model, with the same kind of test.
4. **Break it.** Remove `[NotifyCanExecuteChangedFor(nameof(StartChargingCommand))]` from `SpendCapText` and run the tests. Expect `Changing_the_spend_cap_tells_the_button_to_ask_again` to fail with `asked should be 2 but was 0`, while the spend-cap theory still passes: `CanExecute` is computed when asked, but a real button would not ask.
5. **Reflect.** `ChooseAsync` passes the whole `NearbyCharger`. Compare passing only `OHM-SLC-0042` and reloading on *Start charging*, weighing an extra request, stale availability, and what survives when Android ends the app's process.
6. **Break it.** Delete `x:DataType="chargers:NearbyCharger"` from the template in `FindChargerPage.xaml` and build the head with `-warnaserror`. Expect four MAUIG2045 errors looking for the row's properties on `FindChargerViewModel`.

## Further reading

- Microsoft, *Data binding and MVVM* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/xaml/fundamentals/mvvm. The pattern in MAUI's own terms, with commands and binding contexts.
- Microsoft, *Compiled bindings* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/data-binding/compiled-bindings. `x:DataType`, the XC0022 to XC0025 warnings, compiled `RelativeSource` bindings in MAUI 11, and performance figures.
- Microsoft, *Binding mode* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/data-binding/binding-mode. Which properties default to two-way, one-way-to-source and one-time.
- Microsoft, *.NET MAUI Shell navigation* (2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/shell/navigation. Routes, retained versus single-use parameters, and `IQueryAttributable`.
- Microsoft, *Dependency injection* (.NET MAUI, 2026), https://learn.microsoft.com/en-us/dotnet/maui/fundamentals/dependency-injection. How Shell resolves routed pages and which lifetimes to choose.
- Microsoft, *ObservableProperty attribute* (CommunityToolkit.Mvvm, 2024), https://learn.microsoft.com/en-us/dotnet/communitytoolkit/mvvm/generators/observableproperty, and *RelayCommand attribute*, https://learn.microsoft.com/en-us/dotnet/communitytoolkit/mvvm/generators/relaycommand. Every option of the two generators.
- Microsoft, *Model-View-ViewModel*, in *Enterprise Application Patterns Using .NET MAUI* (2024), https://learn.microsoft.com/en-us/dotnet/architecture/maui/mvvm. Navigation services and view-model location in a larger app.
