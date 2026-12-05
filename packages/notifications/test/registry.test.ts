import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LOCALES,
  MissingParameterError,
  TemplateValidationError,
  UnknownTemplateError,
  assertCatalogComplete,
  buildNotifications,
  createTemplateRegistry,
  dedupeKey,
  findSecretLeaks,
} from '../src/index.ts';
import type {
  Locale,
  LocalizedTemplate,
  Logger,
  TemplateCatalog,
  TemplateDefinition,
} from '../src/index.ts';

const now = new Date('2026-01-10T09:00:00Z');
const registry = createTemplateRegistry();

interface LogLine {
  message: string;
  meta?: Record<string, unknown>;
}

function memoryLogger(lines: LogLine[]): Logger {
  return {
    warn(message, meta) {
      lines.push({ message, meta });
    },
  };
}

function template(overrides: Partial<TemplateDefinition> & { key: string }): TemplateDefinition {
  const locales = {
    'ar-TN': { title: 'عنوان', body: 'نص {orderRef}' },
    fr: { title: 'Titre', body: 'Texte {orderRef}' },
    en: { title: 'Title', body: 'Text {orderRef}' },
  } as Record<Locale, LocalizedTemplate>;

  return {
    notificationId: 'NT-O99',
    audience: 'seller',
    priority: 'informational',
    mandatory: false,
    channels: ['push'],
    params: ['orderRef'],
    locales,
    ...overrides,
  };
}

function catalog(templates: TemplateDefinition[]): TemplateCatalog {
  return { version: 1, templates };
}

test('the bundled catalog covers every template in ar-TN, fr and en', () => {
  const keys = registry.keys();
  assert.ok(keys.length >= 9, 'the thin-slice set plus the OTP template is registered');

  for (const key of keys) {
    const template = registry.get(key);
    for (const locale of LOCALES) {
      assert.ok(template.locales[locale], `${key} must have ${locale}`);
      assert.ok(template.locales[locale].title.length > 0, `${key} ${locale} needs a title`);
      assert.ok(template.locales[locale].body.length > 0, `${key} ${locale} needs a body`);
    }
  }
});

test('the catalog is data, loaded from data/templates.json', () => {
  assert.equal(registry.version, 1);
  assert.equal(registry.has('order.held.seller'), true);
  assert.equal(registry.get('order.held.seller').notificationId, 'NT-O03');
  assert.equal(registry.get('order.released.seller').notificationId, 'NT-O23');
  // A key that is not in the JSON is not invented at runtime.
  assert.equal(registry.has('order.refunded.buyer'), false);
});

test('no template carries a code, a password or a card number except the OTP one', () => {
  for (const key of registry.keys()) {
    const template = registry.get(key);
    const allowOtp = key === 'otp.login';

    for (const locale of LOCALES) {
      const { title, body } = template.locales[locale];
      assert.deepEqual(findSecretLeaks(`${title} ${body}`, { allowOtp }), [], `${key} ${locale}`);
    }
  }
});

test('the secret scanner recognises a six-digit code, a card number and a password word', () => {
  assert.deepEqual(findSecretLeaks('Your code is 481920'), ['looks like a one-time code']);
  assert.deepEqual(findSecretLeaks('card 4111 1111 1111 1111'), ['looks like a card number']);
  assert.deepEqual(findSecretLeaks('your password is ready'), ['mentions a password']);
  assert.deepEqual(findSecretLeaks('Your code is 481920', { allowOtp: true }), []);
  assert.deepEqual(findSecretLeaks('Order 12345 is shipped'), []);
});

test('a registry refuses a leaky template in a non-OTP key', () => {
  const leaky = template({
    key: 'order.leak',
    locales: {
      'ar-TN': { title: 'عنوان', body: 'الكود 123456' },
      fr: { title: 'Titre', body: 'Code 123456' },
      en: { title: 'Title', body: 'Code 123456' },
    },
  });

  assert.throws(() => createTemplateRegistry(catalog([leaky])), TemplateValidationError);
});

