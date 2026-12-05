import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MemoryErrorTracker,
  createLogger,
  createTracing,
  type Tracing,
} from '@wassla/observability';
import { createApiServer } from '../../src/http/server.js';

class MemoryDestination {
  private readonly chunks: string[] = [];

  write(chunk: string): boolean {
    this.chunks.push(chunk);
    return true;
  }

  text(): string {
    return this.chunks.join('');
  }

  lines(): Array<Record<string, unknown>> {
    return this.text()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }
}

describe('API telemetry', () => {
  const destination = new MemoryDestination();
  const exporter = new InMemorySpanExporter();
  const logger = createLogger({
    service: 'wassla-api-test',
    environment: 'test',
    level: 'debug',
    destination,
  });
  const tracing: Tracing = createTracing({
    serviceName: 'wassla-api-test',
    environment: 'test',
    exporter,
  });
  const errorTracker = new MemoryErrorTracker();
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApiServer({
      environment: 'test',
      simulation: true,
      clockMode: 'ACCELERATED',
      version: '0.1.0',
      logger,
      tracing,
      errorTracker,
      enableTestRoutes: true,
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await tracing.forceFlush();
    await tracing.shutdown();
  });

  it('returns a trace id in the response and in the log', async () => {
    const response = await fetch(`${baseUrl}/v1/meta/health`);
    expect(response.status).toBe(200);

    const traceId = response.headers.get('x-trace-id');
    expect(traceId).toMatch(/^[0-9a-f]{32}$/);

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(body.trace_id).toBeUndefined();

    const line = destination.lines().find((entry) => entry.trace_id === traceId);
    expect(line).toBeDefined();
    expect(line?.route).toBe('meta.health');
    expect(line?.status).toBe(200);
    expect(line?.span_id).toBeDefined();
  });

  it('captures a failed request in the tracker with the same trace id and redacted logs', async () => {
    const response = await fetch(`${baseUrl}/v1/__telemetry/error`);
    expect(response.status).toBe(500);

    const traceId = response.headers.get('x-trace-id');
    expect(traceId).toMatch(/^[0-9a-f]{32}$/);

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.code).toBe('internal_error');
    expect(body.trace_id).toBe(traceId);

    const event = errorTracker.events.find((entry) => entry.context.traceId === traceId);
    expect(event).toBeDefined();

    const line = destination
      .lines()
      .find((entry) => entry.trace_id === traceId && entry.error_code === 'internal_error');
    expect(line).toBeDefined();
    expect(line?.route).toBe('telemetry.error');

    const output = destination.text();
    expect(output).not.toContain('+21620000000');
    expect(output).not.toContain('12345678');
    expect(output).toContain('[redacted]');
  });

  it('exports one OpenTelemetry span per request', async () => {
    await tracing.forceFlush();
    const spans = exporter.getFinishedSpans();
    expect(spans.length).toBeGreaterThanOrEqual(2);
    expect(spans.every((span) => span.name === 'http.request')).toBe(true);
    expect(spans.some((span) => span.attributes['http.request.method'] === 'GET')).toBe(true);
  });
});
