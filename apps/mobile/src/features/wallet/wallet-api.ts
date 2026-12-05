import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { PageResult } from '../../lib/usePaged';

export type Wallet = components['schemas']['Wallet'];
export type WalletBalance = components['schemas']['WalletBalance'];
export type WalletNotice = components['schemas']['WalletNotice'];
export type WalletEntry = components['schemas']['WalletEntry'];
export type WalletEntryKind = components['schemas']['WalletEntryKind'];
export type AutoPayout = components['schemas']['AutoPayout'];
export type Topup = components['schemas']['Topup'];
export type FxQuote = components['schemas']['FxQuote'];
export type FxDirection = components['schemas']['FxDirection'];
export type Conversion = components['schemas']['Conversion'];
export type Payout = components['schemas']['Payout'];
export type PayoutAccount = components['schemas']['PayoutAccount'];
export type StepUpChallenge = components['schemas']['StepUpChallenge'];
export type StepUpPurpose = components['schemas']['StepUpPurpose'];
export type Currency = components['schemas']['Currency'];
export type SellerProfile = components['schemas']['SellerProfile'];

export const WALLET_PAGE_SIZE = 25;

/** Why a call did not work, in the words the screen shows. Never carries personal data. */
export interface ApiFailure {
  ok: false;
  messageKey: MessageKey;
  /** The contract's `code`, or null when the network failed. */
  code: string | null;
  unauthenticated: boolean;
  stepUpRequired: boolean;
  offline: boolean;
}

export type ApiResult<T> = { ok: true; value: T } | ApiFailure;

/** Problem codes with copy of their own that says what happened to the money. */
const CODE_KEY: Record<string, MessageKey> = {
  wallet_frozen: 'wallet.error.wallet_frozen',
  kyc_level_required: 'wallet.error.kyc_level_required',
  insufficient_balance: 'wallet.error.insufficient_balance',
  quote_expired: 'wallet.error.quote_expired',
  amount_below_minimum: 'wallet.error.amount_below_minimum',
  otp_invalid: 'wallet.error.otp_invalid',
  limit_exceeded: 'wallet.error.limit_exceeded',
  rate_limited: 'wallet.error.rate_limited',
  partner_unavailable: 'wallet.error.partner_unavailable',
  step_up_required: 'wallet.error.step_up_required',
};

/** Turns a failed response into an `ApiFailure`. `fallback` is the action's own generic copy. */
export function failureFrom(error: unknown, status: number, fallback: MessageKey): ApiFailure {
  const code = isProblem(error) ? error.code : null;
  const base = { code, unauthenticated: false, stepUpRequired: false, offline: false };
  if (code === 'step_up_required') {
    return {
      ok: false,
      ...base,
      stepUpRequired: true,
      messageKey: 'wallet.error.step_up_required',
    };
  }
  if (status === 401 || code === 'unauthenticated') {
    return { ok: false, ...base, unauthenticated: true, messageKey: 'error.unauthenticated' };
  }
  const known = code ? CODE_KEY[code] : undefined;
  return { ok: false, ...base, messageKey: known ?? fallback };
}

export function offlineFailure(offlineKey: MessageKey): ApiFailure {
  return {
    ok: false,
    code: null,
    unauthenticated: false,
    stepUpRequired: false,
    offline: true,
    messageKey: offlineKey,
  };
}

/** True when withdrawals are paused (a freeze or a reconciliation, BR-WAL-10). */
export function withdrawalsFrozen(notices: readonly WalletNotice[]): boolean {
  return notices.some((n) => n.scope === 'withdrawals');
}

const header = (lang: Lang) => ({ 'Accept-Language': lang });