test('the bundled catalog passes the CI completeness gate', () => {
  assert.doesNotThrow(() => assertCatalogComplete(registry));
});

test('the completeness gate refuses a missing translation', () => {
  const incomplete = template({ key: 'order.incomplete' });
  delete (incomplete.locales as Partial<Record<Locale, LocalizedTemplate>>).en;
  const incompleteRegistry = createTemplateRegistry(catalog([incomplete]));

  // The registry still builds, so a send cannot crash at runtime...
  assert.equal(incompleteRegistry.has('order.incomplete'), true);
  // ...but the gate that runs in CI refuses it.
  assert.throws(
    () => assertCatalogComplete(incompleteRegistry),
    (error: unknown) =>
      error instanceof TemplateValidationError && /order\.incomplete \(en\)/.test(error.message),
  );
});

test('a registry refuses a duplicate key and an undeclared parameter', () => {
  assert.throws(
    () => createTemplateRegistry(catalog([template({ key: 'a' }), template({ key: 'a' })])),
    TemplateValidationError,
  );

  const undeclared = template({
    key: 'order.undeclared',
    locales: {
      'ar-TN': { title: 'عنوان', body: 'نص {unknown}' },
      fr: { title: 'Titre', body: 'Texte {unknown}' },
      en: { title: 'Title', body: 'Text {unknown}' },
    },
  });
  assert.throws(() => createTemplateRegistry(catalog([undeclared])), TemplateValidationError);
});

test('a registry refuses a template without the French fallback', () => {
  const noFrench = template({ key: 'order.nofr' });
  delete (noFrench.locales as Partial<Record<Locale, LocalizedTemplate>>).fr;

  assert.throws(
    () => createTemplateRegistry(catalog([noFrench])),
    (error: unknown) => error instanceof TemplateValidationError && /fallback/.test(error.message),
  );
});

test('an unknown key throws instead of sending an empty message', () => {
  assert.throws(
    () =>
      buildNotifications({
        registry,
        templateKey: 'order.nope',
        eventId: 'e',
        preferences: { locale: 'fr' },
        now,
      }),
    UnknownTemplateError,
  );
});

test('a missing language falls back to French and writes one log entry', () => {
  const partial = template({ key: 'order.partial' });
  delete (partial.locales as Partial<Record<Locale, LocalizedTemplate>>).en;
  const partialRegistry = createTemplateRegistry(catalog([partial]));

  const lines: LogLine[] = [];
  const records = buildNotifications({
    registry: partialRegistry,
    templateKey: 'order.partial',
    eventId: 'evt-1',
    data: { orderRef: 'WS-12345' },
    preferences: { locale: 'en' },
    now,
    logger: memoryLogger(lines),
  });

  assert.equal(records.length, 1);
  assert.equal(records[0]?.locale, 'fr');
  assert.match(records[0]?.body ?? '', /WS-12345/);
  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.message, 'notification template fell back to French');
  assert.equal(lines[0]?.meta?.requestedLocale, 'en');
});

test("parameters are substituted in the recipient's language", () => {
  const data = {
    buyerFirstName: 'Sami',
    product: "Huile d'olive 5L",
    amount: '€80.00',
    shipByDate: '17/01',
  };

  const arabic = buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId: 'evt-1',
    data,
    preferences: { locale: 'ar-TN' },
    now,
  });
  const french = buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId: 'evt-1',
    data,
    preferences: { locale: 'fr' },
    now,
  });

  assert.equal(arabic[0]?.locale, 'ar-TN');
  assert.match(arabic[0]?.body ?? '', /Sami/);
  assert.match(french[0]?.body ?? '', /Huile d'olive 5L/);
  assert.equal(french[0]?.title, 'Paiement reçu');
});

test('a missing parameter is an error, never a message with a hole', () => {
  assert.throws(
    () =>
      buildNotifications({
        registry,
        templateKey: 'order.held.seller',
        eventId: 'evt-1',
        data: { buyerFirstName: 'Sami' },
        preferences: { locale: 'fr' },
        now,
      }),
    MissingParameterError,
  );
});

