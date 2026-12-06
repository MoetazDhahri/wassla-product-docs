import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AppLogger, ErrorTracker, Tracing } from '@wassla/observability';
import { DomainError } from '@wassla/domain';
import { OtpError, SessionError, type OtpService, type SessionsService } from '@wassla/auth';
import { KycError, type KycService, type SellerLimits } from '@wassla/kyc';
import type { CrowdfundingService } from '../money/crowdfunding/crowdfunding-service.js';
import type { OrderService, Order } from '../money/orders/order-service.js';
import type { TimerService } from '../money/orders/timers.js';
import {
  IdempotencyConflictError,
  LinkNotFoundError,
  LinkStateError,
  LinkValidationError,
  availableQuantity,
  type CreateLinkRequest,
  type LinkService,
  type LinkStatus,
  type PaymentLink,
  type SellerEligibility,
} from '@wassla/links';
import {
  ProfileError,
  type ProfileService,
  type SellerProfile,
  type SellerProfileUpdate,
} from '@wassla/profile';
import { API_ROUTE_ACCESS, type ApiRouteName, type RouteAccess } from './access.js';
import {
  AssistantUnavailableError,
  type AssistantService,
} from '../assistant/assistant-service.js';

export interface ApiRuntimeOptions {
  environment: string;
  simulation: boolean;
  clockMode: 'REAL' | 'ACCELERATED' | 'MANUAL';
  version: string;
  logger: AppLogger;
  tracing: Tracing;
  errorTracker: ErrorTracker;
  /** Enables the telemetry probe route used by the unit test only. */
  enableTestRoutes?: boolean;
  auth?: {
    sessions: SessionsService;
    otp?: OtpService;
    seller?: (userId: string) => Promise<{
      id: string;
      display_name: string;
      kyc_level: 'L0' | 'L1' | 'L2' | 'L3';
      language: 'ar-TN' | 'fr' | 'en';
    }>;
  };
  profile?: {
    service: ProfileService;
  };
  limits?: {
    service: Pick<KycService, 'getLimits'>;
  };
  money?: {
    orders: OrderService;
    crowdfunding: CrowdfundingService;
    timers: TimerService;
  };
  links?: {
    service: LinkService;
    /** The seller's KYC level and per-order limit (`P4-008`). */
    eligibility: (sellerId: string) => Promise<SellerEligibility>;
  };
  /** The live model-backed assistant. Unset → 503 ai_unavailable, never a canned reply. */
  assistant?: { service: AssistantService };
}

interface RouteResult {
  status: number;
  body: Record<string, unknown>;
}

interface RouteContext {
  readonly request: IncomingMessage;
  readonly body: Record<string, unknown>;
  readonly url: URL;
  readonly actorId: string | undefined;
}

interface RouteMatch {
  name: ApiRouteName;
  access: RouteAccess;
  handle: (context: RouteContext) => Promise<RouteResult> | RouteResult;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    detail: string,
  ) {
    super(detail);
    this.name = 'HttpError';
  }
}

/** Kept in sync with the access manifest; a missing rule fails TypeScript. */
export const API_ROUTE_NAMES = [
  'meta.health',
  'meta.environment',
  'telemetry.error',
  'auth.otp.request',
  'auth.otp.verify',
  'profile.get',
  'profile.update',
  'profile.limits',
  'orders.list',
  'orders.create',
  'orders.get',
  'orders.events',
  'orders.pay',
  'orders.capture',
  'orders.ship',
  'orders.deliver',
  'orders.confirm',
  'orders.release',
  'orders.refund',
  'orders.cancel',
  'crowdfunding.list',
  'crowdfunding.create',
  'crowdfunding.get',
  'crowdfunding.contract',
  'crowdfunding.activate',
  'crowdfunding.pledge',
  'crowdfunding.close',
  'crowdfunding.cancel',
  'crowdfunding.delivery',
  'crowdfunding.release',
  'crowdfunding.refund',
  'links.create',
  'links.list',
  'links.get',
  'links.disable',
  'assistant.message',
] as const satisfies readonly ApiRouteName[];

function sendJson(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('content-length', Buffer.byteLength(payload));
  response.end(payload);
}

function sendProblem(
  response: ServerResponse,
  status: number,
  traceId: string,
  code: string,
  detail: string,
  messageKey = `error.${code}`,
): void {
  sendJson(response, status, {
    type: `https://errors.wassla.example/${code.replaceAll('_', '-')}`,
    code,
    status,
    message_key: messageKey,
    detail,
    trace_id: traceId,
  });
}

