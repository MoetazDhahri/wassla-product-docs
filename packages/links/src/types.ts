/**
 * Payment-link types, `P4-004`.
 *
 * Field names and constraints follow `BL12` §2.1 and the physical schema in
 * `02-architecture/04-data-model.md` §3.3. Money is always an integer in EUR
 * cents, and every timestamp is UTC.
 */

/** States of a link, `BL12` §2.3. */
export type LinkStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "EXPIRED" | "DISABLED";

/** The only countries Wassla ships to, `BR-ORD-12`. */
export type DestinationCountry = "FR" | "IT" | "DE";

/** The seller's receiving currency; the buyer always pays EUR (`BR-FX-02`). */
export type ReceiveCurrency = "EUR" | "TND";

/** How the link was created; lets the audit trail tell agent drafts apart. */
export type CreatedVia = "APP" | "VOICE" | "ASSISTANT" | "API";

export interface PaymentLink {
  /** Unguessable public identifier, at least 128 bits (`BR-CHK-01`). */
  id: string;
  sellerId: string;
  /** Readable sharing part, never the only identifier (`BR-CHK-01`). */
  slug: string;
  title: string;
  description?: string;
  /** Up to five private image references. */
  imageFileIds: readonly string[];
  goodsCategory: string;
  /** Unit price in EUR cents. */
  unitPriceMinor: number;
  /** Shipping cost in EUR cents, charged once per order. */
  shippingMinor: number;
  /** The buyer's currency, always EUR (`BR-FX-01`). */
  currency: "EUR";
  /** Snapshot of the seller's receiving currency, `BL12` §2.1. */
  receiveCurrency: ReceiveCurrency;
  allowedCountries: readonly DestinationCountry[];
  /** Total stock. `1` means a single-use link (`BR-ORD-13`). */
  quantityTotal: number;
  /** Stock left; never below zero. */
  quantityRemaining: number;
  refundPolicyText?: string;
  status: LinkStatus;
  /** UTC expiry (`BR-ORD-01`). */
  expiresAt: Date;
  createdVia: CreatedVia;
  agentRunId?: string;
  pricingVersion: string;
  createdAt: Date;
  updatedAt: Date;
  /** Optimistic lock (data model §1). */
  version: number;
}

/** What the checkout may refuse, mapped to the codes of `BL12` §5. */
export type LinkGuard =
  | "OK"
  | "LINK_NOT_FOUND"
  | "LINK_PAUSED"
  | "LINK_EXPIRED"
  | "OUT_OF_STOCK"
  | "COUNTRY_NOT_SERVED";
