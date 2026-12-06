import { describe, expect, it } from 'vitest';
import { DEFAULT_ALERT_CONFIG, diffAlerts, evaluateAlerts, type Alert } from '../../src/index.js';

const now = new Date('2026-12-05T18:00:00.000Z');

describe('evaluateAlerts', () => {
  it('returns nothing for a healthy snapshot', () => {
    expect(
      evaluateAlerts({
        now,
        orders: [{ id: 'o1', state: 'RELEASED', updatedAt: now }],
        outboxLagSeconds: 1,
        timerLagSeconds: 1,
        queue: { waiting: 2, oldestAgeSeconds: 3 },
        failedWebhooks: [],
        reconciliationMismatches: 0,
      }),
    ).toEqual([]);
  });

  it('raises an S1 for any reconciliation mismatch', () => {
    const alerts = evaluateAlerts({ now, reconciliationMismatches: 2 });
    expect(alerts[0]).toMatchObject({
      kind: 'RECONCILIATION_MISMATCH',
      severity: 'S1',
      fingerprint: 'reconciliation:mismatch',
      correlationId: 'reconciliation',
      details: { mismatches: 2 },
    });
    expect(alerts[0]?.runbookUrl).toMatch(/reconciliation-mismatch$/);
  });

  it('raises one S2 per order stuck in CONFIRMED past 15 minutes', () => {
    const alerts = evaluateAlerts({
      now,
      orders: [
        {
          id: 'o1',
          state: 'CONFIRMED',
          updatedAt: new Date(now.getTime() - 16 * 60_000),
        },
        { id: 'o2', state: 'CONFIRMED', updatedAt: now },
        { id: 'o3', state: 'SHIPPED', updatedAt: new Date(now.getTime() - 60 * 60_000) },
      ],
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      kind: 'STUCK_ORDER',
      severity: 'S2',
      fingerprint: 'stuck_order:o1',
      correlationId: 'o1',
    });
  });

  it('raises outbox, timer and queue lag at their thresholds', () => {
    const alerts = evaluateAlerts({
      now,
      outboxLagSeconds: 30,
      timerLagSeconds: 60,
      queue: { waiting: 1_000, oldestAgeSeconds: 0 },
    });
    expect(alerts.map((alert) => alert.kind)).toEqual(['OUTBOX_LAG', 'TIMER_LAG', 'QUEUE_LAG']);
    expect(alerts.every((alert) => alert.severity === 'S2')).toBe(true);
  });

  it('raises a failed webhook after the retry window', () => {
    const alerts = evaluateAlerts({
      now,
      failedWebhooks: [
        {
          id: 'wh1',
          lastAttemptAt: new Date(now.getTime() - 16 * 60_000),
        },
        { id: 'wh2', lastAttemptAt: now },
      ],
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      kind: 'FAILED_WEBHOOK',
      fingerprint: 'failed_webhook:wh1',
      correlationId: 'wh1',
    });
  });

  it('uses a configured runbook base and thresholds', () => {
    const alerts = evaluateAlerts(
      { now, outboxLagSeconds: 5 },
      { ...DEFAULT_ALERT_CONFIG, outboxLagSeconds: 5 },
      { runbookBaseUrl: 'https://runbooks.example/base/' },
    );
    expect(alerts[0]?.runbookUrl).toBe('https://runbooks.example/base/outbox-lag');
  });
});

describe('diffAlerts', () => {
  const a = alert('a', 'STUCK_ORDER');
  const b = alert('b', 'QUEUE_LAG');

  it('opens new alerts once and resolves cleared ones', () => {
    expect(diffAlerts([a], [a, b])).toEqual({
      opened: [b],
      resolved: [],
      active: [a, b],
    });
    expect(diffAlerts([a, b], [b])).toEqual({
      opened: [],
      resolved: [a],
      active: [b],
    });
    expect(diffAlerts([a], [a])).toEqual({ opened: [], resolved: [], active: [a] });
  });
});

function alert(fingerprint: string, kind: Alert['kind']): Alert {
  return {
    fingerprint,
    kind,
    severity: 'S2',
    correlationId: fingerprint,
    title: fingerprint,
    message: fingerprint,
    runbookUrl: `https://runbooks.wassla.example/${fingerprint}`,
    detectedAt: now,
    details: {},
  };
}
