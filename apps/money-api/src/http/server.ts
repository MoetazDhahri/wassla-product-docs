import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import {
  DomainError,
  ERROR_CATALOG,
  ERROR_LOCALES,
  NotFoundError,
  OpsTokenInvalidError,
  ValidationError,
  errorEntry,
  translateError,
  type ErrorLocale,
} from '@wassla/domain';
import type { CardService } from '../cards/card-service.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import type { LinkedAccountService } from '../linked-accounts/linked-account-service.js';
import type { ReconciliationService } from '../ledger/reconciliation-service.js';
import type { MetricsService } from '../metrics/metrics-service.js';
import type { QrPaymentService } from '../qr/qr-payment-service.js';
import type { OrderService } from '../orders/order-service.js';
import type { TimerService } from '../orders/timers.js';
import type { PassportService } from '../passport/passport-service.js';
import type { Clock } from '../platform/clock.js';
import { APP_CONFIG } from '../platform/config.js';
import {
  IdempotencyStore,
  requestFingerprint,
} from '../platform/idempotency.js';
import type { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import type { StepUpService } from '../platform/step-up.js';
import type { WalletService } from '../wallet/wallet-service.js';

export interface AppContext {
  readonly orders: OrderService;
  readonly ledger: LedgerRepository;
  readonly reconciliation: ReconciliationService;
  readonly metrics: MetricsService;
  readonly timers: TimerService;
  readonly wallet: WalletService;
  readonly cards: CardService;
  readonly passports: PassportService;
  readonly linkedAccounts: LinkedAccountService;
  readonly qrPayments: QrPaymentService;
  readonly adapter: SandboxPartnerAdapter;
  readonly stepUp: StepUpService;
  readonly idempotency: IdempotencyStore;
  readonly clock: Clock;
  readonly environment: string;
  readonly simulation: boolean;
}

const MAX_BODY_BYTES = 1_048_576;

export function createAppServer(context: AppContext): Server {
  return createServer((request, response) => {
    handle(context, request, response).catch((error: unknown) => {
      sendError(response, error);
    });
  });
}

async function handle(
  context: AppContext,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('X-Simulation', String(context.simulation));
  response.setHeader('X-Environment', context.environment);

  const method = request.method ?? 'GET';
  if (method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }

  const url = new URL(request.url ?? '/', 'http://localhost');
  const path = url.pathname;
  if (path.startsWith('/v1/ops/')) {
    // TODO(P2): replace this sandbox token with real Ops authentication.
    const header = request.headers['x-ops-token'];
    const token = Array.isArray(header) ? header[0] : header;
    if (typeof token !== 'string' || token !== APP_CONFIG.opsToken) {
      throw new OpsTokenInvalidError();
    }
  }
  if (path.startsWith('/v1/sandbox/') && !context.simulation) {
    throw new ValidationError('sandbox controls are disabled');
  }
  const body = method === 'POST' ? asRecord(await readJson(request)) : {};

  if (method === 'GET' && path === '/health') {
    sendJson(response, 200, { status: 'ok', simulation: context.simulation });
    return;
  }

  if (method === 'GET' && path === '/v1/config') {
    sendJson(response, 200, {
      data: {
        environment: context.environment,
        simulation: context.simulation,
        clock: { mode: context.clock.mode, now: context.clock.now().toISOString() },
        currencies: ['EUR', 'TND'],
        features: {
          qrPayments: true,
          linkedAccounts: true,
          tokenization: false,
          realWallets: false,
        },
      },
    });
    return;
  }

  if (method === 'GET' && path === '/v1/errors') {
    sendJson(response, 200, { data: ERROR_CATALOG });
    return;
  }

  const errorDetail = path.match(/^\/v1\/errors\/([^/]+)$/);
  if (method === 'GET' && errorDetail?.[1] !== undefined) {
    const entry = errorEntry(decodeURIComponent(errorDetail[1]));
    if (entry === undefined) throw new NotFoundError('error code');
    const locale = url.searchParams.get('locale') ?? 'en';
    if (!ERROR_LOCALES.includes(locale as ErrorLocale)) {
      throw new ValidationError('locale must be en, fr or ar-TN');
    }
    sendJson(response, 200, {
      data: {
        ...entry,
        locale,
        message: translateError(entry.messageKey, locale as ErrorLocale),
      },
    });
    return;
  }

  const hostedPayment = path.match(/^\/sandbox\/pay\/([^/]+)$/);
  if (method === 'GET' && hostedPayment?.[1] !== undefined) {
    const chargeRef = decodeURIComponent(hostedPayment[1]);
    const order = context.orders.findByChargeRef(chargeRef);
    if (order === undefined) throw new NotFoundError(`charge ${chargeRef}`);
    sendHtml(response, hostedPaymentPage(order, chargeRef));
    return;
  }

  const hostedComplete = path.match(
    /^\/sandbox\/pay\/([^/]+)\/complete$/,
  );
  if (method === 'POST' && hostedComplete?.[1] !== undefined) {
    const chargeRef = decodeURIComponent(hostedComplete[1]);
    const order = context.orders.findByChargeRef(chargeRef);
    if (order === undefined) throw new NotFoundError(`charge ${chargeRef}`);
    const outcome = requireString(body, 'outcome');
    if (
      outcome !== 'SUCCESS' &&
      outcome !== 'DECLINE' &&
      outcome !== 'THREE_DS'
    ) {
      throw new ValidationError(
        'outcome must be SUCCESS, DECLINE or THREE_DS',
      );
    }
    if (outcome === 'DECLINE') {
      const updated = context.orders.abandonPayment(order.id);
      sendJson(response, 200, { data: { outcome, order: updated } });
      return;
    }
    const captured = context.orders.capture(order.id, {
      chargeRef,
      signature: context.adapter.expectedSignature(chargeRef),
      amountMinor: order.totalMinor,
      currency: order.currency,
      timestamp:
        order.partnerChargeTimestamp ?? context.clock.now().toISOString(),
    });
    sendJson(response, 200, {
      data: { outcome, threeDS: outcome === 'THREE_DS', order: captured },
    });
    return;
  }

  if (method === 'GET' && path === '/v1/orders') {
    sendJson(response, 200, { data: context.orders.listOrders() });
    return;
  }

  if (method === 'POST' && path === '/v1/orders') {
    const sellerId = requireString(body, 'sellerId');
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'SELLER',
      sellerId,
      () =>
        context.orders.createOrder({
          sellerId,
          itemTitle: requireString(body, 'itemTitle'),
          unitPriceMinor: requireInteger(body, 'unitPriceMinor'),
          quantity: requireInteger(body, 'quantity'),
          shippingMinor: optionalInteger(body, 'shippingMinor') ?? 0,
        }),
    );
    return;
  }

  const orderEvents = path.match(/^\/v1\/orders\/([^/]+)\/events$/);
  if (method === 'GET' && orderEvents?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.orders.getEvents(decodeURIComponent(orderEvents[1])),
    });
    return;
  }

  const orderDispute = path.match(/^\/v1\/orders\/([^/]+)\/dispute$/);
  if (method === 'POST' && orderDispute?.[1] !== undefined) {
    const orderId = decodeURIComponent(orderDispute[1]);
    const reason = requireString(body, 'reason');
    const allowed = [
      'NOT_RECEIVED',
      'NOT_AS_DESCRIBED',
      'BROKEN',
      'CHANGED_MIND',
      'OTHER',
    ];
    if (!allowed.includes(reason)) {
      throw new ValidationError(`reason must be one of ${allowed.join(', ')}`);
    }
    await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
      context.orders.openDispute(
        orderId,
        reason as
          | 'NOT_RECEIVED'
          | 'NOT_AS_DESCRIBED'
          | 'BROKEN'
          | 'CHANGED_MIND'
          | 'OTHER',
      ),
    );
    return;
  }

  const disputeDecision = path.match(
    /^\/v1\/orders\/([^/]+)\/dispute\/decide$/,
  );
  if (method === 'POST' && disputeDecision?.[1] !== undefined) {
    const orderId = decodeURIComponent(disputeDecision[1]);
    const outcome = requireString(body, 'outcome');
    if (
      outcome !== 'RELEASE' &&
      outcome !== 'FULL_REFUND' &&
      outcome !== 'PARTIAL_REFUND'
    ) {
      throw new ValidationError(
        'outcome must be RELEASE, FULL_REFUND or PARTIAL_REFUND',
      );
    }
    await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
      context.orders.decideDispute(
        orderId,
        outcome,
        optionalInteger(body, 'refundAmountMinor'),
      ),
    );
    return;
  }

  if (method === 'GET' && orderDispute?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.orders.getDispute(decodeURIComponent(orderDispute[1])),
    });
    return;
  }

  if (method === 'GET' && path === '/v1/disputes') {
    sendJson(response, 200, { data: context.orders.listDisputes() });
    return;
  }

  const chargebackOpen = path.match(
    /^\/v1\/orders\/([^/]+)\/chargeback$/,
  );
  if (method === 'POST' && chargebackOpen?.[1] !== undefined) {
    const orderId = decodeURIComponent(chargebackOpen[1]);
    const chargeback = context.orders.openChargeback(orderId, {
      partnerCaseRef: requireString(body, 'partnerCaseRef'),
      amountMinor: requireInteger(body, 'amountMinor'),
    });
    sendJson(response, 200, { data: chargeback });
    return;
  }

  const chargebackResolve = path.match(
    /^\/v1\/chargebacks\/([^/]+)\/resolve$/,
  );
  if (method === 'POST' && chargebackResolve?.[1] !== undefined) {
    const chargebackId = decodeURIComponent(chargebackResolve[1]);
    const outcome = requireString(body, 'outcome');
    if (outcome !== 'WON' && outcome !== 'LOST') {
      throw new ValidationError('outcome must be WON or LOST');
    }
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'CHARGEBACK',
      chargebackId,
      () => context.orders.resolveChargeback(chargebackId, outcome),
    );
    return;
  }

  if (method === 'GET' && path === '/v1/chargebacks') {
    const sellerId = url.searchParams.get('sellerId') ?? undefined;
    sendJson(response, 200, {
      data: context.orders.listChargebacks(sellerId),
    });
    return;
  }

  const orderPath = path.match(/^\/v1\/orders\/([^/]+)$/);
  if (method === 'GET' && orderPath?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.orders.getOrder(decodeURIComponent(orderPath[1])),
    });
    return;
  }

  const orderAction = path.match(/^\/v1\/orders\/([^/]+)\/(pay|ship|deliver|confirm|release|refund|cancel)$/);
  if (method === 'POST' && orderAction?.[1] !== undefined && orderAction[2] !== undefined) {
    const orderId = decodeURIComponent(orderAction[1]);
    const action = orderAction[2];

    if (action === 'pay') {
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.startPayment(orderId),
      );
      return;
    }
    if (action === 'ship') {
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.ship(orderId, {
          carrier: requireString(body, 'carrier'),
          trackingNumber: requireString(body, 'trackingNumber'),
          parcelPhotoId: requireString(body, 'parcelPhotoId'),
          receiptPhotoId: requireString(body, 'receiptPhotoId'),
        }),
      );
      return;
    }
    if (action === 'deliver') {
      const source = requireString(body, 'source');
      if (source !== 'CARRIER' && source !== 'SELLER' && source !== 'OPS') {
        throw new ValidationError('source must be CARRIER, SELLER or OPS');
      }
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.signalDelivery(orderId, source),
      );
      return;
    }
    if (action === 'confirm') {
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.confirm(
          orderId,
          'BUYER',
          body['autoRelease'] !== false,
        ),
      );
      return;
    }
    if (action === 'release') {
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.release(orderId),
      );
      return;
    }
    if (action === 'refund') {
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.refund(orderId, requireInteger(body, 'amountMinor')),
      );
      return;
    }
    if (action === 'cancel') {
      const by = optionalString(body, 'by') ?? 'SELLER';
      if (!['SELLER', 'BUYER', 'SYSTEM', 'OPS'].includes(by)) {
        throw new ValidationError('by must be SELLER, BUYER, SYSTEM or OPS');
      }
      await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
        context.orders.cancel(
          orderId,
          by as 'SELLER' | 'BUYER' | 'SYSTEM' | 'OPS',
        ),
      );
      return;
    }
  }

  // Sandbox partner webhook: idempotent by chargeRef, no client key.
  const capturePath = path.match(/^\/v1\/orders\/([^/]+)\/capture$/);
  if (method === 'POST' && capturePath?.[1] !== undefined) {
    const orderId = decodeURIComponent(capturePath[1]);
    const currency = requireString(body, 'currency');
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    const order = context.orders.capture(orderId, {
      chargeRef: requireString(body, 'chargeRef'),
      signature: requireString(body, 'signature'),
      amountMinor: requireInteger(body, 'amountMinor'),
      currency,
      timestamp: requireString(body, 'timestamp'),
    });
    sendJson(response, 200, { data: order });
    return;
  }

  const walletPath = path.match(/^\/v1\/sellers\/([^/]+)\/wallet$/);
  if (method === 'GET' && walletPath?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.wallet.walletView(decodeURIComponent(walletPath[1])),
    });
    return;
  }

  const historyPath = path.match(
    /^\/v1\/sellers\/([^/]+)\/wallet\/history$/,
  );
  if (method === 'GET' && historyPath?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.wallet.history(decodeURIComponent(historyPath[1])),
    });
    return;
  }

  const statementPath = path.match(
    /^\/v1\/sellers\/([^/]+)\/wallet\/statements\/(\d{4}-\d{2})$/,
  );
  if (
    method === 'GET' &&
    statementPath?.[1] !== undefined &&
    statementPath[2] !== undefined
  ) {
    sendJson(response, 200, {
      data: context.wallet.monthlyStatement(
        decodeURIComponent(statementPath[1]),
        statementPath[2],
      ),
    });
    return;
  }

  const linkedAccountVerify = path.match(
    /^\/v1\/linked-accounts\/([^/]+)\/(verify|reject)$/,
  );
  if (
    method === 'POST' &&
    linkedAccountVerify?.[1] !== undefined &&
    linkedAccountVerify[2] !== undefined
  ) {
    const id = decodeURIComponent(linkedAccountVerify[1]);
    const action = linkedAccountVerify[2];
    const nameMatch = optionalString(body, 'nameMatch') ?? 'MATCH';
    if (!['MATCH', 'MISMATCH', 'MANUAL_OK'].includes(nameMatch)) {
      throw new ValidationError('nameMatch must be MATCH, MISMATCH or MANUAL_OK');
    }
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'LINKED_ACCOUNT',
      id,
      () =>
        action === 'verify'
          ? context.linkedAccounts.verify(
              id,
              nameMatch as 'MATCH' | 'MISMATCH' | 'MANUAL_OK',
            )
          : context.linkedAccounts.reject(id),
    );
    return;
  }

  const sellerLinkedAccounts = path.match(
    /^\/v1\/sellers\/([^/]+)\/linked-accounts$/,
  );
  if (method === 'GET' && sellerLinkedAccounts?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.linkedAccounts.list(
        decodeURIComponent(sellerLinkedAccounts[1]),
      ),
    });
    return;
  }
  if (method === 'POST' && sellerLinkedAccounts?.[1] !== undefined) {
    const sellerId = decodeURIComponent(sellerLinkedAccounts[1]);
    const currency = optionalString(body, 'currency') ?? 'EUR';
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'SELLER',
      sellerId,
      () =>
        context.linkedAccounts.add(sellerId, {
          bankName: requireString(body, 'bankName'),
          rib: requireString(body, 'rib'),
          holderName: requireString(body, 'holderName'),
          currency,
        }),
    );
    return;
  }

  const sellerQrPayments = path.match(
    /^\/v1\/sellers\/([^/]+)\/qr-payments$/,
  );
  if (method === 'GET' && sellerQrPayments?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.qrPayments.list(
        decodeURIComponent(sellerQrPayments[1]),
      ),
    });
    return;
  }
  if (method === 'POST' && sellerQrPayments?.[1] !== undefined) {
    const sellerId = decodeURIComponent(sellerQrPayments[1]);
    const reference = optionalString(body, 'reference');
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'SELLER',
      sellerId,
      () =>
        context.qrPayments.create(sellerId, {
          amountMinor: requireInteger(body, 'amountMinor'),
          ...(reference === undefined ? {} : { reference }),
        }),
    );
    return;
  }

  const qrPaymentAction = path.match(
    /^\/v1\/qr-payments\/([^/]+)\/(pay|cancel)$/,
  );
  if (
    method === 'POST' &&
    qrPaymentAction?.[1] !== undefined &&
    qrPaymentAction[2] !== undefined
  ) {
    const id = decodeURIComponent(qrPaymentAction[1]);
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'QR_PAYMENT',
      id,
      () =>
        qrPaymentAction[2] === 'pay'
          ? context.qrPayments.pay(id)
          : context.qrPayments.cancel(id),
    );
    return;
  }

  const qrPaymentGet = path.match(/^\/v1\/qr-payments\/([^/]+)$/);
  if (method === 'GET' && qrPaymentGet?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.qrPayments.get(decodeURIComponent(qrPaymentGet[1])),
    });
    return;
  }

  const passportVerify = path.match(/^\/v1\/passports\/verify\/([^/]+)$/);  if (method === 'GET' && passportVerify?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.passports.verify(decodeURIComponent(passportVerify[1])),
    });
    return;
  }

  const passportDocument = path.match(
    /^\/v1\/passports\/([^/]+)\/document$/,
  );
  if (method === 'GET' && passportDocument?.[1] !== undefined) {
    sendHtml(
      response,
      context.passports.documentHtml(
        decodeURIComponent(passportDocument[1]),
      ),
    );
    return;
  }

  const passportWithdraw = path.match(
    /^\/v1\/passports\/([^/]+)\/withdraw$/,
  );
  if (method === 'POST' && passportWithdraw?.[1] !== undefined) {
    const passportId = decodeURIComponent(passportWithdraw[1]);
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'PASSPORT',
      passportId,
      () => context.passports.withdraw(passportId),
    );
    return;
  }

  const passportGet = path.match(/^\/v1\/passports\/([^/]+)$/);
  if (method === 'GET' && passportGet?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.passports.get(decodeURIComponent(passportGet[1])),
    });
    return;
  }

  const sellerPassports = path.match(
    /^\/v1\/sellers\/([^/]+)\/passports$/,
  );
  if (method === 'GET' && sellerPassports?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.passports.listForSeller(
        decodeURIComponent(sellerPassports[1]),
      ),
    });
    return;
  }
  if (method === 'POST' && sellerPassports?.[1] !== undefined) {
    const sellerId = decodeURIComponent(sellerPassports[1]);
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.passports.generate(sellerId, passportOptions(body)),
    );
    return;
  }

  const sandboxPassport = path.match(
    /^\/v1\/sandbox\/sellers\/([^/]+)\/passports$/,
  );
  if (method === 'POST' && sandboxPassport?.[1] !== undefined) {
    if (!context.simulation) {
      throw new ValidationError('sandbox controls are disabled');
    }
    const sellerId = decodeURIComponent(sandboxPassport[1]);
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.passports.generate(sellerId, passportOptions(body, true)),
    );
    return;
  }

  const authAction = path.match(
    /^\/v1\/cards\/authorizations\/([^/]+)\/(settle|expire|refund)$/,
  );
  if (
    method === 'POST' &&
    authAction?.[1] !== undefined &&
    authAction[2] !== undefined
  ) {
    const authorizationId = decodeURIComponent(authAction[1]);
    const action = authAction[2];
    const refundAmount = optionalInteger(body, 'amountMinor');
    const refundRef = optionalString(body, 'refundRef');
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'CARD_AUTHORIZATION',
      authorizationId,
      () =>
        action === 'settle'
          ? context.cards.settle(
              authorizationId,
              requireInteger(body, 'settledAmountMinor'),
            )
          : action === 'expire'
            ? context.cards.expire(authorizationId)
            : context.cards.refundSettlement(authorizationId, {
                ...(refundAmount === undefined
                  ? {}
                  : { amountMinor: refundAmount }),
                ...(refundRef === undefined ? {} : { refundRef }),
              }),
    );
    return;
  }

  const cardAuthorizations = path.match(
    /^\/v1\/cards\/([^/]+)\/authorizations$/,
  );
  if (method === 'GET' && cardAuthorizations?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.cards.listAuthorizations(
        decodeURIComponent(cardAuthorizations[1]),
      ),
    });
    return;
  }

  const cardThreeDS = path.match(
    /^\/v1\/cards\/3ds\/([^/]+)\/(approve|decline|expire)$/,
  );
  if (
    method === 'POST' &&
    cardThreeDS?.[1] !== undefined &&
    cardThreeDS[2] !== undefined
  ) {
    const challengeId = decodeURIComponent(cardThreeDS[1]);
    const action = cardThreeDS[2];
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'CARD_3DS',
      challengeId,
      () => {
        if (action === 'approve') {
          return context.cards.approveThreeDS(challengeId);
        }
        if (action === 'expire') {
          return context.cards.expireThreeDS(challengeId);
        }
        return context.cards.declineThreeDS(
          challengeId,
          optionalString(body, 'reason') ?? undefined,
        );
      },
    );
    return;
  }

  if (method === 'POST' && path === '/v1/cards/3ds/scan') {
    await runCommand(context, request, response, path, body, 'CARD_3DS', 'scan', () =>
      context.cards.runThreeDSExpiry(),
    );
    return;
  }

  const cardThreeDSGet = path.match(/^\/v1\/cards\/3ds\/([^/]+)$/);
  if (method === 'GET' && cardThreeDSGet?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.cards.getThreeDS(decodeURIComponent(cardThreeDSGet[1])),
    });
    return;
  }

  const onlineAuthorize = path.match(
    /^\/v1\/cards\/([^/]+)\/authorize-online$/,
  );
  if (method === 'POST' && onlineAuthorize?.[1] !== undefined) {
    const cardId = decodeURIComponent(onlineAuthorize[1]);
    const foreignCurrency = optionalString(body, 'foreignCurrency');
    if (
      foreignCurrency !== undefined &&
      foreignCurrency !== 'EUR' &&
      foreignCurrency !== 'TND'
    ) {
      throw new ValidationError('foreignCurrency must be EUR or TND');
    }
    await runCommand(context, request, response, path, body, 'CARD', cardId, () =>
      context.cards.authorizeOnline(cardId, {
        amountMinor: requireInteger(body, 'amountMinor'),
        merchantCategory: requireString(body, 'merchantCategory'),
        ...(foreignCurrency === undefined
          ? {}
          : { foreignCurrency: foreignCurrency as 'EUR' | 'TND' }),
      }),
    );
    return;
  }

  const cardLimitsPath = path.match(/^\/v1\/cards\/([^/]+)\/limits$/);
  if (method === 'POST' && cardLimitsPath?.[1] !== undefined) {
    const cardId = decodeURIComponent(cardLimitsPath[1]);
    const limitTxnMinor = optionalInteger(body, 'limitTxnMinor');
    const limitMonthMinor = optionalInteger(body, 'limitMonthMinor');
    if (limitTxnMinor === undefined && limitMonthMinor === undefined) {
      throw new ValidationError(
        'provide limitTxnMinor or limitMonthMinor',
      );
    }
    await runCommand(context, request, response, path, body, 'CARD', cardId, () =>
      context.cards.updateLimits(cardId, {
        ...(limitTxnMinor === undefined ? {} : { limitTxnMinor }),
        ...(limitMonthMinor === undefined ? {} : { limitMonthMinor }),
      }),
    );
    return;
  }

  const cardAction = path.match(
    /^\/v1\/cards\/([^/]+)\/(freeze|unfreeze|terminate|replace|secret-session|authorize|tokenize)$/,
  );
  if (
    method === 'POST' &&
    cardAction?.[1] !== undefined &&
    cardAction[2] !== undefined
  ) {
    const cardId = decodeURIComponent(cardAction[1]);
    const action = cardAction[2];
    if (action === 'authorize') {
      const authorization = context.cards.authorize(cardId, {
        amountMinor: requireInteger(body, 'amountMinor'),
        merchantCategory: requireString(body, 'merchantCategory'),
      });
      sendJson(response, 200, { data: authorization });
      return;
    }
    await runCommand(context, request, response, path, body, 'CARD', cardId, () => {
      switch (action) {
        case 'freeze':
          return context.cards.freeze(cardId);
        case 'unfreeze':
          return context.cards.unfreeze(cardId);
        case 'terminate':
          return context.cards.terminate(cardId);
        case 'replace':
          return context.cards.replace(cardId);
        case 'tokenize':
          return context.cards.tokenize(cardId);
        default:
          return context.cards.secretSession(
            cardId,
            optionalString(body, 'stepUpId'),
          );
      }
    });
    return;
  }

  const sellerCards = path.match(/^\/v1\/sellers\/([^/]+)\/cards$/);
  if (method === 'GET' && sellerCards?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.cards.listCards(decodeURIComponent(sellerCards[1])),
    });
    return;
  }
  if (method === 'POST' && sellerCards?.[1] !== undefined) {
    const sellerId = decodeURIComponent(sellerCards[1]);
    const currency = requireString(body, 'currency');
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.cards.issueCard(sellerId, currency),
    );
    return;
  }

  const stepUpRequest = path.match(/^\/v1\/sellers\/([^/]+)\/step-up$/);  if (method === 'POST' && stepUpRequest?.[1] !== undefined) {
    const sellerId = decodeURIComponent(stepUpRequest[1]);
    const purpose = requireString(body, 'purpose');
    if (!['PAYOUT', 'REFUND', 'CARD_REVEAL'].includes(purpose)) {
      throw new ValidationError(
        'purpose must be PAYOUT, REFUND or CARD_REVEAL',
      );
    }
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.stepUp.request(
        sellerId,
        purpose as 'PAYOUT' | 'REFUND' | 'CARD_REVEAL',
      ),
    );
    return;
  }

  const stepUpVerify = path.match(/^\/v1\/step-up\/([^/]+)\/verify$/);
  if (method === 'POST' && stepUpVerify?.[1] !== undefined) {
    const challengeId = decodeURIComponent(stepUpVerify[1]);
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'STEP_UP',
      challengeId,
      () => context.stepUp.verify(challengeId, requireString(body, 'code')),
    );
    return;
  }

  const stepUpGet = path.match(/^\/v1\/step-up\/([^/]+)$/);
  if (method === 'GET' && stepUpGet?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.stepUp.get(decodeURIComponent(stepUpGet[1])),
    });
    return;
  }

  const settingsPath = path.match(/^\/v1\/sellers\/([^/]+)\/settings$/);  if (settingsPath?.[1] !== undefined && method === 'GET') {
    sendJson(response, 200, {
      data: context.wallet.getSettings(decodeURIComponent(settingsPath[1])),
    });
    return;
  }
  if (settingsPath?.[1] !== undefined && method === 'POST') {
    const sellerId = decodeURIComponent(settingsPath[1]);
    if (
      body['autoPayoutEnabled'] === true &&
      !context.wallet.getSettings(sellerId).settings.autoPayoutEnabled
    ) {
      context.stepUp.assertVerified(
        optionalString(body, 'stepUpId'),
        'PAYOUT',
      );
    }
    const kycLevel = optionalString(body, 'kycLevel');
    if (
      kycLevel !== undefined &&
      !['L0', 'L1', 'L2', 'L3'].includes(kycLevel)
    ) {
      throw new ValidationError('kycLevel must be L0, L1, L2 or L3');
    }
    const receiveCurrency = optionalString(body, 'receiveCurrency');
    if (
      receiveCurrency !== undefined &&
      receiveCurrency !== 'EUR' &&
      receiveCurrency !== 'TND'
    ) {
      throw new ValidationError('receiveCurrency must be EUR or TND');
    }
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.wallet.updateSettings(sellerId, {
        ...(kycLevel === undefined
          ? {}
          : { kycLevel: kycLevel as 'L0' | 'L1' | 'L2' | 'L3' }),
        ...(receiveCurrency === undefined
          ? {}
          : { receiveCurrency: receiveCurrency as 'EUR' | 'TND' }),
        ...(body['autoPayoutEnabled'] === undefined
          ? {}
          : { autoPayoutEnabled: body['autoPayoutEnabled'] === true }),
        ...(body['autoPayoutThresholdMinor'] === undefined
          ? {}
          : {
              autoPayoutThresholdMinor: requireInteger(
                body,
                'autoPayoutThresholdMinor',
              ),
            }),
        ...(body['reserveBps'] === undefined
          ? {}
          : { reserveBps: requireInteger(body, 'reserveBps') }),
      }),
    );
    return;
  }

  const topUpPath = path.match(/^\/v1\/sellers\/([^/]+)\/topups$/);
  if (method === 'POST' && topUpPath?.[1] !== undefined) {
    const sellerId = decodeURIComponent(topUpPath[1]);
    const reference = optionalString(body, 'reference');
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.wallet.topUp(sellerId, {
        amountMinor: requireInteger(body, 'amountMinor'),
        ownName: body['ownName'] === true,
        ...(reference === undefined ? {} : { reference }),
      }),
    );
    return;
  }

  const quotePath = path.match(/^\/v1\/sellers\/([^/]+)\/fx\/quotes$/);
  if (method === 'POST' && quotePath?.[1] !== undefined) {
    const sellerId = decodeURIComponent(quotePath[1]);
    const fromCurrency = requireString(body, 'fromCurrency');
    if (fromCurrency !== 'EUR' && fromCurrency !== 'TND') {
      throw new ValidationError('fromCurrency must be EUR or TND');
    }
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.wallet.quoteConversion(sellerId, {
        fromCurrency,
        amountMinor: requireInteger(body, 'amountMinor'),
      }),
    );
    return;
  }

  const executeQuotePath = path.match(
    /^\/v1\/sellers\/([^/]+)\/fx\/quotes\/([^/]+)\/execute$/,
  );
  if (
    method === 'POST' &&
    executeQuotePath?.[1] !== undefined &&
    executeQuotePath[2] !== undefined
  ) {
    const sellerId = decodeURIComponent(executeQuotePath[1]);
    const quoteId = decodeURIComponent(executeQuotePath[2]);
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.wallet.executeConversion(sellerId, quoteId),
    );
    return;
  }

  const autoPayoutPath = path.match(
    /^\/v1\/sellers\/([^/]+)\/auto-payout\/run$/,
  );
  if (method === 'POST' && autoPayoutPath?.[1] !== undefined) {
    const sellerId = decodeURIComponent(autoPayoutPath[1]);
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.wallet.runAutoPayout(sellerId),
    );
    return;
  }

  const levelPath = path.match(/^\/v1\/sandbox\/sellers\/([^/]+)\/level$/);
  if (method === 'POST' && levelPath?.[1] !== undefined) {
    const sellerId = decodeURIComponent(levelPath[1]);
    const level = requireString(body, 'level');
    if (!['L0', 'L1', 'L2', 'L3'].includes(level)) {
      throw new ValidationError('level must be L0, L1, L2 or L3');
    }
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.wallet.setKycLevel(
        sellerId,
        level as 'L0' | 'L1' | 'L2' | 'L3',
      ),
    );
    return;
  }

  const ledgerPath = path.match(/^\/v1\/sellers\/([^/]+)\/ledger$/);
  if (method === 'GET' && ledgerPath?.[1] !== undefined) {
    const limit = queryInteger(url, 'limit');
    const cursor = url.searchParams.get('cursor') ?? undefined;
    sendJson(response, 200, {
      data: context.orders.ledgerStatement(
        decodeURIComponent(ledgerPath[1]),
        {
          ...(limit === undefined ? {} : { limit }),
          ...(cursor === undefined ? {} : { cursor }),
        },
      ),
    });
    return;
  }

  const balancesPath = path.match(/^\/v1\/sellers\/([^/]+)\/balances$/);
  if (method === 'GET' && balancesPath?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.orders.balances(decodeURIComponent(balancesPath[1])),
    });
    return;
  }

  if (method === 'GET' && path === '/v1/ledger/integrity') {
    sendJson(response, 200, { data: context.ledger.integrityCheck() });
    return;
  }

  if (method === 'GET' && path === '/v1/metrics') {
    sendJson(response, 200, { data: context.metrics.snapshot() });
    return;
  }

  if (method === 'POST' && path === '/v1/ledger/reconciliation/statement') {
    const currency = requireString(body, 'currency');
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    const filePath = optionalString(body, 'filePath');
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'RECONCILIATION',
      `${currency}:statement`,
      () =>
        context.reconciliation.runFromStatement(
          currency,
          filePath,
        ),
    );
    return;
  }

  if (method === 'GET' && path === '/v1/ledger/reconciliation/freezes') {
    sendJson(response, 200, {
      data: {
        EUR: context.reconciliation.getFreeze('EUR') ?? null,
        TND: context.reconciliation.getFreeze('TND') ?? null,
      },
    });
    return;
  }

  const unfreeze = path.match(
    /^\/v1\/ops\/reconciliation\/([^/]+)\/unfreeze$/,
  );
  if (method === 'POST' && unfreeze?.[1] !== undefined) {
    const currency = decodeURIComponent(unfreeze[1]);
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'RECONCILIATION',
      `${currency}:unfreeze`,
      () =>
        context.reconciliation.unfreeze(
          currency,
          requireString(body, 'opsId'),
        ),
    );
    return;
  }

  if (method === 'POST' && path === '/v1/ledger/reconciliation') {
    const currency = requireString(body, 'currency');
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    const partnerBalanceMinor = optionalInteger(body, 'partnerBalanceMinor');
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'RECONCILIATION',
      `${currency}:${context.clock.now().toISOString().slice(0, 10)}`,
      () =>
        context.reconciliation.run(
          currency,
          partnerBalanceMinor,
        ),
    );
    return;
  }

  if (method === 'GET' && path === '/v1/ledger/reconciliation') {
    const currency = url.searchParams.get('currency');
    if (currency !== null && currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    sendJson(response, 200, {
      data: context.reconciliation.list(
        currency === null ? undefined : currency,
      ),
    });
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/reconciliation/mismatch') {
    if (!context.simulation) {
      throw new ValidationError('sandbox controls are disabled');
    }
    const currency = requireString(body, 'currency');
    if (currency !== 'EUR' && currency !== 'TND') {
      throw new ValidationError('currency must be EUR or TND');
    }
    context.reconciliation.setSandboxOffset(
      currency,
      requireInteger(body, 'differenceMinor'),
    );
    sendJson(response, 200, { data: { currency, offsetSet: true } });
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/partner-outcomes') {
    if (!context.simulation) {
      throw new ValidationError('sandbox controls are disabled');
    }
    const operation = requireString(body, 'operation');
    if (
      operation !== 'RELEASE' &&
      operation !== 'REFUND' &&
      operation !== 'PAYOUT'
    ) {
      throw new ValidationError(
        'operation must be RELEASE, REFUND or PAYOUT',
      );
    }
    const outcome = requireString(body, 'outcome');
    if (
      outcome !== 'SUCCESS' &&
      outcome !== 'DECLINE' &&
      outcome !== 'FAIL' &&
      outcome !== 'PENDING'
    ) {
      throw new ValidationError(
        'outcome must be SUCCESS, DECLINE, FAIL or PENDING',
      );
    }
    context.adapter.force(operation, outcome);
    sendJson(response, 200, {
      data: { operation, outcome, forced: context.adapter.forcedOutcome(operation) },
    });
    return;
  }

  if (method === 'GET' && path === '/v1/ledger/coverage') {
    sendJson(response, 200, {
      data: {
        EUR: context.ledger.coverageCheck('EUR'),
        TND: context.ledger.coverageCheck('TND'),
      },
    });
    return;
  }

  if (method === 'GET' && path === '/v1/ops/orders') {
    sendJson(response, 200, { data: context.orders.opsQueue() });
    return;
  }

  const clearRisk = path.match(/^\/v1\/ops\/orders\/([^/]+)\/clear-risk$/);
  if (method === 'POST' && clearRisk?.[1] !== undefined) {
    const orderId = decodeURIComponent(clearRisk[1]);
    await runCommand(context, request, response, path, body, 'ORDER', orderId, () =>
      context.orders.clearRisk(orderId),
    );
    return;
  }

  if (method === 'GET' && path === '/v1/ops/topups') {
    sendJson(response, 200, { data: context.wallet.listSuspenseTopUps() });
    return;
  }

  const resolveTopUp = path.match(/^\/v1\/ops\/topups\/([^/]+)\/resolve$/);
  if (method === 'POST' && resolveTopUp?.[1] !== undefined) {
    const topUpId = decodeURIComponent(resolveTopUp[1]);
    const action = requireString(body, 'action');
    if (action !== 'CREDIT' && action !== 'RETURN') {
      throw new ValidationError('action must be CREDIT or RETURN');
    }
    await runCommand(
      context,
      request,
      response,
      path,
      body,
      'TOPUP',
      topUpId,
      () => context.wallet.resolveTopUp(topUpId, action),
    );
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/fee-sweep') {
    sendJson(response, 200, { data: context.orders.sweepFees() });
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/dormant-scan') {
    sendJson(response, 200, { data: context.wallet.runDormantScan() });
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/reserves/release') {
    sendJson(response, 200, { data: context.orders.releaseMaturedReserves() });
    return;
  }

  const sellerPayoutPath = path.match(/^\/v1\/sellers\/([^/]+)\/payouts$/);
  if (method === 'GET' && sellerPayoutPath?.[1] !== undefined) {
    sendJson(response, 200, {
      data: context.orders.listPayouts(
        decodeURIComponent(sellerPayoutPath[1]),
      ),
    });
    return;
  }
  if (method === 'POST' && sellerPayoutPath?.[1] !== undefined) {
    const sellerId = decodeURIComponent(sellerPayoutPath[1]);
    await runCommand(context, request, response, path, body, 'SELLER', sellerId, () =>
      context.orders.requestPayout(
        sellerId,
        requireInteger(body, 'amountMinor'),
        optionalString(body, 'stepUpId'),
      ),
    );
    return;
  }

  const payoutAction = path.match(/^\/v1\/payouts\/([^/]+)\/(settle|fail)$/);
  if (method === 'POST' && payoutAction?.[1] !== undefined && payoutAction[2] !== undefined) {
    const payoutId = decodeURIComponent(payoutAction[1]);
    const action = payoutAction[2];
    await runCommand(context, request, response, path, body, 'PAYOUT', payoutId, () =>
      action === 'settle'
        ? context.orders.settlePayout(payoutId)
        : context.orders.failPayout(payoutId),
    );
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/advance') {
    const minutes = requireInteger(body, 'minutes');
    context.clock.advanceReal(minutes);
    const result = context.timers.runDue();
    sendJson(response, 200, {
      data: {
        now: context.clock.now().toISOString(),
        mode: context.clock.mode,
        timers: result,
      },
    });
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/clock') {
    const mode = requireString(body, 'mode');
    if (mode !== 'REAL' && mode !== 'ACCELERATED') {
      throw new ValidationError('mode must be REAL or ACCELERATED');
    }
    context.clock.setMode(mode);
    sendJson(response, 200, {
      data: { mode: context.clock.mode, now: context.clock.now().toISOString() },
    });
    return;
  }

  if (method === 'GET' && path === '/v1/sandbox/state') {
    sendJson(response, 200, {
      data: {
        clock: {
          mode: context.clock.mode,
          now: context.clock.now().toISOString(),
        },
        orders: context.orders.listOrders(),
        disputes: context.orders.listDisputes(),
        chargebacks: context.orders.listChargebacks(),
        outbox: context.orders.listOutbox(),
        integrity: context.ledger.integrityCheck(),
        reconciliation: {
          EUR: context.reconciliation.latest('EUR') ?? null,
          TND: context.reconciliation.latest('TND') ?? null,
        },
        coverage: {
          EUR: context.ledger.coverageCheck('EUR'),
          TND: context.ledger.coverageCheck('TND'),
        },
      },
    });
    return;
  }

  if (method === 'POST' && path === '/v1/sandbox/timers/run') {
    sendJson(response, 200, {
      data: { now: context.clock.now().toISOString(), timers: context.timers.runDue() },
    });
    return;
  }

  sendJson(response, 404, {
    error: { code: 'NOT_FOUND', message: `No route for ${method} ${path}` },
  });
}

