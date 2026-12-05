/**
 * Link creation and activation rules, `P4-008`.
 *
 * `BL12` §2.2 puts four checks around saving a link: the destination countries,
 * prohibited goods, the seller's per-order limit and the seller's KYC level.
 * The countries are already enforced when the link is built; this module adds
 * the other three, as pure functions over an injected seller context, so they
 * can run on the server without reaching into P2's limit service.
 *
 * The prohibited-goods list is data, not code: Ops can replace
 * `DEFAULT_PROHIBITED_GOODS` from configuration without a deploy, which is the
 * acceptance criterion of `P4-008` and `BR-GDS-02`.
 */

import { linkTotalMinor } from './link.ts';
import type { DestinationCountry, PaymentLink } from './types.ts';

/** The seller facts the checks need. P2 owns the real values (`P2-015`). */
export interface SellerEligibility {
  level: 'L0' | 'L1' | 'L2' | 'L3';
  /** Per-order limit for the level, in EUR cents (`BR-KYC-04`). Inclusive. */
  perOrderLimitMinor: number;
  /** P2-025: a suspended seller cannot publish or create links. */
  suspended?: boolean;
}

/** One prohibited-goods rule. `terms` are matched against title and description. */
export interface ProhibitedGoodsRule {
  /** Stable id so Ops can see which rule fired. */
  id: string;
  /** Human reason, shown to the seller. */
  reason: string;
  /** Words that trigger the rule. Matched case-insensitively. */
  terms: readonly string[];
  /** Goods categories refused outright, regardless of the text. */
  categories?: readonly string[];
}

/**
 * The starting list from `BL12` §9.2: weapons, counterfeit goods, protected
 * wildlife, medicines, adult content, gambling, crypto and cash-like
 * instruments. It is deliberately narrow — a broad word like "cash" would
 * refuse a seller of "cashmere" (`BR-GDS-02`).
 */
export const DEFAULT_PROHIBITED_GOODS: readonly ProhibitedGoodsRule[] = [
  {
    id: 'weapons',
    reason: 'Weapons and ammunition cannot be sold on Wassla.',
    terms: [
      'arme à feu',
      'fusil',
      'pistolet',
      'munition',
      'grenade',
      'firearm',
      'rifle',
      'pistol',
      'ammunition',
      'سلاح',
      'بندقية',
    ],
    categories: ['weapons'],
  },
  {
    id: 'counterfeit',
    reason: 'Counterfeit or replica branded goods cannot be sold on Wassla.',
    terms: ['contrefaçon', 'contrefait', 'réplique de marque', 'counterfeit', 'replica brand'],
    categories: ['counterfeit'],
  },
  {
    id: 'protected-wildlife',
    reason: 'Protected species and wildlife products cannot be sold on Wassla.',
    terms: [
      'ivoire',
      'corne de rhinocéros',
      'espèce protégée',
      'ivory',
      'rhino horn',
      'protected species',
    ],
    categories: ['wildlife'],
  },
  {
    id: 'medicines',
    reason: 'Prescription medicines and controlled substances cannot be sold on Wassla.',
    terms: [
      'médicament sur ordonnance',
      'sur ordonnance',
      'prescription medicine',
      'prescription drug',
      'narcotic',
      'stupéfiant',
      'dopage',
      'doping',
    ],
    categories: ['medicines', 'narcotics'],
  },
  {
    id: 'adult',
    reason: 'Adult content cannot be sold on Wassla.',
    terms: ['pornographie', 'pornographique', 'porn', 'adult content', 'xxx'],
    categories: ['adult'],
  },
  {
    id: 'gambling',
    reason: 'Gambling and betting products cannot be sold on Wassla.',
    terms: ['paris sportifs', 'casino', 'loterie', 'betting', 'gambling', 'lottery'],
    categories: ['gambling'],
  },
  {
    id: 'crypto',
    reason: 'Crypto-assets cannot be sold on Wassla.',
    terms: ['crypto-monnaie', 'cryptomonnaie', 'bitcoin', 'ethereum', 'cryptocurrency'],
    categories: ['crypto'],
  },
  {
    id: 'cash-like',
    reason: 'Cash-like and bearer instruments cannot be sold on Wassla.',
    terms: ['bon au porteur', 'chèque de banque', 'espèces à livrer', 'bearer bond', 'money order'],
    categories: ['cash-like'],
  },
];

/** The codes a link screen can act on. */
export type LinkIssueCode =
  | 'SELLER_NOT_ELIGIBLE'
  | 'SELLER_SUSPENDED'
  | 'LIMIT_ORDER'
  | 'PROHIBITED_GOODS'
  | 'COUNTRY_NOT_SERVED';

