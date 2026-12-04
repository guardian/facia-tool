# Performance telemetry

The fronts client (`fronts-client`) can send timing records to the backend so that slowness can be analysed from the logs.

## Enabling

About 5% of browser sessions are sampled at random. To force it on for an investigation, add `?perf=1` to the URL or run `localStorage.perf = '1'` in the console and reload. Nothing is recorded for sessions that are not sampled. `startPerfTelemetry()` in `index.tsx` switches the telemetry on, and until it is called all the instrumentation does nothing, so removing that call turns the telemetry off.

## How it reaches the logs

`services/perfTelemetry.ts` buffers records and posts them every 10 seconds, and when the page is hidden, to `POST /perf/log` (`PerfController`). The controller writes one `Fronts tool: perf` log line per record, with each field prefixed `perf_` (for example `perf_type`, `perf_durationMs`). The user's email is replaced by a hash in `perf_userHash`. Request timing for the backend is already logged by `LoggingFilter`.

## Record types

Every record has `type`, `sessionId` and `ts`, plus `openFronts`, `clipboardCards` and `cardsInStore` so that slowness can be compared with how much is open.

| `type` | Source | Fields |
| --- | --- | --- |
| `slow_action` | Redux dispatch over 16ms (`util/perfMiddleware.ts`) | `actionType`, `durationMs` |
| `action_summary` | Per action type every 30s | `actionType`, `count`, `totalMs`, `maxMs` |
| `slow_render` | React commits over 16ms (`PerfProfiler`, which needs the React profiling build that `vite.config.mts` uses for production builds) | `component`, `phase`, `durationMs`, `baseDurationMs` |
| `long_task`, `long_animation_frame` | `util/perfObservers.ts` (the latter is Chrome only) | `durationMs`, `blockingMs`, `scriptSource`, `scriptFunction`, `invoker` |
| `slow_event` | Input events over 100ms, except `dragover`, `dragenter` and `dragleave` | `eventName`, `durationMs`, `processingMs`, `target` |
| `drag_summary` | One per drag, sent when the drag ends. Browsers paint less often during a drag, so `dragover`, `dragenter` and `dragleave` events are summarised instead of recorded one by one. A high `slowEvents` with `maxProcessingMs` near 0 and no `longTasks` points to the browser rather than the app | `slowEvents`, `maxDurationMs`, `maxProcessingMs`, `longTasks` |
| `lcp` | Largest contentful paint | `durationMs` |
| `drag_start`, `drop` | Drag and drop, until the next paint | `sourceType` or `targetType`, `durationMs` |
| `api_request` | `pandaFetch` | `urlPattern`, `method`, `status`, `durationMs` |
| `memory_sample` | Every 30s | `heapUsedMb` (Chrome only), `domNodes` |
