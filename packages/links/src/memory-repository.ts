/**
 * In-memory link repository.
 *
 * Backs the tests and the demo/mock server. It is deliberately simple and not
 * safe for multiple processes; `apps/api` supplies the Postgres implementation.
 */

import type { LinkRepository } from './service.ts';
import type { LinkStatus, PaymentLink } from './types.ts';

function clone(link: PaymentLink): PaymentLink {
  return structuredClone(link);
}

function idempotencyKey(sellerId: string, key: string): string {
  return `${sellerId}\u0000${key}`;
}

export class InMemoryLinkRepository implements LinkRepository {
  private readonly links = new Map<string, PaymentLink>();
  private readonly keys = new Map<string, { fingerprint: string; linkId: string }>();

  async findById(id: string): Promise<PaymentLink | undefined> {
    const link = this.links.get(id);
    return link ? clone(link) : undefined;
  }

  async save(link: PaymentLink): Promise<void> {
    this.links.set(link.id, clone(link));
  }

  async list(
    sellerId: string,
    options: { limit: number; cursor?: string; status?: LinkStatus },
  ): Promise<{ items: PaymentLink[]; nextCursor: string | null }> {
    const matching = [...this.links.values()]
      .filter((link) => link.sellerId === sellerId)
      .filter((link) => options.status === undefined || link.status === options.status)
      .sort(
        (left, right) =>
          right.createdAt.getTime() - left.createdAt.getTime() || left.id.localeCompare(right.id),
      );

    let start = 0;
    if (options.cursor !== undefined) {
      const index = matching.findIndex((link) => link.id === options.cursor);
      start = index === -1 ? 0 : index + 1;
    }

    const items = matching.slice(start, start + options.limit);
    const last = items[items.length - 1];
    const hasMore = start + items.length < matching.length;

    return {
      items: items.map(clone),
      nextCursor: hasMore && last ? last.id : null,
    };
  }

  async listExpiredActive(now: Date): Promise<PaymentLink[]> {
    return [...this.links.values()]
      .filter((link) => link.status === 'ACTIVE' && link.expiresAt.getTime() <= now.getTime())
      .map(clone);
  }

  async findIdempotency(
    sellerId: string,
    key: string,
  ): Promise<{ fingerprint: string; linkId: string } | undefined> {
    return this.keys.get(idempotencyKey(sellerId, key));
  }

  async saveIdempotency(
    sellerId: string,
    key: string,
    fingerprint: string,
    linkId: string,
  ): Promise<void> {
    this.keys.set(idempotencyKey(sellerId, key), { fingerprint, linkId });
  }
}