export interface LinkIssue {
  code: LinkIssueCode;
  /** The field to highlight on the screen. */
  field: 'level' | 'total' | 'goods' | 'countries';
  /** Translation key the client renders (`BL12` §5 keeps reasons off the buyer). */
  messageKey: string;
  /** Plain reason for logs and Ops; may quote the rule id. */
  reason: string;
}

export interface LinkValidationContext {
  eligibility: SellerEligibility;
  /** Ops-managed rule list; defaults to `DEFAULT_PROHIBITED_GOODS`. */
  prohibitedGoods?: readonly ProhibitedGoodsRule[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when every code point is ASCII, where `\b` word boundaries are meaningful. */
function isAscii(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code > 0x7f) return false;
  }
  return true;
}

/** Whole-word match for latin terms, plain substring for other scripts. */
function containsTerm(haystack: string, term: string): boolean {
  if (!isAscii(term)) {
    return haystack.includes(term);
  }
  return new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i').test(haystack);
}

/**
 * Returns the first prohibited-goods rule the link matches, or `undefined`.
 * Title and description are searched as plain text; the category is compared
 * exactly.
 */
export function findProhibitedGoods(
  link: Pick<PaymentLink, 'title' | 'description' | 'goodsCategory'>,
  rules: readonly ProhibitedGoodsRule[] = DEFAULT_PROHIBITED_GOODS,
): ProhibitedGoodsRule | undefined {
  const text = `${link.title} ${link.description ?? ''}`.toLowerCase();

  for (const rule of rules) {
    if (rule.categories?.includes(link.goodsCategory)) {
      return rule;
    }
    if (rule.terms.some((term) => containsTerm(text, term.toLowerCase()))) {
      return rule;
    }
  }

  return undefined;
}

/**
 * Every reason this link cannot go live for this seller, in the order the
 * screen shows them. An empty array means the link may be activated.
 *
 * `BR-KYC-04` is inclusive: a €300 link is allowed at L1's €300 limit.
 */
export function collectLinkIssues(link: PaymentLink, context: LinkValidationContext): LinkIssue[] {
  const issues: LinkIssue[] = [];
  const { eligibility } = context;

  const prohibited = findProhibitedGoods(link, context.prohibitedGoods);
  if (prohibited) {
    issues.push({
      code: 'PROHIBITED_GOODS',
      field: 'goods',
      messageKey: 'error.prohibited_goods',
      reason: `${prohibited.id}: ${prohibited.reason}`,
    });
  }

  const total = linkTotalMinor(link);
  if (eligibility.suspended) {
    issues.push({
      code: 'SELLER_SUSPENDED',
      field: 'level',
      messageKey: 'error.seller_suspended',
      reason: 'This account is suspended; new payment links cannot be published.',
    });
  }
  if (total > eligibility.perOrderLimitMinor) {
    issues.push({
      code: 'LIMIT_ORDER',
      field: 'total',
      messageKey: 'error.limit_order',
      reason: `total ${total} exceeds the ${eligibility.perOrderLimitMinor} per-order limit`,
    });
  }

  // L0 may draft but never share, so a link that can receive payment needs L1.
  if (eligibility.level === 'L0') {
    issues.push({
      code: 'SELLER_NOT_ELIGIBLE',
      field: 'level',
      messageKey: 'error.seller_not_eligible',
      reason: 'L0 sellers cannot publish a payment link (BR-KYC-04, BL12 §2.2)',
    });
  }

  const unsupported = link.allowedCountries.filter((country) => !isServedCountry(country));
  if (unsupported.length > 0) {
    issues.push({
      code: 'COUNTRY_NOT_SERVED',
      field: 'countries',
      messageKey: 'error.country_not_served',
      reason: `not served: ${unsupported.join(', ')}`,
    });
  }

  return issues;
}

function isServedCountry(country: DestinationCountry): boolean {
  return country === 'FR' || country === 'IT' || country === 'DE';
}

/** True when the link may be activated for this seller. */
export function canActivateLink(link: PaymentLink, context: LinkValidationContext): boolean {
  return collectLinkIssues(link, context).length === 0;
}

/**
 * A short seller-facing sentence for the first blocking issue, or `undefined`.
 * The client translates `messageKey`; this is for logs and support.
 */
export function primaryIssueReason(
  link: PaymentLink,
  context: LinkValidationContext,
): string | undefined {
  return collectLinkIssues(link, context)[0]?.reason;
}
