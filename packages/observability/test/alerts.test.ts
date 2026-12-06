import { describe, expect, it } from 'vitest';
import {
  ALERT_RULES,
  AlertGate,
  failedWebhookAlert,
  queueLagAlert,
  reconciliationAlert,
  stuckOrderAlert,
} from '../src/alerts.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');

describe('alert rules', () => {
  it('alerts on a stuck CONFIRMED order after 15 minutes with a runbook', () => {
    const alert = stuckOrderAlert(
      {
        orderId: 'order-1',
        state: 'CONFIRMED',
        stateSince: new Date(NOW.getTime() - 16 * 60_000),
        correlationId: 'trace-1',
      },
      NOW,
    );
    expect(alert).toMatchObject({
      ruleId: 'stuck_order',
      severity: 'S2',
      subjectId: 'order-1',
      correlationId: 'trace-1',
    });
    expect(alert?.runbookUrl).toBe('https://runbooks.wassla.example/stuck-order');
  });

  it('does not alert before the threshold or for another state', () => {
    expect(
      stuckOrderAlert(
        {
          orderId: 'order-1',
          state: 'CONFIRMED',
          stateSince: new Date(NOW.getTime() - 14 * 60_000),
          correlationId: 'trace-1',
        },
        NOW,
      ),
    ).toBeNull();
    expect(
      stuckOrderAlert(
        {
          orderId: 'order-1',
          state: 'SHIPPED',
          stateSince: new Date(NOW.getTime() - 60 * 60_000),
          correlationId: 'trace-1',
        },
        NOW,
      ),
    ).toBeNull();
  });

  it('reconciliation mismatches are S1 and include the correlation id', () => {
    expect(
      reconciliationAlert({ mismatchCount: 1, correlationId: 'trace-recon' }, NOW),
    ).toMatchObject({ ruleId: 'reconciliation_mismatch', severity: 'S1' });
    expect(reconciliationAlert({ mismatchCount: 0, correlationId: 'x' }, NOW)).toBeNull();
  });

  it('failed webhooks carry the event and runbook', () => {
    expect(
      failedWebhookAlert({ eventId: 'event-1', correlationId: 'trace-hook' }, NOW),
    ).toMatchObject({
      ruleId: 'failed_webhook',
      subjectId: 'event-1',
      correlationId: 'trace-hook',
    });
  });

  it('documented thresholds match the runbook', () => {
    expect(ALERT_RULES.stuck_order.thresholdMs).toBe(15 * 60_000);
    expect(ALERT_RULES.queue_lag.thresholdMs).toBe(30_000);
    expect(ALERT_RULES.failed_webhook.thresholdMs).toBe(5 * 60_000);
  });
});

describe('queue lag deduplication', () => {
  it('fires once while lag is high and clears once when it recovers', () => {
    const gate = new AlertGate();
    const first = queueLagAlert({ lagMs: 31_000, correlationId: 'trace-lag' }, gate, NOW);
    expect(first).toMatchObject({ ruleId: 'queue_lag', severity: 'S2' });

    expect(queueLagAlert({ lagMs: 45_000, correlationId: 'trace-lag' }, gate, NOW)).toBeNull();
    expect(queueLagAlert({ lagMs: 10_000, correlationId: 'trace-lag' }, gate, NOW)).toBe('cleared');
    expect(queueLagAlert({ lagMs: 10_000, correlationId: 'trace-lag' }, gate, NOW)).toBeNull();
    expect(gate.isActive('queue_lag')).toBe(false);
  });

  it('does not clear a condition that was never active', () => {
    const gate = new AlertGate();
    expect(queueLagAlert({ lagMs: 1_000, correlationId: 'trace' }, gate, NOW)).toBeNull();
  });
});
