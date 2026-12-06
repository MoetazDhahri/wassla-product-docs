/**
 * Order-event notification triggers, `P4-011`.
 *
 * One domain event becomes the right message for the right party: the seller
 * when money is held, the buyer when the parcel ships, both on release. The
 * mapping lives here so a new event cannot be wired to the wrong template by
 * accident, and so the template parameter list comes from the registry rather
 * than a second hand-written table.
 *
 * The function only builds records. Sending is `NotificationDispatcher`.
 */

import { buildNotifications } from './notifications.ts';
import type { TemplateRegistry } from './registry.ts';

import type { Locale, NotificationPreferences, NotificationRecord } from './types.ts';
import type { OrderEvent } from '@wassla/domain';

/**
 * The events of `BL11` §6 that carry a message, mapped to their template keys.
 * `order.held` is emitted alongside `order.paid`, so it is deliberately absent.
 */
export const EVENT_TEMPLATES: Readonly<Record<string, readonly string[]>> = {
  'order.paid': ['order.held.seller', 'order.held.buyer'],
  'order.shipped': ['order.shipped.buyer'],
  'order.delivery.signalled': ['order.delivered.buyer'],
  'order.confirmed': ['order.confirmed.seller'],
  'order.released': ['order.released.seller', 'order.released.buyer'],
  'wallet.topup': ['wallet.topup.seller'],
  'wallet.withdrawal.requested': ['wallet.withdrawal.requested.seller'],
  'wallet.withdrawal.paid': ['wallet.withdrawal.paid.seller'],
  'wallet.withdrawal.failed': ['wallet.withdrawal.failed.seller'],
  'wallet.dormant': ['wallet.dormant.seller'],
  'chargeback.opened': ['chargeback.opened.seller'],
  'dispute.reply.deadline': ['dispute.reply.deadline.seller'],
  'dispute.appeal.deadline': ['dispute.appeal.deadline.seller'],
  'passport.ready': ['passport.ready.seller'],
};

/** Template keys for an event; empty when the event sends nothing. */
export function templateKeysForEvent(event: OrderEvent | string): readonly string[] {
  return EVENT_TEMPLATES[event] ?? [];
}

export interface TriggerAudiences {
  seller: { locale: Locale; preferences?: NotificationPreferences };
  buyer: { locale: Locale; preferences?: NotificationPreferences };
}

export interface BuildTriggeredInput {
  registry: TemplateRegistry;
  event: OrderEvent | string;
  /** The domain event id; the dedupe key is derived from it. */
  eventId: string;
  /** Values for the template parameters, keyed by parameter name. */
  context: Readonly<Record<string, string | number>>;
  audiences: TriggerAudiences;
  /** The caller's clock. */
  now: Date;
}

/**
 * Builds every message an event should send. A template whose parameters are
 * missing from `context` raises `MissingParameterError` rather than sending a
 * half-filled message.
 */
export function buildTriggeredNotifications(input: BuildTriggeredInput): NotificationRecord[] {
  const records: NotificationRecord[] = [];

  for (const templateKey of templateKeysForEvent(input.event)) {
    const template = input.registry.get(templateKey);
    const audience = input.audiences[template.audience === 'buyer' ? 'buyer' : 'seller'];
    const data: Record<string, string | number> = {};
    for (const param of template.params) {
      const value = input.context[param];
      if (value !== undefined) data[param] = value;
    }

    records.push(
      ...buildNotifications({
        registry: input.registry,
        templateKey,
        eventId: input.eventId,
        data,
        preferences: { ...(audience.preferences ?? {}), locale: audience.locale },
        now: input.now,
      }),
    );
  }

  return records;
}
