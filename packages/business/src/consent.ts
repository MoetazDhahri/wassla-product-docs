import { randomUUID } from 'node:crypto';

import type { ConsentAccessLog, ConsentShare, StepUpProof } from './types.ts';

export class ConsentError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ConsentError';
    this.code = code;
  }
}

function assertProof(proof: StepUpProof, now: Date): void {
  if (proof.purpose !== 'consent_share') {
    throw new ConsentError('step_up', 'consent share requires a consent step-up proof');
  }
  if (proof.expiresAt.getTime() <= now.getTime() || proof.verifiedAt.getTime() > now.getTime()) {
    throw new ConsentError('step_up', 'the step-up proof is expired or not yet valid');
  }
}

export class ConsentService {
  private readonly consents = new Map<string, ConsentShare>();
  private readonly logs: ConsentAccessLog[] = [];
  private readonly now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date());
  }

  create(input: {
    sellerId: string;
    recipient: string;
    fields: readonly string[];
    proof: StepUpProof;
    passportDocumentId?: string;
    now?: Date;
  }): ConsentShare {
    const now = input.now ?? this.now();
    assertProof(input.proof, now);
    if (input.fields.length === 0) {
      throw new ConsentError('fields', 'at least one field must be selected');
    }
    const consent: ConsentShare = {
      id: randomUUID(),
      sellerId: input.sellerId,
      recipient: input.recipient,
      fields: [...input.fields],
      createdAt: now,
      expiresAt: new Date(now.getTime() + 30 * 86_400_000),
      status: 'active',
    };
    if (input.passportDocumentId) consent.passportDocumentId = input.passportDocumentId;
    this.consents.set(consent.id, consent);
    this.log(consent, 'created', now);
    return structuredClone(consent);
  }

  access(consentId: string, now = this.now()): readonly string[] {
    const consent = this.require(consentId);
    if (consent.status === 'withdrawn') {
      throw new ConsentError('withdrawn', 'no longer shared');
    }
    if (now.getTime() >= consent.expiresAt.getTime()) {
      consent.status = 'expired';
      throw new ConsentError('expired', 'no longer shared');
    }
    this.log(consent, 'accessed', now);
    return [...consent.fields];
  }

  withdraw(consentId: string, sellerId: string, now = this.now()): ConsentShare {
    const consent = this.require(consentId);
    if (consent.sellerId !== sellerId) {
      throw new ConsentError('not_owner', 'consent belongs to another seller');
    }
    if (consent.status === 'withdrawn') return structuredClone(consent);
    consent.status = 'withdrawn';
    consent.withdrawnAt = now;
    this.log(consent, 'withdrawn', now);
    return structuredClone(consent);
  }

  list(sellerId: string): readonly ConsentShare[] {
    return [...this.consents.values()]
      .filter((consent) => consent.sellerId === sellerId)
      .map((consent) => structuredClone(consent));
  }

  auditLog(): readonly ConsentAccessLog[] {
    return this.logs.map((entry) => structuredClone(entry));
  }

  private require(consentId: string): ConsentShare {
    const consent = this.consents.get(consentId);
    if (!consent) throw new ConsentError('not_found', 'consent not found');
    return consent;
  }

  private log(consent: ConsentShare, action: ConsentAccessLog['action'], at: Date): void {
    this.logs.push({
      consentId: consent.id,
      at: new Date(at),
      action,
      fields: [...consent.fields],
    });
  }
}
