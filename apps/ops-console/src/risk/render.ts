import { can } from '@wassla/auth';
import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import type { OpsRiskService } from './service.js';
import {
  RISK_DECISION_LABELS,
  RISK_DECISION_REASONS,
  RISK_DECISIONS,
  RiskOpsError,
  type RiskAlert,
  type RiskDecision,
  type RiskDetail,
} from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function age(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function decisionForm(detail: RiskDetail): string {
  const outcomes = RISK_DECISIONS.map(
    (decision) => `<option value="${decision}">${decision}</option>`,
  ).join('');
  const reasons = RISK_DECISION_REASONS.map(
    (code) =>
      `<option value="${code}">${escapeHtml(`${code} — ${RISK_DECISION_LABELS[code]}`)}</option>`,
  ).join('');
  return `<div class="card">
    <h2>Decision</h2>
    <form method="post" action="/ops/manual-review/${escapeHtml(detail.orderId)}/decide">
      <input type="hidden" name="order_id" value="${escapeHtml(detail.orderId)}">
      <label for="risk-decision">Outcome</label>
      <select id="risk-decision" name="decision">${outcomes}</select>
      <label for="risk-reason">Reason code</label>
      <select id="risk-reason" name="reason_code">${reasons}</select>
      <button type="submit">Record decision</button>
    </form>
  </div>`;
}

export async function renderRiskQueuePage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  service: OpsRiskService;
  now?: Date;
}): Promise<string> {
  const now = input.now ?? new Date();
  const alerts = await input.service.listFlagged(100, now);
  const average = await input.service.averageTimeToOpen(now);
  const rows = alerts
    .map(
      (alert: RiskAlert) => `<tr>
        <td><a href="/ops/manual-review/${escapeHtml(alert.orderId)}">${escapeHtml(alert.publicRef)}</a></td>
        <td>${escapeHtml(alert.reasons.join(', ') || 'no reason code')}</td>
        <td>${escapeHtml(age(alert.ageMs))}</td>
        <td>${escapeHtml(alert.currency)} ${alert.totalMinor}</td>
      </tr>`,
    )
    .join('');

  const content = `<h1>Manual review and risk alerts</h1>
    <p class="muted">Average time to open a case: ${
      average === null ? 'no data yet' : `${Math.round(average / 60_000)} minutes`
    }.</p>
    ${
      alerts.length === 0
        ? '<p class="muted">No flagged orders.</p>'
        : `<table><thead><tr><th>Order</th><th>Reasons</th><th>Age</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>`
    }`;

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'manual_review',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function renderRiskDetailPage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  orderId: string;
  service: OpsRiskService;
  traceId?: string | null;
  now?: Date;
}): Promise<string> {
  const detail = await input.service.getDetail({
    orderId: input.orderId,
    staffId: input.session.staffId,
    ...(input.traceId !== undefined ? { traceId: input.traceId } : {}),
    ...(input.now ? { now: input.now } : {}),
  });

  const content = detail
    ? `<h1>Risk case ${escapeHtml(detail.publicRef)}</h1>
      <div class="card">
        <p><strong>${escapeHtml(detail.reasons.join(', ') || 'No rules recorded')}</strong></p>
        <p class="muted">Seller ${escapeHtml(detail.sellerId)} · ${escapeHtml(detail.currency)} ${detail.totalMinor} · age ${escapeHtml(age(detail.ageMs))}</p>
      </div>
      <h2>Order timeline</h2>
      <ol class="timeline">${detail.events
        .map(
          (event) =>
            `<li><strong>${escapeHtml(event.type)}</strong> <span class="muted">${escapeHtml(`${event.actorType} · ${event.occurredAt.toISOString()}`)}</span></li>`,
        )
        .join('')}</ol>
      ${can(input.session.role, 'risk:write') ? decisionForm(detail) : '<p class="warning">Your role can read but not decide risk cases.</p>'}`
    : '<h1>Risk case not found</h1>';

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'manual_review',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function handleRiskDecision(input: {
  service: OpsRiskService;
  session: OpsSession;
  form: Readonly<Record<string, string | undefined>>;
  traceId?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const orderId = input.form.order_id ?? '';
  const decision = input.form.decision;
  const reasonCode = input.form.reason_code ?? '';
  if (!orderId || (decision !== 'CLEAR' && decision !== 'BLOCK')) {
    return { ok: false, message: 'An order and a decision are required.' };
  }
  try {
    await input.service.decide({
      orderId,
      reviewerId: input.session.staffId,
      role: input.session.role,
      decision: decision as RiskDecision,
      reasonCode,
      traceId: input.traceId ?? null,
    });
    return { ok: true, message: 'Risk decision recorded.' };
  } catch (error) {
    if (error instanceof RiskOpsError || error instanceof Error) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
