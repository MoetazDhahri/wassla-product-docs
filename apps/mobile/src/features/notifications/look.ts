import type { components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

export type Notification = components['schemas']['Notification'];
export type NotificationKind = components['schemas']['NotificationKind'];

export type NotificationGroup = 'action' | 'money' | 'orders' | 'account';

export const GROUP_ORDER: NotificationGroup[] = ['action', 'money', 'orders', 'account'];

/** Kinds that ask the seller to do something while they are unread (pinned first). */
const NEEDS_ACTION: ReadonlySet<string> = new Set(['SHIP_BY', 'CARD_APPROVAL', 'DISPUTE_OPENED']);

const KNOWN = new Set<string>([
  'ORDER_PAID',
  'SHIP_BY',
  'DELIVERY_CONFIRMED',
  'PAYOUT_SENT',
  'DISPUTE_OPENED',
  'CARD_APPROVAL',
  'KYC_RESULT',
  'SYSTEM',
]);

/** An unknown kind reads as a plain message from Wassla, never a crash. */
export function knownKind(kind: string): NotificationKind {
  return (KNOWN.has(kind) ? kind : 'SYSTEM') as NotificationKind;
}

export function groupOf(item: Notification, read: boolean): NotificationGroup {
  if (!read && NEEDS_ACTION.has(item.kind)) return 'action';
  switch (item.kind) {
    case 'ORDER_PAID':
    case 'PAYOUT_SENT':
      return 'money';
    case 'SHIP_BY':
    case 'DELIVERY_CONFIRMED':
    case 'DISPUTE_OPENED':
      return 'orders';
    default:
      return 'account';
  }
}

/** Money items carry the money state (BR-UX-01). */
export function moneyChip(kind: NotificationKind): { key: MessageKey; glyph: string } | null {
  switch (kind) {
    case 'ORDER_PAID':
      return { key: 'account.chip.held', glyph: '●' };
    case 'DELIVERY_CONFIRMED':
    case 'PAYOUT_SENT':
      return { key: 'account.chip.onItsWay', glyph: '→' };
    default:
      return null;
  }
}

export function titleKey(kind: NotificationKind): MessageKey {
  return `account.notify.${kind}.title` as MessageKey;
}

export function bodyKey(kind: NotificationKind): MessageKey {
  return `account.notify.${kind}.body` as MessageKey;
}

/**
 * The app route a notification opens, from `target.screen` (a catalog screen id) and
 * `target.id`. Returns null for a screen the app does not know, which only marks the
 * item as read.
 */
export function notificationPath(target: { screen: string; id: string | null }): string | null {
  const id = target.id ? encodeURIComponent(target.id) : null;
  switch (target.screen) {
    case 'SC-16':
    case 'SC-17':
      return id ? `/orders/${id}` : null;
    case 'SC-18':
    case 'SC-19':
      return id ? `/disputes/${id}` : null;
    case 'SC-14':
      return id ? `/links/${id}` : null;
    case 'SC-05':
      return '/verification';
    case 'SC-22':
      return '/transactions';
    case 'SC-42':
      return '/consents';
    case 'SC-43':
      return '/notifications';
    default:
      return null;
  }
}
