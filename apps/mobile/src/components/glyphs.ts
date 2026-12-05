import { isRtl, type Lang } from '@wassla/ui';

/**
 * Glyphs whose meaning is a direction. In Arabic "on its way" reads to the
 * left, so the arrow has to point the other way; the other order-state marks
 * (circle, tick, cross) are symmetric and stay as they are.
 */
const MIRRORS: Record<string, string> = {
  '\u25B8': '\u25C2', // ▸ becomes ◂
};

/** The glyph to draw for a reader of `lang`. */
export function displayGlyph(glyph: string, lang: Lang): string {
  return isRtl(lang) ? (MIRRORS[glyph] ?? glyph) : glyph;
}
