import { describe, expect, it } from 'vitest';
import {
  OpsSessionManager,
  OpsWalletService,
  renderWalletPage,
  type ReconciliationSource,
} from '../../src/index.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');
const admin = new OpsSessionManager(() => NOW).start({ staffId: 'admin-1', role: 'admin' });
const secondAdmin = new OpsSessionManager(() => NOW).start({ staffId: 'admin-2', role: 'admin' });
const support = new OpsSessionManager(() => NOW).start({ staffId: 'support-1', role: 'support' });

function source(): ReconciliationSource & { unfrozen: string[] } {
  const unfrozen: string[] = [];
  return {
    unfrozen,
    snapshot: async () => ({
      mismatches: [
        {
          id: 'm-1',
          accountId: 'acc-1',
          accountLabel: 'Seller payout account',
          amountMinor: 12_500,
          currency: 'EUR',
          occurredAt: NOW,
          state: 'OPEN',
        },
      ],
      frozenAccounts: [
        {
          accountId: 'acc-1',
          accountLabel: 'Seller payout account',
          frozenSince: NOW,
          reason: 'Reconciliation mismatch',
        },
      ],
    }),
    unfreeze: async (input) => {
      unfrozen.push(input.accountId);
    },
  };
}

function service(): { wallet: OpsWalletService; actions: string[]; unfrozen: string[] } {
  const actions: string[] = [];
  const reconciliation = source();
  const wallet = new OpsWalletService(
    reconciliation,
    {
      record: async (entry) => {
        actions.push(entry.action);
        return { id: `audit-${actions.length}` };
      },
    },
    () => NOW,
  );
  return { wallet, actions, unfrozen: reconciliation.unfrozen };
}

describe('ops wallet and reconciliation', () => {
  it('shows mismatches, the freeze state and a read-only view for support', async () => {
    const { wallet } = service();
    const html = await renderWalletPage({
      session: support,
      environment: 'sandbox',
      service: wallet,
    });
    expect(html).toContain('EUR 125.00');
    expect(html).toContain('2026-12-06T10:00:00.000Z');
    expect(html).toContain('Reconciliation mismatch');
    expect(html).toContain('Your role cannot unfreeze an account.');
    expect(html).not.toContain('Request unfreeze');
  });

  it('needs two different admins and a reason before unfreezing', async () => {
    const { wallet, actions, unfrozen } = service();
    await expect(
      wallet.requestUnfreeze({
        accountId: 'acc-1',
        reason: 'short',
        staffId: support.staffId,
        role: support.role,
      }),
    ).rejects.toMatchObject({ code: 'forbidden' });

    const request = await wallet.requestUnfreeze({
      accountId: 'acc-1',
      reason: 'Statement matched after review',
      staffId: admin.staffId,
      role: admin.role,
    });
    await expect(
      wallet.approveUnfreeze({
        requestId: request.id,
        approverId: admin.staffId,
        role: admin.role,
      }),
    ).rejects.toMatchObject({ code: 'forbidden' });

    const approved = await wallet.approveUnfreeze({
      requestId: request.id,
      approverId: secondAdmin.staffId,
      role: secondAdmin.role,
    });
    expect(approved.approvedBy).toBe('admin-2');
    expect(unfrozen).toEqual(['acc-1']);
    expect(actions).toEqual(['wallet.unfreeze.requested', 'wallet.unfreeze.approved']);
  });
});
