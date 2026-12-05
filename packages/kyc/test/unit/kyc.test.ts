import { describe, expect, it } from 'vitest';
import type { KycDatabase, KycQueryable } from '../../src/database.js';
import {
  KYC_LEVEL_CONFIG,
  KycError,
  KycService,
  REQUIRED_L1_DOCUMENTS,
  evaluateL2Conditions,
} from '../../src/kyc.js';

class ScriptedDatabase implements KycDatabase {
  readonly calls: Array<{ text: string; values: readonly unknown[] | undefined }> = [];
  private readonly responses: unknown[][] = [];

  push(...rows: unknown[][]): void {
    this.responses.push(...rows);
  }

  async query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    this.calls.push({ text, values });
    return { rows: this.responses.shift() ?? [] };
  }

  async transaction<T>(work: (tx: KycQueryable) => Promise<T>): Promise<T> {
    return work(this);
  }
}

describe('KYC configuration', () => {
  it('mirrors the catalog limits', () => {
    expect(KYC_LEVEL_CONFIG.L0.perOrderMinor).toBe(0);
    expect(KYC_LEVEL_CONFIG.L1.perOrderMinor).toBe(30_000);
    expect(KYC_LEVEL_CONFIG.L1.monthlyMinor).toBe(100_000);
    expect(KYC_LEVEL_CONFIG.L2.perOrderMinor).toBe(100_000);
    expect(KYC_LEVEL_CONFIG.L3.monthlyMinor).toBe(2_500_000);
  });

  it('requires ID front/back, selfie and RIB', () => {
    expect(REQUIRED_L1_DOCUMENTS).toEqual(['ID_FRONT', 'ID_BACK', 'SELFIE', 'RIB']);
  });
});

describe('L2 conditions', () => {
  it('is eligible only when every BR-KYC-03 condition holds', () => {
    expect(
      evaluateL2Conditions({
        level: 'L1',
        activityProofApproved: true,
        releasedOrdersWithoutDispute: 3,
      }),
    ).toEqual({ eligible: true, reasons: [] });
  });

  it('names each missing condition', () => {
    expect(
      evaluateL2Conditions({
        level: 'L0',
        activityProofApproved: false,
        releasedOrdersWithoutDispute: 2,
      }),
    ).toEqual({
      eligible: false,
      reasons: ['level_not_l1', 'activity_proof_missing', 'released_orders_insufficient'],
    });
  });
});

describe('KycService', () => {
  it('reports every missing document before submission', async () => {
    const database = new ScriptedDatabase();
    database.push([{ kyc_level: 'L0' }]); // user
    database.push([]); // no case
    const service = new KycService(database);

    const status = await service.getStatus('seller-1');
    expect(status.level).toBe('L0');
    expect(status.caseId).toBeNull();
    expect(status.missingDocuments).toEqual(REQUIRED_L1_DOCUMENTS);
  });

  it('refuses L1 when a required document is not approved', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        id: 'case-1',
        user_id: 'seller-1',
        status: 'SUBMITTED',
        submitted_at: null,
        reason_code: null,
      },
    ]);
    database.push([
      { kind: 'ID_FRONT', review_status: 'APPROVED' },
      { kind: 'ID_BACK', review_status: 'APPROVED' },
      { kind: 'SELFIE', review_status: 'APPROVED' },
    ]);
    const service = new KycService(database);

    await expect(
      service.approveL1({ caseId: 'case-1', reviewerId: 'reviewer-1' }),
    ).rejects.toMatchObject({
      code: 'requirements_not_met',
      status: 422,
      details: { missingDocuments: ['RIB'] },
    });
  });

  it('reports the level limits and usage in the Africa/Tunis month', async () => {
    const database = new ScriptedDatabase();
    database.push([{ kyc_level: 'L1' }]);
    database.push([{ used_this_month_minor: '8000' }]);
    const service = new KycService(database);

    const limits = await service.getLimits('seller-1', new Date('2026-12-15T12:00:00Z'));

    expect(limits).toMatchObject({
      level: 'L1',
      perOrderMinor: 30_000,
      monthlyMinor: 100_000,
      usedThisMonthMinor: 8_000,
      remainingThisMonthMinor: 92_000,
      currency: 'EUR',
    });
    expect(limits.resetsAt.toISOString()).toBe('2026-12-31T23:00:00.000Z');
    expect(database.calls[1]?.values?.[1]).toBe('2026-11-30T23:00:00.000Z');
    expect(database.calls[1]?.values?.[2]).toBe('2026-12-31T23:00:00.000Z');
  });

  it('requires a reason when rejecting a document', async () => {
    const service = new KycService(new ScriptedDatabase());
    await expect(
      service.reviewDocument({
        documentId: 'document-1',
        reviewerId: 'reviewer-1',
        decision: 'REJECTED',
      }),
    ).rejects.toBeInstanceOf(KycError);
  });

  it('does not upgrade L2 while the activity proof is missing', async () => {
    const database = new ScriptedDatabase();
    database.push([{ kyc_level: 'L1' }]);
    database.push([]);
    database.push([{ count: 3 }]);
    const service = new KycService(database);

    const result = await service.evaluateL2Upgrade({
      userId: 'seller-1',
      reviewerId: 'reviewer-1',
    });

    expect(result).toEqual({
      upgraded: false,
      level: 'L1',
      reasons: ['activity_proof_missing'],
    });
  });

  it('upgrades L1 to L2 when proof and three clean releases hold', async () => {
    const database = new ScriptedDatabase();
    database.push([{ kyc_level: 'L1' }]);
    database.push([{ ok: 1 }]);
    database.push([{ count: 3 }]);
    database.push([]); // user update
    database.push([]); // level history
    database.push([{ id: 'audit-1' }]); // audit
    const service = new KycService(database);

    const result = await service.evaluateL2Upgrade({
      userId: 'seller-1',
      reviewerId: 'reviewer-1',
      traceId: 'trace-l2',
    });

    expect(result).toEqual({ upgraded: true, level: 'L2', reasons: [] });
    expect(database.calls.some((call) => call.text.includes('kyc.level_history'))).toBe(true);
  });
});
