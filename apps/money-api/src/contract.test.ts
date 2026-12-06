import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ERROR_CODES, ORDER_STATES } from '@wassla/domain';

interface Operation {
  operationId?: string;
  parameters?: Array<{ $ref?: string }>;
  responses?: Record<string, unknown>;
}

interface Schema {
  properties?: Record<string, { enum?: unknown[] }>;
  required?: string[];
  enum?: unknown[];
}

interface Spec {
  openapi: string;
  info: { title: string; version: string };
  paths: Record<string, Record<string, Operation>>;
  components: {
    parameters: Record<string, unknown>;
    responses: Record<string, unknown>;
    schemas: Record<string, Schema>;
  };
}

const spec = JSON.parse(
  readFileSync(new URL('../../../openapi/money-v1.json', import.meta.url), 'utf8'),
) as Spec;

const EXPECTED_PATHS = [
  '/health',
  '/v1/config',
  '/v1/errors',
  '/v1/errors/{code}',
  '/v1/orders',
  '/v1/orders/{orderId}',
  '/v1/orders/{orderId}/events',
  '/v1/orders/{orderId}/pay',
  '/v1/orders/{orderId}/capture',
  '/v1/orders/{orderId}/ship',
  '/v1/orders/{orderId}/deliver',
  '/v1/orders/{orderId}/confirm',
  '/v1/orders/{orderId}/release',
  '/v1/orders/{orderId}/refund',
  '/v1/orders/{orderId}/cancel',
  '/v1/orders/{orderId}/dispute',
  '/v1/orders/{orderId}/dispute/decide',
  '/v1/orders/{orderId}/chargeback',
  '/v1/chargebacks/{chargebackId}/resolve',
  '/v1/chargebacks',
  '/v1/disputes',
  '/v1/sellers/{sellerId}/wallet',
  '/v1/sellers/{sellerId}/wallet/history',
  '/v1/sellers/{sellerId}/wallet/statements/{month}',
  '/v1/sellers/{sellerId}/ledger',
  '/v1/sellers/{sellerId}/balances',
  '/v1/sellers/{sellerId}/settings',
  '/v1/sellers/{sellerId}/topups',
  '/v1/sellers/{sellerId}/fx/quotes',
  '/v1/sellers/{sellerId}/fx/quotes/{quoteId}/execute',
  '/v1/sellers/{sellerId}/auto-payout/run',
  '/v1/sellers/{sellerId}/step-up',
  '/v1/step-up/{challengeId}/verify',
  '/v1/step-up/{challengeId}',
  '/v1/sellers/{sellerId}/payouts',
  '/v1/payouts/{payoutId}/settle',
  '/v1/payouts/{payoutId}/fail',
  '/v1/sandbox/advance',
  '/v1/sandbox/timers/run',
  '/v1/sandbox/fee-sweep',
  '/v1/sandbox/dormant-scan',
  '/v1/sandbox/reserves/release',
  '/v1/sandbox/sellers/{sellerId}/level',
  '/v1/sandbox/clock',
  '/v1/sandbox/state',
  '/v1/ledger/integrity',
  '/v1/ledger/reconciliation',
  '/v1/ledger/reconciliation/statement',
  '/v1/ledger/reconciliation/freezes',
  '/v1/ops/reconciliation/{currency}/unfreeze',
  '/v1/sandbox/reconciliation/mismatch',
  '/v1/sandbox/partner-outcomes',
  '/v1/ledger/coverage',
  '/v1/metrics',
  '/v1/ops/orders',
  '/v1/ops/orders/{orderId}/clear-risk',
  '/v1/ops/topups',
  '/v1/ops/topups/{topUpId}/resolve',
  '/v1/sellers/{sellerId}/cards',
  '/v1/cards/{cardId}/freeze',
  '/v1/cards/{cardId}/unfreeze',
  '/v1/cards/{cardId}/terminate',
  '/v1/cards/{cardId}/replace',
  '/v1/cards/{cardId}/limits',
  '/v1/cards/{cardId}/secret-session',
  '/v1/cards/{cardId}/authorize',
  '/v1/cards/{cardId}/authorizations',
  '/v1/cards/authorizations/{authorizationId}/settle',
  '/v1/cards/authorizations/{authorizationId}/refund',
  '/v1/cards/authorizations/{authorizationId}/expire',
  '/v1/sellers/{sellerId}/passports',
  '/v1/passports/{passportId}',
  '/v1/passports/{passportId}/document',
  '/v1/passports/{passportId}/withdraw',
  '/v1/passports/verify/{code}',
  '/v1/sandbox/sellers/{sellerId}/passports',
  '/v1/sellers/{sellerId}/linked-accounts',
  '/v1/linked-accounts/{linkedAccountId}/verify',
  '/v1/linked-accounts/{linkedAccountId}/reject',
  '/v1/sellers/{sellerId}/qr-payments',
  '/v1/qr-payments/{qrPaymentId}',
  '/v1/qr-payments/{qrPaymentId}/pay',
  '/v1/qr-payments/{qrPaymentId}/cancel',
  '/v1/cards/{cardId}/tokenize',
  '/v1/cards/{cardId}/authorize-online',
  '/v1/cards/3ds/{challengeId}',
  '/v1/cards/3ds/{challengeId}/approve',
  '/v1/cards/3ds/{challengeId}/decline',
  '/v1/cards/3ds/{challengeId}/expire',
  '/v1/cards/3ds/scan',
  '/sandbox/pay/{chargeRef}',
  '/sandbox/pay/{chargeRef}/complete',
];

