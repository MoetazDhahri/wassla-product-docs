import { can } from '@wassla/auth';
import { renderAiHelperPanel } from '../ai/render.js';
import type { AiRecommendation } from '../ai/types.js';
import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import { proposeDecision } from './decision-table.js';
import type { OpsDisputeService } from './service.js';
import {
  DISPUTE_DECISION_LABELS,
  DISPUTE_DECISION_REASONS,
  DISPUTE_DECISIONS,
  DisputeOpsError,
  type OpsDisputeDetail,
  type OpsDisputeItem,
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

function decisionForm(dispute: OpsDisputeDetail): string {
  const proposal = proposeDecision(dispute.reason);
  const reasons = DISPUTE_DECISION_REASONS.map(
    (code) =>
      `<option value="${code}">${escapeHtml(`${code} — ${DISPUTE_DECISION_LABELS[code]}`)}</option>`,
  ).join('');
  const outcomes = DISPUTE_DECISIONS.map(
    (outcome) => `<option value="${outcome}">${outcome}</option>`,
  ).join('');

  return `<div class="card">
    <h2>Record decision</h2>
    <p class="muted">Default for ${escapeHtml(dispute.reason)}: <strong>${escapeHtml(
      proposal.defaultOutcome,
    )}</strong>. Required evidence: ${proposal.requiredEvidence.map(escapeHtml).join(', ')}.</p>
    <p class="muted">${escapeHtml(proposal.note)}</p>
    <form method="post" action="/ops/disputes/${escapeHtml(dispute.id)}/decide">
      <input type="hidden" name="dispute_id" value="${escapeHtml(dispute.id)}">
      <label for="outcome">Outcome</label>
      <select id="outcome" name="outcome">${outcomes}</select>
      <label for="partial">Partial refund amount (minor units)</label>
      <input id="partial" name="refund_amount_minor" inputmode="numeric">
      <label for="decision-reason">Reason code</label>
      <select id="decision-reason" name="reason_code">${reasons}</select>
      <label for="evidence">Evidence ids (comma separated)</label>
      <input id="evidence" name="evidence_ids">
      <label for="decision-note">Decision note</label>
      <textarea id="decision-note" name="note" rows="2"></textarea>
      <button type="submit">Record decision</button>
    </form>
  </div>`;
}

export async function renderDisputeQueuePage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  service: OpsDisputeService;
  now?: Date;
}): Promise<string> {
  const now = input.now ?? new Date();
  const items = await input.service.listOpen(100, now);
  const rows = items
    .map(
      (item: OpsDisputeItem) => `<tr class="${item.overdue ? 'overdue' : ''}">
        <td><a href="/ops/disputes/${escapeHtml(item.id)}">${escapeHtml(item.publicRef)}</a></td>
        <td>${escapeHtml(item.reason)}</td>
        <td>${escapeHtml(age(item.ageMs))}${item.overdue ? ' · <strong>Overdue</strong>' : ''}</td>
        <td>${escapeHtml(item.decisionDeadline.toISOString())}</td>
        <td>${item.overdue ? 'overdue' : 'on time'}</td>
      </tr>`,
    )
    .join('');

  const content = `<h1>Disputes</h1>
    <p class="muted">Open cases, oldest first. The decision deadline is five working days.</p>
    ${
      items.length === 0
        ? '<p class="muted">No open disputes.</p>'
        : `<table><thead><tr><th>Order</th><th>Reason</th><th>Age</th><th>Deadline</th><th>SLA</th></tr></thead><tbody>${rows}</tbody></table>`
    }`;

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'disputes',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function renderDisputeDetailPage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  disputeId: string;
  service: OpsDisputeService;
  aiRecommendation?: AiRecommendation | null;
  traceId?: string | null;
  now?: Date;
}): Promise<string> {
  const detail = await input.service.getDetail({
    disputeId: input.disputeId,
    staffId: input.session.staffId,
    ...(input.traceId !== undefined ? { traceId: input.traceId } : {}),
    ...(input.now ? { now: input.now } : {}),
  });

  if (!detail) {
    return renderOpsShell({
      session: input.session,
      environment: input.environment,
      ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
      activeSection: 'disputes',
      content: '<h1>Dispute not found</h1>',
      ...(input.now ? { now: input.now } : {}),
    });
  }

  const canDecide = can(input.session.role, 'disputes:decide');
  const content = `<h1>Dispute ${escapeHtml(detail.publicRef)}</h1>
    <div class="card ${detail.overdue ? 'overdue' : ''}">
      <p><strong>${escapeHtml(detail.reason)}</strong> · ${escapeHtml(detail.status)}</p>
      <p class="muted">Seller ${escapeHtml(detail.sellerId)}</p>
      <p class="muted">Opened ${escapeHtml(detail.openedAt.toISOString())} · age ${escapeHtml(age(detail.ageMs))} · deadline ${escapeHtml(detail.decisionDeadline.toISOString())}</p>
      ${detail.overdue ? '<p class="error">Overdue: the five-working-day deadline has passed.</p>' : ''}
      <p>${escapeHtml(detail.description ?? 'No description')}</p>
      <p class="muted">Buyer contact: ${escapeHtml(detail.buyerContact ?? 'not provided')}</p>
    </div>
    ${
      input.aiRecommendation === undefined
        ? ''
        : renderAiHelperPanel({
            kind: 'dispute',
            caseId: input.disputeId,
            recommendation: input.aiRecommendation,
          })
    }
    <h2>Order timeline</h2>
    <ol class="timeline">${detail.events
      .map(
        (event) =>
          `<li><strong>${escapeHtml(event.type)}</strong> <span class="muted">${escapeHtml(
            `${event.fromState ?? ''} -> ${event.toState ?? ''} · ${event.actorType} · ${event.occurredAt.toISOString()}`,
          )}</span></li>`,
      )
      .join('')}</ol>
    ${canDecide ? decisionForm(detail) : '<p class="warning">Your role can read but not decide this dispute.</p>'}`;

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'disputes',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function handleDisputeDecision(input: {
  service: OpsDisputeService;
  session: OpsSession;
  form: Readonly<Record<string, string | undefined>>;
  traceId?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const disputeId = input.form.dispute_id ?? '';
  const outcome = input.form.outcome;
  const reasonCode = input.form.reason_code ?? '';
  if (!disputeId || !outcome) {
    return { ok: false, message: 'A dispute and an outcome are required.' };
  }
  if (!(DISPUTE_DECISIONS as readonly string[]).includes(outcome)) {
    return { ok: false, message: 'Choose a valid outcome.' };
  }
  const partial = input.form.refund_amount_minor;
  const evidenceIds = (input.form.evidence_ids ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  try {
    await input.service.decide({
      disputeId,
      reviewerId: input.session.staffId,
      role: input.session.role,
      outcome: outcome as (typeof DISPUTE_DECISIONS)[number],
      reasonCode,
      evidenceIds,
      note: input.form.note ?? null,
      ...(partial === undefined || partial.trim() === ''
        ? {}
        : { refundAmountMinor: Number(partial) }),
      traceId: input.traceId ?? null,
    });
    return { ok: true, message: 'Decision recorded.' };
  } catch (error) {
    if (error instanceof DisputeOpsError || error instanceof Error) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
