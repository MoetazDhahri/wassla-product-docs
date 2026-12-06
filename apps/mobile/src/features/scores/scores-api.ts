import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { ResourceResult } from '../../lib/useResource';
import { failureFor, offlineFailure } from '../passport/api-failure';

export type Scores = components['schemas']['Scores'];
export type Score = components['schemas']['Score'];
export type ScoreIndicator = components['schemas']['ScoreIndicator'];

/** The two score ids used in routes (`/scores/[indicator]`). */
export const SCORE_IDS = ['business_health', 'financing_readiness'] as const;
export type ScoreId = (typeof SCORE_IDS)[number];

export function isScoreId(value: unknown): value is ScoreId {
  return typeof value === 'string' && (SCORE_IDS as readonly string[]).includes(value);
}

/** GET /v1/scores. */
export async function fetchScores(client: ApiClient, lang: Lang): Promise<ResourceResult<Scores>> {
  try {
    const { data, error, response } = await client.GET('/v1/scores', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failureFor(error, response.status, 'passport.common.error.generic');
  } catch {
    return offlineFailure('passport.common.error.offline');
  }
}