/** Accepts `text`, `message` or the proposal shape `input.text`. */
function assistantText(body: Record<string, unknown>): string | undefined {
  const input = body['input'];
  const candidates = [
    body['text'],
    body['message'],
    typeof input === 'object' && input !== null
      ? (input as Record<string, unknown>)['text']
      : input,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return undefined;
}

function assistantLocale(
  body: Record<string, unknown>,
  header: string | undefined,
): 'ar-TN' | 'fr' | 'en' {
  const value = (
    typeof body['locale'] === 'string' ? body['locale'] : (header ?? '')
  ).toLowerCase();
  if (value.startsWith('fr')) return 'fr';
  if (value.startsWith('en')) return 'en';
  return 'ar-TN';
}

function assistantHistory(
  body: Record<string, unknown>,
): { role: 'user' | 'assistant'; content: string }[] {
  const history = body['history'];
  if (!Array.isArray(history)) return [];
  return history.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { role, content } = item as Record<string, unknown>;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string') {
      return [{ role, content }];
    }
    return [];
  });
}

function route(name: ApiRouteName, handle: RouteMatch['handle']): RouteMatch {
  return { name, access: API_ROUTE_ACCESS[name], handle };
}

const ALL_SERVED_COUNTRIES = ['FR', 'IT', 'DE'] as const;

/** The contract's `Link` shape, exactly (`additionalProperties: false`). */
function linkView(link: PaymentLink, shareUrl: string): Record<string, unknown> {
  return {
    id: link.id,
    slug: link.slug,
    title: link.title,
    amount_minor: link.unitPriceMinor,
    currency: link.currency,
    shipping_minor: link.shippingMinor,
    quantity_available: availableQuantity(link),
    status: link.status,
    created_at: link.createdAt.toISOString(),
    expires_at: link.expiresAt.toISOString(),
    share_url: shareUrl,
  };
}

function profileView(profile: SellerProfile): Record<string, unknown> {
  return {
    id: profile.id,
    display_name: profile.displayName,
    activity_type: profile.activityType,
    governorate: profile.governorate,
    language: profile.language,
    currency: profile.currency,
    kyc_level: profile.kycLevel,
    notification_preferences: profile.notificationPreferences,
  };
}

function limitsView(limits: SellerLimits): Record<string, unknown> {
  return {
    level: limits.level,
    per_order_minor: limits.perOrderMinor,
    monthly_minor: limits.monthlyMinor,
    used_this_month_minor: limits.usedThisMonthMinor,
    remaining_this_month_minor: limits.remainingThisMonthMinor,
    currency: limits.currency,
    resets_at: limits.resetsAt.toISOString(),
  };
}

/** Maps the contract body to the service request, defaulting the countries. */
function createLinkRequest(body: Record<string, unknown>): CreateLinkRequest {
  const description = optionalString(body, 'description');
  const shippingMinor = optionalInteger(body, 'shipping_minor');
  const quantityTotal = optionalInteger(body, 'quantity');
  const receiveCurrency = optionalString(body, 'receive_currency');
  const countries = Array.isArray(body.allowed_countries) ? body.allowed_countries : [];
  const allowed = countries.filter(
    (country): country is (typeof ALL_SERVED_COUNTRIES)[number] =>
      country === 'FR' || country === 'IT' || country === 'DE',
  );

  return {
    title: requireString(body, 'title'),
    goodsCategory: optionalString(body, 'goods_category') ?? 'other',
    unitPriceMinor: requireInteger(body, 'amount_minor'),
    ...(description === undefined ? {} : { description }),
    ...(shippingMinor === undefined ? {} : { shippingMinor }),
    ...(quantityTotal === undefined ? {} : { quantityTotal }),
    ...(receiveCurrency === 'TND' ? { receiveCurrency: 'TND' as const } : {}),
    allowedCountries: allowed.length > 0 ? allowed : [...ALL_SERVED_COUNTRIES],
  };
}

function orderView(order: Order): Record<string, unknown> {
  return {
    id: order.id,
    public_ref: order.publicRef,
    seller_id: order.sellerId,
    link_id: order.linkId,
    state: order.state,
    version: order.version,
    item_title: order.itemTitle,
    unit_price_minor: order.unitPriceMinor,
    quantity: order.quantity,
    shipping_minor: order.shippingMinor,
    total_minor: order.totalMinor,
    currency: order.currency,
    fee_minor: order.feeMinor,
    net_minor: order.netMinor,
    refunded_minor: order.refundedMinor,
    delivery_signal_source: order.deliverySignalSource,
    manual_review: order.manualReview,
    partner_charge_ref: order.partnerChargeRef,
    risk_verdict: order.riskVerdict,
    risk_reasons: order.riskReasons,
    paid_at: order.paidAt,
    shipped_at: order.shippedAt,
    delivered_at: order.deliveredAt,
    confirmed_at: order.confirmedAt,
    released_at: order.releasedAt,
    created_at: order.createdAt,
    updated_at: order.updatedAt,
  };
}