async function runCommand<T>(
  context: AppContext,
  request: IncomingMessage,
  response: ServerResponse,
  path: string,
  body: Record<string, unknown>,
  scopeType: string,
  scopeId: string,
  work: () => T,
): Promise<void> {
  const header = request.headers['idempotency-key'];
  const key = Array.isArray(header) ? header[0] : header;
  if (typeof key !== 'string' || key.trim() === '') {
    throw new ValidationError(
      'Idempotency-Key header is required on state-changing requests',
    );
  }
  if (key.length > 64) {
    throw new ValidationError('Idempotency-Key must be at most 64 characters');
  }
  const fingerprint = requestFingerprint(request.method ?? 'POST', path, body);
  const { value, replayed } = context.idempotency.execute(
    scopeType,
    scopeId,
    key,
    fingerprint,
    work,
  );
  sendJson(response, 200, { data: value, meta: { replayed } });
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      throw new ValidationError('request body is too large');
    }
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ValidationError('request body is not valid JSON');
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function requireString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${field} is required`);
  }
  return value;
}

function optionalString(
  body: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = body[field];
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function requireInteger(body: Record<string, unknown>, field: string): number {
  const value = body[field];
  if (!Number.isSafeInteger(value)) {
    throw new ValidationError(`${field} must be an integer in minor units`);
  }
  return value as number;
}

function optionalInteger(
  body: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value)) {
    throw new ValidationError(`${field} must be an integer in minor units`);
  }
  return value as number;
}

function queryInteger(url: URL, field: string): number | undefined {
  const raw = url.searchParams.get(field);
  if (raw === null || raw === '') return undefined;
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError(`${field} must be a positive integer`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new ValidationError(`${field} must be a positive integer`);
  }
  return value;
}

function passportOptions(
  body: Record<string, unknown>,
  force = false,
): {
  displayName?: string;
  activityType?: string;
  governorate?: string;
  includeScores?: boolean;
  language?: 'ar-TN' | 'fr' | 'en';
  force?: boolean;
} {
  const language = optionalString(body, 'language');
  if (
    language !== undefined &&
    language !== 'ar-TN' &&
    language !== 'fr' &&
    language !== 'en'
  ) {
    throw new ValidationError('language must be ar-TN, fr or en');
  }
  const displayName = optionalString(body, 'displayName');
  const activityType = optionalString(body, 'activityType');
  const governorate = optionalString(body, 'governorate');
  return {
    ...(displayName === undefined ? {} : { displayName }),
    ...(activityType === undefined ? {} : { activityType }),
    ...(governorate === undefined ? {} : { governorate }),
    ...(body['includeScores'] === undefined
      ? {}
      : { includeScores: body['includeScores'] === true }),
    ...(language === undefined
      ? {}
      : { language: language as 'ar-TN' | 'fr' | 'en' }),
    ...(force ? { force: true } : {}),
  };
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
): void {
  if (response.writableEnded) return;
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  response.end(payload);
}

function sendHtml(response: ServerResponse, html: string): void {
  if (response.writableEnded) return;
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
  });
  response.end(html);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function hostedPaymentPage(
  order: {
    publicRef: string;
    totalMinor: number;
    currency: string;
  },
  chargeRef: string,
): string {
  const total = (order.totalMinor / 100).toFixed(2);
  const action = `/sandbox/pay/${encodeURIComponent(chargeRef)}/complete`;
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Wassla sandbox payment</title></head>
<body>
  <div style="background:#fff3cd;border:1px solid #d39e00;padding:8px">
    <strong>SIMULATION</strong> — sandbox payment, no real card and no real money.
  </div>
  <h1>Pay ${escapeHtml(total)} ${escapeHtml(order.currency)}</h1>
  <p>Order ${escapeHtml(order.publicRef)} · hosted by the sandbox partner.</p>
  <form method="post" action="${escapeHtml(action)}">
    <input type="hidden" name="outcome" value="SUCCESS">
    <button type="submit">Pay with test card — success</button>
  </form>
  <form method="post" action="${escapeHtml(action)}">
    <input type="hidden" name="outcome" value="DECLINE">
    <button type="submit">Pay with test card — decline</button>
  </form>
  <form method="post" action="${escapeHtml(action)}">
    <input type="hidden" name="outcome" value="THREE_DS">
    <button type="submit">Pay with test card — 3-D Secure</button>
  </form>
  <p>No card number or security code is ever sent to Wassla.</p>
</body>
</html>`;
}

function sendError(response: ServerResponse, error: unknown): void {
  if (response.writableEnded) return;
  if (error instanceof DomainError) {
    sendJson(response, error.httpStatus, {
      error: {
        code: error.code,
        messageKey: error.messageKey,
      },
    });
    return;
  }
  sendJson(response, 500, {
    error: { code: 'INTERNAL_ERROR', messageKey: 'errors.internal_error' },
  });
}
