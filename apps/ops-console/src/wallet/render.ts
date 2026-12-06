import { can } from '@wassla/auth';
import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import { WalletOpsError, type OpsWalletService, type UnfreezeRequest } from './service.js';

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

function requestRow(request: UnfreezeRequest): string {
  return `<tr>
    <td>${escapeHtml(request.accountId)}</td>
    <td>${escapeHtml(request.requestedBy)}</td>
    <td>${escapeHtml(request.reason)}</td>
    <td>${escapeHtml(request.requestedAt.toISOString())}</td>
  </tr>`;
}

export async function renderWalletPage(input: {
  session: OpsSession;
  environment: OpsEnvironment;
  simulationMode?: boolean;
  service: OpsWalletService;
  traceId?: string | null;
  now?: Date;
}): Promise<string> {
  const canUnfreeze = can(input.session.role, 'config:write');
  let body: string;
  try {
    const wallet = await input.service.view({
      staffId: input.session.staffId,
      role: input.session.role,
      traceId: input.traceId ?? null,
    });
    const mismatches = wallet.mismatches
      .map(
        (mismatch) => `<tr>
          <td>${escapeHtml(mismatch.accountLabel)}</td>
          <td>${escapeHtml(money(mismatch.amountMinor, mismatch.currency))}</td>
          <td>${escapeHtml(mismatch.occurredAt.toISOString())}</td>
          <td>${escapeHtml(mismatch.state)}</td>
        </tr>`,
      )
      .join('');
    const frozen = wallet.frozenAccounts
      .map(
        (account) => `<tr>
          <td>${escapeHtml(account.accountLabel)}</td>
          <td>${escapeHtml(account.frozenSince.toISOString())}</td>
          <td>${escapeHtml(account.reason)}</td>
        </tr>`,
      )
      .join('');
    const pending = input.service.listPending();
    body = `<h1>Wallet and reconciliation</h1>
      <p class="muted">Read-only for support roles. Unfreezing needs two different admins and a reason.</p>
      <div class="card">
        <h2>Reconciliation mismatches</h2>
        ${
          wallet.mismatches.length === 0
            ? '<p class="muted">No mismatches in the latest run.</p>'
            : `<table><thead><tr><th>Account</th><th>Amount</th><th>Date</th><th>State</th></tr></thead><tbody>${mismatches}</tbody></table>`
        }
      </div>
      <div class="card">
        <h2>Withdrawal freeze</h2>
        ${
          wallet.frozenAccounts.length === 0
            ? '<p class="muted">No frozen withdrawals.</p>'
            : `<table><thead><tr><th>Account</th><th>Frozen since</th><th>Reason</th></tr></thead><tbody>${frozen}</tbody></table>`
        }
        ${
          canUnfreeze
            ? `<form method="post" action="/ops/wallet/unfreeze/request">
                <label for="unfreeze-account">Account</label>
                <input id="unfreeze-account" name="account_id" required>
                <label for="unfreeze-reason">Reason (at least 10 characters)</label>
                <textarea id="unfreeze-reason" name="reason" rows="3" required></textarea>
                <button type="submit">Request unfreeze</button>
              </form>`
            : '<p class="muted">Your role cannot unfreeze an account.</p>'
        }
      </div>
      <div class="card">
        <h2>Awaiting a second admin</h2>
        ${
          pending.length === 0
            ? '<p class="muted">No pending unfreeze requests.</p>'
            : `<table><thead><tr><th>Account</th><th>Requested by</th><th>Reason</th><th>Requested at</th></tr></thead><tbody>${pending
                .map(requestRow)
                .join('')}</tbody></table>`
        }
        ${
          canUnfreeze && pending.length > 0
            ? `<form method="post" action="/ops/wallet/unfreeze/approve">
                <label for="unfreeze-request">Request</label>
                <select id="unfreeze-request" name="request_id">${pending
                  .map(
                    (request) =>
                      `<option value="${escapeHtml(request.id)}">${escapeHtml(`${request.accountId} by ${request.requestedBy}`)}</option>`,
                  )
                  .join('')}</select>
                <button type="submit">Approve unfreeze</button>
              </form>`
            : ''
        }
      </div>`;
  } catch (error) {
    if (!(error instanceof WalletOpsError)) throw error;
    body = `<h1>Wallet and reconciliation</h1><p class="error" role="alert">${escapeHtml(error.message)}</p>`;
  }

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'wallet',
    content: body,
    ...(input.now ? { now: input.now } : {}),
  });
}