test('the contract is OpenAPI 3.1 and covers every implemented route', () => {
  assert.match(spec.openapi, /^3\.1\./);
  assert.equal(spec.info.title, 'Wassla Money API');
  for (const path of EXPECTED_PATHS) {
    assert.ok(spec.paths[path] !== undefined, `missing path ${path}`);
  }
  assert.equal(Object.keys(spec.paths).length, EXPECTED_PATHS.length);
});

test('the order state enum matches the domain table exactly', () => {
  const stateSchema = spec.components.schemas['Order']?.properties?.['state'];
  assert.ok(stateSchema?.enum);
  assert.deepEqual(stateSchema.enum, [...ORDER_STATES]);
});

test('every state-changing order command declares Idempotency-Key', () => {
  const commands = [
    '/v1/orders',
    '/v1/orders/{orderId}/pay',
    '/v1/orders/{orderId}/ship',
    '/v1/orders/{orderId}/deliver',
    '/v1/orders/{orderId}/confirm',
    '/v1/orders/{orderId}/release',
    '/v1/orders/{orderId}/refund',
    '/v1/orders/{orderId}/cancel',
    '/v1/orders/{orderId}/dispute',
    '/v1/orders/{orderId}/dispute/decide',
    '/v1/chargebacks/{chargebackId}/resolve',
    '/v1/sellers/{sellerId}/settings',
    '/v1/sellers/{sellerId}/topups',
    '/v1/sellers/{sellerId}/fx/quotes',
    '/v1/sellers/{sellerId}/fx/quotes/{quoteId}/execute',
    '/v1/sellers/{sellerId}/auto-payout/run',
    '/v1/sellers/{sellerId}/step-up',
    '/v1/step-up/{challengeId}/verify',
    '/v1/sandbox/sellers/{sellerId}/level',
    '/v1/ledger/reconciliation',
    '/v1/ledger/reconciliation/statement',
    '/v1/ops/reconciliation/{currency}/unfreeze',
    '/v1/ops/orders/{orderId}/clear-risk',
    '/v1/ops/topups/{topUpId}/resolve',
    '/v1/sellers/{sellerId}/cards',
    '/v1/cards/{cardId}/freeze',
    '/v1/cards/{cardId}/unfreeze',
    '/v1/cards/{cardId}/terminate',
  '/v1/cards/{cardId}/replace',
  '/v1/cards/{cardId}/limits',
    '/v1/cards/{cardId}/secret-session',
    '/v1/cards/authorizations/{authorizationId}/settle',
  '/v1/cards/authorizations/{authorizationId}/refund',
    '/v1/cards/authorizations/{authorizationId}/expire',
    '/v1/sellers/{sellerId}/passports',
    '/v1/passports/{passportId}/withdraw',
    '/v1/sandbox/sellers/{sellerId}/passports',
    '/v1/sellers/{sellerId}/linked-accounts',
    '/v1/linked-accounts/{linkedAccountId}/verify',
    '/v1/linked-accounts/{linkedAccountId}/reject',
    '/v1/sellers/{sellerId}/qr-payments',
    '/v1/qr-payments/{qrPaymentId}/pay',
    '/v1/qr-payments/{qrPaymentId}/cancel',
    '/v1/cards/{cardId}/tokenize',
    '/v1/cards/{cardId}/authorize-online',
    '/v1/cards/3ds/{challengeId}/approve',
    '/v1/cards/3ds/{challengeId}/decline',
    '/v1/cards/3ds/{challengeId}/expire',
    '/v1/cards/3ds/scan',
    '/v1/sellers/{sellerId}/payouts',
    '/v1/payouts/{payoutId}/settle',
    '/v1/payouts/{payoutId}/fail',
  ];
  for (const path of commands) {
    const operation = spec.paths[path]?.['post'];
    assert.ok(operation !== undefined, `${path} has no POST`);
    const refs = (operation.parameters ?? []).map((parameter) => parameter.$ref);
    assert.ok(
      refs.includes('#/components/parameters/IdempotencyKey'),
      `${path} does not declare Idempotency-Key`,
    );
  }
});

