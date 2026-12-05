import type { StaffRole } from '@wassla/auth';
import type { OpsSessionManager, OpsSession } from './session.js';

export type OpsLoginStep = 'phone' | 'otp' | 'second_factor' | 'done';

export type OpsLoginError =
  | 'invalid_phone'
  | 'invalid_code'
  | 'challenge_expired'
  | 'invalid_second_factor'
  | 'unexpected_step';

export interface OpsAuthGateway {
  requestOtp(input: {
    phone: string;
    now: Date;
  }): Promise<{ challengeId: string; expiresAt: Date }>;
  verifyOtp(input: {
    challengeId: string;
    code: string;
    now: Date;
  }): Promise<{ staffId: string; role: StaffRole; secondFactorToken: string } | null>;
  verifySecondFactor(input: {
    secondFactorToken: string;
    code: string;
    now: Date;
  }): Promise<{ staffId: string; role: StaffRole } | null>;
}

export interface OpsLoginState {
  readonly step: OpsLoginStep;
  readonly phone: string | null;
  readonly challengeId: string | null;
  readonly challengeExpiresAt: Date | null;
  readonly secondFactorToken: string | null;
  readonly session: OpsSession | null;
  readonly error: OpsLoginError | null;
}

const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;

export function maskPhone(phone: string): string {
  return phone.length <= 4 ? phone : `${phone.slice(0, 3)}••••${phone.slice(-2)}`;
}

/**
 * Two-step Ops sign-in: phone OTP, then a TOTP second factor (P2-016). The
 * gateway owns delivery and verification; this flow owns the UI state and never
 * creates a session before the second factor succeeds.
 */
export class OpsLoginFlow {
  private state: OpsLoginState = {
    step: 'phone',
    phone: null,
    challengeId: null,
    challengeExpiresAt: null,
    secondFactorToken: null,
    session: null,
    error: null,
  };

  constructor(
    private readonly gateway: OpsAuthGateway,
    private readonly sessions: OpsSessionManager,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  getState(): OpsLoginState {
    return { ...this.state };
  }

  async submitPhone(phone: string): Promise<OpsLoginState> {
    const normalized = phone.trim();
    if (!PHONE_PATTERN.test(normalized)) {
      return this.fail('invalid_phone');
    }

    const challenge = await this.gateway.requestOtp({
      phone: normalized,
      now: this.clock(),
    });
    this.state = {
      step: 'otp',
      phone: normalized,
      challengeId: challenge.challengeId,
      challengeExpiresAt: challenge.expiresAt,
      secondFactorToken: null,
      session: null,
      error: null,
    };
    return this.getState();
  }

  async submitOtp(code: string): Promise<OpsLoginState> {
    if (this.state.step !== 'otp' || !this.state.challengeId) {
      return this.fail('unexpected_step');
    }
    const now = this.clock();
    if (
      this.state.challengeExpiresAt !== null &&
      now.getTime() >= this.state.challengeExpiresAt.getTime()
    ) {
      return this.fail('challenge_expired');
    }

    const result = await this.gateway.verifyOtp({
      challengeId: this.state.challengeId,
      code: code.trim(),
      now,
    });
    if (!result) return this.fail('invalid_code');

    this.state = {
      ...this.state,
      step: 'second_factor',
      secondFactorToken: result.secondFactorToken,
      challengeId: null,
      challengeExpiresAt: null,
      error: null,
    };
    return this.getState();
  }

  async submitSecondFactor(code: string): Promise<OpsLoginState> {
    if (this.state.step !== 'second_factor' || !this.state.secondFactorToken) {
      return this.fail('unexpected_step');
    }

    const result = await this.gateway.verifySecondFactor({
      secondFactorToken: this.state.secondFactorToken,
      code: code.trim(),
      now: this.clock(),
    });
    if (!result) return this.fail('invalid_second_factor');

    const session = this.sessions.start({
      staffId: result.staffId,
      role: result.role,
    });
    this.state = {
      ...this.state,
      step: 'done',
      secondFactorToken: null,
      session,
      error: null,
    };
    return this.getState();
  }

  reset(): OpsLoginState {
    this.state = {
      step: 'phone',
      phone: null,
      challengeId: null,
      challengeExpiresAt: null,
      secondFactorToken: null,
      session: null,
      error: null,
    };
    return this.getState();
  }

  private fail(error: OpsLoginError): OpsLoginState {
    this.state = { ...this.state, error };
    return this.getState();
  }
}
