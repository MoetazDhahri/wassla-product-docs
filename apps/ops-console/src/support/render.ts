import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import type { SupportTicketService } from '@wassla/support';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function renderSupportInbox(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  service: SupportTicketService;
  now?: Date;
}): Promise<string> {
  const tickets = await input.service.listOpen();
  const rows = tickets
    .map(
      (ticket) => `<tr>
        <td><a href="/ops/support/${escapeHtml(ticket.id)}">${escapeHtml(ticket.subject)}</a></td>
        <td>${escapeHtml(ticket.language)}</td>
        <td>${escapeHtml(ticket.screen ?? ticket.orderId ?? '—')}</td>
        <td>${escapeHtml(ticket.status)}</td>
        <td>${escapeHtml(ticket.createdAt.toISOString())}</td>
      </tr>`,
    )
    .join('');
  const content = `<h1>Help inbox</h1>
    ${tickets.length === 0 ? '<p class="muted">No open help requests.</p>' : `<table><thead><tr><th>Subject</th><th>Language</th><th>Context</th><th>Status</th><th>Opened</th></tr></thead><tbody>${rows}</tbody></table>`}`;
  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'support',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function renderSupportTicket(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  ticketId: string;
  service: SupportTicketService;
  now?: Date;
}): Promise<string> {
  const ticket = await input.service.getForOps(input.ticketId).catch(() => null);
  if (!ticket) {
    return renderOpsShell({
      session: input.session,
      environment: input.environment,
      activeSection: 'support',
      content: '<h1>Ticket not found</h1>',
    });
  }
  const messages = ticket.messages
    .map(
      (message) => `<li><strong>${escapeHtml(message.authorType)}</strong>
        <span class="muted">${escapeHtml(message.createdAt.toISOString())}</span>
        <p>${escapeHtml(message.body)}</p></li>`,
    )
    .join('');
  const content = `<h1>${escapeHtml(ticket.subject)}</h1>
    <div class="card">
      <p class="muted">${escapeHtml(ticket.language)} · ${escapeHtml(ticket.status)} · ${escapeHtml(
        ticket.screen ?? ticket.orderId ?? 'no context',
      )}</p>
      <ol class="timeline">${messages}</ol>
    </div>
    ${
      ticket.status === 'CLOSED'
        ? '<p class="muted">This ticket is closed.</p>'
        : `<div class="card">
            <h2>Reply</h2>
            <form method="post" action="/ops/support/${escapeHtml(ticket.id)}/reply">
              <input type="hidden" name="ticket_id" value="${escapeHtml(ticket.id)}">
              <label for="reply">Message</label>
              <textarea id="reply" name="body" rows="3" required></textarea>
              <button type="submit">Send reply</button>
            </form>
            <form method="post" action="/ops/support/${escapeHtml(ticket.id)}/close">
              <input type="hidden" name="ticket_id" value="${escapeHtml(ticket.id)}">
              <button type="submit">Close ticket</button>
            </form>
          </div>`
    }`;
  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'support',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function handleSupportAction(input: {
  service: SupportTicketService;
  session: OpsSession;
  action: 'reply' | 'close';
  form: Readonly<Record<string, string | undefined>>;
  traceId?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const ticketId = input.form.ticket_id ?? input.form.ticketId ?? '';
  try {
    if (input.action === 'reply') {
      await input.service.replyAsOps({
        ticketId,
        staffId: input.session.staffId,
        body: input.form.body ?? '',
        traceId: input.traceId ?? null,
      });
      return { ok: true, message: 'Reply sent.' };
    }
    await input.service.close({
      ticketId,
      staffId: input.session.staffId,
      traceId: input.traceId ?? null,
    });
    return { ok: true, message: 'Ticket closed.' };
  } catch (error) {
    if (error instanceof Error) return { ok: false, message: error.message };
    throw error;
  }
}
