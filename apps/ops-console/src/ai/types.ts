export type AiHelperKind = 'dispute' | 'kyc';
export type AiHelperChoice = 'ACCEPTED' | 'EDITED' | 'IGNORED';

export const AI_HELPER_CHOICES: readonly AiHelperChoice[] = ['ACCEPTED', 'EDITED', 'IGNORED'];

export interface AiRecommendation {
  readonly kind: AiHelperKind;
  readonly caseId: string;
  readonly model: string;
  readonly generatedAt: Date;
  readonly summary: string;
  readonly recommendation: string;
  readonly evidence: readonly string[];
  readonly confidence: number;
}

/**
 * P4-043/P4-044 produce the summaries. The helper only recommends; it can never
 * change a case. A missing model returns `null` and the case still opens.
 */
export interface AiHelperSource {
  disputeHelper(caseId: string): Promise<AiRecommendation | null>;
  kycPrecheck(caseId: string): Promise<AiRecommendation | null>;
}