function campaignView(
  campaign: Awaited<ReturnType<CrowdfundingService['getCampaign']>>,
): Record<string, unknown> {
  return {
    id: campaign.id,
    creator_id: campaign.creatorId,
    title: campaign.title,
    description: campaign.description,
    reward_description: campaign.rewardDescription,
    goal_minor: campaign.goalMinor,
    currency: campaign.currency,
    deadline: campaign.deadline.toISOString(),
    state: campaign.state,
    pledged_minor: campaign.pledgedMinor,
    backer_count: campaign.backerCount,
    version: campaign.version,
    created_at: campaign.createdAt.toISOString(),
    activated_at: campaign.activatedAt?.toISOString() ?? null,
    closed_at: campaign.closedAt?.toISOString() ?? null,
    settled_at: campaign.settledAt?.toISOString() ?? null,
  };
}

function contractView(
  contract: Awaited<ReturnType<CrowdfundingService['getContract']>>,
): Record<string, unknown> {
  return {
    id: contract.id,
    campaign_id: contract.campaignId,
    creator_id: contract.creatorId,
    platform_id: contract.platformId,
    state: contract.state,
    currency: contract.currency,
    goal_minor: contract.goalMinor,
    deadline: contract.deadline.toISOString(),
    fee_bps: contract.feeBps,
    reward_description: contract.rewardDescription,
    parties: contract.parties,
    created_at: contract.createdAt.toISOString(),
  };
}

function requireString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, 'validation_failed', `${field} is required`);
  }
  return value;
}

function optionalString(body: Record<string, unknown>, field: string): string | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'validation_failed', `${field} must be a string`);
  }
  return value;
}

function requireInteger(body: Record<string, unknown>, field: string): number {
  const value = body[field];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new HttpError(400, 'validation_failed', `${field} must be an integer`);
  }
  return value;
}

function optionalInteger(body: Record<string, unknown>, field: string): number | undefined {
  if (body[field] === undefined) return undefined;
  return requireInteger(body, field);
}

const PROFILE_FIELDS = new Set([
  'display_name',
  'activity_type',
  'governorate',
  'language',
  'currency',
  'notification_preferences',
]);

function profileUpdateRequest(body: Record<string, unknown>): SellerProfileUpdate {
  for (const field of Object.keys(body)) {
    if (!PROFILE_FIELDS.has(field)) {
      throw new HttpError(400, 'validation_failed', `${field} is not a profile field`);
    }
  }

  const patch: SellerProfileUpdate = {};
  if (body['display_name'] !== undefined) {
    patch.displayName = requireString(body, 'display_name');
  }
  if (body['activity_type'] !== undefined) {
    patch.activityType = nullableString(body, 'activity_type');
  }
  if (body['governorate'] !== undefined) {
    patch.governorate = nullableString(body, 'governorate');
  }
  if (body['language'] !== undefined) {
    patch.language = requireString(body, 'language') as NonNullable<
      SellerProfileUpdate['language']
    >;
  }
  if (body['currency'] !== undefined) {
    patch.currency = requireString(body, 'currency') as NonNullable<
      SellerProfileUpdate['currency']
    >;
  }
  if (body['notification_preferences'] !== undefined) {
    patch.notificationPreferences = requireNotificationPreferences(body);
  }
  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, 'validation_failed', 'At least one profile field is required.');
  }
  return patch;
}

function nullableString(body: Record<string, unknown>, field: string): string | null {
  const value = body[field];
  if (value === null) return null;
  return requireString(body, field);
}

function requireNotificationPreferences(
  body: Record<string, unknown>,
): NonNullable<SellerProfileUpdate['notificationPreferences']> {
  const value = body['notification_preferences'];
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'validation_failed', 'notification_preferences must be an object');
  }
  const preferences = value as Record<string, unknown>;
  for (const field of Object.keys(preferences)) {
    if (field !== 'push' && field !== 'sms' && field !== 'email') {
      throw new HttpError(400, 'validation_failed', `${field} is not a notification channel`);
    }
  }
  for (const channel of ['push', 'sms', 'email'] as const) {
    if (typeof preferences[channel] !== 'boolean') {
      throw new HttpError(400, 'validation_failed', `${channel} must be a boolean`);
    }
  }
  return {
    push: preferences['push'] as boolean,
    sms: preferences['sms'] as boolean,
    email: preferences['email'] as boolean,
  };
}

