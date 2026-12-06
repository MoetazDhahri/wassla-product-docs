import { describe, expect, it } from 'vitest';
import {
  OpsSessionManager,
  SellerOpsError,
  handleSellerAction,
  renderSellerPage,
  type OpsSeller,
  type OpsSellerService,
} from '../../src/index.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');
const session = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-1',
  role: 'ops_agent',
});

const seller: OpsSeller = {
  id: 'seller-1',
  phoneMasked: '+21••••01',
  displayName: 'Amel Ben Salah',
  level: 'L1',
  status: 'active',
  createdAt: new Date('2026-11-01T10:00:00.000Z'),
  notes: [
    {
      id: 'note-1',
      authorId: 'staff-1',
      body: 'Called about the RIB',
      createdAt: NOW,
    },
  ],
};

function service(overrides: Partial<OpsSellerService> = {}): OpsSellerService {
  return {
    getSeller: async () => seller,
    addNote: async (input: {
      sellerId: string;
      authorId: string;
      body: string;
      traceId?: string | null;
    }) => ({
      id: 'note-2',
      authorId: input.authorId,
      body: input.body,
      createdAt: NOW,
    }),
    suspend: async () => ({ ...seller, status: 'suspended' }),
    restore: async () => ({ ...seller, status: 'active' }),
    ...overrides,
  } as unknown as OpsSellerService;
}

describe('Ops seller page', () => {
  it('shows the masked phone, level, status and notes', async () => {
    const html = await renderSellerPage({
      session,
      environment: 'sandbox',
      sellerId: 'seller-1',
      service: service(),
      now: NOW,
    });
    expect(html).toContain('+21••••01');
    expect(html).toContain('Amel Ben Salah');
    expect(html).toContain('Called about the RIB');
    expect(html).toContain('Suspend account');
  });

  it('offers restore for a suspended seller', async () => {
    const html = await renderSellerPage({
      session,
      environment: 'sandbox',
      sellerId: 'seller-1',
      service: service({ getSeller: async () => ({ ...seller, status: 'suspended' }) }),
      now: NOW,
    });
    expect(html).toContain('Restore account');
  });

  it('saves a note through the action handler', async () => {
    const calls: string[] = [];
    const result = await handleSellerAction({
      service: service({
        addNote: async (input) => {
          calls.push(input.body);
          return {
            id: 'note-2',
            authorId: input.authorId,
            body: input.body,
            createdAt: NOW,
          };
        },
      }),
      session,
      sellerId: 'seller-1',
      action: 'note',
      form: { body: 'Follow up tomorrow' },
      traceId: 'trace-1',
    });
    expect(result.ok).toBe(true);
    expect(calls).toEqual(['Follow up tomorrow']);
  });

  it('requires a reason to suspend', async () => {
    const result = await handleSellerAction({
      service: service({
        suspend: async (input) => {
          if (input.reason.trim() === '') {
            throw new SellerOpsError('validation_failed', 'A reason is required.', 400);
          }
          return { ...seller, status: 'suspended' };
        },
      }),
      session,
      sellerId: 'seller-1',
      action: 'suspend',
      form: { reason: '   ' },
    });
    expect(result.ok).toBe(false);
  });
});
