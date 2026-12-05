import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ERROR_CATALOG } from './error-catalog.js';
import {
  ERROR_LOCALES,
  ERROR_TRANSLATIONS,
  translateError,
} from './error-translations.js';

test('every catalog message key exists in ar-TN, fr and en', () => {
  for (const locale of ERROR_LOCALES) {
    for (const entry of ERROR_CATALOG) {
      const text = ERROR_TRANSLATIONS[locale][entry.messageKey];
      assert.ok(
        typeof text === 'string' && text.trim().length > 0,
        `${locale} is missing ${entry.messageKey}`,
      );
    }
  }
});

test('translations do not invent keys that are not in the catalog', () => {
  const catalogKeys = new Set(ERROR_CATALOG.map((entry) => entry.messageKey));
  for (const locale of ERROR_LOCALES) {
    for (const key of Object.keys(ERROR_TRANSLATIONS[locale])) {
      assert.equal(catalogKeys.has(key), true, `${locale} has extra key ${key}`);
    }
  }
});

test('translateError returns the requested locale', () => {
  assert.match(
    translateError('errors.held_funds_not_withdrawable', 'ar-TN'),
    /[\u0600-\u06FF]/,
  );
  assert.match(
    translateError('errors.held_funds_not_withdrawable', 'fr'),
    /séquestre|retenu/i,
  );
  assert.match(
    translateError('errors.held_funds_not_withdrawable', 'en'),
    /escrow|held/i,
  );
});