/** GET /v1/wallet. */
export async function fetchWallet(client: ApiClient, lang: Lang): Promise<ApiResult<Wallet>> {
  try {
    const { data, error, response } = await client.GET('/v1/wallet', {
      params: { header: header(lang) },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.error.load');
  } catch {
    return offlineFailure('wallet.error.offline');
  }
}

export interface WalletEntryQuery {
  currency?: Currency;
  kind?: WalletEntryKind;
  from?: string;
  to?: string;
  limit?: number;
}

/** GET /v1/wallet/transactions, one page. */
export async function fetchWalletEntries(
  client: ApiClient,
  lang: Lang,
  query: WalletEntryQuery,
  cursor?: string,
): Promise<PageResult<WalletEntry> & { offline?: boolean }> {
  try {
    const { data, error, response } = await client.GET('/v1/wallet/transactions', {
      params: {
        query: {
          limit: query.limit ?? WALLET_PAGE_SIZE,
          ...(query.currency ? { currency: query.currency } : {}),
          ...(query.kind ? { kind: query.kind } : {}),
          ...(query.from ? { from: query.from } : {}),
          ...(query.to ? { to: query.to } : {}),
          ...(cursor ? { cursor } : {}),
        },
        header: header(lang),
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return failureFrom(error, response.status, 'wallet.history.error.generic');
  } catch {
    return offlineFailure('wallet.history.error.offline');
  }
}

/** GET /v1/kyc/payout-accounts. */
export async function fetchPayoutAccounts(
  client: ApiClient,
  lang: Lang,
): Promise<ApiResult<PayoutAccount[]>> {
  try {
    const { data, error, response } = await client.GET('/v1/kyc/payout-accounts', {
      params: { header: header(lang) },
    });
    if (data) return { ok: true, value: data.items };
    return failureFrom(error, response.status, 'wallet.error.load');
  } catch {
    return offlineFailure('wallet.error.offline');
  }
}

/** GET /v1/payouts/{id}. */
export async function fetchPayout(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<ApiResult<Payout>> {
  try {
    const { data, error, response } = await client.GET('/v1/payouts/{id}', {
      params: { path: { id }, header: header(lang) },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.receipt.error.load');
  } catch {
    return offlineFailure('wallet.receipt.error.offline');
  }
}

/** GET /v1/wallet/topups/{id}. */
export async function fetchTopup(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<ApiResult<Topup>> {
  try {
    const { data, error, response } = await client.GET('/v1/wallet/topups/{id}', {
      params: { path: { id }, header: header(lang) },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.topup.error.status');
  } catch {
    return offlineFailure('wallet.topup.error.statusOffline');
  }
}

/** GET /v1/me, for the receive currency. */
export async function fetchSellerProfile(client: ApiClient): Promise<ApiResult<SellerProfile>> {
  try {
    const { data, error, response } = await client.GET('/v1/me', {});
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.error.load');
  } catch {
    return offlineFailure('wallet.error.offline');
  }
}

/** PATCH /v1/me with the receive currency only. */
export async function saveReceiveCurrency(
  client: ApiClient,
  currency: Currency,
  idempotencyKey: string,
): Promise<ApiResult<SellerProfile>> {
  try {
    const { data, error, response } = await client.PATCH('/v1/me', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { currency },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.payoutSettings.error.save');
  } catch {
    return offlineFailure('wallet.payoutSettings.error.saveOffline');
  }
}

/** POST /v1/auth/step-up/challenge. */
export async function startStepUp(
  client: ApiClient,
  lang: Lang,
  purpose: StepUpPurpose,
  idempotencyKey: string,
): Promise<ApiResult<StepUpChallenge>> {
  try {
    const { data, error, response } = await client.POST('/v1/auth/step-up/challenge', {
      params: { header: { 'Idempotency-Key': idempotencyKey, ...header(lang) } },
      body: { purpose },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.stepUp.error.start');
  } catch {
    return offlineFailure('wallet.stepUp.error.offline');
  }
}

/** POST /v1/auth/step-up/verify. The proof is a secret and is never logged or kept. */
export async function verifyStepUp(
  client: ApiClient,
  lang: Lang,
  body: { challenge_id: string; method: 'biometric' | 'otp'; proof: string },
  idempotencyKey: string,
): Promise<ApiResult<components['schemas']['StepUpGrant']>> {
  try {
    const { data, error, response } = await client.POST('/v1/auth/step-up/verify', {
      params: { header: { 'Idempotency-Key': idempotencyKey, ...header(lang) } },
      body,
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.stepUp.error.verify');
  } catch {
    return offlineFailure('wallet.stepUp.error.offline');
  }
}

/** POST /v1/wallet/topups (needs a `wallet_topup` grant). */
export async function createTopup(
  client: ApiClient,
  lang: Lang,
  body: { currency: Currency; expected_amount_minor?: number | null },
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<Topup>> {
  try {
    const { data, error, response } = await client.POST('/v1/wallet/topups', {
      params: {
        header: { 'Idempotency-Key': idempotencyKey, 'X-Step-Up-Grant': grant, ...header(lang) },
      },
      body,
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.topup.error.create');
  } catch {
    return offlineFailure('wallet.topup.error.createOffline');
  }
}

/** POST /v1/wallet/fx-quotes. */
export async function createFxQuote(
  client: ApiClient,
  lang: Lang,
  body: { direction: FxDirection; source_minor: number },
  idempotencyKey: string,
): Promise<ApiResult<FxQuote>> {
  try {
    const { data, error, response } = await client.POST('/v1/wallet/fx-quotes', {
      params: { header: { 'Idempotency-Key': idempotencyKey, ...header(lang) } },
      body,
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.convert.error.quote');
  } catch {
    return offlineFailure('wallet.convert.error.quoteOffline');
  }
}

/** POST /v1/wallet/conversions (needs a `wallet_conversion` grant). */
export async function createConversion(
  client: ApiClient,
  lang: Lang,
  quoteId: string,
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<Conversion>> {
  try {
    const { data, error, response } = await client.POST('/v1/wallet/conversions', {
      params: {
        header: { 'Idempotency-Key': idempotencyKey, 'X-Step-Up-Grant': grant, ...header(lang) },
      },
      body: { quote_id: quoteId },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.convert.error.convert');
  } catch {
    return offlineFailure('wallet.convert.error.convertOffline');
  }
}

/** POST /v1/payouts (needs a `wallet_payout` grant). */
export async function createPayout(
  client: ApiClient,
  lang: Lang,
  body: { payout_account_id: string; amount_minor: number; currency: Currency },
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<Payout>> {
  try {
    const { data, error, response } = await client.POST('/v1/payouts', {
      params: {
        header: { 'Idempotency-Key': idempotencyKey, 'X-Step-Up-Grant': grant, ...header(lang) },
      },
      body,
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.withdraw.error.create');
  } catch {
    return offlineFailure('wallet.withdraw.error.createOffline');
  }
}

/** PUT /v1/wallet/auto-payout (needs a `wallet_auto_payout` grant). */
export async function putAutoPayout(
  client: ApiClient,
  lang: Lang,
  body: {
    enabled: boolean;
    currency: Currency;
    threshold_minor: number;
    payout_account_id: string;
  },
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<AutoPayout>> {
  try {
    const { data, error, response } = await client.PUT('/v1/wallet/auto-payout', {
      params: {
        header: { 'Idempotency-Key': idempotencyKey, 'X-Step-Up-Grant': grant, ...header(lang) },
      },
      body,
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'wallet.payoutSettings.error.save');
  } catch {
    return offlineFailure('wallet.payoutSettings.error.saveOffline');
  }
}