function requireDate(body: Record<string, unknown>, field: string): Date {
  const value = requireString(body, field);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, 'validation_failed', `${field} must be a valid date`);
  }
  return date;
}

function requireMoney(body: Record<string, unknown>): {
  amountMinor: number;
  currency: 'EUR' | 'TND';
} {
  const currency = requireString(body, 'currency');
  if (currency !== 'EUR' && currency !== 'TND') {
    throw new HttpError(400, 'validation_failed', 'currency must be EUR or TND');
  }
  return { amountMinor: requireInteger(body, 'amountMinor'), currency };
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1_048_576) {
      throw new HttpError(413, 'payload_too_large', 'The request body is too large.');
    }
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('body must be an object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'invalid_json', 'The request body must be a JSON object.');
  }
}

async function resolveActor(
  request: IncomingMessage,
  options: ApiRuntimeOptions,
): Promise<string | undefined> {
  const header = request.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return undefined;
  if (options.auth === undefined) return undefined;
  const claims = await options.auth.sessions.verifyAccessToken(header.slice('Bearer '.length));
  return claims.userId;
}

function matchRoute(
  request: IncomingMessage,
  options: ApiRuntimeOptions,
  url: URL,
): RouteMatch | undefined {
  const method = request.method ?? 'GET';
  const path = url.pathname;

  if (method === 'GET' && path === '/v1/meta/health') {
    return route('meta.health', () => ({
      status: 200,
      body: { status: 'ok', version: options.version },
    }));
  }

  if (method === 'GET' && path === '/v1/meta/environment') {
    return route('meta.environment', () => ({
      status: 200,
      body: {
        environment: options.environment,
        simulation: options.simulation,
        clock_mode: options.clockMode,
        api_version: options.version,
      },
    }));
  }

  if (options.enableTestRoutes && method === 'GET' && path === '/v1/__telemetry/error') {
    return route('telemetry.error', () => {
      throw new Error('telemetry probe for +21620000000 and document 12345678');
    });
  }

  if (method === 'POST' && path === '/v1/assistant/messages') {
    return route('assistant.message', async ({ actorId, body, request }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const assistant = options.assistant;
      if (assistant === undefined) {
        throw new HttpError(
          503,
          'ai_unavailable',
          'The assistant is not configured (GLM_API_KEY).',
        );
      }
      const text = assistantText(body);
      if (text === undefined) throw new HttpError(400, 'validation_failed', 'text is required');
      try {
        const reply = await assistant.service.reply({
          text,
          locale: assistantLocale(body, request.headers['accept-language']),
          history: assistantHistory(body),
        });
        return { status: 200, body: { ...reply } };
      } catch (error) {
        if (error instanceof AssistantUnavailableError) {
          throw new HttpError(503, 'ai_unavailable', error.message);
        }
        throw error;
      }
    });
  }

  const auth = options.auth;
  if (auth?.otp !== undefined && auth.seller !== undefined) {
    const otp = auth.otp;
    const sellerFor = auth.seller;
    if (method === 'POST' && path === '/v1/auth/otp/request') {
      return route('auth.otp.request', async ({ body }) => {
        const challenge = await otp.requestOtp({
          phoneNumber: requireString(body, 'phone_number'),
          deviceId: optionalString(body, 'device_id') ?? null,
        });
        return {
          status: 201,
          body: {
            challenge_id: challenge.challengeId,
            expires_at: challenge.expiresAt.toISOString(),
            resend_after_seconds: challenge.resendAfterSeconds,
          },
        };
      });
    }

    if (method === 'POST' && path === '/v1/auth/otp/verify') {
      return route('auth.otp.verify', async ({ body }) => {
        const verified = await otp.verifyOtp({
          challengeId: requireString(body, 'challenge_id'),
          code: requireString(body, 'code'),
        });
        const [tokens, seller] = await Promise.all([
          auth.sessions.issueForUser(verified.userId),
          sellerFor(verified.userId),
        ]);
        return {
          status: 200,
          body: {
            access_token: tokens.accessToken,
            refresh_token: tokens.refreshToken,
            token_type: 'Bearer',
            expires_in: tokens.expiresIn,
            seller,
          },
        };
      });
    }
  }

  const profile = options.profile;
  if (profile !== undefined) {
    if (method === 'GET' && path === '/v1/me') {
      return route('profile.get', async ({ actorId }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        return { status: 200, body: profileView(await profile.service.getProfile(actorId)) };
      });
    }

    if (method === 'PATCH' && path === '/v1/me') {
      return route('profile.update', async ({ actorId, body }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        const updated = await profile.service.updateProfile(actorId, profileUpdateRequest(body));
        return { status: 200, body: profileView(updated) };
      });
    }
  }

  const limits = options.limits;
  if (limits !== undefined) {
    if (method === 'GET' && path === '/v1/limits') {
      return route('profile.limits', async ({ actorId }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        return { status: 200, body: limitsView(await limits.service.getLimits(actorId)) };
      });
    }
  }

  const links = options.links;
  if (links !== undefined) {
    if (method === 'POST' && path === '/v1/links') {
      return route('links.create', async ({ actorId, body, request }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        const header = request.headers['idempotency-key'];
        const idempotencyKey = Array.isArray(header) ? header[0] : header;
        if (!idempotencyKey) {
          throw new HttpError(
            400,
            'idempotency_key_required',
            'Send an Idempotency-Key header with every link creation.',
          );
        }

        const eligibility = await links.eligibility(actorId);
        const created = await links.service.create({
          sellerId: actorId,
          request: createLinkRequest(body),
          eligibility,
          idempotencyKey,
        });

        // A replay returns the stored link, which may already be active.
        if (created.link.status === 'ACTIVE') {
          return { status: 200, body: linkView(created.link, created.publicUrl) };
        }

        const active = await links.service.activate(actorId, created.link.id, eligibility);
        return { status: 201, body: linkView(active.link, active.publicUrl) };
      });
    }

    if (method === 'GET' && path === '/v1/links') {
      return route('links.list', async ({ actorId, url }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        const limit = Number(url.searchParams.get('limit') ?? '25');
        const cursor = url.searchParams.get('cursor');
        const status = url.searchParams.get('status');

        const page = await links.service.list(actorId, {
          ...(Number.isSafeInteger(limit) ? { limit } : {}),
          ...(cursor ? { cursor } : {}),
          ...(status ? { status: status as LinkStatus } : {}),
        });

        return {
          status: 200,
          body: {
            items: page.items.map((view) => linkView(view.link, view.publicUrl)),
            next_cursor: page.nextCursor,
          },
        };
      });
    }

    const linkPath = path.match(/^\/v1\/links\/([^/]+)$/);
    if (method === 'GET' && linkPath?.[1] !== undefined) {
      const linkId = decodeURIComponent(linkPath[1]);
      return route('links.get', async ({ actorId }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        const view = await links.service.get(actorId, linkId);
        return { status: 200, body: linkView(view.link, view.publicUrl) };
      });
    }

    const disablePath = path.match(/^\/v1\/links\/([^/]+)\/disable$/);
    if (method === 'POST' && disablePath?.[1] !== undefined) {
      const linkId = decodeURIComponent(disablePath[1]);
      return route('links.disable', async ({ actorId }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        const view = await links.service.cancel(actorId, linkId);
        return { status: 200, body: linkView(view.link, view.publicUrl) };
      });
    }
  }

  const money = options.money;
  if (money === undefined) return undefined;

  if (method === 'GET' && path === '/v1/orders') {
    return route('orders.list', async ({ actorId }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      return {
        status: 200,
        body: { items: (await money.orders.listOrders(actorId)).map(orderView) },
      };
    });
  }

  if (method === 'POST' && path === '/v1/orders') {
    return route('orders.create', async ({ actorId, body }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const order = await money.orders.createOrder({
        sellerId: actorId,
        itemTitle: requireString(body, 'itemTitle'),
        unitPriceMinor: requireInteger(body, 'unitPriceMinor'),
        quantity: requireInteger(body, 'quantity'),
        shippingMinor: optionalInteger(body, 'shippingMinor') ?? 0,
        ...(optionalString(body, 'linkId') === undefined
          ? {}
          : { linkId: requireString(body, 'linkId') }),
      });
      return { status: 201, body: orderView(order) };
    });
  }

  const orderAction = path.match(
    /^\/v1\/orders\/([^/]+)\/(pay|ship|deliver|confirm|release|refund|cancel|capture)$/,
  );
  if (method === 'POST' && orderAction?.[1] !== undefined && orderAction[2] !== undefined) {
    const orderId = decodeURIComponent(orderAction[1]);
    const action = orderAction[2];
    if (action === 'capture') {
      return route('orders.capture', async ({ body }) => {
        const moneyInput = requireMoney(body);
        const order = await money.orders.capture(orderId, {
          chargeRef: requireString(body, 'chargeRef'),
          signature: requireString(body, 'signature'),
          amountMinor: moneyInput.amountMinor,
          currency: moneyInput.currency,
        });
        return { status: 200, body: orderView(order) };
      });
    }
    return route(`orders.${action}` as ApiRouteName, async ({ actorId, body }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      await ensureOrderOwner(money.orders, orderId, actorId);
      switch (action) {
        case 'pay': {
          const result = await money.orders.startPayment(orderId);
          return {
            status: 200,
            body: {
              order: orderView(result.order),
              payment: {
                charge_ref: result.payment.chargeRef,
                redirect_url: result.payment.redirectUrl,
                signature: result.payment.signature,
                amount_minor: result.payment.amountMinor,
                currency: result.payment.currency,
              },
            },
          };
        }
        case 'ship':
          return {
            status: 200,
            body: orderView(
              await money.orders.ship(orderId, {
                carrier: requireString(body, 'carrier'),
                trackingNumber: requireString(body, 'trackingNumber'),
                parcelPhotoId: requireString(body, 'parcelPhotoId'),
                receiptPhotoId: requireString(body, 'receiptPhotoId'),
              }),
            ),
          };
        case 'deliver': {
          const source = requireString(body, 'source');
          if (source !== 'CARRIER' && source !== 'SELLER' && source !== 'OPS') {
            throw new HttpError(400, 'validation_failed', 'source must be CARRIER, SELLER or OPS');
          }
          return {
            status: 200,
            body: orderView(await money.orders.signalDelivery(orderId, source)),
          };
        }
        case 'confirm':
          return {
            status: 200,
            body: orderView(
              await money.orders.confirm(orderId, 'BUYER', body['autoRelease'] !== false),
            ),
          };
        case 'release':
          return { status: 200, body: orderView(await money.orders.release(orderId)) };
        case 'refund':
          return {
            status: 200,
            body: orderView(
              await money.orders.refund(orderId, requireInteger(body, 'amountMinor')),
            ),
          };
        case 'cancel': {
          const by = optionalString(body, 'by') ?? 'SELLER';
          if (by !== 'SELLER' && by !== 'BUYER' && by !== 'SYSTEM' && by !== 'OPS') {
            throw new HttpError(
              400,
              'validation_failed',
              'by must be SELLER, BUYER, SYSTEM or OPS',
            );
          }
          return { status: 200, body: orderView(await money.orders.cancel(orderId, by)) };
        }
        default:
          throw new HttpError(404, 'not_found', 'The requested resource was not found.');
      }
    });
  }

  const orderPath = path.match(/^\/v1\/orders\/([^/]+)$/);
  if (method === 'GET' && orderPath?.[1] !== undefined) {
    const orderId = decodeURIComponent(orderPath[1]);
    return route('orders.get', async ({ actorId }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      return {
        status: 200,
        body: orderView(await ensureOrderOwner(money.orders, orderId, actorId)),
      };
    });
  }

  const eventsPath = path.match(/^\/v1\/orders\/([^/]+)\/events$/);
  if (method === 'GET' && eventsPath?.[1] !== undefined) {
    const orderId = decodeURIComponent(eventsPath[1]);
    return route('orders.events', async ({ actorId }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      await ensureOrderOwner(money.orders, orderId, actorId);
      return { status: 200, body: { items: await money.orders.getEvents(orderId) } };
    });
  }

  if (method === 'GET' && path === '/v1/crowdfunding/campaigns') {
    return route('crowdfunding.list', async ({ actorId }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const campaigns = await money.crowdfunding.listCampaigns(actorId);
      return { status: 200, body: { items: campaigns.map(campaignView) } };
    });
  }

  if (method === 'POST' && path === '/v1/crowdfunding/campaigns') {
    return route('crowdfunding.create', async ({ actorId, body }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const result = await money.crowdfunding.createCampaign({
        creatorId: actorId,
        title: requireString(body, 'title'),
        description: optionalString(body, 'description') ?? '',
        rewardDescription: requireString(body, 'rewardDescription'),
        goalMinor: requireInteger(body, 'goalMinor'),
        deadline: requireDate(body, 'deadline'),
      });
      return { status: 201, body: campaignView(result.campaign) };
    });
  }

  const campaignAction = path.match(
    /^\/v1\/crowdfunding\/campaigns\/([^/]+)\/(activate|close|cancel|delivery|release|refund|pledges)$/,
  );
  if (method === 'POST' && campaignAction?.[1] !== undefined && campaignAction[2] !== undefined) {
    const campaignId = decodeURIComponent(campaignAction[1]);
    const action = campaignAction[2];
    if (action === 'pledges') {
      return route('crowdfunding.pledge', async ({ actorId, body }) => {
        if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
        const pledge = await money.crowdfunding.pledge(campaignId, {
          backerId: actorId,
          amountMinor: requireInteger(body, 'amountMinor'),
          rewardUnits: optionalInteger(body, 'rewardUnits') ?? 1,
          ...(optionalString(body, 'requestKey') === undefined
            ? {}
            : { requestKey: requireString(body, 'requestKey') }),
        });
        return {
          status: 201,
          body: {
            id: pledge.id,
            campaign_id: pledge.campaignId,
            backer_id: pledge.backerId,
            amount_minor: pledge.amountMinor,
            reward_units: pledge.rewardUnits,
            state: pledge.state,
            created_at: pledge.createdAt.toISOString(),
          },
        };
      });
    }
    return route(`crowdfunding.${action}` as ApiRouteName, async ({ actorId, body }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const campaign = await money.crowdfunding.getCampaign(campaignId);
      if (campaign.creatorId !== actorId) {
        throw new HttpError(404, 'not_found', 'The requested resource was not found.');
      }
      switch (action) {
        case 'activate':
          return {
            status: 200,
            body: campaignView(await money.crowdfunding.activateCampaign(campaignId)),
          };
        case 'close':
          return {
            status: 200,
            body: campaignView(await money.crowdfunding.closeCampaign(campaignId)),
          };
        case 'cancel':
          return {
            status: 200,
            body: campaignView(await money.crowdfunding.cancelCampaign(campaignId)),
          };
        case 'delivery': {
          await money.crowdfunding.confirmDelivery(campaignId, {
            actorId,
            evidence:
              body['evidence'] !== null && typeof body['evidence'] === 'object'
                ? (body['evidence'] as Record<string, unknown>)
                : {},
          });
          return {
            status: 200,
            body: campaignView(await money.crowdfunding.getCampaign(campaignId)),
          };
        }
        case 'release':
          return {
            status: 200,
            body: campaignView(await money.crowdfunding.releaseCampaign(campaignId)),
          };
        case 'refund':
          return {
            status: 200,
            body: campaignView(await money.crowdfunding.refundCampaign(campaignId)),
          };
        default:
          throw new HttpError(404, 'not_found', 'The requested resource was not found.');
      }
    });
  }

  const campaignPath = path.match(/^\/v1\/crowdfunding\/campaigns\/([^/]+)$/);
  if (method === 'GET' && campaignPath?.[1] !== undefined) {
    const campaignId = decodeURIComponent(campaignPath[1]);
    return route('crowdfunding.get', async ({ actorId }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const campaign = await money.crowdfunding.getCampaign(campaignId);
      if (campaign.creatorId !== actorId) {
        throw new HttpError(404, 'not_found', 'The requested resource was not found.');
      }
      return { status: 200, body: campaignView(campaign) };
    });
  }

  const contractPath = path.match(/^\/v1\/crowdfunding\/campaigns\/([^/]+)\/contract$/);
  if (method === 'GET' && contractPath?.[1] !== undefined) {
    const campaignId = decodeURIComponent(contractPath[1]);
    return route('crowdfunding.contract', async ({ actorId }) => {
      if (actorId === undefined) throw new HttpError(401, 'unauthorized', 'Sign in again.');
      const campaign = await money.crowdfunding.getCampaign(campaignId);
      if (campaign.creatorId !== actorId) {
        throw new HttpError(404, 'not_found', 'The requested resource was not found.');
      }
      return { status: 200, body: contractView(await money.crowdfunding.getContract(campaignId)) };
    });
  }

  return undefined;
}

