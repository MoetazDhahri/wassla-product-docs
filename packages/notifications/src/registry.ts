/**
 * The template registry, `P4-005`.
 *
 * Templates are data: `data/templates.json` can be edited and shipped without
 * touching code, which the acceptance criteria of `P4-005` require. This module
 * only validates the data, resolves a locale with the French fallback and
 * renders the named parameters.
 */

import defaultCatalog from '../data/templates.json' with { type: 'json' };

import type {
  Channel,
  Locale,
  LocalizedTemplate,
  Logger,
  NotificationPreferences,
  TemplateCatalog,
  TemplateDefinition,
} from './types.ts';
import { FALLBACK_LOCALE, LOCALES } from './types.ts';

/** Raised when the catalog itself is invalid; it should fail a CI check. */
export class TemplateValidationError extends Error {
  readonly key: string;

  constructor(key: string, message: string) {
    super(`${key}: ${message}`);
    this.name = 'TemplateValidationError';
    this.key = key;
  }
}

/** Raised when a caller asks for a key that does not exist. */
export class UnknownTemplateError extends Error {
  readonly key: string;

  constructor(key: string) {
    super(`no template registered for "${key}"`);
    this.name = 'UnknownTemplateError';
    this.key = key;
  }
}

/** Raised when a message is missing a value its template needs. */
export class MissingParameterError extends Error {
  constructor(key: string, param: string) {
    super(`template "${key}" needs the parameter "${param}"`);
    this.name = 'MissingParameterError';
  }
}

/**
 * Keys allowed to carry a one-time code. Every other template must be free of
 * codes, passwords and card numbers (`P4-005` acceptance, `BR-SEC-06`).
 */
export const OTP_TEMPLATE_KEYS: readonly string[] = ['otp.login'];

const SIX_DIGIT_CODE = /\b\d{6,}\b/;
const CARD_LIKE = /\b(?:\d[ -]?){13,19}\b/;
const PASSWORD_WORDS = /(password|passcode|mot de passe|كلمة السر|كلمة السّر)/i;

/**
 * Returns the reasons a piece of text looks like it carries a secret. An empty
 * array means the text is clean.
 */
export function findSecretLeaks(text: string, options: { allowOtp?: boolean } = {}): string[] {
  const reasons: string[] = [];

  if (!options.allowOtp && SIX_DIGIT_CODE.test(text)) {
    reasons.push('looks like a one-time code');
  }
  if (CARD_LIKE.test(text)) {
    reasons.push('looks like a card number');
  }
  if (PASSWORD_WORDS.test(text)) {
    reasons.push('mentions a password');
  }

  return reasons;
}

const PARAM_PATTERN = /\{([a-zA-Z][a-zA-Z0-9]*)\}/g;

function paramsUsedIn(text: string): string[] {
  return [...text.matchAll(PARAM_PATTERN)].map((match) => match[1] as string);
}

function assertTemplate(template: TemplateDefinition): void {
  const key = template.key;

  if (typeof key !== 'string' || key.length === 0) {
    throw new TemplateValidationError(key, 'key is required');
  }
  if (!/^NT-[A-Z]{1,2}\d{2}$/.test(template.notificationId)) {
    throw new TemplateValidationError(
      key,
      `notificationId "${template.notificationId}" is not an NT-* id`,
    );
  }
  if (template.channels.length === 0) {
    throw new TemplateValidationError(key, 'needs at least one channel');
  }
  if (new Set(template.channels).size !== template.channels.length) {
    throw new TemplateValidationError(key, 'has a duplicate channel');
  }

  const declared = new Set(template.params);
  if (declared.size !== template.params.length) {
    throw new TemplateValidationError(key, 'has a duplicate parameter');
  }

  const used = new Set<string>();
  const allowOtp = OTP_TEMPLATE_KEYS.includes(key);

  const presentLocales = LOCALES.filter((locale) => Boolean(template.locales[locale]));
  if (presentLocales.length === 0) {
    throw new TemplateValidationError(key, 'has no translation at all');
  }

  // French is the fallback of `resolveLocale`, so a template without it would
  // throw at send time for any locale it lacks. Registration must refuse that.
  if (!template.locales[FALLBACK_LOCALE]) {
    throw new TemplateValidationError(
      key,
      `is missing the ${FALLBACK_LOCALE} fallback translation`,
    );
  }

  for (const locale of presentLocales) {
    const localized = template.locales[locale];
    if (!localized) {
      continue;
    }
    if (typeof localized.title !== 'string' || localized.title.length === 0) {
      throw new TemplateValidationError(key, `has an empty ${locale} title`);
    }
    if (typeof localized.body !== 'string' || localized.body.length === 0) {
      throw new TemplateValidationError(key, `has an empty ${locale} body`);
    }

    for (const param of paramsUsedIn(`${localized.title} ${localized.body}`)) {
      used.add(param);
    }

    for (const text of [localized.title, localized.body]) {
      const leaks = findSecretLeaks(text, { allowOtp });
      if (leaks.length > 0) {
        throw new TemplateValidationError(key, `${locale} ${leaks.join(', ')}`);
      }
    }
  }

  for (const param of used) {
    if (!declared.has(param)) {
      throw new TemplateValidationError(key, `uses the undeclared parameter "${param}"`);
    }
  }
  for (const param of declared) {
    if (!used.has(param)) {
      throw new TemplateValidationError(key, `declares "${param}" but never uses it`);
    }
  }
}

