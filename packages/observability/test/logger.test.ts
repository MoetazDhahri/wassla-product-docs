import { describe, expect, it } from 'vitest';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { createLogger } from '../src/logger.js';
import { createTracing } from '../src/tracing.js';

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

describe('createLogger', () => {
  it('writes structured logs without personal data', () => {
    const destination = new MemoryDestination();
    const logger = createLogger({
      service: 'test',
      environment: 'test',
      level: 'debug',
      destination,
    });

    logger.info('checkout for +21620000000', {
      phone_number: '+21620000000',
      buyer_name: 'Camille',
      document_number: '12345678',
      email: 'buyer@example.com',
      order_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a502',
      status: 200,
    });

    const output = destination.text();
    expect(output).not.toContain('+21620000000');
    expect(output).not.toContain('Camille');
    expect(output).not.toContain('12345678');
    expect(output).not.toContain('buyer@example.com');

    const line = destination.lines()[0];
    expect(line?.service).toBe('test');
    expect(line?.environment).toBe('test');
    expect(line?.phone_number).toBe('[redacted]');
    expect(line?.buyer_name).toBe('[redacted]');
    expect(line?.document_number).toBe('[redacted]');
    expect(line?.email).toBe('[redacted]');
    expect(line?.order_id).toBe('018f0f47-6a1e-7c55-9f31-3f0a4f24a502');
    expect(line?.status).toBe(200);
    expect(line?.msg).toContain('[redacted]');
  });

  it('adds the active trace and span ids', async () => {
    const destination = new MemoryDestination();
    const logger = createLogger({
      service: 'test',
      environment: 'test',
      destination,
    });
    const exporter = new InMemorySpanExporter();
    const tracing = createTracing({
      serviceName: 'test',
      environment: 'test',
      exporter,
    });

    try {
      await tracing.startActiveSpan('unit.trace', async () => {
        logger.info('inside a span', { order_id: 'order-1' });
      });

      const spans = exporter.getFinishedSpans();
      expect(spans).toHaveLength(1);
      const context = spans[0]?.spanContext();
      const line = destination.lines()[0];

      expect(line?.trace_id).toBe(context?.traceId);
      expect(line?.span_id).toBe(context?.spanId);
    } finally {
      await tracing.forceFlush();
      await tracing.shutdown();
    }
  });
});
