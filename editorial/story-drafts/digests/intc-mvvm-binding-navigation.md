# Digest: Interlude C. MVVM, Binding and Navigation

## 1. Opening hook

No day or time of day is named beyond "The same afternoon"; no place beyond "the bus depot" (the charge point tapped during manual testing). Ohmline is addressed as "your team". The rule to add to the driver prototype: "Ohmline will not hold more than USD 150 on a driver's card, and a hold under USD 5 costs more in card fees than it is worth, so the spend cap on *Start charging* must lie between the two." "The change is three lines in the page's click handler. Checking it takes longer." Someone boots the emulator, deploys, opens *Find a charger*, taps a charge point at the bus depot, types `4.99`, taps the button, "Then `151`, then `forty`, then an empty box. A quarter of an hour later the rule works, and nothing will tell you when someone breaks it next month."

Defect: "The same afternoon a classmate notices that the page sends an empty connector id to the server when nobody picked a connector. The fix is one more `if`, and one more round on the emulator." Cause: in Interlude A's code-behind pages, rules, state and controls live in one class that only a running app can create.

## 2. Sections

Everything is at the single tag `int-c` (standalone copy in `learn/IntC.DriverMvvm/`; independent of Interlude A's folder and chapter tags). Projects: `.Core` (net11.0: `NearbyCharger`, two view models, ports `IChargingApi`, `INavigator`), `.Core.Tests`, `.App` (net11.0-android: pages, `AppShell`, `MauiProgram`, two adapters). No wrong/ tags.

- **C.1 Code-behind.** Problem: the spend-cap and connector rules on *Start charging* are stuck in `OnStartClicked`. Artifact: `Before/CodeBehindPage` (no route opens it); MVVM defined; diagram. Argues against: rule added "in the obvious place": untestable, state lives in controls, every rule needs more wiring, `async void` crash. Admits cost: more files, indirection, misnamed binding fails quietly unless build checks it.
- **C.2 Observable properties and commands.** Problem: button enabled only for a valid cap and picked connector; no double start on a second tap. Artifact: `StartChargingViewModel`, `[ObservableProperty]` partial properties, `[NotifyCanExecuteChangedFor]`, `[RelayCommand(CanExecute=...)]`, `CanStartCharging`, `ReadSpendCap`. Contrasts hand-written `INotifyPropertyChanged` and the older field form; version note on C# 13 / CS8703.
- **C.3 Bindings.** Problem: page shows charger and accepts input with no event handlers; a typo leaves a control empty on a phone. Artifact: `StartChargingPage.xaml`, `x:DataType`, `Demos/MisspelledBindingPage.xaml` (deliberately broken, built only with `-p:DemoCompileErrors=true`, binds `SpendCap`). Warns: with `TreatWarningsAsErrors=false` the broken binding ships.
- **C.4 Collections and templates.** Problem: list of nearby charge points, filtered by "Only show free connectors". Artifact: `FindChargerViewModel`, `ObservableCollection<NearbyCharger>` refilled by `Show()`, `CollectionView`, `DataTemplate` with own `x:DataType`, `ChooseCommand` via `RelativeSource`, `EmptyView`. Argues against assigning items to a plain list, omitting the template's `x:DataType`, a value converter (untested), `ConfigureAwait(false)`.
- **C.5 Shell routes and parameters.** Problem: tapping *Choose* must carry the whole charger to *Start charging*, and the core cannot reference MAUI. Artifact: `Routing.RegisterRoute` in `AppShell`, `Routes` constants, `INavigator`, `ShellNavigator` (single-use `ShellNavigationQueryParameters`), `IQueryAttributable`, `ApplyParameters`; sequence diagram. Trade-off: passing the record does not survive Android killing the background process; `[QueryProperty]` not trim safe.
- **C.6 Testing.** Problem: replace the emulator ritual. Artifact: `FakeChargingApi` (two charge points or `HttpRequestException`; `TaskCompletionSource`), `RecordingNavigator`; tests of `PropertyChanged`, `CanExecute`, navigation. States limits: binding names the right property, Shell shows page, looks are not tested.

## 3. Facts a scene may cite

- Hold limits USD 5 to USD 150 (`spendCap is < 5m or > 150m`); manual inputs `4.99`, `151`, `forty`, empty; about a quarter of an hour (opening).
- C.1 message: "Enter a spend cap from 5 to 150 USD."
- Default `SpendCapText` is "40" (C.2). Messages: "Charging requested on {connectorId}, up to USD {0.00}." / "{connectorId} cannot start right now. Try another connector." / "Ohmline cannot be reached. Check your connection and try again." (C.2).
- CommunityToolkit.Mvvm 8.4.2; .NET 11; MAUI 11.0.0; C# 13+ for partial properties, default C# 15; CS8703 with LangVersion 12 (C.2).
- `IAsyncRelayCommand`, `AllowConcurrentExecutions` false, `IsRunning` spinner; `Async` dropped giving `StartChargingCommand` (C.2). Generated build: 0 warnings, seven generated files.
- Error MAUIG2045 `Property "SpendCap" not found`, at (8,11); `0 Warning(s) 1 Error(s)`; APK `example.ohmline.intc-Signed.apk` (C.3). Docs list XC0022 to XC0025; compiled bindings about eight times faster to resolve.
- Removing template `x:DataType` gives four MAUIG2045 warnings; `AvailabilityText` example "1 of 2 connectors available"; EmptyView "No charge points nearby yet. Tap Search again." (C.4).
- Route string "start-charging"; charge point `OHM-SLC-0042`, connector `OHM-SLC-0042/1` (C.5).
- C.6: 16 tests, 0 failed, under a second (six `FindChargerViewModel`, ten `StartChargingViewModel`, six of them from the spend-cap theory with six caps from `40` to `forty`). Test fake request recorded: ("OHM-SLC-0042/1", 40m).
- Not verified on an emulator: list/empty view/spinner appearance (C.4) and the navigation tap-through (C.5). A scene must not claim someone saw these work.

## 4. Exercises (do not solve in story)

1. Reflect: where the spend-cap rule should live (view model, shared type, server) and which copy wins.
2. Extend: observable `EmptyMessage` for the filtered-empty list, with test (the empty view wrongly still says *Search again*).
3. Extend: navigate to a new *Session* route after accepted start; move one code-behind page to a view model.
4. Break it: remove `[NotifyCanExecuteChangedFor]` from `SpendCapText`; `Changing_the_spend_cap_tells_the_button_to_ask_again` fails ("asked should be 2 but was 0").
5. Reflect: pass whole `NearbyCharger` vs id and reload.
6. Break it: delete template `x:DataType`; four MAUIG2045 errors under `-warnaserror`.

## 5. Unnamed people

- "Your team" / "you": adds the rule (opening).
- "Someone": runs the manual emulator check (opening).
- "A classmate": notices the empty connector id (opening).
- "Someone" who breaks it next month (opening).
- "The driver": types the cap, taps, toggles, navigates back (C.2 to C.5).
- "Nobody": reads the debug output on a phone (C.3).

## 6. Knowledge state

New here: MVVM and the model/view/view-model split; data binding; `INotifyPropertyChanged`; `ObservableObject` and source generators; partial observable properties; `ICommand`/relay commands and `CanExecute`; binding modes; compiled bindings and `x:DataType`; MAUIG2045; `ObservableCollection`/`CollectionChanged`; `CollectionView`, `DataTemplate`, `RelativeSource`, `EmptyView`; Shell routes and navigation parameters; `INavigator`; testing view models with fakes.

Depends on: Interlude A (code-behind pages, emulator, MAUI head, section A.1 toolchain); section 3.2 (`field` keyword); section 19.4 (core library split in `Ohmline.Mobile`; note the text forward-references it, so check book order before a character "knows" it). Ports and fakes are assumed known.

## 7. Story openings

1. Before C.1 (and motivating C.1 to C.2): Demo pressure; the tester's fourth emulator round of `4.99`, `151`, `forty`, and then a classmate/teammate finds the empty connector id. Argument: "it is three lines" vs "who will notice when it breaks".
2. Before C.2: a double tap concern, or someone insisting a `TextChanged` handler per rule is enough; the button stays enabled on bad input.
3. Before C.3 (to C.4): a typo'd binding leaves a blank field with no error; argument about turning off warnings-as-errors to get a build out before a deadline.
4. Before C.4 to C.5: depot list looks wrong after toggling "only free", or a developer wants to reach Shell directly from the view model.
5. Before C.6: a deadline where nobody has time to boot the emulator; the reviewer asks for proof. Do not have the story claim screens or navigation were verified by tapping.

## 8. Cuttable prose

Story can carry: the two opening scenario paragraphs (keep a one-sentence thesis from "Both problems have one cause"); C.1's recap of what the handler does; C.2's hand-written-notification motivation; C.4's opening line about the changing list; C.6's framing and closing "most of the risk" restatement.

Must stay: objectives, starting point, project table; MVVM and binding definitions, dependency direction, costs (C.1); generator behaviour, `ICommand` members, concurrency and re-query rules, version note (C.2); binding modes, compiled bindings, warning-vs-error point (C.3); `CollectionChanged`, UI-thread rule, Clear/Add cost, template `x:DataType`, `RelativeSource` (C.4); routes, lifetimes, parameter retention, trim safety, process death (C.5); limits of the tests (C.6); unverified-on-emulator notes; all code, outputs, Try it blocks, exercises, further reading.