async function ensureOrderOwner(
  orders: OrderService,
  orderId: string,
  actorId: string,
): Promise<Order> {
  const order = await orders.getOrder(orderId);
  if (order.sellerId !== actorId) {
    throw new HttpError(404, 'not_found', 'The requested resource was not found.');
  }
  return order;
}

function errorResponse(error: unknown): {
  status: number;
  code: string;
  detail: string;
  key?: string;
} {
  if (error instanceof HttpError) {
    return { status: error.status, code: error.code, detail: error.message };
  }
  if (error instanceof DomainError) {
    return {
      status: error.httpStatus,
      code: error.code.toLowerCase(),
      detail: error.message,
      key: error.messageKey,
    };
  }
  if (error instanceof SessionError) {
    return { status: error.status, code: error.code, detail: error.message };
  }
  if (error instanceof OtpError) {
    return {
      status: error.status,
      code: error.code,
      detail: error.message,
      key:
        error.code === 'rate_limited' || error.code === 'otp_locked'
          ? 'error.rate_limited'
          : 'error.validation_failed',
    };
  }
  if (error instanceof ProfileError) {
    return { status: error.status, code: error.code, detail: error.message };
  }
  if (error instanceof KycError) {
    return { status: error.status, code: error.code, detail: error.message };
  }
  if (error instanceof LinkNotFoundError) {
    return { status: 404, code: 'not_found', detail: 'The requested resource was not found.' };
  }
  if (error instanceof IdempotencyConflictError) {
    return {
      status: 409,
      code: 'idempotency_conflict',
      detail: 'This idempotency key was already used with a different request.',
    };
  }
  if (error instanceof LinkStateError) {
    return {
      status: 422,
      code: 'link_not_creatable',
      detail:
        error.issues.length > 0
          ? error.issues.map((issue) => `${issue.messageKey}: ${issue.reason}`).join('; ')
          : error.message,
    };
  }
  if (error instanceof LinkValidationError) {
    return {
      status: 400,
      code: 'validation_failed',
      detail: `${error.field}: ${error.message}`,
    };
  }
  return {
    status: 500,
    code: 'internal_error',
    detail: 'Something went wrong. Quote the trace identifier.',
  };
}

