import { describe, expect, it } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import {
  createConsent,
  fetchConsentsPage,
  fetchPartners,
  revokeConsent,
  startStepUp,
  verifyStepUp,
} from '../src/features/consents/consents-api';
import { fetchPassportStatus, generatePassport } from '../src/features/passport/passport-api';
import { fetchScores } from '../src/features/scores/scores-api';

/**
 * Smoke run against the Prism mock of the whole contract. Skipped unless PRISM_PORT is set:
 *   PRISM_PORT=4026 vitest run test/passport-smoke
 */
const port = process.env['PRISM_PORT'];
const KEY = '018f0f47-6a1e-7c55-9f31-3f0a4f24a901';

describe.skipIf(!port)('passport, scores and consents operations against the mock', () => {
  const client = () =>
    createWasslaClient({ baseUrl: `http://127.0.0.1:${port}`, accessToken: 'x' });

  it('reads the Passport status and generates the PDF', async () => {
    const status = await fetchPassportStatus(client(), 'en');
    expect(status.ok).toBe(true);
    if (status.ok) {
      expect(typeof status.value.weeks_required).toBe('number');
      expect(typeof status.value.readiness_pct).toBe('number');
    }
    const made = await generatePassport(client(), 'en', KEY);
    expect(made.ok).toBe(true);
    if (made.ok) expect(made.value.url).toMatch(/^https:/);
  });

  it('reads both scores with their indicators', async () => {
    const scores = await fetchScores(client(), 'en');
    expect(scores.ok).toBe(true);
    if (scores.ok) {
      expect(scores.value.business_health.indicators.length).toBeGreaterThan(0);
      expect(typeof scores.value.financing_readiness.value).toBe('number');
    }
  });

  it('lists partners and consents, shares with a grant and stops sharing', async () => {
    const partners = await fetchPartners(client(), 'en');
    expect(partners.ok).toBe(true);
    const list = await fetchConsentsPage(client(), 'en');
    expect(list.ok).toBe(true);

    const challenge = await startStepUp(client(), 'en', 'assistant_confirm', KEY);
    expect(challenge.ok).toBe(true);
    const grant = await verifyStepUp(
      client(),
      'en',
      { challenge_id: '018f1a00-0000-7000-8000-000000000001', proof: '482913' },
      KEY,
    );
    expect(grant.ok).toBe(true);

    const consent = await createConsent(
      client(),
      'en',
      {
        partner_id: '018f1a00-0000-7000-8000-000000000841',
        fields: ['PASSPORT'],
        duration_days: '30',
      },
      grant.ok ? grant.value : 'x',
      KEY,
    );
    expect(consent.ok).toBe(true);
    const revoked = await revokeConsent(
      client(),
      'en',
      '018f1a00-0000-7000-8000-000000000851',
      KEY,
    );
    expect(revoked.ok).toBe(true);
  });
});
