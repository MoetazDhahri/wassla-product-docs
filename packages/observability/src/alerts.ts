export type AlertSeverity = 'S1' | 'S2';

export interface AlertRule {
  readonly severity: AlertSeverity;
  readonly title: string;
  readonly runbook: string;
  readonly thresholdMs: number;
}

/** P2-028: the four Must alerts and their documented thresholds. */
export const ALERT_RULES = {
  reconciliation_mismatch: {
    severity: 'S1',
    title: 'Reconciliation mismatch',
    runbook: 'reconciliation-mismatch',
    thresholdMs: 0,
  },
  stuck_order: {
    severity: 'S2',
    title: 'Order stuck in CONFIRMED',
    runbook: 'stuck-order',
    thresholdMs: 15 * 60 * 1_000,
  },
  queue_lag: {
    severity: 'S2',
    title: 'Queue lag above threshold',
    runbook: 'queue-lag',
    thresholdMs: 30 * 1_000,
  },
  failed_webhook: {
    severity: 'S2',
    title: 'Partner webhook failed',
    runbook: 'failed-webhook',
    thresholdMs: 5 * 60 * 1_000,
  },
} as const satisfies Record<string, AlertRule>;

export type AlertRuleId = keyof typeof ALERT_RULES;

export interface Alert {
  readonly ruleId: AlertRuleId;
  readonly severity: AlertSeverity;
  readonly title: string;
  readonly subjectId: string;
  readonly correlationId: string;
  readonly runbookUrl: string;
  readonly detail: string;
  readonly firedAt: Date;
}

export interface AlertOptions {
  readonly runbookBaseUrl?: string;
}

const DEFAULT_RUNBOOK_BASE = 'https://runbooks.wassla.example/';

function build(
  ruleId: AlertRuleId,
  subjectId: string,
  correlationId: string,
  detail: string,
  now: Date,
  options: AlertOptions,
): Alert {
  const rule = ALERT_RULES[ruleId];
  const base = options.runbookBaseUrl ?? DEFAULT_RUNBOOK_BASE;
  return {
    ruleId,
    severity: rule.severity,
    title: rule.title,
    subjectId,
    correlationId,
    runbookUrl: new URL(rule.runbook, base.endsWith('/') ? base : `${base}/`).toString(),
    detail,
    firedAt: now,
  };
}

/** BR-INF-06: every alert carries the correlation id and a runbook link. */
export function stuckOrderAlert(
  input: {
    orderId: string;
    state: string;
    stateSince: Date;
    correlationId: string;
  },
  now: Date,
  options: AlertOptions = {},
): Alert | null {
  if (input.state !== 'CONFIRMED') return null;
  const age = now.getTime() - input.stateSince.getTime();
  if (age < ALERT_RULES.stuck_order.thresholdMs) return null;
  return build(
    'stuck_order',
    input.orderId,
    input.correlationId,
    `CONFIRMED for ${Math.round(age / 60_000)} minutes`,
    now,
    options,
  );
}

export function reconciliationAlert(
  input: { mismatchCount: number; correlationId: string; detail?: string },
  now: Date,
  options: AlertOptions = {},
): Alert | null {
  if (input.mismatchCount <= 0) return null;
  return build(
    'reconciliation_mismatch',
    `reconciliation:${now.toISOString().slice(0, 10)}`,
    input.correlationId,
    input.detail ?? `${input.mismatchCount} unexplained difference(s)`,
    now,
    options,
  );
}

export function failedWebhookAlert(
  input: { eventId: string; correlationId: string; detail?: string },
  now: Date,
  options: AlertOptions = {},
): Alert {
  return build(
    'failed_webhook',
    input.eventId,
    input.correlationId,
    input.detail ?? 'The partner webhook could not be processed.',
    now,
    options,
  );
}

/**
 * Fires once when a condition becomes true and clears once when it resolves.
 * Repeated evaluations while the condition holds do not spam the channel.
 */
export class AlertGate {
  private readonly active = new Set<string>();

  update(key: string, condition: boolean, create: () => Alert): Alert | 'cleared' | null {
    if (condition) {
      if (this.active.has(key)) return null;
      this.active.add(key);
      return create();
    }
    if (this.active.delete(key)) return 'cleared';
    return null;
  }

  isActive(key: string): boolean {
    return this.active.has(key);
  }
}

export function queueLagAlert(
  input: { lagMs: number; correlationId: string },
  gate: AlertGate,
  now: Date,
  options: AlertOptions = {},
): Alert | 'cleared' | null {
  const active = input.lagMs >= ALERT_RULES.queue_lag.thresholdMs;
  return gate.update('queue_lag', active, () =>
    build(
      'queue_lag',
      'outbox',
      input.correlationId,
      `Queue lag is ${Math.round(input.lagMs / 1_000)} seconds`,
      now,
      options,
    ),
  );
}
