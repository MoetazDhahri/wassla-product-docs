import { randomUUID } from 'node:crypto';
import type { StaffRole } from '@wassla/auth';
import type { OpsAuthGateway } from './login.js';
import { verifyTotp } from './totp.js';

/** Sandbox-only credentials. Never enable this gateway in staging or production. */
export const DEMO_OTP_CODE = '246810';
/** RFC 6238 test secret; documented in the demo README, not a production key. */
export const DEMO_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';

export interface DemoStaff {
  readonly staffId: string;
  readonly phone: string;
  readonly role: StaffRole;
}

export const DEMO_STAFF_DIRECTORY: readonly DemoStaff[] = [
  { staffId: 'demo-support', phone: '+21650000000', role: 'support' },
  { staffId: 'demo-ops-agent', phone: '+21650000001', role: 'ops_agent' },
  { staffId: 'demo-ops-reviewer', phone: '+21650000002', role: 'ops_reviewer' },
  { staffId: 'demo-compliance', phone: '+21650000003', role: 'compliance' },
  { staffId: 'demo-admin', phone: '+21650000004', role: 'admin' },
  { staffId: 'demo-sandbox', phone: '+21650000005', role: 'sandbox_operator' },
];

interface Challenge {
  readonly phone: string;
  readonly staff: DemoStaff | null;
  readonly expiresAt: Date;
}

interface SecondFactorToken {
  readonly staff: DemoStaff;
  readonly expiresAt: Date;
}

/**
 * In-memory gateway for the sandbox shell. The real API adapter replaces it in
 * `P2-019`; it must use the OTP service (P2-009) and a per-staff TOTP secret.
 */
export function createDemoOpsAuthGateway(
  options: {
    challengeTtlMs?: number;
  } = {},
): OpsAuthGateway {
  const challengeTtlMs = options.challengeTtlMs ?? 5 * 60 * 1_000;
  const challenges = new Map<string, Challenge>();
  const tokens = new Map<string, SecondFactorToken>();

  return {
    async requestOtp({ phone, now }) {
      const staff = DEMO_STAFF_DIRECTORY.find((entry) => entry.phone === phone) ?? null;
      const challengeId = randomUUID();
      challenges.set(challengeId, {
        phone,
        staff,
        expiresAt: new Date(now.getTime() + challengeTtlMs),
      });
      return { challengeId, expiresAt: new Date(now.getTime() + challengeTtlMs) };
    },

    async verifyOtp({ challengeId, code, now }) {
      const challenge = challenges.get(challengeId);
      if (!challenge || challenge.staff === null) return null;
      if (now.getTime() >= challenge.expiresAt.getTime()) return null;
      if (code !== DEMO_OTP_CODE) return null;

      challenges.delete(challengeId);
      const secondFactorToken = randomUUID();
      tokens.set(secondFactorToken, {
        staff: challenge.staff,
        expiresAt: new Date(now.getTime() + challengeTtlMs),
      });
      return {
        staffId: challenge.staff.staffId,
        role: challenge.staff.role,
        secondFactorToken,
      };
    },

    async verifySecondFactor({ secondFactorToken, code, now }) {
      const token = tokens.get(secondFactorToken);
      if (!token) return null;
      if (now.getTime() >= token.expiresAt.getTime()) return null;
      if (!verifyTotp(DEMO_TOTP_SECRET, code, now)) return null;

      tokens.delete(secondFactorToken);
      return { staffId: token.staff.staffId, role: token.staff.role };
    },
  };
}
