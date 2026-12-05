import * as Sentry from '@sentry/node';
import { redactText, sanitizeRecord } from './redaction.js';

export interface ErrorReportContext {
  traceId?: string;
  [key: string]: unknown;
}

export interface CapturedError {
  error: unknown;
  context: ErrorReportContext;
}

export interface ErrorTracker {
  captureError(error: unknown, context: ErrorReportContext): void;
  flush?(): Promise<void>;
}

/** Test and local sink; keeps redacted reports in memory. */
export class MemoryErrorTracker implements ErrorTracker {
  readonly events: CapturedError[] = [];

  captureError(error: unknown, context: ErrorReportContext): void {
    this.events.push({
      error,
      context: sanitizeRecord(context) as ErrorReportContext,
    });
  }
}

export class NoopErrorTracker implements ErrorTracker {
  captureError(): void {
    // Intentionally empty: no DSN is configured.
  }
}

export interface SentryTrackerOptions {
  dsn: string;
  environment: string;
  release?: string;
}

function safeError(error: unknown): Error {
  if (!(error instanceof Error)) return new Error(redactText(String(error)));

  const safe = new Error(redactText(error.message));
  safe.name = error.name;
  if (error.stack) safe.stack = redactText(error.stack);
  return safe;
}

export class SentryErrorTracker implements ErrorTracker {
  constructor(options: SentryTrackerOptions) {
    Sentry.init({
      dsn: options.dsn,
      environment: options.environment,
      ...(options.release ? { release: options.release } : {}),
      tracesSampleRate: 0,
    });
  }

  captureError(error: unknown, context: ErrorReportContext): void {
    const safeContext = sanitizeRecord(context);
    Sentry.captureException(safeError(error), {
      ...(typeof context.traceId === 'string' ? { tags: { trace_id: context.traceId } } : {}),
      extra: safeContext,
    });
  }

  async flush(): Promise<void> {
    await Sentry.flush(2_000);
  }
}

export interface ErrorTrackerOptions {
  dsn?: string;
  environment: string;
  release?: string;
}

/**
 * Sentry when a DSN is configured, otherwise a no-op. Tests inject
 * MemoryErrorTracker directly to assert that a report carries the trace id.
 */
export function createErrorTracker(options: ErrorTrackerOptions): ErrorTracker {
  if (!options.dsn) return new NoopErrorTracker();
  return new SentryErrorTracker({
    dsn: options.dsn,
    environment: options.environment,
    ...(options.release ? { release: options.release } : {}),
  });
}
