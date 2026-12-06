import { describe, expect, it } from 'vitest';
import {
  OpsSessionManager,
  handleRiskDecision,
  renderRiskDetailPage,
  renderRiskQueuePage,
  type OpsRiskService,
  type RiskAlert,
  type RiskDetail,
} from '../../src/index.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');
const session = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-1',
  role: 'ops_reviewer',
});
const readOnly = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-2',
  role: 'ops_agent',
});

const alert: RiskAlert = {
  orderId: 'order-1',
  publicRef: 'WSL-0001',
  sellerId: 'seller-1',
  totalMinor: 8_000,
  currency: 'EUR',
  reasons: ['RK-04', 'RK-24'],
  updatedAt: new Date(NOW.getTime() - 2 * 60 * 60_000),
  ageMs: 2 * 60 * 60_000,
};

const detail: RiskDetail = {
  ...alert,
  events: [{ type: 'order.paid', actorType: 'BUYER', occurredAt: NOW }],
};

function service(overrides: Partial<OpsRiskService> = {}): OpsRiskService {
  return {
    listFlagged: async () => [alert],
    getDetail: async () => detail,
    decide: async () => undefined,
    averageTimeToOpen: async () => 90 * 60_000,
    ...overrides,
  } as unknown as OpsRiskService;
}

describe('risk screens', () => {
  it('lists flagged orders with reasons and the average time to open', async () => {
    const html = await renderRiskQueuePage({
      session,
      environment: 'sandbox',
      service: service(),
      now: NOW,
    });
    expect(html).toContain('WSL-0001');
    expect(html).toContain('RK-04, RK-24');
    expect(html).toContain('90 minutes');
  });

  it('shows the timeline and decision form for a writer', async () => {
    const html = await renderRiskDetailPage({
      session,
      environment: 'sandbox',
      orderId: 'order-1',
      service: service(),
      now: NOW,
    });
    expect(html).toContain('order.paid');
    expect(html).toContain('Record decision');
    expect(html).toContain('name="reason_code"');
  });

  it('hides the form from a read-only role', async () => {
    const html = await renderRiskDetailPage({
      session: readOnly,
      environment: 'sandbox',
      orderId: 'order-1',
      service: service(),
      now: NOW,
    });
    expect(html).not.toContain('Record decision');
    expect(html).toContain('read but not decide');
  });

  it('records a decision through the action handler', async () => {
    const calls: unknown[] = [];
    const result = await handleRiskDecision({
      service: service({
        decide: async (input) => {
          calls.push(input);
        },
      }),
      session,
      form: { order_id: 'order-1', decision: 'CLEAR', reason_code: 'K01_FALSE_POSITIVE' },
      traceId: 'trace-1',
    });
    expect(result.ok).toBe(true);
    expect(calls[0]).toMatchObject({ orderId: 'order-1', decision: 'CLEAR' });
  });

  it('rejects an invalid outcome before calling the service', async () => {
    let called = false;
    const result = await handleRiskDecision({
      service: service({
        decide: async () => {
          called = true;
        },
      }),
      session,
      form: { order_id: 'order-1', decision: 'MAYBE', reason_code: 'K01_FALSE_POSITIVE' },
    });
    expect(result.ok).toBe(false);
    expect(called).toBe(false);
  });
});
