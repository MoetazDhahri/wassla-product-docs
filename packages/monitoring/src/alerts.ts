export type AlertKind =
  | 'RECONCILIATION_MISMATCH'
  | 'STUCK_ORDER'
  | 'OUTBOX_LAG'
  | 'TIMER_LAG'
  | 'QUEUE_LAG'
  | 'FAILED_WEBHOOK';

export type AlertSeverity = 'S1' | 'S2';

export interface AlertRuleConfig {
  readonly stuckConfirmedMinutes: number;
  readonly outboxLagSeconds: number;
  readonly timerLagSeconds: number;
  readonly queueWaiting: number;
  readonly queueOldestAgeSeconds: number;
  readonly failedWebhookMinutes: number;
}

/** Thresholds from 09-infrastructure-and-observability.md. */
export const DEFAULT_ALERT_CONFIG: AlertRuleConfig = {
  stuckConfirmedMinutes: 15,
  outboxLagSeconds: 30,
  timerLagSeconds: 60,
  queueWaiting: 1_000,
  queueOldestAgeSeconds: 300,
  failedWebhookMinutes: 15,
};

export interface MonitoredOrder {
  readonly id: string;
  readonly state: string;
  readonly updatedAt: Date;
}

export interface FailedWebhook {
  readonly id: string;
  readonly lastAttemptAt: Date;
}

export interface MonitoringSnapshot {
  readonly now: Date;
  readonly orders?: readonly MonitoredOrder[];
  readonly outboxLagSeconds?: number;
  readonly timerLagSeconds?: number;
  readonly queue?: { readonly waiting: number; readonly oldestAgeSeconds: number } | null;
  readonly failedWebhooks?: readonly FailedWebhook[];
  readonly reconciliationMismatches?: number;
}

export interface Alert {
  readonly fingerprint: string;
  readonly kind: AlertKind;
  readonly severity: AlertSeverity;
  readonly correlationId: string;
  readonly title: string;
  readonly message: string;
  readonly runbookUrl: string;
  readonly detectedAt: Date;
  readonly details: Readonly<Record<string, string | number>>;
}

export interface EvaluateAlertOptions {
  readonly runbookBaseUrl?: string;
}

export interface AlertDiff {
  readonly opened: readonly Alert[];
  readonly resolved: readonly Alert[];
  readonly active: readonly Alert[];
}

const DEFAULT_RUNBOOK_BASE_URL = 'https://runbooks.wassla.example';

/**
 * P2-028: turns a metrics snapshot into actionable alerts. Every alert has a
 * stable fingerprint, the correlation id and a runbook link.
 */
export function evaluateAlerts(
  snapshot: MonitoringSnapshot,
  config: AlertRuleConfig = DEFAULT_ALERT_CONFIG,
  options: EvaluateAlertOptions = {},
): readonly Alert[] {
  const base = (options.runbookBaseUrl ?? DEFAULT_RUNBOOK_BASE_URL).replace(/\/+$/, '');
  const alerts: Alert[] = [];

  if ((snapshot.reconciliationMismatches ?? 0) > 0) {
    alerts.push({
      fingerprint: 'reconciliation:mismatch',
      kind: 'RECONCILIATION_MISMATCH',
      severity: 'S1',
      correlationId: 'reconciliation',
      title: 'Reconciliation mismatch',
      message: 'The partner statement does not match the ledger. Freeze withdrawals.',
      runbookUrl: `${base}/reconciliation-mismatch`,
      detectedAt: snapshot.now,
      details: { mismatches: snapshot.reconciliationMismatches ?? 0 },
    });
  }

  const stuckBefore = snapshot.now.getTime() - config.stuckConfirmedMinutes * 60_000;
  for (const order of snapshot.orders ?? []) {
    if (order.state !== 'CONFIRMED' || new Date(order.updatedAt).getTime() > stuckBefore) continue;
    alerts.push({
      fingerprint: `stuck_order:${order.id}`,
      kind: 'STUCK_ORDER',
      severity: 'S2',
      correlationId: order.id,
      title: 'Order stuck in CONFIRMED',
      message: 'A confirmed order has not reached release. Check the partner operation.',
      runbookUrl: `${base}/stuck-order`,
      detectedAt: snapshot.now,
      details: { order_id: order.id, state: order.state },
    });
  }

  if ((snapshot.outboxLagSeconds ?? 0) >= config.outboxLagSeconds) {
    alerts.push(
      lagAlert(
        'OUTBOX_LAG',
        'outbox',
        'Outbox relay lag',
        snapshot.outboxLagSeconds ?? 0,
        config.outboxLagSeconds,
        `${base}/outbox-lag`,
        snapshot.now,
      ),
    );
  }

  if ((snapshot.timerLagSeconds ?? 0) >= config.timerLagSeconds) {
    alerts.push(
      lagAlert(
        'TIMER_LAG',
        'timers',
        'Timer reconciler lag',
        snapshot.timerLagSeconds ?? 0,
        config.timerLagSeconds,
        `${base}/timer-lag`,
        snapshot.now,
      ),
    );
  }

  if (
    snapshot.queue &&
    (snapshot.queue.waiting >= config.queueWaiting ||
      snapshot.queue.oldestAgeSeconds >= config.queueOldestAgeSeconds)
  ) {
    alerts.push({
      fingerprint: 'queue:lag',
      kind: 'QUEUE_LAG',
      severity: 'S2',
      correlationId: 'queue',
      title: 'Queue lag above threshold',
      message: 'Queues are backing up. Check Redis, workers and dead letters.',
      runbookUrl: `${base}/queue-lag`,
      detectedAt: snapshot.now,
      details: {
        waiting: snapshot.queue.waiting,
        oldest_age_seconds: snapshot.queue.oldestAgeSeconds,
      },
    });
  }

  const webhookBefore = snapshot.now.getTime() - config.failedWebhookMinutes * 60_000;
  for (const webhook of snapshot.failedWebhooks ?? []) {
    if (new Date(webhook.lastAttemptAt).getTime() > webhookBefore) continue;
    alerts.push({
      fingerprint: `failed_webhook:${webhook.id}`,
      kind: 'FAILED_WEBHOOK',
      severity: 'S2',
      correlationId: webhook.id,
      title: 'Webhook delivery failed',
      message: 'A webhook has not been delivered within the retry window.',
      runbookUrl: `${base}/failed-webhook`,
      detectedAt: snapshot.now,
      details: { webhook_id: webhook.id },
    });
  }

  return alerts;
}

/**
 * Compares the current evaluation with the previous one. Resolved alerts are
 * sent once as clears; unchanged alerts are not re-notified.
 */
export function diffAlerts(previous: readonly Alert[], current: readonly Alert[]): AlertDiff {
  const before = new Map(previous.map((alert) => [alert.fingerprint, alert]));
  const after = new Map(current.map((alert) => [alert.fingerprint, alert]));
  return {
    opened: current.filter((alert) => !before.has(alert.fingerprint)),
    resolved: previous.filter((alert) => !after.has(alert.fingerprint)),
    active: current,
  };
}

function lagAlert(
  kind: 'OUTBOX_LAG' | 'TIMER_LAG',
  correlationId: string,
  title: string,
  actual: number,
  threshold: number,
  runbookUrl: string,
  detectedAt: Date,
): Alert {
  return {
    fingerprint: `${kind.toLowerCase().replaceAll('_', '-')}:${correlationId}`,
    kind,
    severity: 'S2',
    correlationId,
    title,
    message: 'A background worker is above its lag threshold.',
    runbookUrl,
    detectedAt,
    details: { lag_seconds: actual, threshold_seconds: threshold },
  };
}
