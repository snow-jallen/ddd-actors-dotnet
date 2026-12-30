## Interlude B. Telemetry from Day One

- Microsoft, *Compile-time logging source generation* (2026), https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/source-generation. The rules for `[LoggerMessage]`, including event ids, templates and dynamic levels.
- Microsoft, *Creating Metrics* (2026), https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-instrumentation. `IMeterFactory`, the instrument kinds, tags, and testing with `MetricCollector<T>`.
- Aspire, *Health checks* (2026), https://aspire.dev/fundamentals/health-checks/. The `/alive` and `/health` endpoints, and the advice for non-development environments.
- Aspire, *OpenTelemetry and distributed tracing in Aspire* (2026), https://aspire.dev/fundamentals/telemetry/. The OpenTelemetry environment variables the AppHost sets and how the dashboard receives OTLP.
- OpenTelemetry, *Signals* (2026), https://opentelemetry.io/docs/concepts/signals/. The standard's own definitions of traces, metrics and logs.
- Kubernetes, *Configure Liveness, Readiness and Startup Probes* (2026), https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/. What each probe does when it fails, which Interlude D relies on.
- DORA, *DORA's software delivery performance metrics* (2026), https://dora.dev/guides/dora-metrics/. The delivery metrics, including failed deployment recovery time, and the research behind them.
