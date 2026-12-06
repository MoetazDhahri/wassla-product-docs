import { describe, expect, it } from 'vitest';
import {
  InMemoryOpsOrderRepository,
  MemoryOpsAuditWriter,
  OpsSessionManager,
  renderOrderDetailPage,
  renderOrderQueuePage,
  type OpsOrderSummary,
  type SeededLedgerPosting,
  type SeededOrderEvent,
} from '../../src/index.js';

const NOW = new Date('2026-12-05T10:00:00.000Z');

const order: OpsOrderSummary = {
  id: 'order-1',
  publicRef: 'WSL-0001',
  sellerId: 'seller-1',
  state: 'PAID_HELD',
  itemTitle: 'Chemise <coton>',
  totalMinor: 8_000,
  currency: 'EUR',
  riskVerdict: 'REVIEW',
  createdAt: new Date('2026-12-05T09:00:00.000Z'),
  updatedAt: new Date('2026-12-05T09:30:00.000Z'),
};

const events: SeededOrderEvent[] = [
  {
    id: 'event-2',
    orderId: order.id,
    orderSeq: 2,
    type: 'order.paid',
    fromState: 'AWAITING_PAYMENT',
    toState: 'PAID_HELD',
    actorType: 'BUYER',
    actorId: null,
    reasonCode: null,
    occurredAt: new Date('2026-12-05T09:30:00.000Z'),
  },
  {
    id: 'event-1',
    orderId: order.id,
    orderSeq: 1,
    type: 'order.created',
    fromState: null,
    toState: 'CREATED',
    actorType: 'SELLER',
    actorId: 'seller-1',
    reasonCode: null,
    occurredAt: new Date('2026-12-05T09:00:00.000Z'),
  },
];

const postings: SeededLedgerPosting[] = [
  {
    id: 'posting-1',
    orderId: order.id,
    kind: 'PAYMENT_CAPTURED',
    debitTotalMinor: 8_000,
    creditTotalMinor: 8_000,
    currency: 'EUR',
    effectiveAt: new Date('2026-12-05T09:30:00.000Z'),
    lines: [
      { direction: 'DEBIT', amountMinor: 8_000, accountCode: 'PSP_CASH' },
      { direction: 'CREDIT', amountMinor: 8_000, accountCode: 'SELLER_HELD' },
    ],
  },
];

function setup() {
  const audit = new MemoryOpsAuditWriter();
  const repository = new InMemoryOpsOrderRepository({ orders: [order], events, postings }, audit);
  const sessions = new OpsSessionManager(() => NOW);
  const session = sessions.start({ staffId: 'staff-1', role: 'ops_agent' });
  return { audit, repository, session };
}

describe('Ops order repository', () => {
  it('lists with filters and pagination', async () => {
    const { repository } = setup();
    const page = await repository.list({
      filter: { state: 'PAID_HELD' },
      limit: 25,
      offset: 0,
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.publicRef).toBe('WSL-0001');
  });

  it('writes an audit entry when a detail is opened', async () => {
    const { audit, repository } = setup();
    const detail = await repository.getDetail({
      orderId: order.id,
      staffId: 'staff-1',
      traceId: 'trace-1',
    });

    expect(detail?.events).toHaveLength(2);
    expect(detail?.postings[0]?.lines).toHaveLength(2);
    expect(audit.entries[0]).toMatchObject({
      action: 'ops.order.viewed',
      actor: { type: 'staff', id: 'staff-1' },
      subject: { type: 'order', id: order.id },
      traceId: 'trace-1',
    });
  });

  it('does not audit a missing order', async () => {
    const { audit, repository } = setup();
    await expect(
      repository.getDetail({ orderId: 'missing', staffId: 'staff-1' }),
    ).resolves.toBeNull();
    expect(audit.entries).toHaveLength(0);
  });
});

describe('Ops order pages', () => {
  it('renders the queue, the filters and escaped values', async () => {
    const { repository, session } = setup();
    const html = await renderOrderQueuePage({
      session,
      environment: 'sandbox',
      query: { state: 'PAID_HELD' },
      repository,
      now: NOW,
    });

    expect(html).toContain('Simulation');
    expect(html).toContain('WSL-0001');
    expect(html).toContain('Chemise &lt;coton&gt;');
    expect(html).toContain('name="min_total"');
    expect(html).toContain('Showing 1 of 1 orders');
  });

  it('renders the timeline in order and the ledger postings', async () => {
    const { audit, repository, session } = setup();
    const html = await renderOrderDetailPage({
      session,
      environment: 'sandbox',
      orderId: order.id,
      repository,
      traceId: 'trace-2',
      now: NOW,
    });

    expect(html.indexOf('order.created')).toBeLessThan(html.indexOf('order.paid'));
    expect(html).toContain('PSP_CASH');
    expect(html).toContain('SELLER_HELD');
    expect(audit.entries[0]?.traceId).toBe('trace-2');
  });

  it('renders a safe not-found page', async () => {
    const { repository, session } = setup();
    const html = await renderOrderDetailPage({
      session,
      environment: 'sandbox',
      orderId: 'missing',
      repository,
      now: NOW,
    });
    expect(html).toContain('Order not found');
  });

  it('loads and renders a 1,000-order queue under two seconds', async () => {
    const audit = new MemoryOpsAuditWriter();
    const many = Array.from({ length: 1_000 }, (_, index) => ({
      ...order,
      id: `order-${index}`,
      publicRef: `WSL-${String(index).padStart(4, '0')}`,
      createdAt: new Date(NOW.getTime() - index * 60_000),
    }));
    const repository = new InMemoryOpsOrderRepository(
      { orders: many, events: [], postings: [] },
      audit,
    );
    const session = new OpsSessionManager(() => NOW).start({
      staffId: 'staff-1',
      role: 'ops_agent',
    });

    const started = performance.now();
    const html = await renderOrderQueuePage({
      session,
      environment: 'sandbox',
      query: { state: 'PAID_HELD' },
      repository,
      now: NOW,
    });
    const elapsed = performance.now() - started;

    expect(html).toContain('of 1000 orders');
    expect(elapsed).toBeLessThan(2_000);
  });
});
