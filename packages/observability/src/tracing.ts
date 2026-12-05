import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import { SpanStatusCode, context, trace, type Attributes, type Span } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  BatchSpanProcessor,
  SimpleSpanProcessor,
  TracerProvider,
  type SpanExporter,
} from '@opentelemetry/sdk-trace';

interface CorrelationContext {
  traceId: string;
}

const correlationStore = new AsyncLocalStorage<CorrelationContext>();
let contextManagerInstalled = false;

function ensureContextManager(): void {
  if (contextManagerInstalled) return;
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  contextManagerInstalled = true;
}

export interface TraceFields {
  trace_id?: string;
  span_id?: string;
}

/** Correlation fields for the current span, or a background-job trace id. */
export function currentTraceFields(): TraceFields {
  const span = trace.getActiveSpan();
  if (span) {
    const spanContext = span.spanContext();
    return { trace_id: spanContext.traceId, span_id: spanContext.spanId };
  }

  const correlation = correlationStore.getStore();
  return correlation ? { trace_id: correlation.traceId } : {};
}

export function newTraceId(): string {
  return randomBytes(16).toString('hex');
}

export interface TracingOptions {
  serviceName: string;
  environment: string;
  /** OTLP/HTTP base URL, for example http://localhost:4318. */
  otlpEndpoint?: string;
  /** Injected exporter, used by tests and non-OTLP transports. */
  exporter?: SpanExporter;
}

export class Tracing {
  readonly provider: TracerProvider;
  private readonly tracer;

  constructor(options: TracingOptions) {
    ensureContextManager();

    const resource = resourceFromAttributes({
      'service.name': options.serviceName,
      'deployment.environment': options.environment,
    });

    const exporter =
      options.exporter ??
      (options.otlpEndpoint
        ? new OTLPTraceExporter({
            url: `${options.otlpEndpoint.replace(/\/$/, '')}/v1/traces`,
          })
        : undefined);

    const processors = exporter
      ? [
          options.exporter
            ? new SimpleSpanProcessor({ exporter })
            : new BatchSpanProcessor({ exporter }),
        ]
      : [];

    this.provider = new TracerProvider({ resource, spanProcessors: processors });
    trace.setGlobalTracerProvider(this.provider);
    this.tracer = this.provider.getTracer(options.serviceName);
  }

  async startActiveSpan<T>(
    name: string,
    work: (span: Span) => Promise<T>,
    attributes: Attributes = {},
  ): Promise<T> {
    return this.tracer.startActiveSpan(name, { attributes }, async (span) => {
      try {
        const result = await work(span);
        span.setStatus({ code: SpanStatusCode.OK });
        return result;
      } catch (error) {
        if (error instanceof Error) span.recordException(error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
  }

  /** Run background work with a stable correlation id and no HTTP span. */
  runWithCorrelation<T>(traceId: string, work: () => T): T {
    return correlationStore.run({ traceId }, work);
  }

  async forceFlush(): Promise<void> {
    await this.provider.forceFlush();
  }

  async shutdown(): Promise<void> {
    await this.provider.shutdown();
  }
}

export function createTracing(options: TracingOptions): Tracing {
  return new Tracing(options);
}