/** A validated, queryable view of a template catalog. */
export class TemplateRegistry {
  readonly version: number;
  private readonly templates: Map<string, TemplateDefinition>;

  constructor(catalog: TemplateCatalog) {
    if (!Number.isSafeInteger(catalog.version) || catalog.version < 1) {
      throw new TemplateValidationError('*', 'catalog version must be a positive integer');
    }

    this.version = catalog.version;
    this.templates = new Map();

    for (const template of catalog.templates) {
      assertTemplate(template);
      if (this.templates.has(template.key)) {
        throw new TemplateValidationError(template.key, 'is registered twice');
      }
      this.templates.set(template.key, template);
    }
  }

  has(key: string): boolean {
    return this.templates.has(key);
  }

  get(key: string): TemplateDefinition {
    const template = this.templates.get(key);
    if (!template) throw new UnknownTemplateError(key);
    return template;
  }

  keys(): string[] {
    return [...this.templates.keys()];
  }

  /** Template keys that an event of this audience may use. */
  forAudience(audience: TemplateDefinition['audience']): TemplateDefinition[] {
    return [...this.templates.values()].filter((template) => template.audience === audience);
  }
}

/** Builds a registry from a catalog, the bundled one by default. */
export function createTemplateRegistry(catalog?: TemplateCatalog): TemplateRegistry {
  return new TemplateRegistry((catalog ?? defaultCatalog) as TemplateCatalog);
}

/**
 * The CI gate of `P4-005` and `P4-017`: every registered template must have a
 * translation in all three languages. The registry itself tolerates a missing
 * language so that a send never fails at runtime; this check is what stops an
 * incomplete catalog from being merged.
 *
 * ```ts
 * assertCatalogComplete(createTemplateRegistry()); // throws with every missing pair
 * ```
 */
export function assertCatalogComplete(registry: TemplateRegistry): void {
  const missing: string[] = [];

  for (const key of registry.keys()) {
    const template = registry.get(key);
    for (const locale of LOCALES) {
      if (!template.locales[locale]) {
        missing.push(`${key} (${locale})`);
      }
    }
  }

  if (missing.length > 0) {
    throw new TemplateValidationError('*', `missing translations: ${missing.join(', ')}`);
  }
}

export interface ResolvedLocale {
  locale: Locale;
  localized: LocalizedTemplate;
  /** True when the requested locale was missing and French was used. */
  usedFallback: boolean;
}

/**
 * Picks the translation for a locale. A missing language falls back to French
 * and writes one log entry (`P4-005` acceptance, `BR-NTF-07`).
 */
export function resolveLocale(
  template: TemplateDefinition,
  locale: Locale,
  logger?: Logger,
): ResolvedLocale {
  const requested = template.locales[locale];
  if (requested) {
    return { locale, localized: requested, usedFallback: false };
  }

  const fallback = template.locales[FALLBACK_LOCALE];
  if (!fallback) {
    throw new TemplateValidationError(template.key, 'has no French fallback');
  }

  logger?.warn('notification template fell back to French', {
    templateKey: template.key,
    requestedLocale: locale,
    fallbackLocale: FALLBACK_LOCALE,
  });

  return { locale: FALLBACK_LOCALE, localized: fallback, usedFallback: true };
}

/**
 * Substitutes `{param}` with the value the caller supplies. A missing value is
 * an error: a message must never be sent with a hole in it.
 */
export function renderLocalized(
  template: TemplateDefinition,
  localized: LocalizedTemplate,
  data: Readonly<Record<string, string | number>>,
): LocalizedTemplate {
  const render = (text: string): string =>
    text.replace(PARAM_PATTERN, (_match, param: string) => {
      const value = data[param];
      if (value === undefined || value === null || `${value}`.length === 0) {
        throw new MissingParameterError(template.key, param);
      }
      return `${value}`;
    });

  return {
    title: render(localized.title),
    body: render(localized.body),
  };
}

/** Channels of a template that the user's preferences still allow. */
export function allowedChannels(
  template: TemplateDefinition,
  preferences: NotificationPreferences,
): Channel[] {
  const installed = preferences.installed ?? true;

  return template.channels.filter((channel) => {
    if (channel === 'push' || channel === 'in-app') {
      if (!installed) return false;
    }

    // A mandatory message ignores the off switch (`BR-NTF-02`).
    if (template.mandatory) return true;

    return preferences.channels?.[channel] !== false;
  });
}
