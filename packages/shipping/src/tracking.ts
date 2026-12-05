/**
 * Carrier tracking, `P4-016`.
 *
 * A sandbox carrier returns a status for a tracking number; the service turns
 * `DELIVERED` into exactly one delivery signal for the order and nothing else.
 *
 * Two rules from the plan are enforced here:
 *
 * - the tracking text is **data**, never an instruction (`BR-AI-05`): the status
 *   the caller acts on comes from the adapter's typed field, and the raw page
 *   text is stored untouched for support, never parsed;
 * - an unknown carrier or number is a prompt to fix, not an error.
 */

/** The statuses a carrier can report, normalised. */
export type CarrierStatus = 'IN_TRANSIT' | 'DELIVERED' | 'EXCEPTION' | 'NOT_FOUND';

/** Why a number could not be tracked. */
export type TrackingProblem = 'unknown_carrier' | 'not_found';

export interface CarrierResponse {
  status: CarrierStatus;
  /** Raw carrier page text, stored for support and never interpreted. */
  rawText?: string;
}

/** The sandbox carrier. A real integration implements this per partner. */
export interface CarrierAdapter {
  track(carrier: string, trackingNumber: string): Promise<CarrierResponse>;
}

export interface TrackingResult {
  orderId: string;
  carrier: string;
  trackingNumber: string;
  status: CarrierStatus;
  /** True only on the poll that first saw `DELIVERED`. */
  delivered: boolean;
  /** Present when the seller must fix something. */
  problem?: TrackingProblem;
}

export interface TrackingServiceOptions {
  adapter: CarrierAdapter;
  /** The caller's clock. */
  now: () => Date;
  /** Carriers the sandbox knows; others return `unknown_carrier`. */
  carriers: readonly string[];
  /** Called once per order when the delivery is first seen. */
  onDelivered?: (result: TrackingResult) => Promise<void> | void;
}

export class TrackingService {
  private readonly adapter: CarrierAdapter;
  private readonly now: () => Date;
  private readonly carriers: ReadonlySet<string>;
  private readonly onDelivered?: (result: TrackingResult) => Promise<void> | void;
  private readonly delivered = new Set<string>();
  private readonly rawText = new Map<string, string>();

  constructor(options: TrackingServiceOptions) {
    this.adapter = options.adapter;
    this.now = options.now;
    this.carriers = new Set(options.carriers.map((carrier) => carrier.toLowerCase()));
    if (options.onDelivered) this.onDelivered = options.onDelivered;
  }

  /**
   * Polls the carrier once. A delivery is signalled to P1 on the first poll that
   * sees it; later polls report `delivered: false` so the order is not moved
   * twice.
   */
  async poll(input: {
    orderId: string;
    carrier: string;
    trackingNumber: string;
  }): Promise<TrackingResult> {
    const base = {
      orderId: input.orderId,
      carrier: input.carrier,
      trackingNumber: input.trackingNumber,
    };

    if (!this.carriers.has(input.carrier.toLowerCase())) {
      return { ...base, status: 'NOT_FOUND', delivered: false, problem: 'unknown_carrier' };
    }

    const response = await this.adapter.track(input.carrier, input.trackingNumber);
    if (response.rawText !== undefined) {
      // Stored as data. Nothing in this package reads it as an instruction.
      this.rawText.set(input.orderId, response.rawText);
    }

    if (response.status === 'NOT_FOUND') {
      return { ...base, status: 'NOT_FOUND', delivered: false, problem: 'not_found' };
    }

    if (response.status !== 'DELIVERED') {
      return { ...base, status: response.status, delivered: false };
    }

    const first = !this.delivered.has(input.orderId);
    this.delivered.add(input.orderId);
    const result: TrackingResult = { ...base, status: 'DELIVERED', delivered: first };

    if (first && this.onDelivered) {
      await this.onDelivered(result);
    }

    return result;
  }

  /** True once the delivery signal has been emitted for the order. */
  hasDelivered(orderId: string): boolean {
    return this.delivered.has(orderId);
  }

  /** The carrier text kept for support, or `undefined`. */
  supportText(orderId: string): string | undefined {
    return this.rawText.get(orderId);
  }
}

/** A deterministic sandbox carrier, for tests and the demo. */
export function createSandboxCarrier(
  responses: ReadonlyMap<string, CarrierResponse>,
  fallback: CarrierResponse = { status: 'NOT_FOUND' },
): CarrierAdapter {
  return {
    async track(_carrier, trackingNumber) {
      return responses.get(trackingNumber) ?? fallback;
    },
  };
}