test('the capture webhook is deduped by chargeRef, not a client key', () => {
  const capture = spec.paths['/v1/orders/{orderId}/capture']?.['post'];
  assert.ok(capture);
  const refs = (capture.parameters ?? []).map((parameter) => parameter.$ref);
  assert.equal(refs.includes('#/components/parameters/IdempotencyKey'), false);
});

test('every operation has an operationId and at least one response', () => {
  const operationIds = new Set<string>();
  const methods = new Set(['get', 'post', 'put', 'patch', 'delete']);
  for (const [path, pathItem] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      assert.ok(operation.operationId, `${method.toUpperCase()} ${path} has no operationId`);
      assert.equal(
        operationIds.has(operation.operationId),
        false,
        `duplicate operationId ${operation.operationId}`,
      );
      operationIds.add(operation.operationId);
      assert.ok(
        operation.responses !== undefined &&
          Object.keys(operation.responses).length > 0,
        `${method.toUpperCase()} ${path} has no response`,
      );
    }
  }
});

test('every Ops route declares the sandbox X-Ops-Token', () => {
  const methods = new Set(['get', 'post', 'put', 'patch', 'delete']);
  for (const [path, pathItem] of Object.entries(spec.paths)) {
    if (!path.startsWith('/v1/ops/')) continue;
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      const refs = (operation.parameters ?? []).map(
        (parameter) => parameter.$ref,
      );
      assert.ok(
        refs.includes('#/components/parameters/OpsToken'),
        `${method.toUpperCase()} ${path} is missing X-Ops-Token`,
      );
    }
  }
});

test('errors expose a stable code and message key, without free text', () => {
  const error = spec.components.schemas['Error'];
  assert.deepEqual(error?.required, ['code', 'messageKey']);
  const codeSchema = spec.components.schemas['ErrorCode'];
  assert.deepEqual(codeSchema?.enum, [...ERROR_CODES]);
  assert.ok(spec.components.responses['RuleViolation'] !== undefined);
});
