import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import { ChargebackOpsError, type ChargebackService } from './service.js';
import { CHARGEBACK_STATUS_LABELS, type Chargeback, type ChargebackDetail } from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function money(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}

function statusLabel(chargeback: Chargeback): string {
  return CHARGEBACK_STATUS_LABELS[chargeback.status];
}

export async function renderChargebackQueuePage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  service: ChargebackService;
  traceId?: string | null;
  now?: Date;
}): Promise<string> {
  let body: string;
  try {
    const items = await input.service.list({
      staffId: input.session.staffId,
      role: input.session.role,
      traceId: input.traceId ?? null,
    });
    const rows = items
      .map(
        (chargeback) => `<tr>
          <td><a href="/ops/chargebacks/${escapeHtml(chargeback.id)}">${escapeHtml(chargeback.orderRef)}</a></td>
          <td>${escapeHtml(chargeback.sellerId)}</td>
          <td>${escapeHtml(money(chargeback.amountMinor, chargeback.currency))}</td>
          <td>${escapeHtml(statusLabel(chargeback))}</td>
          <td>${escapeHtml(chargeback.responseDueAt.toISOString())}</td>
        </tr>`,
      )
      .join('');
    body = `<h1>Chargebacks</h1>
      <p class="muted">Order, amount, status and the buyer confirmation log. Withdrawals stay blocked until the case is reviewed.</p>
      ${
        items.length === 0
          ? '<p class="muted">No chargebacks.</p>'
          : `<table><thead><tr><th>Order</th><th>Seller</th><th>Amount</th><th>Status</th><th>Response due</th></tr></thead><tbody>${rows}</tbody></table>`
      }`;
  } catch (error) {
    if (!(error instanceof ChargebackOpsError)) throw error;
    body = `<h1>Chargebacks</h1><p class="error" role="alert">${escapeHtml(error.message)}</p>`;
  }
  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'chargebacks',
    content: body,
    ...(input.now ? { now: input.now } : {}),
  });
}

function detailHtml(detail: ChargebackDetail): string {
  const { chargeback, receivable } = detail;
  const log = chargeback.confirmationLog
    .map(
      (entry) => `<li>
        <strong>${escapeHtml(entry.actor)}</strong>
        <span class="muted">${escapeHtml(entry.occurredAt.toISOString())}</span>
        <p>${escapeHtml(entry.summary)}</p>
      </li>`,
    )
    .join('');
  return `<h1>Chargeback ${escapeHtml(chargeback.orderRef)}</h1>
    <div class="card">
      <p><strong>${escapeHtml(money(chargeback.amountMinor, chargeback.currency))}</strong> - ${escapeHtml(statusLabel(chargeback))}</p>
      <p class="muted">Order ${escapeHtml(chargeback.orderRef)} - seller ${escapeHtml(chargeback.sellerId)} - received ${escapeHtml(chargeback.receivedAt.toISOString())}</p>
      <p class="muted">Response due ${escapeHtml(chargeback.responseDueAt.toISOString())}</p>
    </div>
    <div class="card">
      <h2>Receivable</h2>
      <p>${escapeHtml(money(receivable.balanceMinor, receivable.currency))}</p>
      <p class="muted">Withdrawals ${receivable.withdrawalBlocked ? 'blocked' : 'open'}${
        receivable.blockedReason ? ` - ${escapeHtml(receivable.blockedReason)}` : ''
      }</p>
    </div>
    <div class="card">
      <h2>Buyer confirmation log</h2>
      ${chargeback.confirmationLog.length === 0 ? '<p class="muted">No confirmation events.</p>' : `<ol class="timeline">${log}</ol>`}
    </div>
    <div class="card">
      <h2>Evidence pack</h2>
      <p class="muted">Export the order, receivable state and confirmation log for the partner.</p>
      <form method="post" action="/ops/chargebacks/${escapeHtml(chargeback.id)}/export">
        <input type="hidden" name="chargeback_id" value="${escapeHtml(chargeback.id)}">
        <button type="submit">Export evidence pack</button>
      </form>
    </div>`;
}

export async function renderChargebackDetailPage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  chargebackId: string;
  service: ChargebackService;
  traceId?: string | null;
  now?: Date;
}): Promise<string> {
  let body: string;
  try {
    const detail = await input.service.get({
      chargebackId: input.chargebackId,
      staffId: input.session.staffId,
      role: input.session.role,
      traceId: input.traceId ?? null,
    });
    body = detailHtml(detail);
  } catch (error) {
    if (!(error instanceof ChargebackOpsError)) throw error;
    body = `<h1>Chargeback not found</h1><p class="error" role="alert">${escapeHtml(error.message)}</p>`;
  }
  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'chargebacks',
    content: body,
    ...(input.now ? { now: input.now } : {}),
  });
}
