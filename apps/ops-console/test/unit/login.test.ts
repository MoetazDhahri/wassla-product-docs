import { describe, expect, it } from 'vitest';
import {
  OpsLoginFlow,
  OpsSessionManager,
  createDemoOpsAuthGateway,
  generateTotp,
  maskPhone,
} from '../../src/index.js';

const NOW = new Date('2026-12-05T10:00:00.000Z');
const PHONE = '+21650000001';
const SECOND_FACTOR_SECRET = 'JBSWY3DPEHPK3PXP';

function setup() {
  let now = NOW;
  const sessions = new OpsSessionManager(() => now);
  const gateway = createDemoOpsAuthGateway();
  const flow = new OpsLoginFlow(gateway, sessions, () => now);
  return {
    flow,
    sessions,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    now: () => now,
  };
}

describe('Ops two-step login', () => {
  it('never creates a session before the second factor', async () => {
    const { flow, sessions } = setup();

    const phoneStep = await flow.submitPhone(PHONE);
    expect(phoneStep.step).toBe('otp');

    const otpStep = await flow.submitOtp('246810');
    expect(otpStep.step).toBe('second_factor');
    expect(otpStep.session).toBeNull();
    expect(sessions.current()).toBeNull();

    const done = await flow.submitSecondFactor(generateTotp(SECOND_FACTOR_SECRET, NOW));
    expect(done.step).toBe('done');
    expect(done.session).toMatchObject({ staffId: 'demo-ops-agent', role: 'ops_agent' });
    expect(sessions.current()?.staffId).toBe('demo-ops-agent');
  });

  it('rejects a malformed phone number', async () => {
    const { flow } = setup();
    const state = await flow.submitPhone('0500');
    expect(state.step).toBe('phone');
    expect(state.error).toBe('invalid_phone');
  });

  it('rejects a wrong OTP and a wrong second factor', async () => {
    const { flow, sessions } = setup();
    await flow.submitPhone(PHONE);

    const wrongOtp = await flow.submitOtp('000000');
    expect(wrongOtp.error).toBe('invalid_code');
    expect(wrongOtp.step).toBe('otp');

    await flow.submitOtp('246810');
    const wrongSecondFactor = await flow.submitSecondFactor('000000');
    expect(wrongSecondFactor.error).toBe('invalid_second_factor');
    expect(sessions.current()).toBeNull();
  });

  it('expires the OTP challenge after five minutes', async () => {
    const { flow, advance } = setup();
    await flow.submitPhone(PHONE);
    advance(5 * 60_000);

    const state = await flow.submitOtp('246810');
    expect(state.error).toBe('challenge_expired');
    expect(state.step).toBe('otp');
  });

  it('refuses an unknown staff phone without revealing it', async () => {
    const { flow } = setup();
    await flow.submitPhone('+21659999999');
    const state = await flow.submitOtp('246810');
    expect(state.error).toBe('invalid_code');
  });

  it('masks the phone in the UI', () => {
    expect(maskPhone('+21650000001')).toBe('+21••••01');
  });
});