test('a test event produces one queued record per allowed channel', () => {
  const records = buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId: 'evt-42',
    data: {
      buyerFirstName: 'Sami',
      product: 'Huile 5L',
      amount: '€80.00',
      shipByDate: '17/01',
    },
    preferences: { locale: 'fr' },
    now,
  });

  assert.deepEqual(
    records.map((record) => record.channel),
    ['push', 'whatsapp', 'sms'],
  );
  for (const record of records) {
    assert.equal(record.status, 'queued');
    assert.equal(record.notificationId, 'NT-O03');
    assert.equal(record.priority, 'critical');
    assert.equal(record.audience, 'seller');
    assert.equal(record.templateVersion, 1);
    assert.equal(record.scheduledAt.toISOString(), now.toISOString());
  }
});

test('a mandatory message ignores the channel off switch (BR-NTF-02)', () => {
  const records = buildNotifications({
    registry,
    templateKey: 'order.released.seller',
    eventId: 'evt-43',
    data: { orderRef: 'WS-1', amount: '€80.00', fee: '€3.20', net: '€76.80', balance: '€76.80' },
    preferences: { locale: 'fr', channels: { push: false, whatsapp: false, sms: false } },
    now,
  });

  assert.equal(records.length, 3);
});

test('an optional message respects the off switch', () => {
  const off = buildNotifications({
    registry,
    templateKey: 'order.released.buyer',
    eventId: 'evt-44',
    data: { orderRef: 'WS-1' },
    preferences: { locale: 'fr', channels: { email: false } },
    now,
  });
  assert.deepEqual(off, []);

  const on = buildNotifications({
    registry,
    templateKey: 'order.released.buyer',
    eventId: 'evt-44',
    data: { orderRef: 'WS-1' },
    preferences: { locale: 'fr' },
    now,
  });
  assert.deepEqual(
    on.map((record) => record.channel),
    ['email'],
  );
});

test('push and in-app are dropped when the app is not installed', () => {
  const records = buildNotifications({
    registry,
    templateKey: 'link.expired.seller',
    eventId: 'evt-45',
    data: { product: 'Huile 5L', ordersCount: 2 },
    preferences: { locale: 'fr', installed: false },
    now,
  });

  assert.deepEqual(records, []);
});

test('a critical message that loses every channel is logged, not dropped silently', () => {
  const critical = template({
    key: 'order.critical',
    priority: 'critical',
    mandatory: true,
    channels: ['push'],
  });
  const criticalRegistry = createTemplateRegistry(catalog([critical]));
  const lines: LogLine[] = [];

  const records = buildNotifications({
    registry: criticalRegistry,
    templateKey: 'order.critical',
    eventId: 'evt-46',
    data: { orderRef: 'WS-1' },
    preferences: { locale: 'fr', installed: false },
    now,
    logger: memoryLogger(lines),
  });

  assert.deepEqual(records, []);
  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.message, 'notification has no allowed channel');
  assert.equal(lines[0]?.meta?.templateKey, 'order.critical');
});

test('the dedupe key is stable per event, audience and template', () => {
  assert.equal(dedupeKey('evt-1', 'seller', 'order.held.seller'), 'evt-1:seller:order.held.seller');

  const first = buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId: 'evt-1',
    data: { buyerFirstName: 'Sami', product: 'P', amount: '€1', shipByDate: '1/1' },
    preferences: { locale: 'fr' },
    now,
  });
  const replay = buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId: 'evt-1',
    data: { buyerFirstName: 'Sami', product: 'P', amount: '€1', shipByDate: '1/1' },
    preferences: { locale: 'fr' },
    now: new Date(now.getTime() + 60_000),
  });

  // Re-delivery of the same event produces the same keys, so the sender can drop it.
  assert.deepEqual(
    first.map((record) => record.dedupeKey),
    replay.map((record) => record.dedupeKey),
  );
});

test('every audience in the thin-slice set has at least one template', () => {
  assert.ok(registry.forAudience('seller').length >= 5);
  assert.ok(registry.forAudience('buyer').length >= 3);
});
