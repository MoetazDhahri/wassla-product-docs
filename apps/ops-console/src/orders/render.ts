import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import { parseOrderFilter, parsePage } from './filter.js';
import type { OpsOrderRepository } from './repository.js';
import { actorLabel, orderTimeline, transitionLabel } from './timeline.js';
import {
  OPS_ORDER_STATES,
  OpsOrderFilterError,
  type OpsCurrency,
  type OpsOrderDetail,
  type OpsOrderPage,
} from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function money(minor: number, currency: OpsCurrency): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).format(
    minor / (currency === 'TND' ? 1_000 : 100),
  );
}

export function renderOrderFilters(query: Readonly<Record<string, string | undefined>>): string {
  const stateOptions = OPS_ORDER_STATES.map(
    (state) =>
      `<option value="${state}"${query.state === state ? ' selected' : ''}>${state}</option>`,
  ).join('');
  return `<form method="get" action="/ops/orders" class="filters">
    <label for="state">State</label>
    <select id="state" name="state"><option value="">Any</option>${stateOptions}</select>
    <label for="seller">Seller id</label>
    <input id="seller" name="seller" value="${escapeHtml(query.seller ?? '')}">
    <label for="min">Min total (minor)</label>
    <input id="min" name="min_total" inputmode="numeric" value="${escapeHtml(query.min_total ?? '')}">
    <label for="max">Max total (minor)</label>
    <input id="max" name="max_total" inputmode="numeric" value="${escapeHtml(query.max_total ?? '')}">
    <label for="from">From</label>
    <input id="from" name="from" type="date" value="${escapeHtml(query.from ?? '')}">
    <label for="to">To</label>
    <input id="to" name="to" type="date" value="${escapeHtml(query.to ?? '')}">
    <button type="submit">Filter</button>
  </form>`;
}

function orderRows(page: OpsOrderPage): string {
  if (page.items.length === 0) {
    return `<p class="muted">No orders match these filters.</p>`;
  }
  return `<table>
    <thead><tr><th>Order</th><th>Seller</th><th>Item</th><th>State</th><th>Total</th><th>Risk</th><th>Created</th></tr></thead>
    <tbody>${page.items
      .map(
        (order) => `<tr>
          <td><a href="/ops/orders/${escapeHtml(order.id)}">${escapeHtml(order.publicRef)}</a></td>
          <td>${escapeHtml(order.sellerId)}</td>
          <td>${escapeHtml(order.itemTitle)}</td>
          <td>${escapeHtml(order.state)}</td>
          <td>${escapeHtml(money(order.totalMinor, order.currency))}</td>
          <td>${escapeHtml(order.riskVerdict)}</td>
          <td>${escapeHtml(order.createdAt.toISOString())}</td>
        </tr>`,
      )
      .join('')}</tbody>
  </table>
  <p class="muted">Showing ${page.items.length} of ${page.total} orders (limit ${page.limit}, offset ${page.offset}).</p>`;
}

export async function renderOrderQueuePage(input: {
  readonly session: OpsSession;
  readonly environment: OpsEnvironment;
  readonly simulationMode?: boolean;
  readonly query: Readonly<Record<string, string | undefined>>;
  readonly repository: OpsOrderRepository;
  readonly now?: Date;
}): Promise<string> {
  let content: string;
  try {
    const filter = parseOrderFilter(input.query);
    const page = parsePage(input.query);
    const result = await input.repository.list({ ...page, filter });
    content = `<h1>Orders</h1>
      <p class="muted">Filter by state, seller, amount or date. Opening an order is audited.</p>
      ${renderOrderFilters(input.query)}
      ${orderRows(result)}`;
  } catch (error) {
    if (!(error instanceof OpsOrderFilterError)) throw error;
    content = `<h1>Orders</h1>
      <p class="error" role="alert">${escapeHtml(error.message)}</p>
      ${renderOrderFilters(input.query)}`;
  }

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'orders',
    content,
    ...(input.now === undefined ? {} : { now: input.now }),
  });
}

function timelineHtml(detail: OpsOrderDetail): string {
  const events = orderTimeline(detail.events);
  if (events.length === 0) return '<p class="muted">No events recorded.</p>';
  return `<ol class="timeline">${events
    .map(
      (event) => `<li>
        <strong>${escapeHtml(event.type)}</strong>
        <span class="muted">${escapeHtml(transitionLabel(event.fromState, event.toState))}</span>
        <div class="muted">${escapeHtml(actorLabel(event))} · ${escapeHtml(event.occurredAt.toISOString())}${
          event.reasonCode ? ` · ${escapeHtml(event.reasonCode)}` : ''
        }</div>
      </li>`,
    )
    .join('')}</ol>`;
}

function ledgerHtml(detail: OpsOrderDetail): string {
  if (detail.postings.length === 0) return '<p class="muted">No ledger postings.</p>';
  return detail.postings
    .map(
      (posting) => `<div class="card">
        <h3>${escapeHtml(posting.kind)}</h3>
        <p class="muted">${escapeHtml(money(posting.debitTotalMinor, posting.currency))} debit · ${escapeHtml(
          posting.effectiveAt.toISOString(),
        )}</p>
        <table><thead><tr><th>Account</th><th>Direction</th><th>Amount</th></tr></thead>
        <tbody>${posting.lines
          .map(
            (line) => `<tr>
              <td>${escapeHtml(line.accountCode)}</td>
              <td>${escapeHtml(line.direction)}</td>
              <td>${escapeHtml(money(line.amountMinor, posting.currency))}</td>
            </tr>`,
          )
          .join('')}</tbody></table>
      </div>`,
    )
    .join('');
}

export async function renderOrderDetailPage(input: {
  readonly session: OpsSession;
  readonly environment: OpsEnvironment;
  readonly simulationMode?: boolean;
  readonly orderId: string;
  readonly repository: OpsOrderRepository;
  readonly traceId?: string | null;
  readonly now?: Date;
}): Promise<string> {
  const detail = await input.repository.getDetail({
    orderId: input.orderId,
    staffId: input.session.staffId,
    ...(input.traceId === undefined ? {} : { traceId: input.traceId }),
  });

  const content = detail
    ? `<h1>Order ${escapeHtml(detail.publicRef)}</h1>
      <div class="card">
        <p><strong>${escapeHtml(detail.itemTitle)}</strong></p>
        <p class="muted">Seller ${escapeHtml(detail.sellerId)} · ${escapeHtml(detail.state)} · ${escapeHtml(
          money(detail.totalMinor, detail.currency),
        )} · risk ${escapeHtml(detail.riskVerdict)}</p>
        <p class="muted">Created ${escapeHtml(detail.createdAt.toISOString())}</p>
      </div>
      <h2>Timeline</h2>
      ${timelineHtml(detail)}
      <h2>Ledger postings</h2>
      ${ledgerHtml(detail)}`
    : `<h1>Order not found</h1><p class="muted">The order does not exist or is not visible.</p>`;

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'orders',
    content,
    ...(input.now === undefined ? {} : { now: input.now }),
  });
}
