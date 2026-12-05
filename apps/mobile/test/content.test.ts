import { describe, expect, it } from 'vitest';
import { messages, type MessageKey } from '../src/i18n/messages';
import { buyerEn } from '../src/i18n/buyer-messages';

const LANGS = ['fr', 'ar-TN'] as const;

/** The `{name}` placeholders a template uses, sorted so order does not matter. */
function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();
}

/**
 * `Record<MessageKey, string>` makes TypeScript refuse a locale that misses a
 * key, but it cannot see a placeholder that was renamed or dropped in one
 * language — that string then renders a literal `{ref}` to the user.
 */
describe('message content', () => {
  const keys = Object.keys(messages.en) as MessageKey[];

  it('has a non-empty string for every key in every language', () => {
    for (const key of keys) {
      for (const lang of ['en', ...LANGS] as const) {
        const value = messages[lang][key];
        expect(value, `${lang} ${key}`).toBeTypeOf('string');
        expect(value.trim().length, `${lang} ${key} is empty`).toBeGreaterThan(0);
      }
    }
  });

  it('uses the same placeholders in every language', () => {
    const mismatches: string[] = [];

    for (const key of keys) {
      const base = placeholders(messages.en[key]);
      for (const lang of LANGS) {
        const other = placeholders(messages[lang][key]);
        if (base.join(',') !== other.join(',')) {
          mismatches.push(`${key}: en{${base.join(',')}} vs ${lang}{${other.join(',')}}`);
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  it('does not leave a placeholder unclosed', () => {
    for (const key of keys) {
      for (const lang of ['en', ...LANGS] as const) {
        const value = messages[lang][key];
        const opens = (value.match(/\{/g) ?? []).length;
        const closes = (value.match(/\}/g) ?? []).length;
        expect(opens, `${lang} ${key} has an unmatched brace`).toBe(closes);
      }
    }
  });
});

/**
 * Where the content catalog fixes an exact English sentence, the app must use
 * it word for word. These are the ones that exist in the mobile app today.
 */
describe('sentences fixed by the content catalog', () => {
  const simulationLine = 'No real money moves in Simulation.';

  it('carries the catalog sentence on the buyer banner', () => {
    // The buyer banner is one string, not a title and a line. The seller side
    // is asserted in the Simulation banner test.
    expect(buyerEn['buyer.sim.banner']).toBe(`Simulation. ${simulationLine}`);
  });
});
