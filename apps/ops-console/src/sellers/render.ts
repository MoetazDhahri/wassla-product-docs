import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import type { OpsSellerService } from './service.js';
import { SellerOpsError, type OpsSeller } from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sellerBody(seller: OpsSeller): string {
  const nextAction =
    seller.status === 'suspended'
      ? `<form method="post" action="/ops/sellers/${escapeHtml(seller.id)}/restore">
          <label for="restore-reason">Restore reason</label>
          <input id="restore-reason" name="reason" required>
          <button type="submit">Restore account</button>
        </form>`
      : `<form method="post" action="/ops/sellers/${escapeHtml(seller.id)}/suspend">
          <label for="suspend-reason">Suspension reason</label>
          <input id="suspend-reason" name="reason" required>
          <button type="submit">Suspend account</button>
        </form>`;

  return `<h1>${escapeHtml(seller.displayName || seller.id)}</h1>
    <div class="card">
      <p class="muted">${escapeHtml(seller.phoneMasked)} · ${escapeHtml(seller.level)} ·
        <strong>${escapeHtml(seller.status)}</strong></p>
      <p class="muted">Seller since ${escapeHtml(seller.createdAt.toISOString())}</p>
    </div>
    <div class="card">
      <h2>Internal notes</h2>
      ${
        seller.notes.length === 0
          ? '<p class="muted">No notes yet.</p>'
          : `<ul>${seller.notes
              .map(
                (note) =>
                  `<li>${escapeHtml(note.body)} <span class="muted">· ${escapeHtml(note.createdAt.toISOString())}</span></li>`,
              )
              .join('')}</ul>`
      }
      <form method="post" action="/ops/sellers/${escapeHtml(seller.id)}/notes">
        <label for="note">Add a note</label>
        <input id="note" name="body" required maxlength="4000">
        <button type="submit">Save note</button>
      </form>
    </div>
    <div class="card">
      <h2>Account state</h2>
      ${nextAction}
    </div>`;
}

export async function renderSellerPage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  sellerId: string;
  service: OpsSellerService;
  now?: Date;
}): Promise<string> {
  const seller = await input.service.getSeller(input.sellerId);
  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'sellers',
    content: seller
      ? sellerBody(seller)
      : '<h1>Seller not found</h1><p class="muted">No seller with that id.</p>',
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function handleSellerAction(input: {
  service: OpsSellerService;
  session: OpsSession;
  sellerId: string;
  action: 'note' | 'suspend' | 'restore';
  form: Readonly<Record<string, string | undefined>>;
  traceId?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  try {
    if (input.action === 'note') {
      await input.service.addNote({
        sellerId: input.sellerId,
        authorId: input.session.staffId,
        body: input.form.body ?? '',
        traceId: input.traceId ?? null,
      });
      return { ok: true, message: 'Note saved.' };
    }
    const reason = input.form.reason ?? '';
    if (input.action === 'suspend') {
      await input.service.suspend({
        sellerId: input.sellerId,
        reviewerId: input.session.staffId,
        reason,
        traceId: input.traceId ?? null,
      });
      return { ok: true, message: 'Account suspended.' };
    }
    await input.service.restore({
      sellerId: input.sellerId,
      reviewerId: input.session.staffId,
      reason,
      traceId: input.traceId ?? null,
    });
    return { ok: true, message: 'Account restored.' };
  } catch (error) {
    if (error instanceof SellerOpsError || error instanceof Error) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
