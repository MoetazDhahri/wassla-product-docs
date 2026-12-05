# @wassla/observability

Shared structured logging, OpenTelemetry tracing and redacted error tracking.
**Owner:** P2 Trust & Platform (`P2-006`).

## What it guarantees

| Concern | Implementation |
|---|---|
| Structured logs | Pino JSON with `service`, `environment`, ISO timestamp and `trace_id`/`span_id` |
| Correlation | Active OpenTelemetry span, or an explicit background-job trace id |
| Redaction | Central key list plus free-text scanning for phone numbers, emails, cards, RIBs and long document numbers |
| Never logged | Request bodies, query strings, headers, cookies, tokens, OTPs, full names, phone numbers, emails, RIBs, ID/document numbers |
| Traces | OpenTelemetry `TracerProvider`; OTLP/HTTP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set |
| Errors | `ErrorTracker` port; Sentry when `SENTRY_DSN` is set, in-memory/no-op otherwise |
| Tests | In-memory destination and span exporter; no external services |

## Use

```ts
import {
  createLogger,
  createTracing,
  createErrorTracker,
} from "@wassla/observability";

const logger = createLogger({
  service: "wassla-api",
  environment: "sandbox",
  level: "info",
});

const tracing = createTracing({
  serviceName: "wassla-api",
  environment: "sandbox",
  otlpEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
});

const errors = createErrorTracker({
  environment: "sandbox",
  dsn: process.env.SENTRY_DSN,
});

await tracing.startActiveSpan("http.request", async (span) => {
  logger.info("request.start", { route: "meta.health" });
  // logs inside the span carry trace_id and span_id
});
```

A background worker can keep a correlation id without an HTTP span:

```ts
const traceId = newTraceId();
tracing.runWithCorrelation(traceId, () => {
  logger.info("timer.due", { order_id: "..." });
});
```

## Redaction rule

The package uses a **central sensitive-key list** and scans every string value.
It is deliberately conservative: if a key is not safe, do not log it. Adding a
new personal-data field to an event requires adding its key here and a test.

Errors sent to the tracker are rebuilt with a redacted message and the context
is sanitised. Sentry is initialised with `tracesSampleRate: 0`; request bodies
are never attached.

## Test

```bash
pnpm --filter @wassla/observability test
```

Covers key and free-text redaction, logger correlation, trace/span ids, error
tracker trace correlation and the no-DSN fallback.
