import { describe, expect, it } from 'vitest';
import { buildShareMessage, whatsappHref } from '../src/features/links/share';

const URL = 'https://wassla.example/p/hamdi-shirt-80';

describe('link sharing copy', () => {
  it('builds a message in each language with the title and URL', () => {
    for (const lang of ['en', 'fr', 'ar-TN'] as const) {
      const message = buildShareMessage(lang, 'Chemise coton', URL);
      expect(message).toContain('Chemise coton');
      expect(message).toContain(URL);
    }
  });

  it('falls back to Wassla when the title is blank', () => {
    expect(buildShareMessage('en', '   ', URL)).toContain('Wassla');
  });

  it('encodes the WhatsApp deep link', () => {
    const href = whatsappHref('fr', 'Chemise coton', URL);
    expect(href.startsWith('whatsapp://send?text=')).toBe(true);
    expect(decodeURIComponent(href)).toContain(URL);
  });
});
