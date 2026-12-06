import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { PageResult } from '../../lib/usePaged';
import { failureFrom, offlineFailure, type ApiResult } from './api-result';

export type Card = components['schemas']['Card'];
export type CardState = components['schemas']['CardState'];
export type CardTransaction = components['schemas']['CardTransaction'];
export type CardEligibility = components['schemas']['CardEligibility'];
export type CardSecretSession = components['schemas']['CardSecretSession'];
export type ThreeDsChallenge = components['schemas']['ThreeDsChallenge'];
export type StepUpPurpose = components['schemas']['StepUpPurpose'];
export type StepUpChallenge = components['schemas']['StepUpChallenge'];
export type StepUpGrant = components['schemas']['StepUpGrant'];
type Currency = components['schemas']['Currency'];

export const CARD_TX_PAGE_SIZE = 10;

/** GET /v1/cards: the seller's cards, masked (at most one per currency). */
export async function fetchCards(client: ApiClient, lang: Lang): Promise<ApiResult<Card[]>> {
  try {
    const { data, error, response } = await client.GET('/v1/cards', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.items };
    return failureFrom(error, response.status, 'cards.error.load');
  } catch {
    return offlineFailure('cards.error.offline');
  }
}

/** GET /v1/card-eligibility: can the seller get a card in this currency, and if not, why. */
export async function fetchEligibility(
  client: ApiClient,
  lang: Lang,
  currency: Currency,
): Promise<ApiResult<CardEligibility>> {
  try {
    const { data, error, response } = await client.GET('/v1/card-eligibility', {
      params: { query: { currency }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.error.load');
  } catch {
    return offlineFailure('cards.error.offline');
  }
}

/** POST /v1/cards. Needs a step-up grant for `card_issue`. */
export async function requestCard(
  client: ApiClient,
  lang: Lang,
  body: { currency: Currency; termsVersion: string },
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<Card>> {
  try {
    const { data, error, response } = await client.POST('/v1/cards', {
      params: {
        header: {
          'Idempotency-Key': idempotencyKey,
          'X-Step-Up-Grant': grant,
          'Accept-Language': lang,
        },
      },
      body: { currency: body.currency, accepted_terms_version: body.termsVersion },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.issue.error.generic');
  } catch {
    return offlineFailure('cards.issue.error.offline');
  }
}

/** POST /v1/cards/{id}/freeze or /unfreeze. Instant; no step-up (BR-CRD-04). */
export async function setCardFrozen(
  client: ApiClient,
  lang: Lang,
  cardId: string,
  frozen: boolean,
  idempotencyKey: string,
): Promise<ApiResult<Card>> {
  const params = {
    path: { id: cardId },
    header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
  };
  try {
    const { data, error, response } = frozen
      ? await client.POST('/v1/cards/{id}/freeze', { params })
      : await client.POST('/v1/cards/{id}/unfreeze', { params });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.freeze.error.generic');
  } catch {
    return offlineFailure('cards.freeze.error.offline');
  }
}

/** GET /v1/cards/{id}/transactions, one page, newest first. */
export async function fetchCardTransactions(
  client: ApiClient,
  lang: Lang,
  cardId: string,
  cursor?: string,
): Promise<PageResult<CardTransaction>> {
  try {
    const { data, error, response } = await client.GET('/v1/cards/{id}/transactions', {
      params: {
        path: { id: cardId },
        query: { limit: CARD_TX_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
        header: { 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return failureFrom(error, response.status, 'cards.tx.error.load');
  } catch {
    return offlineFailure('cards.tx.error.offline');
  }
}

/**
 * POST /v1/cards/{id}/secret-session. Needs a step-up grant for `card_secret`. The answer is the
 * partner's secure widget for 60 seconds; Wassla never receives the number (BR-CRD-05). The caller
 * must not keep the answer after the display window.
 */
export async function openSecretSession(
  client: ApiClient,
  lang: Lang,
  cardId: string,
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<CardSecretSession>> {
  try {
    const { data, error, response } = await client.POST('/v1/cards/{id}/secret-session', {
      params: {
        path: { id: cardId },
        header: {
          'Idempotency-Key': idempotencyKey,
          'X-Step-Up-Grant': grant,
          'Accept-Language': lang,
        },
      },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.details.error.generic');
  } catch {
    return offlineFailure('cards.details.error.offline');
  }
}

/** GET /v1/card-challenges/{id}: what the seller is asked to approve. */
export async function fetchChallenge(
  client: ApiClient,
  lang: Lang,
  challengeId: string,
): Promise<ApiResult<ThreeDsChallenge>> {
  try {
    const { data, error, response } = await client.GET('/v1/card-challenges/{challenge_id}', {
      params: { path: { challenge_id: challengeId }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(
      error,
      response.status,
      response.status === 404 ? 'cards.approve.error.notFound' : 'cards.approve.error.load',
    );
  } catch {
    return offlineFailure('cards.approve.error.offline');
  }
}

/**
 * POST /v1/card-challenges/{id}/decision. Approving needs a step-up grant for `card_3ds`; refusing
 * works without one. A 409 means the challenge expired or was already decided.
 */
export async function decideChallenge(
  client: ApiClient,
  lang: Lang,
  challengeId: string,
  decision: 'approve' | 'refuse',
  idempotencyKey: string,
  grant?: string,
): Promise<ApiResult<void>> {
  try {
    const { error, response } = await client.POST('/v1/card-challenges/{challenge_id}/decision', {
      params: {
        path: { challenge_id: challengeId },
        // The typed contract lists the grant as required; refusing is accepted without one, so the
        // header is left out rather than sent empty.
        header: {
          'Idempotency-Key': idempotencyKey,
          'Accept-Language': lang,
          ...(grant ? { 'X-Step-Up-Grant': grant } : {}),
        } as { 'Idempotency-Key': string; 'X-Step-Up-Grant': string; 'Accept-Language': Lang },
      },
      body: { decision },
    });
    if (response.ok) return { ok: true, value: undefined };
    return failureFrom(
      error,
      response.status,
      decision === 'approve' ? 'cards.approve.error.approve' : 'cards.approve.error.refuse',
    );
  } catch {
    return offlineFailure('cards.approve.error.offline');
  }
}

/** POST /v1/auth/step-up/challenge: ways the seller can prove presence now. */
export async function startStepUp(
  client: ApiClient,
  lang: Lang,
  purpose: StepUpPurpose,
  idempotencyKey: string,
): Promise<ApiResult<StepUpChallenge>> {
  try {
    const { data, error, response } = await client.POST('/v1/auth/step-up/challenge', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { purpose },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.stepUp.error.start');
  } catch {
    return offlineFailure('cards.stepUp.error.offline');
  }
}

/** POST /v1/auth/step-up/verify: the 5-minute grant. The proof is never stored or logged. */
export async function verifyStepUp(
  client: ApiClient,
  lang: Lang,
  body: { challengeId: string; method: 'biometric' | 'otp'; proof: string },
  idempotencyKey: string,
): Promise<ApiResult<StepUpGrant>> {
  try {
    const { data, error, response } = await client.POST('/v1/auth/step-up/verify', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { challenge_id: body.challengeId, method: body.method, proof: body.proof },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.stepUp.error.verify');
  } catch {
    return offlineFailure('cards.stepUp.error.offline');
  }
}

/** PUT /v1/cards/{id}/limits. The server clamps to the level ceiling. */
export async function updateCardLimits(
  client: ApiClient,
  lang: Lang,
  cardId: string,
  limits: { per_transaction_minor: number; per_month_minor: number },
  idempotencyKey: string,
): Promise<ApiResult<Card>> {
  try {
    const { data, error, response } = await client.PUT('/v1/cards/{id}/limits', {
      params: {
        path: { id: cardId },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
      body: limits,
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.limits.error.generic');
  } catch {
    return offlineFailure('cards.limits.error.offline');
  }
}

/** POST /v1/cards/{id}/replace. Needs a step-up grant for `card_replace`. */
export async function replaceCard(
  client: ApiClient,
  lang: Lang,
  cardId: string,
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<Card>> {
  try {
    const { data, error, response } = await client.POST('/v1/cards/{id}/replace', {
      params: {
        path: { id: cardId },
        header: {
          'Idempotency-Key': idempotencyKey,
          'X-Step-Up-Grant': grant,
          'Accept-Language': lang,
        },
      },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.replace.error.generic');
  } catch {
    return offlineFailure('cards.replace.error.offline');
  }
}

/** POST /v1/cards/{id}/terminate. Needs a step-up grant for `card_terminate`. */
export async function terminateCard(
  client: ApiClient,
  lang: Lang,
  cardId: string,
  grant: string,
  idempotencyKey: string,
): Promise<ApiResult<Card>> {
  try {
    const { data, error, response } = await client.POST('/v1/cards/{id}/terminate', {
      params: {
        path: { id: cardId },
        header: {
          'Idempotency-Key': idempotencyKey,
          'X-Step-Up-Grant': grant,
          'Accept-Language': lang,
        },
      },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.close.error.generic');
  } catch {
    return offlineFailure('cards.close.error.offline');
  }
}
