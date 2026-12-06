import { describe, expect, it } from 'vitest';
import { messages } from '../src/i18n/messages';
import { passportEn } from '../src/i18n/passport-messages';

/** ADR-016 and BR-SCR-06: the scores are never presented as a credit or financing decision. */
describe('passport, scores and consents copy', () => {
  const keys = Object.keys(passportEn) as (keyof typeof passportEn)[];

  it('quotes the fixed sentences word for word', () => {
    expect(messages.en['passport.statement']).toBe(
      'Document issued by Wassla from the seller’s own data; not an official document.',
    );
    expect(messages.en['passport.disclaimer']).toBe(
      'Readiness indicator, not a financing decision.',
    );
    expect(messages.en['passport.consents.empty.title']).toBe(
      'You have not shared your file with anyone.',
    );
  });

  it('has the same keys in French and darija, all prefixed', () => {
    for (const key of keys) {
      expect(key.startsWith('passport.')).toBe(true);
      expect(messages.fr[key]).toBeTruthy();
      expect(messages['ar-TN'][key]).toBeTruthy();
    }
  });

  it('never says a seller is approved, eligible, rated by a credit score or offered a loan', () => {
    const banned = [
      /credit score/i,
      /\bapproved?\b/i,
      /\beligib/i,
      /\bqualif/i,
      /\bloan\b/i,
      /\bgranted\b/i,
      /note de crédit/i,
      /éligible/i,
      /\b(un|le|de) prêt\b/i,
      /مؤهّل/,
    ];
    for (const lang of ['en', 'fr', 'ar-TN'] as const) {
      for (const key of keys) {
        const text = messages[lang][key];
        for (const pattern of banned) {
          expect(text, `${lang} ${key}`).not.toMatch(pattern);
        }
      }
    }
  });

  it('uses verb-first buttons and the glossary words', () => {
    for (const key of [
      'passport.action.generate',
      'passport.action.download',
      'passport.action.share',
      'passport.share.action.share',
      'passport.share.action.decline',
      'passport.consents.action.stop',
    ] as const) {
      expect(messages.en[key]).not.toMatch(/^(ok|submit|proceed)$/i);
    }
    expect(messages.en['passport.share.action.share']).toBe('Share my file');
    expect(messages.en['passport.share.action.decline']).toBe('Do not share');
    expect(messages.en['passport.consents.action.stop']).toBe('Stop sharing');
  });
});
