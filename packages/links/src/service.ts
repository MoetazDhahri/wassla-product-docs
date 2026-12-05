/**
 * Payment-link API semantics, `P4-007`.
 *
 * Create, read, list, activate, pause, cancel and expire, with the rules the
 * contract and `BL12` demand: the seller owns every operation, creation is
 * idempotent on the request key, a link only becomes payable after the
 * `P4-008` validation passes, and a cross-seller read returns "not found"
 * rather than "forbidden" (`P2-011`).
 *
 * Persistence is an injected `LinkRepository`. The HTTP layer and the Postgres
 * repository are wired in `apps/api`; this module owns the behaviour, so it can
 * be tested without a database.
 */

import { createHash } from 'node:crypto';

import { activateLink, createPaymentLink, disableLink, pauseLink } from './link.ts';
import type { CreateLinkInput } from './link.ts';
import { collectLinkIssues } from './validation.ts';
import type { LinkIssue, ProhibitedGoodsRule, SellerEligibility } from './validation.ts';
import type { LinkStatus, PaymentLink } from './types.ts';

/** Raised when a link does not exist or belongs to another seller. */
export class LinkNotFoundError extends Error {
  constructor(id: string) {
    super(`no link ${id} for this seller`);
    this.name = 'LinkNotFoundError';
  }
}

/** Raised when an idempotency key is reused with a different payload (`BR-SEC-08`). */
export class IdempotencyConflictError extends Error {
  constructor(key: string) {
    super(`idempotency key ${key} was already used with a different request`);
    this.name = 'IdempotencyConflictError';
  }
}

/** Raised when a link cannot change state. */
export class LinkStateError extends Error {
  readonly issues: readonly LinkIssue[];

  constructor(message: string, issues: readonly LinkIssue[] = []) {
    super(message);
    this.name = 'LinkStateError';
    this.issues = issues;
  }
}

/** The columns a repository has to provide. */
export interface LinkRepository {
  findById(id: string): Promise<PaymentLink | undefined>;
  save(link: PaymentLink): Promise<void>;
  /** Newest first, owned by the seller. */
  list(
    sellerId: string,
    options: { limit: number; cursor?: string; status?: LinkStatus },
  ): Promise<{ items: PaymentLink[]; nextCursor: string | null }>;
  /** Active links whose expiry has passed, for the sweep. */
  listExpiredActive(now: Date): Promise<PaymentLink[]>;
  findIdempotency(
    sellerId: string,
    key: string,
  ): Promise<{ fingerprint: string; linkId: string } | undefined>;
  saveIdempotency(
    sellerId: string,
    key: string,
    fingerprint: string,
    linkId: string,
  ): Promise<void>;
}

export interface LinkServiceOptions {
  repository: LinkRepository;
  /** The caller's clock. */
  now: () => Date;
  /** Base for the public URL, for example `https://wassla.example/p`. */
  publicBaseUrl: string;
  /** Generates the unguessable public id (`BR-CHK-01`). */
  idFactory: () => string;
  /** Slug from the title; the id keeps it unique. */
  slugFactory?: (title: string, id: string) => string;
  /** Fee schedule version recorded on the link. */
  pricingVersion: string;
  /** Ops-managed prohibited list; defaults to the package list. */
  prohibitedGoods?: readonly ProhibitedGoodsRule[];
}

export interface CreateLinkRequest {
  title: string;
  description?: string;
  imageFileIds?: readonly string[];
  goodsCategory: string;
  unitPriceMinor: number;
  shippingMinor?: number;
  allowedCountries: CreateLinkInput['allowedCountries'];
  quantityTotal?: number;
  refundPolicyText?: string;
  receiveCurrency?: CreateLinkInput['receiveCurrency'];
  expiresAt?: Date;
  createdVia?: CreateLinkInput['createdVia'];
  agentRunId?: string;
}

export interface CreateLinkCommand {
  sellerId: string;
  request: CreateLinkRequest;
  eligibility: SellerEligibility;
  /** `Idempotency-Key` header (`BR-SEC-08`). */
  idempotencyKey: string;
}

