/**
 * Shipping proof, `P4-009`.
 *
 * `BR-ORD-11` names four items a seller must provide before an order can be
 * marked shipped: the carrier, the tracking number, a photo of the parcel and a
 * photo of the carrier receipt. The proof is immutable once it exists; a
 * correction is a new version with a reason, so the original stays auditable.
 *
 * The files themselves live in P2-014's private storage. This module stores
 * their ids and owns the rules and the visibility, not the bytes.
 */

/** The four items of `BR-ORD-11`, in the order the screen asks for them. */
export const REQUIRED_PROOF_FIELDS = [
  'carrier',
  'trackingNumber',
  'parcelPhotoId',
  'receiptPhotoId',
] as const;

export type ProofField = (typeof REQUIRED_PROOF_FIELDS)[number];

export interface ShippingProof {
  orderId: string;
  sellerId: string;
  /** Starts at 1 and increases with every accepted correction. */
  version: number;
  carrier: string;
  trackingNumber: string;
  /** Private file id from P2-014. */
  parcelPhotoId: string;
  /** Private file id from P2-014. */
  receiptPhotoId: string;
  submittedAt: Date;
  /** Required on a correction, absent on the first submission. */
  correctionReason?: string;
  /** The version this one replaces, on a correction. */
  supersedesVersion?: number;
}

/** Raised when a proof is incomplete or a correction is malformed. */
export class ShippingProofError extends Error {
  /** The missing or invalid field, when the error is about one. */
  readonly field?: ProofField;

  constructor(message: string, field?: ProofField) {
    super(message);
    this.name = 'ShippingProofError';
    if (field !== undefined) this.field = field;
  }
}

export interface ShippingProofRepository {
  /** Every version for the order, oldest first. */
  versions(orderId: string): Promise<ShippingProof[]>;
  /** Appends a version; never updates an existing one. */
  append(proof: ShippingProof): Promise<void>;
}

export interface SubmitShippingProofInput {
  orderId: string;
  sellerId: string;
  carrier?: string;
  trackingNumber?: string;
  parcelPhotoId?: string;
  receiptPhotoId?: string;
  /** Required when a proof already exists. */
  correctionReason?: string;
}

export type ProofViewer = 'seller' | 'ops' | 'buyer' | 'other';

/** What a viewer may see (`P4-009`: full for seller and Ops, thumbnail for the buyer). */
export interface ProofVisibility {
  canSee: boolean;
  /** Full-size files, or only the thumbnail. */
  full: boolean;
}

export function proofVisibility(viewer: ProofViewer): ProofVisibility {
  switch (viewer) {
    case 'seller':
    case 'ops':
      return { canSee: true, full: true };
    case 'buyer':
      return { canSee: true, full: false };
    case 'other':
      return { canSee: false, full: false };
  }
}

export interface ShippingProofOptions {
  repository: ShippingProofRepository;
  /** The caller's clock. */
  now: () => Date;
  /**
   * Called exactly once per order, on the first accepted proof. That is the
   * seam to P1's order flow: it applies `T-09` and emits `order.shipped`.
   */
  onShipped?: (proof: ShippingProof) => Promise<void> | void;
}

function required(value: string | undefined, field: ProofField): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ShippingProofError(`${field} is required`, field);
  }
  return value.trim();
}

/** Checks the four items without touching storage. */
export function assertCompleteProof(input: SubmitShippingProofInput): {
  carrier: string;
  trackingNumber: string;
  parcelPhotoId: string;
  receiptPhotoId: string;
} {
  return {
    carrier: required(input.carrier, 'carrier'),
    trackingNumber: required(input.trackingNumber, 'trackingNumber'),
    parcelPhotoId: required(input.parcelPhotoId, 'parcelPhotoId'),
    receiptPhotoId: required(input.receiptPhotoId, 'receiptPhotoId'),
  };
}

export class ShippingProofService {
  private readonly repository: ShippingProofRepository;
  private readonly now: () => Date;
  private readonly onShipped?: (proof: ShippingProof) => Promise<void> | void;

  constructor(options: ShippingProofOptions) {
    this.repository = options.repository;
    this.now = options.now;
    if (options.onShipped) this.onShipped = options.onShipped;
  }

  /**
   * Submits a proof. The first call creates version 1 and triggers the shipped
   * event; later calls are corrections and require a reason.
   */
  async submit(input: SubmitShippingProofInput): Promise<ShippingProof> {
    const fields = assertCompleteProof(input);
    const existing = await this.repository.versions(input.orderId);
    const latest = existing[existing.length - 1];

    if (latest && (input.correctionReason === undefined || input.correctionReason.trim() === '')) {
      throw new ShippingProofError('a correction needs a reason so the original stays auditable');
    }

    const correctionReason = input.correctionReason?.trim();
    const proof: ShippingProof = {
      orderId: input.orderId,
      sellerId: input.sellerId,
      version: latest ? latest.version + 1 : 1,
      ...fields,
      submittedAt: this.now(),
      ...(latest === undefined ? {} : { supersedesVersion: latest.version }),
      ...(correctionReason === undefined || correctionReason === '' ? {} : { correctionReason }),
    };

    await this.repository.append(proof);

    // The order moves to SHIPPED exactly once. A correction changes the proof,
    // not the state, so the hook is not called again.
    if (!latest && this.onShipped) {
      await this.onShipped(proof);
    }

    return proof;
  }

  /** The current proof, or `undefined` before the seller submits one. */
  async current(orderId: string): Promise<ShippingProof | undefined> {
    const versions = await this.repository.versions(orderId);
    return versions[versions.length - 1];
  }

  /** Every version, oldest first, for Ops and a dispute. */
  async history(orderId: string): Promise<ShippingProof[]> {
    return this.repository.versions(orderId);
  }
}

/** In-memory store for tests and the demo server; single-process by design. */
export class InMemoryShippingProofRepository implements ShippingProofRepository {
  private readonly byOrder = new Map<string, ShippingProof[]>();

  async versions(orderId: string): Promise<ShippingProof[]> {
    return (this.byOrder.get(orderId) ?? []).map((proof) => structuredClone(proof));
  }

  async append(proof: ShippingProof): Promise<void> {
    const list = this.byOrder.get(proof.orderId) ?? [];
    // Immutability: a version number is written once.
    if (list.some((existing) => existing.version === proof.version)) {
      throw new ShippingProofError(`version ${proof.version} already exists`);
    }
    list.push(structuredClone(proof));
    this.byOrder.set(proof.orderId, list);
  }
}

export { TrackingService, createSandboxCarrier } from './tracking.ts';
export type {
  CarrierAdapter,
  CarrierResponse,
  CarrierStatus,
  TrackingProblem,
  TrackingResult,
  TrackingServiceOptions,
} from './tracking.ts';
