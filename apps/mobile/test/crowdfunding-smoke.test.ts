import { describe, expect, it } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import {
  activateCampaign,
  createCampaign,
  fetchCampaigns,
  fetchContract,
} from '../src/features/crowdfunding/campaign-api';
import {
  createPledge,
  fetchBackerPledge,
  fetchPublicCampaign,
} from '../src/features/crowdfunding/public-api';

/**
 * Smoke run against the Prism mock that serves every operation. Skipped unless
 * WASSLA_SMOKE_PORT is set: `WASSLA_SMOKE_PORT=4028 vitest run test/crowdfunding-smoke`.
 */
const port = process.env['WASSLA_SMOKE_PORT'];
const id = '018f1a00-0000-7000-8000-000000000501';

describe.skipIf(!port)('crowdfunding against the Prism mock', () => {
  const client = () =>
    createWasslaClient({ baseUrl: `http://127.0.0.1:${port}`, accessToken: 'x' });

  it('reads and writes the seller operations', async () => {
    const list = await fetchCampaigns(client(), { lang: 'en' });
    expect(list.ok && list.items[0]?.title).toBe('Atelier loom');
    const created = await createCampaign(
      client(),
      {
        title: 'Atelier loom',
        description: 'A second loom for the atelier.',
        reward_description: 'One handwoven scarf per 40 EUR',
        goal_minor: 200000,
        deadline: '2027-01-15T22:59:59Z',
      },
      'smoke-key-0001',
      'en',
    );
    expect(created.ok && created.campaign.state).toBe('DRAFT');
    const active = await activateCampaign(client(), id, 'smoke-key-0002', 'en');
    expect(active.ok && active.campaign.fee_bps).toBe(400);
    const contract = await fetchContract(client(), id, 'en');
    expect(contract.ok && contract.contract.net_minor).toBe(81600);
    expect(contract.ok && contract.events.length).toBeGreaterThan(0);
  });

  it('reads and writes the public operations', async () => {
    const pub = await fetchPublicCampaign(client(), id, 'en');
    expect(pub.ok && pub.campaign.seller.display_name).toBe('Hamdi');
    const pledge = await createPledge(
      client(),
      id,
      {
        backer_email: 'lea@example.fr',
        backer_name: 'Lea Martin',
        amount_minor: 4000,
        reward_units: 1,
        accept_terms: true,
      },
      'https://wassla.example/c/x/pledge',
      'smoke-key-0003',
      'en',
    );
    expect(pledge.ok && pledge.created.payment_session.redirect_url).toContain('https://');
    const backer = await fetchBackerPledge(
      client(),
      pledge.ok ? pledge.created.pledge.id : id,
      'en',
    );
    expect(backer.ok && backer.pledge.state).toBe('PLEDGED');
  });
});
