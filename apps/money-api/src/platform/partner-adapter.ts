import { createHmac, randomUUID } from 'node:crypto';

/**
 * The sandbox partner adapter (P1-003, P1-011, ADR-009).
 *
 * Callers only see these four operations, never partner-specific fields. The
 * implementation is deterministic and synchronous so the demo and the tests
 * never depend on a network. A real adapter replaces this class without any
 * change in orders or ledger code.
 */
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

export interface PartnerAdapter {
  createCharge(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): ChargeSession;
  verifyChargeSignature(chargeRef: string, signature: string): boolean;
  expectedSignature(chargeRef: string): string;
  release(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): OperationResult;
  refund(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): OperationResult;
  payout(input: {
    payoutId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): OperationResult;
}

const SANDBOX_SECRET = 'wassla-sandbox-webhook-secret';

export class SandboxPartnerAdapter implements PartnerAdapter {
  private sequence = 0;

  createCharge(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): ChargeSession {
    this.sequence += 1;
    const chargeRef = `sbx_ch_${input.orderId}_${this.sequence}`;
    return {
      chargeRef,
      redirectUrl: `http://localhost:4000/sandbox/pay/${chargeRef}`,
      signature: this.expectedSignature(chargeRef),
      amountMinor: input.amountMinor,
      currency: input.currency,
    };
  }

  expectedSignature(chargeRef: string): string {
    return createHmac('sha256', SANDBOX_SECRET)
      .update(chargeRef)
      .digest('hex')
      .slice(0, 32);
  }

  verifyChargeSignature(chargeRef: string, signature: string): boolean {
    return this.expectedSignature(chargeRef) === signature;
  }

  release(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): OperationResult {
    return {
      reference: `sbx_rel_${input.orderId}_${input.amountMinor}`,
      status: 'SUCCEEDED',
    };
  }

  refund(input: {
    orderId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): OperationResult {
    return {
      reference: `sbx_rfd_${input.orderId}_${input.amountMinor}`,
      status: 'SUCCEEDED',
    };
  }

  payout(input: {
    payoutId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): OperationResult {
    return {
      reference: `sbx_pay_${input.payoutId}_${randomUUID().slice(0, 8)}`,
      status: 'SUCCEEDED',
    };
  }
}
