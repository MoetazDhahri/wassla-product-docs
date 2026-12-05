import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

/** The stock flag in words and a glyph, or null when stock is healthy. Zero is stronger than low. */
export function stockLook(product: {
  stock: number;
  low_stock: boolean;
}): { labelKey: MessageKey; tone: ChipTone; glyph: string } | null {
  if (product.stock === 0) {
    return { labelKey: 'books.inventory.chip.out', tone: 'danger', glyph: '!' };
  }
  if (product.low_stock) {
    return { labelKey: 'books.inventory.chip.low', tone: 'warning', glyph: '▼' };
  }
  return null;
}
