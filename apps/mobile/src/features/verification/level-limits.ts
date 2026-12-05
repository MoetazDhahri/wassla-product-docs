import type { KycLevel } from './kyc-api';

/**
 * Per-order and monthly limits of each level, in EUR cents. The API only returns the limits of the
 * seller's current level (`GET /v1/limits`), so the next level's figures come from this table
 * (catalog section D, 01-business-logic/03-fees-fx-and-limits.md).
 */
export const LEVEL_LIMITS: Record<KycLevel, { perOrderMinor: number; monthlyMinor: number }> = {
  L0: { perOrderMinor: 0, monthlyMinor: 0 },
  L1: { perOrderMinor: 30000, monthlyMinor: 100000 },
  L2: { perOrderMinor: 100000, monthlyMinor: 500000 },
  L3: { perOrderMinor: 300000, monthlyMinor: 2500000 },
};

/** Orders released with no dispute that L2 needs (BR-KYC-03). */
export const ORDERS_FOR_L2 = 3;
