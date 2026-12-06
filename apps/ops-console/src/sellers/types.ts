export type SellerAccountStatus = 'active' | 'suspended' | 'closed';

export interface SellerNote {
  id: string;
  authorId: string;
  body: string;
  createdAt: Date;
}

export interface OpsSeller {
  id: string;
  phoneMasked: string;
  displayName: string;
  level: 'L0' | 'L1' | 'L2' | 'L3';
  status: SellerAccountStatus;
  createdAt: Date;
  notes: SellerNote[];
}

export class SellerOpsError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'invalid_state',
    message: string,
    readonly status: 400 | 404 | 409,
  ) {
    super(message);
    this.name = 'SellerOpsError';
  }
}
