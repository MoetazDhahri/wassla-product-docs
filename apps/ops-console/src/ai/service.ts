import type { AuditLog } from '@wassla/audit';
import { can, type StaffRole } from '@wassla/auth';
import {
  AI_HELPER_CHOICES,
  type AiHelperChoice,
  type AiHelperKind,
  type AiHelperSource,
  type AiRecommendation,
} from './types.js';

export class AiHelperError extends Error {
  constructor(
    readonly code: 'forbidden' | 'validation_failed' | 'not_found',
    message: string,
    readonly status: 400 | 403 | 404,
  ) {
    super(message);
    this.name = 'AiHelperError';
  }
}

/**
 * P2-042: the helper only recommends. If the model is unavailable it returns
 * `null` so the case opens normally; every accept/edit/ignore is audited.
 */
export class OpsAiHelperService {
  constructor(
    private readonly source: AiHelperSource,
    private readonly audit: Pick<AuditLog, 'record'>,
  ) {}

  async disputeRecommendation(input: {
    caseId: string;
    staffId: string;
    role: StaffRole;
  }): Promise<AiRecommendation | null> {
    this.requireRead(input.role, 'disputes:read');
    return this.source.disputeHelper(input.caseId).catch(() => null);
  }

  async kycPrecheck(input: {
    caseId: string;
    staffId: string;
    role: StaffRole;
  }): Promise<AiRecommendation | null> {
    this.requireRead(input.role, 'kyc:read');
    return this.source.kycPrecheck(input.caseId).catch(() => null);
  }

  async recordChoice(input: {
    kind: AiHelperKind;
    caseId: string;
    staffId: string;
    role: StaffRole;
    choice: AiHelperChoice;
    editedText?: string | null;
    traceId?: string | null;
  }): Promise<void> {
    this.requireRead(input.role, input.kind === 'kyc' ? 'kyc:read' : 'disputes:read');
    if (!AI_HELPER_CHOICES.includes(input.choice)) {
      throw new AiHelperError('validation_failed', 'Choose accept, edit or ignore.', 400);
    }
    if (input.choice === 'EDITED' && !input.editedText?.trim()) {
      throw new AiHelperError('validation_failed', 'Add the edited note.', 400);
    }
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: `ai.helper.${input.choice.toLowerCase()}`,
      subject: { type: input.kind === 'kyc' ? 'kyc_case' : 'dispute', id: input.caseId },
      outcome: 'success',
      summary:
        input.choice === 'EDITED'
          ? 'Ops edited the AI recommendation'
          : `Ops ${input.choice.toLowerCase()} the AI recommendation`,
      traceId: input.traceId ?? null,
    });
  }

  private requireRead(role: StaffRole, permission: 'disputes:read' | 'kyc:read'): void {
    if (!can(role, permission)) {
      throw new AiHelperError('forbidden', 'Your role cannot open this case.', 403);
    }
  }
}
