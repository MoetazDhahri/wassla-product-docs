export type SellerLevel = 'L0' | 'L1' | 'L2' | 'L3';

export interface SellerSummary {
  readonly sellerId: string;
  readonly displayName: string;
  readonly level: SellerLevel;
  /** Never the raw phone number; the console shows the last two digits only. */
  readonly phoneMasked: string;
}

/**
 * The console holds no seller data until an Ops user opens a case (P2-016).
 * Closing the case clears the context again so navigation never leaks the last
 * seller into another screen.
 */
export class OpsCaseContext {
  private caseId: string | null = null;
  private seller: SellerSummary | null = null;

  open(caseId: string, seller: SellerSummary): void {
    if (!caseId || !seller.sellerId) {
      throw new Error('A case id and a seller id are required.');
    }
    this.caseId = caseId;
    this.seller = seller;
  }

  close(): void {
    this.caseId = null;
    this.seller = null;
  }

  get openCaseId(): string | null {
    return this.caseId;
  }

  get visibleSeller(): SellerSummary | null {
    return this.caseId === null ? null : this.seller;
  }
}
