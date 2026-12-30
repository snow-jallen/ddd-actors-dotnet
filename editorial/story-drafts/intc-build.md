# Interlude C. MVVM, Binding and Navigation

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

## C.1 Code-behind and why it does not scale

The sample has three projects:

| Project | Target | Holds |
|---|---|---|
| `IntC.DriverMvvm.Core` | `net11.0` | `NearbyCharger`, two view models, the ports `IChargingApi` and `INavigator` |
| `IntC.DriverMvvm.Core.Tests` | `net11.0` | xUnit v3 and Shouldly tests with two fakes |
| `IntC.DriverMvvm.App` | `net11.0-android` | Pages, `AppShell`, `MauiProgram`, two adapters |

`Before/CodeBehindPage`, which the app never opens, is Interlude A's *Start charging* plus a spend cap of USD 5 to 150:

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

Keeping everything in one class causes three problems:

- **The rule cannot be tested.** The page needs MAUI's runtime, and a `net11.0` test project cannot reference a `net11.0-android` head.
- **State lives in the controls,** not in an object.
- **Every rule needs another handler.** Here an empty connector id still reaches the server.

Any exception but `HttpRequestException` escaping this `async void` handler crashes the app.

**Model-View-ViewModel** (MVVM) separates the *model* (data and server), the *view* (the XAML page) and the **view model**, a plain C# class that holds the screen's state as properties and its actions as commands, and knows no controls. **Data binding** copies values between view and view model:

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

The head's adapters implement the core's ports (section 19.4), so tests need no MAUI. The cost is more files and indirection, and bindings that fail quietly on a wrong name unless the build checks them.

## C.2 Observable properties and commands

A binding follows changes only if its object implements `INotifyPropertyChanged`, whose `PropertyChanged` event names the changed property. In CommunityToolkit.Mvvm 8.4.2, `ObservableObject` implements it and **source generators**, compiler plugins that add code during the build, write the setters:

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

You declare each **partial property**; the generator writes its body. When the value changes, the setter stores it in `field` (section 3.2), calls `OnSpendCapTextChanged` and raises `PropertyChanged`.

> **Version note:** CommunityToolkit.Mvvm 8.4 added partial properties, which need C# 13 or later. With `net11.0`'s default of C# 15 they build with no warnings under the sample's `TreatWarningsAsErrors`; with `LangVersion` 12 the same code fails with CS8703. The older field form, `[ObservableProperty] private string? _message;`, also built without warnings in a scratch project with the same settings, and the toolkit's documentation still shows it.

### Commands

A button runs its `ICommand`'s `Execute`, is disabled while `CanExecute` returns false, and asks again on `CanExecuteChanged`. `[RelayCommand]` generates the command from a method:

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

The generated `StartChargingCommand` drops `Async`. A `Task` method gives an `IAsyncRelayCommand` and can take a `CancellationToken`. While it runs, `IsRunning` is true and, because `AllowConcurrentExecutions` defaults to false, `CanExecute` is false, so a second tap sends nothing.

`ReadSpendCap` returns the amount when `SpendCapText` parses to a number from 5 to 150, both included, and null otherwise. A command cannot know when its guard's answer might change, so `[NotifyCanExecuteChangedFor]` makes the setters of `SelectedConnector` and `SpendCapText` raise `CanExecuteChanged`, and the button asks again as the driver types. The view model never mentions a button.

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

A binding connects a **target**, a control's bindable property such as `Entry.Text`, to a **source**, a property of the control's `BindingContext`. Controls inherit the page's `BindingContext`, which its constructor sets to the injected view model:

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

MAUI 11's implicit XAML namespaces supply the default namespace and `x:`.

A **one-way** binding, the default for `Label.Text`, updates the target on `PropertyChanged`. **Two-way**, the default for `Entry.Text`, `Switch.IsToggled` and `Picker.SelectedItem`, also writes input back. **One-time** reads the source only when the binding context changes; **one-way-to-source** only writes back.

### Compiled bindings

By default paths are looked up by reflection at run time, and a wrong name leaves the control empty with only a debug message. `x:DataType` names the context's type, so the build checks paths and generates direct reads, which Microsoft's documentation measures as about eight times faster to resolve.

`Demos/MisspelledBindingPage.xaml`, compiled only on request, binds to a missing property:

```text
$ dotnet build learn/IntC.DriverMvvm/IntC.DriverMvvm.App/IntC.DriverMvvm.App.csproj -f net11.0-android -p:DemoCompileErrors=true
...
.../IntC.DriverMvvm.App/Demos/MisspelledBindingPage.xaml(8,11): error MAUIG2045: Binding: Property "SpendCap" not found on "global::IntC.DriverMvvm.Core.Charging.StartChargingViewModel". The binding will use slower reflection-based binding at runtime. ...
    0 Warning(s)
    1 Error(s)
```

MAUIG2045 is a warning; without the sample's `TreatWarningsAsErrors`, the broken binding ships.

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

Assigning a property a new list raises `PropertyChanged`; adding to the list does not. `ObservableCollection<T>` raises `CollectionChanged` for every `Add`, `Remove` and `Clear`, and a list control updates only the changed rows, so *Find a charger* refills one collection in place:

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

The generated setter calls `OnOnlyAvailableChanged`, so toggling the page's switch refilters the list. For hundreds of items, assign a new collection: one event instead of one per `Add`. Change collections on the UI thread, where a command starts and each `await` resumes unless a view model adds `ConfigureAwait(false)`.

`CollectionView` draws each item with a `DataTemplate`, whose binding context is the item:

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

Without its own `x:DataType`, the template inherits the page's, and its four labels raise MAUIG2045. `AvailabilityText` is computed in `NearbyCharger`, not in a value converter (a class in the head that transforms a bound value), because no test reaches the head.

*Choose* is on the page's view model, so `RelativeSource` finds the nearest ancestor whose binding context is a `FindChargerViewModel`; MAUI 11 compiles this when the `AncestorType` resolves. `{Binding .}` passes the item.

`EmptyView`, a string, view or template, shows when `ItemsSource` is null or empty. The list, empty view and spinner were not checked on an emulator; the [EmptyView documentation](https://learn.microsoft.com/en-us/dotnet/maui/user-interface/controls/collectionview/emptyview) shows the expected results.

## C.5 Shell routes and navigation parameters

**Shell** navigates by URI: `Shell.Current.GoToAsync(route)` pushes the page registered for that **route**. The root page is a `ShellContent` in `AppShell.xaml`; a detail page is registered in code:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/AppShell.xaml.cs @ int-c
public AppShell()
{
    InitializeComponent();
    // A detail page: pushed on top of Find a charger, never shown on its own.
    Routing.RegisterRoute(Routes.StartCharging, typeof(StartChargingPage));
}
```

Pages and view models are registered as transient. The .NET MAUI dependency-injection documentation says that Shell navigation "will create that page and inject any dependencies into its constructor", so each visit gets a new view model.

Primitive values can travel in the query string. Objects travel in a `Dictionary<string, object>`, kept for the page's lifetime and applied again on navigating back, or in a single-use `ShellNavigationQueryParameters`. The page or its `BindingContext` receives them through `IQueryAttributable` or `[QueryProperty]`, which the documentation says is not trim safe.

The core may not reference `Shell`, so it navigates through a port:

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

`Routes` holds route names and parameter keys as constants. The head's adapter uses the single-use form:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.App/Platform/ShellNavigator.cs @ int-c
public sealed class ShellNavigator : INavigator
{
    public Task GoToAsync(string route, IReadOnlyDictionary<string, object> parameters) =>
        Shell.Current.GoToAsync(route, new ShellNavigationQueryParameters(parameters));
}
```

`StartChargingPage` implements `IQueryAttributable` and passes the values to the view model's `ApplyParameters`, which fills `Connectors` with the free connectors' ids and selects the first:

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

The diagram follows the Shell documentation; this navigation was not run on an emulator. If Android ends the app's process in the background, the passed record is lost; an id would survive (exercise 5).

## C.6 Testing a view model without an emulator

`FakeChargingApi` returns two charge points or throws `HttpRequestException`, and can hold a start request open until the test sets `StartAnswer`. `RecordingNavigator` replaces Shell:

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

The tests check change notifications:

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

They check `CanExecute` with six spend caps, a count of `CanExecuteChanged` events, and a second tap:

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

They check navigation by route and parameter, not by what appears on screen:

```csharp
// File: learn/IntC.DriverMvvm/IntC.DriverMvvm.Core.Tests/FindChargerViewModelTests.cs @ int-c
await screen.ChooseCommand.ExecuteAsync(FakeChargingApi.Depot);

var (route, parameters) = _navigator.Calls.ShouldHaveSingleItem();
route.ShouldBe(Routes.StartCharging);
parameters[Routes.Charger].ShouldBe(FakeChargingApi.Depot);
```

Whether a binding names the *right* property, Shell shows the page, or the screen looks right still needs an emulator or device.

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
