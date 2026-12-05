import { useCallback, useMemo } from 'react';
import type { ApiClient } from '@wassla/api-client';
import { useBuyerClient } from './BuyerApiProvider';
import { fetchBuyerOrder, type BuyerOrder } from './buyer-api';
import { buyerTokenFor } from './buyer-session';
import { useBuyerResource } from './useBuyerResource';

/**
 * Loads one order for its buyer. The token from the emailed link wins over the
 * one saved when the order was placed. Without either, nothing is requested and
 * the buyer is told to use the link in their email.
 */
export function useBuyerOrder(orderId: string, tokenFromLink?: string | null) {
  const token = useMemo(() => buyerTokenFor(orderId, tokenFromLink), [orderId, tokenFromLink]);
  const client: ApiClient = useBuyerClient(token);
  const resource = useBuyerResource<BuyerOrder>(
    useCallback(async () => {
      if (token === null)
        return { ok: false as const, messageKey: 'buyer.order.error.link' as const };
      const result = await fetchBuyerOrder(client, orderId);
      return result.ok ? { ok: true as const, value: result.order } : result;
    }, [client, orderId, token]),
  );
  return { client, token, ...resource };
}
