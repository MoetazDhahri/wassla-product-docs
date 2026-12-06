import { describe, expect, it } from 'vitest';
import {
  ChargebackService,
  OpsSessionManager,
  renderChargebackDetailPage,
  renderChargebackQueuePage,
  type Chargeback,
  type ChargebackDetail,
  type ChargebackSource,
} from '../../src/index.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');
const reviewer = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-1',
  role: 'ops_reviewer',
});

const chargeback: Chargeback = {
  id: 'cb-1',
  orderRef: 'WSL-7F2K9Q',
  sellerId: 'seller-1',
  amountMinor: 8_400,
  currency: 'EUR',
  status: 'EVIDENCE_DUE',
  receivedAt: NOW,
  responseDueAt: new Date(NOW.getTime() + 48 * 60 * 60_000),
  confirmationLog: [
    {
      occurredAt: NOW,
      actor: 'BUYER',
      summary: 'Buyer confirmed receipt in the app',
    },
    {
      occurredAt: new Date(NOW.getTime() + 60_000),
      actor: 'COURIER',
      summary: 'Courier marked the parcel delivered',
    },
  ],
};

const detail: ChargebackDetail = {
  chargeback,
  receivable: {
    sellerId: 'seller-1',
    balanceMinor: 20_000,
    currency: 'EUR',
    withdrawalBlocked: true,
    blockedReason: 'Open chargeback BR-CHB-03',
  },
};

function source(): ChargebackSource {
  return {
    list: async () => [chargeback],
    get: async (id) => (id === chargeback.id ? detail : null),
  };
}

function service(): { service: ChargebackService; actions: string[] } {
  const actions: string[] = [];
  return {
    actions,
    service: new ChargebackService(source(), {
      record: async (entry) => {
        actions.push(entry.action);
        return { id: `audit-${actions.length}` };
      },
    }),
  };
}

describe('chargeback queue', () => {
  it('lists the order, amount, status and receivable block', async () => {
    const { service: chargebacks, actions } = service();
    const html = await renderChargebackQueuePage({
      session: reviewer,
      environment: 'sandbox',
      service: chargebacks,
      now: NOW,
    });
    expect(html).toContain('WSL-7F2K9Q');
    expect(html).toContain('EUR 84.00');
    expect(html).toContain('Evidence due');
    expect(actions).toEqual(['ops.chargeback.queue_viewed']);
  });

  it('shows the confirmation log and the blocked withdrawal state', async () => {
    const { service: chargebacks } = service();
    const html = await renderChargebackDetailPage({
      session: reviewer,
      environment: 'sandbox',
      chargebackId: chargeback.id,
      service: chargebacks,
      now: NOW,
    });
    expect(html).toContain('Buyer confirmed receipt in the app');
    expect(html).toContain('Courier marked the parcel delivered');
    expect(html).toContain('EUR 200.00');
    expect(html).toContain('Withdrawals blocked');
    expect(html).toContain('Export evidence pack');
  });

  it('exports the evidence pack and audits the export', async () => {
    const { service: chargebacks, actions } = service();
    const pack = await chargebacks.exportEvidencePack({
      chargebackId: chargeback.id,
      staffId: reviewer.staffId,
      role: reviewer.role,
    });
    expect(pack.filename).toBe('chargeback-WSL-7F2K9Q.txt');
    expect(pack.body).toContain('Buyer confirmation log');
    expect(pack.body).toContain('Withdrawals blocked: yes');
    expect(actions).toEqual(['ops.chargeback.viewed', 'ops.chargeback.evidence_exported']);
  });
});
