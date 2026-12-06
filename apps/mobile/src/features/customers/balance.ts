import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { Counterparty } from './customers-api';

export interface BalanceLine {
  currency: Counterparty['balances'][number]['currency'];
  amountMinor: number;
}

/** What the customer owes, one line per currency. Currencies are never added together. */
export function amountsDue(balances: Counterparty['balances']): BalanceLine[] {
  return balances
    .filter((balance) => balance.amount_minor > 0)
    .map((balance) => ({ currency: balance.currency, amountMinor: balance.amount_minor }));
}

/** What the customer overpaid, one line per currency. */
export function amountsOverpaid(balances: Counterparty['balances']): BalanceLine[] {
  return balances
    .filter((balance) => balance.amount_minor < 0)
    .map((balance) => ({ currency: balance.currency, amountMinor: -balance.amount_minor }));
}

/** The status of a customer's account in words and a glyph. */
export function accountLook(balances: Counterparty['balances']): {
  labelKey: MessageKey;
  tone: ChipTone;
  glyph: string;
} {
  if (amountsDue(balances).length > 0) {
    return { labelKey: 'books.customers.chip.due', tone: 'warning', glyph: '!' };
  }
  if (amountsOverpaid(balances).length > 0) {
    return { labelKey: 'books.customers.chip.over', tone: 'neutral', glyph: '+' };
  }
  return { labelKey: 'books.customers.chip.clear', tone: 'success', glyph: '✓' };
}
