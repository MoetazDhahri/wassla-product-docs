import type { Pool } from 'pg';
import type { DestinationCountry, LinkRepository, LinkStatus, PaymentLink } from '@wassla/links';

interface LinkRow {
  id: string;
  seller_id: string;
  slug: string;
  title: string;
  description: string | null;
  image_file_ids: string[];
  goods_category: string;
  unit_price_minor: string;
  shipping_minor: string;
  currency: string;
  receive_currency: string;
  allowed_countries: string[];
  quantity_total: number;
  quantity_remaining: number;
  refund_policy_text: string | null;
  status: string;
  expires_at: Date;
  created_via: string;
  agent_run_id: string | null;
  pricing_version: string;
  version: number;
  created_at: Date;
  updated_at: Date;
}

/** `pg` returns bigint as a string; a link amount is always a safe integer. */
function toMinor(value: string, field: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`link ${field} is not a safe integer: ${value}`);
  }
  return parsed;
}

function toLink(row: LinkRow): PaymentLink {
  return {
    id: row.id,
    sellerId: row.seller_id,
    slug: row.slug,
    title: row.title,
    ...(row.description === null ? {} : { description: row.description }),
    imageFileIds: row.image_file_ids,
    goodsCategory: row.goods_category,
    unitPriceMinor: toMinor(row.unit_price_minor, 'unit_price_minor'),
    shippingMinor: toMinor(row.shipping_minor, 'shipping_minor'),
    currency: 'EUR',
    receiveCurrency: row.receive_currency === 'TND' ? 'TND' : 'EUR',
    allowedCountries: row.allowed_countries as DestinationCountry[],
    quantityTotal: row.quantity_total,
    quantityRemaining: row.quantity_remaining,
    ...(row.refund_policy_text === null ? {} : { refundPolicyText: row.refund_policy_text }),
    status: row.status as LinkStatus,
    expiresAt: row.expires_at,
    createdVia: row.created_via as PaymentLink['createdVia'],
    ...(row.agent_run_id === null ? {} : { agentRunId: row.agent_run_id }),
    pricingVersion: row.pricing_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

/** The `payment_links` table as `LinkRepository`. */
export class PgLinkRepository implements LinkRepository {
  constructor(private readonly pool: Pool) {}

  async findById(id: string): Promise<PaymentLink | undefined> {
    const result = await this.pool.query<LinkRow>(
      `SELECT * FROM links.payment_links WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? toLink(row) : undefined;
  }

  async save(link: PaymentLink): Promise<void> {
    await this.pool.query(
      `INSERT INTO links.payment_links (
         id, seller_id, slug, title, description, image_file_ids, goods_category,
         unit_price_minor, shipping_minor, currency, receive_currency, allowed_countries,
         quantity_total, quantity_remaining, refund_policy_text, status, expires_at,
         created_via, agent_run_id, pricing_version, version, created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
         $18, $19, $20, $21, $22, $23
       )
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         image_file_ids = EXCLUDED.image_file_ids,
         goods_category = EXCLUDED.goods_category,
         unit_price_minor = EXCLUDED.unit_price_minor,
         shipping_minor = EXCLUDED.shipping_minor,
         receive_currency = EXCLUDED.receive_currency,
         allowed_countries = EXCLUDED.allowed_countries,
         quantity_total = EXCLUDED.quantity_total,
         quantity_remaining = EXCLUDED.quantity_remaining,
         refund_policy_text = EXCLUDED.refund_policy_text,
         status = EXCLUDED.status,
         expires_at = EXCLUDED.expires_at,
         version = EXCLUDED.version,
         updated_at = EXCLUDED.updated_at`,
      [
        link.id,
        link.sellerId,
        link.slug,
        link.title,
        link.description ?? null,
        link.imageFileIds,
        link.goodsCategory,
        link.unitPriceMinor,
        link.shippingMinor,
        link.currency,
        link.receiveCurrency,
        link.allowedCountries,
        link.quantityTotal,
        link.quantityRemaining,
        link.refundPolicyText ?? null,
        link.status,
        link.expiresAt,
        link.createdVia,
        link.agentRunId ?? null,
        link.pricingVersion,
        link.version,
        link.createdAt,
        link.updatedAt,
      ],
    );
  }

  async list(
    sellerId: string,
    options: { limit: number; cursor?: string; status?: LinkStatus },
  ): Promise<{ items: PaymentLink[]; nextCursor: string | null }> {
    // Resolve the cursor first so an unknown one starts from the beginning
    // instead of returning nothing.
    let before: { createdAt: Date; id: string } | undefined;
    if (options.cursor !== undefined) {
      const cursor = await this.pool.query<{ created_at: Date; id: string }>(
        `SELECT created_at, id FROM links.payment_links WHERE id = $1 AND seller_id = $2`,
        [options.cursor, sellerId],
      );
      const row = cursor.rows[0];
      if (row) before = { createdAt: row.created_at, id: row.id };
    }

    const params: unknown[] = [sellerId, options.limit + 1];
    let where = `seller_id = $1`;
    if (options.status !== undefined) {
      params.push(options.status);
      where += ` AND status = $${params.length}`;
    }
    if (before) {
      params.push(before.createdAt, before.id);
      where += ` AND (created_at, id) < ($${params.length - 1}, $${params.length})`;
    }

    const result = await this.pool.query<LinkRow>(
      `SELECT * FROM links.payment_links
        WHERE ${where}
        ORDER BY created_at DESC, id DESC
        LIMIT $2`,
      params,
    );

    const rows = result.rows.slice(0, options.limit);
    const hasMore = result.rows.length > options.limit;
    const last = rows[rows.length - 1];

    return {
      items: rows.map(toLink),
      nextCursor: hasMore && last ? last.id : null,
    };
  }

  async listExpiredActive(now: Date): Promise<PaymentLink[]> {
    const result = await this.pool.query<LinkRow>(
      `SELECT * FROM links.payment_links WHERE status = 'ACTIVE' AND expires_at <= $1`,
      [now],
    );
    return result.rows.map(toLink);
  }

  async findIdempotency(
    sellerId: string,
    key: string,
  ): Promise<{ fingerprint: string; linkId: string } | undefined> {
    const result = await this.pool.query<{ request_fingerprint: string; link_id: string }>(
      `SELECT request_fingerprint, link_id
         FROM links.idempotency_keys
        WHERE seller_id = $1 AND key = $2`,
      [sellerId, key],
    );
    const row = result.rows[0];
    return row ? { fingerprint: row.request_fingerprint, linkId: row.link_id } : undefined;
  }

  async saveIdempotency(
    sellerId: string,
    key: string,
    fingerprint: string,
    linkId: string,
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO links.idempotency_keys (seller_id, key, request_fingerprint, link_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (seller_id, key) DO NOTHING`,
      [sellerId, key, fingerprint, linkId],
    );
  }
}