/**
 * One request = one active span = one trace id in every log line and in the
 * error report. Bodies, query strings and headers are never logged.
 */
export function createRequestHandler(
  options: ApiRuntimeOptions,
): (request: IncomingMessage, response: ServerResponse) => void {
  return (request, response) => {
    const startedAt = performance.now();
    const method = request.method ?? 'GET';
    const url = new URL(request.url ?? '/', 'http://localhost');
    const origin = request.headers.origin;

    if (
      origin !== undefined &&
      (options.environment === 'local' || options.environment === 'sandbox')
    ) {
      response.setHeader('access-control-allow-origin', origin);
      response.setHeader('vary', 'Origin');
      response.setHeader(
        'access-control-allow-headers',
        'accept-language, authorization, content-type, idempotency-key',
      );
      response.setHeader('access-control-allow-methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    }
    if (method === 'OPTIONS') {
      response.statusCode = 204;
      response.end();
      return;
    }

    void options.tracing
      .startActiveSpan(
        'http.request',
        async (span) => {
          const traceId = span.spanContext().traceId;
          response.setHeader('x-trace-id', traceId);
          response.setHeader('x-environment', options.environment);
          span.setAttribute('http.request.method', method);
          span.setAttribute('url.path', url.pathname);

          const route = matchRoute(request, options, url);

          try {
            if (!route) {
              sendProblem(
                response,
                404,
                traceId,
                'not_found',
                'The requested resource was not found.',
              );
              options.logger.info('http.request.completed', {
                method,
                route: url.pathname,
                status: 404,
                duration_ms: Math.round(performance.now() - startedAt),
              });
              return;
            }

            const body =
              method === 'POST' || method === 'PUT' || method === 'PATCH'
                ? await readJson(request)
                : {};
            let actorId: string | undefined;
            if (route.access.kind === 'seller') {
              actorId = await resolveActor(request, options);
              if (actorId === undefined) {
                throw new HttpError(401, 'unauthorized', 'Sign in again.');
              }
            }

            const result = await route.handle({ request, body, url, actorId });
            sendJson(response, result.status, result.body);
            options.logger.info('http.request.completed', {
              method,
              route: route.name,
              status: result.status,
              duration_ms: Math.round(performance.now() - startedAt),
            });
          } catch (error) {
            const mapped = errorResponse(error);
            if (mapped.status >= 500) {
              options.errorTracker.captureError(error, {
                traceId,
                method,
                route: route?.name ?? url.pathname,
                status: mapped.status,
                environment: options.environment,
              });
              options.logger.error('http.request.failed', {
                method,
                route: route?.name ?? url.pathname,
                status: mapped.status,
                error_code: mapped.code,
                error_message: error instanceof Error ? error.message : String(error),
                duration_ms: Math.round(performance.now() - startedAt),
              });
            } else {
              options.logger.info('http.request.completed', {
                method,
                route: route?.name ?? url.pathname,
                status: mapped.status,
                error_code: mapped.code,
                duration_ms: Math.round(performance.now() - startedAt),
              });
            }
            sendProblem(response, mapped.status, traceId, mapped.code, mapped.detail, mapped.key);
          }
        },
        { 'service.version': options.version },
      )
      .catch((error: unknown) => {
        options.logger.error('http.request.unhandled', {
          error_message: error instanceof Error ? error.message : String(error),
        });
        if (!response.headersSent) {
          sendProblem(
            response,
            500,
            'unknown',
            'internal_error',
            'Something went wrong. Quote the trace identifier.',
          );
        } else {
          response.end();
        }
      });
  };
}

export function createApiServer(options: ApiRuntimeOptions): Server {
  return createServer(createRequestHandler(options));
}
