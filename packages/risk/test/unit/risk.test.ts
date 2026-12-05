import { describe, expect, it } from 'vitest';
import { RISK_RULES_VERSION, StubRiskAssessor, assessRisk } from '../../src/index.js';

const input = {
  sellerId: 'seller-1',
  orderId: 'order-1',
  totalMinor: 8_000,
  currency: 'EUR' as const,
  level: 'L1' as const,
};

describe('assessRisk v0', () => {
  it('always allows with an empty reason list', async () => {
    await expect(assessRisk(input)).resolves.toEqual({
      verdict: 'ALLOW',
      reasons: [],
      rulesVersion: 0,
    });
  });

  it('exposes the rules version so callers can record it', () => {
    expect(RISK_RULES_VERSION).toBe(0);
  });

  it('does not depend on amount, currency or level yet', async () => {
    const large = await assessRisk({ ...input, totalMinor: 300_000, currency: 'TND' });
    expect(large.verdict).toBe('ALLOW');
    const l0 = await assessRisk({ ...input, level: 'L0' });
    expect(l0.verdict).toBe('ALLOW');
  });

  it('is available through the money RiskAssessor-shaped adapter', async () => {
    const assessor = new StubRiskAssessor();
    await expect(assessor.assess(input)).resolves.toMatchObject({ verdict: 'ALLOW' });
  });
});
