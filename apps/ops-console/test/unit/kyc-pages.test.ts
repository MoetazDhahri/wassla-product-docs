import { describe, expect, it } from 'vitest';
import {
  OpsSessionManager,
  handleKycReviewAction,
  renderKycCasePage,
  renderKycQueuePage,
  type KycCaseDetail,
  type KycQueueItem,
  type OpsKycService,
} from '../../src/index.js';

const NOW = new Date('2026-12-05T10:00:00.000Z');

const session = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-1',
  role: 'ops_reviewer',
});

const queueItem: KycQueueItem = {
  caseId: 'case-1',
  sellerId: 'seller-1',
  level: 'L1',
  status: 'SUBMITTED',
  submittedAt: new Date('2026-12-04T09:00:00.000Z'),
  ageMs: 25 * 60 * 60_000,
  overdue: true,
  documentCount: 4,
  missingCount: 4,
  reasonCode: null,
};

const detail: KycCaseDetail = {
  ...queueItem,
  documents: [
    {
      id: 'doc-1',
      kind: 'ID_FRONT',
      reviewStatus: 'PENDING',
      scanStatus: 'CLEAN',
      reasonCode: null,
      reviewedAt: null,
      signedUrl: {
        url: 'memory://documents/kyc/case-1/doc-1.jpg?expires=1&signature=x',
        expiresAt: new Date('2026-12-05T10:10:00.000Z'),
      },
    },
  ],
  missingDocuments: ['ID_BACK', 'SELFIE', 'RIB'],
  canApprove: false,
};

function service(overrides: Partial<OpsKycService> = {}): OpsKycService {
  return {
    list: async () => ({ items: [queueItem], total: 1 }),
    getDetail: async () => detail,
    reviewDocument: async () => undefined,
    approveCase: async () => ({ level: 'L1' }),
    ...overrides,
  } as unknown as OpsKycService;
}

describe('Ops KYC pages', () => {
  it('highlights an overdue case and renders the age', async () => {
    const html = await renderKycQueuePage({
      session,
      environment: 'sandbox',
      query: {},
      service: service(),
      now: NOW,
    });

    expect(html).toContain('25h 0m · <strong>Overdue</strong>');
    expect(html).toContain('Overdue');
    expect(html).toContain('href="/ops/verification/case-1"');
    expect(html).toContain('Simulation');
  });

  it('shows documents through signed links and blocks L1 until all are approved', async () => {
    const html = await renderKycCasePage({
      session,
      environment: 'sandbox',
      caseId: 'case-1',
      service: service(),
      now: NOW,
    });

    expect(html).toContain('memory://documents/kyc/case-1/doc-1.jpg');
    expect(html).toContain('Missing: ID_BACK, SELFIE, RIB');
    expect(html).not.toContain('Approve L1');
    expect(html).toContain('name="reason_code"');
  });

  it('offers the L1 approval form when every required document is approved', async () => {
    const approved: KycCaseDetail = {
      ...detail,
      documents: detail.documents.map((document) => ({
        ...document,
        reviewStatus: 'APPROVED' as const,
      })),
      missingDocuments: [],
      canApprove: true,
    };
    const html = await renderKycCasePage({
      session,
      environment: 'sandbox',
      caseId: 'case-1',
      service: service({ getDetail: async () => approved }),
      now: NOW,
    });
    expect(html).toContain('Approve L1');
    expect(html).toContain('name="case_id"');
  });

  it('rejects a decision without a valid reason code', async () => {
    let called = false;
    const result = await handleKycReviewAction({
      service: service({
        reviewDocument: async () => {
          called = true;
        },
      }),
      session,
      action: 'review_document',
      form: { document_id: 'doc-1', decision: 'APPROVED', reason_code: 'R01' },
    });

    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/reason code/i);
    expect(called).toBe(false);
  });

  it('records a valid document decision', async () => {
    const calls: unknown[] = [];
    const result = await handleKycReviewAction({
      service: service({
        reviewDocument: async (input) => {
          calls.push(input);
        },
      }),
      session,
      action: 'review_document',
      form: { document_id: 'doc-1', decision: 'REJECTED', reason_code: 'R01' },
      traceId: 'trace-1',
    });

    expect(result.ok).toBe(true);
    expect(calls[0]).toMatchObject({
      documentId: 'doc-1',
      decision: 'REJECTED',
      reasonCode: 'R01',
    });
  });

  it('approves a case only with an approval reason', async () => {
    const calls: unknown[] = [];
    const result = await handleKycReviewAction({
      service: service({
        approveCase: async (input) => {
          calls.push(input);
          return { level: 'L1' };
        },
      }),
      session,
      action: 'approve_case',
      form: { case_id: 'case-1', reason_code: 'A01_ALL_CHECKS_PASSED' },
    });

    expect(result).toMatchObject({ ok: true });
    expect(calls[0]).toMatchObject({ caseId: 'case-1', reasonCode: 'A01_ALL_CHECKS_PASSED' });
  });
});
