import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export interface ChargeSession {
  readonly chargeRef: string;
  readonly redirectUrl: string;
  readonly signature: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
}

export interface OperationResult {
  readonly reference: string;
  readonly status: 'SUCCEEDED' | 'DECLINED' | 'PENDING';
}

export type PartnerOperation = 'CHARGE' | 'RELEASE' | 'REFUND' | 'PAYOUT';
export type ForcedOutcome = 'SUCCESS' | 'DECLINE' | 'FAIL' | 'PENDING';

export interface SignedCharge {
  readonly orderId: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly chargeRef: string;
  readonly signature: string;
}

export interface PartnerAdapter {
  createCharge(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<ChargeSession>;
  expectedSignature(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
    chargeRef: string;
  }): string;
  verifyChargeSignature(input: SignedCharge): boolean;
  release(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<OperationResult>;
  refund(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<OperationResult>;
  payout(input: {
    payoutId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<OperationResult>;
}

function sandboxSecret(): string {
  const secret = process.env['PARTNER_WEBHOOK_SECRET'];
  if (secret !== undefined && secret.trim() !== '') return secret;
  return 'wassla-sandbox-webhook-secret';
}

function signaturePayload(input: {
  orderId: string;
  amountMinor: number;
  currency: 'EUR' | 'TND';
  chargeRef: string;
}): string {
  return JSON.stringify([input.orderId, input.amountMinor, input.currency, input.chargeRef]);
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export class SandboxPartnerAdapter implements PartnerAdapter {
  private sequence = 0;
  private readonly forced = new Map<PartnerOperation, ForcedOutcome>();

  force(operation: PartnerOperation, outcome: ForcedOutcome): void {
    if (outcome === 'SUCCESS') {
      this.forced.delete(operation);
    } else {
      this.forced.set(operation, outcome);
    }
  }

  forcedOutcome(operation: PartnerOperation): ForcedOutcome {
    return this.forced.get(operation) ?? 'SUCCESS';
  }

  async createCharge(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<ChargeSession> {
    this.sequence += 1;
    const chargeRef = `sbx_ch_${input.orderId}_${this.sequence}`;
    return {
      chargeRef,
      redirectUrl: `http://localhost:4000/sandbox/pay/${chargeRef}`,
      signature: this.expectedSignature({
        orderId: input.orderId,
        amountMinor: input.amountMinor,
        currency: input.currency,
        chargeRef,
      }),
      amountMinor: input.amountMinor,
      currency: input.currency,
    };
  }

  expectedSignature(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
    chargeRef: string;
  }): string {
    return createHmac('sha256', sandboxSecret())
      .update(signaturePayload(input))
      .digest('hex')
      .slice(0, 32);
  }

  verifyChargeSignature(input: SignedCharge): boolean {
    return safeEqual(this.expectedSignature(input), input.signature);
  }

  async release(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<OperationResult> {
    const forced = this.forcedOutcome('RELEASE');
    return {
      reference: `sbx_rel_${input.orderId}_${input.amountMinor}`,
      status:
        forced === 'PENDING'
          ? 'PENDING'
          : forced === 'DECLINE' || forced === 'FAIL'
            ? 'DECLINED'
            : 'SUCCEEDED',
    };
  }

  async refund(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<OperationResult> {
    const forced = this.forcedOutcome('REFUND');
    return {
      reference: `sbx_rfd_${input.orderId}_${input.amountMinor}`,
      status:
        forced === 'PENDING'
          ? 'PENDING'
          : forced === 'DECLINE' || forced === 'FAIL'
            ? 'DECLINED'
            : 'SUCCEEDED',
    };
  }

  async payout(input: {
    payoutId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<OperationResult> {
    const forced = this.forcedOutcome('PAYOUT');
    return {
      reference: `sbx_pay_${input.payoutId}_${randomUUID().slice(0, 8)}`,
      status:
        forced === 'PENDING'
          ? 'PENDING'
          : forced === 'DECLINE' || forced === 'FAIL'
            ? 'DECLINED'
            : 'SUCCEEDED',
    };
  }
}