/** What the link screen needs: the row, its share URL and the buyer total. */
export interface LinkView {
  link: PaymentLink;
  publicUrl: string;
  buyerTotalMinor: number;
}

function defaultSlug(title: string, id: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base.length >= 3
    ? `${base}-${id.slice(-6).toLowerCase()}`
    : `link-${id.slice(-8).toLowerCase()}`;
}

function fingerprint(request: CreateLinkRequest): string {
  const normalized = {
    title: request.title.trim(),
    description: request.description?.trim() ?? null,
    goodsCategory: request.goodsCategory,
    unitPriceMinor: request.unitPriceMinor,
    shippingMinor: request.shippingMinor ?? 0,
    allowedCountries: [...request.allowedCountries].sort(),
    quantityTotal: request.quantityTotal ?? 1,
    refundPolicyText: request.refundPolicyText?.trim() ?? null,
    receiveCurrency: request.receiveCurrency ?? 'EUR',
    expiresAt: request.expiresAt?.toISOString() ?? null,
  };
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

export class LinkService {
  private readonly repository: LinkRepository;
  private readonly now: () => Date;
  private readonly publicBaseUrl: string;
  private readonly idFactory: () => string;
  private readonly slugFactory: (title: string, id: string) => string;
  private readonly pricingVersion: string;
  private readonly prohibitedGoods?: readonly ProhibitedGoodsRule[];

  constructor(options: LinkServiceOptions) {
    this.repository = options.repository;
    this.now = options.now;
    this.publicBaseUrl = options.publicBaseUrl.replace(/\/+$/, '');
    this.idFactory = options.idFactory;
    this.slugFactory = options.slugFactory ?? defaultSlug;
    this.pricingVersion = options.pricingVersion;
    if (options.prohibitedGoods) this.prohibitedGoods = options.prohibitedGoods;
  }

  /**
   * Creates a `DRAFT` link. A replay with the same key and body returns the
   * first link; the same key with a different body is a conflict.
   *
   * The `P4-008` checks run here except the L0 rule: an L0 seller may save a
   * draft, and is stopped at activation (`BL12` §2.2).
   */
  async create(command: CreateLinkCommand): Promise<LinkView> {
    const print = fingerprint(command.request);
    const previous = await this.repository.findIdempotency(
      command.sellerId,
      command.idempotencyKey,
    );

    if (previous) {
      if (previous.fingerprint !== print) {
        throw new IdempotencyConflictError(command.idempotencyKey);
      }
      return this.view(await this.requireOwned(command.sellerId, previous.linkId));
    }

    const id = this.idFactory();
    const now = this.now();
    const request = command.request;
    const link = createPaymentLink({
      id,
      sellerId: command.sellerId,
      slug: this.slugFactory(request.title, id),
      pricingVersion: this.pricingVersion,
      now,
      title: request.title,
      goodsCategory: request.goodsCategory,
      unitPriceMinor: request.unitPriceMinor,
      allowedCountries: request.allowedCountries,
      ...(request.description === undefined ? {} : { description: request.description }),
      ...(request.imageFileIds === undefined ? {} : { imageFileIds: request.imageFileIds }),
      ...(request.shippingMinor === undefined ? {} : { shippingMinor: request.shippingMinor }),
      ...(request.quantityTotal === undefined ? {} : { quantityTotal: request.quantityTotal }),
      ...(request.refundPolicyText === undefined
        ? {}
        : { refundPolicyText: request.refundPolicyText }),
      ...(request.receiveCurrency === undefined
        ? {}
        : { receiveCurrency: request.receiveCurrency }),
      ...(request.expiresAt === undefined ? {} : { expiresAt: request.expiresAt }),
      ...(request.createdVia === undefined ? {} : { createdVia: request.createdVia }),
      ...(request.agentRunId === undefined ? {} : { agentRunId: request.agentRunId }),
    });

    const draftsAllowed = this.issuesFor(link, command.eligibility).filter(
      (issue) => issue.code !== 'SELLER_NOT_ELIGIBLE',
    );
    if (draftsAllowed.length > 0) {
      throw new LinkStateError('the link cannot be saved', draftsAllowed);
    }

    await this.repository.save(link);
    await this.repository.saveIdempotency(command.sellerId, command.idempotencyKey, print, link.id);
    return this.view(link);
  }

  /** A seller's own link; another seller's id reads as not found. */
  async get(sellerId: string, id: string): Promise<LinkView> {
    return this.view(await this.requireOwned(sellerId, id));
  }

  async list(
    sellerId: string,
    options: { limit?: number; cursor?: string; status?: LinkStatus } = {},
  ): Promise<{ items: LinkView[]; nextCursor: string | null }> {
    const page = await this.repository.list(sellerId, {
      limit: Math.min(Math.max(options.limit ?? 25, 1), 100),
      ...(options.cursor === undefined ? {} : { cursor: options.cursor }),
      ...(options.status === undefined ? {} : { status: options.status }),
    });

    return { items: page.items.map((link) => this.view(link)), nextCursor: page.nextCursor };
  }

  /** Publishes a draft or a paused link after the `P4-008` checks. */
  async activate(sellerId: string, id: string, eligibility: SellerEligibility): Promise<LinkView> {
    const link = await this.requireOwned(sellerId, id);
    if (link.status !== 'DRAFT' && link.status !== 'PAUSED') {
      throw new LinkStateError(`cannot activate a ${link.status} link`);
    }
    const issues = this.issuesFor(link, eligibility);
    if (issues.length > 0) {
      throw new LinkStateError('the link cannot be published', issues);
    }
    return this.save(activateLink(link, this.now()));
  }

  async pause(sellerId: string, id: string): Promise<LinkView> {
    return this.save(pauseLink(await this.requireOwned(sellerId, id), this.now()));
  }

  /**
   * Cancels a link. `BL12` §2.3 offers pause and expiry rather than deletion,
   * so cancel maps to `DISABLED`: no new checkout, open orders honoured.
   */
  async cancel(sellerId: string, id: string): Promise<LinkView> {
    return this.save(disableLink(await this.requireOwned(sellerId, id), this.now()));
  }

  /** Expires one link if its time has passed; returns it unchanged otherwise. */
  async expire(id: string): Promise<PaymentLink | undefined> {
    const link = await this.repository.findById(id);
    if (!link) return undefined;

    const now = this.now();
    if (link.status !== 'ACTIVE' || link.expiresAt.getTime() > now.getTime()) {
      return link;
    }

    const expired: PaymentLink = {
      ...link,
      status: 'EXPIRED',
      updatedAt: new Date(now.getTime()),
      version: link.version + 1,
    };
    await this.repository.save(expired);
    return expired;
  }

  /** The timer's sweep: expires every active link whose time has passed. */
  async expireDue(): Promise<number> {
    const due = await this.repository.listExpiredActive(this.now());
    for (const link of due) {
      await this.repository.save({
        ...link,
        status: 'EXPIRED',
        updatedAt: new Date(this.now().getTime()),
        version: link.version + 1,
      });
    }
    return due.length;
  }

  private async requireOwned(sellerId: string, id: string): Promise<PaymentLink> {
    const link = await this.repository.findById(id);
    if (!link || link.sellerId !== sellerId) {
      throw new LinkNotFoundError(id);
    }
    return link;
  }

  private async save(link: PaymentLink): Promise<LinkView> {
    await this.repository.save(link);
    return this.view(link);
  }

  private issuesFor(link: PaymentLink, eligibility: SellerEligibility): LinkIssue[] {
    return collectLinkIssues(link, {
      eligibility,
      ...(this.prohibitedGoods === undefined ? {} : { prohibitedGoods: this.prohibitedGoods }),
    });
  }

  private view(link: PaymentLink): LinkView {
    // Price × quantity + shipping (`BR-ORD-10`); the seller's fee is added by
    // the preview endpoint, which owns the fee engine.
    const buyerTotalMinor = link.unitPriceMinor * link.quantityTotal + link.shippingMinor;
    return {
      link,
      publicUrl: `${this.publicBaseUrl}/${link.slug}`,
      buyerTotalMinor,
    };
  }
}
