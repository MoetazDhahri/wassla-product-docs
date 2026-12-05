import { describe, expect, it } from 'vitest';
import { MemoryErrorTracker, NoopErrorTracker, createErrorTracker } from '../src/errors.js';

describe('error tracking', () => {
  it('keeps the trace id and redacts personal data in the context', () => {
    const tracker = new MemoryErrorTracker();

    tracker.captureError(new Error('failed'), {
      traceId: '018f0f47-6a1e-7c55-9f31-3f0a4f24a401',
      method: 'POST',
      route: '/v1/links',
      phone_number: '+21620000000',
      buyer_name: 'Camille',
      status: 500,
    });

    expect(tracker.events).toHaveLength(1);
    const event = tracker.events[0];
    expect(event?.context.traceId).toBe('018f0f47-6a1e-7c55-9f31-3f0a4f24a401');
    expect(event?.context.phone_number).toBe('[redacted]');
    expect(event?.context.buyer_name).toBe('[redacted]');
    expect(event?.context.route).toBe('/v1/links');
  });

  it('uses a no-op tracker when no Sentry DSN is configured', () => {
    expect(createErrorTracker({ environment: 'test' })).toBeInstanceOf(NoopErrorTracker);
  });
});
