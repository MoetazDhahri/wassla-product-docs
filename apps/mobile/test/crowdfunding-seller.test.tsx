import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CampaignContractScreen } from '../src/features/crowdfunding/CampaignContractScreen';
import { CampaignDetailScreen } from '../src/features/crowdfunding/CampaignDetailScreen';
import { CampaignsScreen } from '../src/features/crowdfunding/CampaignsScreen';
import { CreateCampaignScreen } from '../src/features/crowdfunding/CreateCampaignScreen';
import {
  CAMPAIGN_ID,
  EVENTS,
  NOW,
  api,
  calls,
  campaign,
  contract,
  json,
  mountSeller,
  problem,
  text,
} from './crowdfunding-harness';

afterEach(cleanup);

const PATH = `/v1/campaigns/${CAMPAIGN_ID}`;
const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

describe('CampaignsScreen', () => {
  it('lists campaigns with state, goal, percent in words, backers and days left', async () => {
    const fetchMock = api({
      'GET /v1/campaigns': () => json({ items: [campaign()], next_cursor: null }),
    });
    mountSeller(<CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} now={NOW} />, fetchMock);
    expect(screen.getByTestId('campaigns-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByText('Atelier loom')).toBeTruthy());
    const row = text(`campaign-${CAMPAIGN_ID}`);
    expect(row).toContain('€850.00 raised of €2,000.00');
    expect(row).toContain('42 percent of the goal');
    expect(row).toContain('17 backers');
    expect(row).toContain('41 days left');
    expect(text(`state-${CAMPAIGN_ID}`)).toContain('Open for pledges');
    const [request] = calls(fetchMock, 'GET', '/v1/campaigns');
    expect(new URL(request?.url ?? '').searchParams.get('limit')).toBe('25');
  });

  it('opens a campaign and offers a new one', async () => {
    const onOpen = vi.fn();
    const onCreate = vi.fn();
    const fetchMock = api({
      'GET /v1/campaigns': () => json({ items: [campaign()], next_cursor: null }),
    });
    mountSeller(<CampaignsScreen onOpen={onOpen} onCreate={onCreate} now={NOW} />, fetchMock);
    await waitFor(() => expect(screen.getByText('Atelier loom')).toBeTruthy());
    fireEvent.click(screen.getByTestId(`campaign-${CAMPAIGN_ID}`));
    expect(onOpen).toHaveBeenCalledWith(CAMPAIGN_ID);
    fireEvent.click(screen.getByTestId('new-campaign'));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it('explains an empty list', async () => {
    const fetchMock = api({ 'GET /v1/campaigns': () => json({ items: [], next_cursor: null }) });
    mountSeller(<CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('campaigns-empty')).toBeTruthy());
    expect(text('campaigns-empty')).toContain('No campaigns yet');
    expect(text('campaigns-empty')).toContain('every backer is refunded');
  });

  it('shows an error and retries', async () => {
    let attempts = 0;
    const fetchMock = api({
      'GET /v1/campaigns': () =>
        ++attempts === 1 ? problem(500, 'internal_error') : json({ items: [campaign()] }),
    });
    mountSeller(<CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} now={NOW} />, fetchMock);
    await waitFor(() => expect(text('campaigns-error')).toContain('Nothing was changed'));
    fireEvent.click(screen.getByTestId('retry-campaigns'));
    await waitFor(() => expect(screen.getByText('Atelier loom')).toBeTruthy());
  });

  it('says so when offline instead of spinning', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('network');
    });
    mountSeller(<CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} />, fetchMock);
    await waitFor(() => expect(text('campaigns-error')).toContain('No internet'));
    expect(screen.queryByTestId('campaigns-loading')).toBeNull();
  });

  it('loads the next page on request', async () => {
    const second = campaign({ id: '018f1a00-0000-7000-8000-000000000502', title: 'Second loom' });
    let page = 0;
    const fetchMock = api({
      'GET /v1/campaigns': () =>
        ++page === 1
          ? json({ items: [campaign()], next_cursor: 'c2' })
          : json({ items: [second], next_cursor: null }),
    });
    mountSeller(<CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} now={NOW} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('more-campaigns')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-campaigns'));
    await waitFor(() => expect(screen.getByText('Second loom')).toBeTruthy());
    expect(
      new URL(calls(fetchMock, 'GET', '/v1/campaigns')[1]?.url ?? '').searchParams.get('cursor'),
    ).toBe('c2');
  });

  it('reads in French and in darija', async () => {
    const fetchMock = api({
      'GET /v1/campaigns': () => json({ items: [campaign()], next_cursor: null }),
    });
    mountSeller(<CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} now={NOW} />, fetchMock, 'fr');
    await waitFor(() => expect(screen.getByText('Cagnottes')).toBeTruthy());
    expect(text(`campaign-${CAMPAIGN_ID}`)).toContain('42 pour cent de l’objectif');
    cleanup();
    mountSeller(
      <CampaignsScreen onOpen={vi.fn()} onCreate={vi.fn()} now={NOW} />,
      fetchMock,
      'ar-TN',
    );
    await waitFor(() => expect(screen.getByText('الحملات')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('CreateCampaignScreen', () => {
  function fill() {
    type('field-title', 'Atelier loom');
    type('field-story', 'A second loom for the atelier.');
    type('field-goal', '2000');
    type('field-deadline', '2027-01-15');
    type('field-reward', 'One handwoven scarf per 40 EUR');
  }

  it('shows what you receive from the domain fee rule', () => {
    mountSeller(<CreateCampaignScreen onCreated={vi.fn()} now={NOW} />, api({}));
    type('field-goal', '2000');
    // 4% of 2000.00 is 80.00
    expect(text('amounts-preview')).toContain('€80.00');
    expect(text('preview-net')).toContain('€1,920.00');
  });

  it('pre-fills a 30-day deadline and lets the chips change it', () => {
    mountSeller(<CreateCampaignScreen onCreated={vi.fn()} now={NOW} />, api({}));
    expect((screen.getByTestId('field-deadline') as HTMLInputElement).value).toBe('2027-01-05');
    fireEvent.click(screen.getByTestId('deadline-shortcut-14'));
    expect((screen.getByTestId('field-deadline') as HTMLInputElement).value).toBe('2026-12-20');
  });

  it('sends the contract body with an Idempotency-Key and hands the draft to the route', async () => {
    const onCreated = vi.fn();
    const fetchMock = api({
      'POST /v1/campaigns': () => json(campaign({ state: 'DRAFT', pledged_minor: 0 }), 201),
    });
    mountSeller(<CreateCampaignScreen onCreated={onCreated} now={NOW} />, fetchMock);
    fill();
    fireEvent.click(screen.getByTestId('create-campaign'));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    const [request] = calls(fetchMock, 'POST', '/v1/campaigns');
    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(request?.headers.get('Accept-Language')).toBe('en');
    expect(await request?.clone().json()).toEqual({
      title: 'Atelier loom',
      description: 'A second loom for the atelier.',
      reward_description: 'One handwoven scarf per 40 EUR',
      goal_minor: 200000,
      deadline: '2027-01-15T22:59:59Z',
    });
  });

  it('reuses the Idempotency-Key when the same form is sent again after a failure', async () => {
    let attempts = 0;
    const fetchMock = api({
      'POST /v1/campaigns': () =>
        ++attempts === 1 ? problem(500, 'internal_error') : json(campaign({ state: 'DRAFT' }), 201),
    });
    const onCreated = vi.fn();
    mountSeller(<CreateCampaignScreen onCreated={onCreated} now={NOW} />, fetchMock);
    fill();
    fireEvent.click(screen.getByTestId('create-campaign'));
    await waitFor(() => expect(text('submit-error')).toContain('Nothing was charged'));
    fireEvent.click(screen.getByTestId('create-campaign'));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    const keys = calls(fetchMock, 'POST', '/v1/campaigns').map((r) =>
      r.headers.get('Idempotency-Key'),
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('checks fields on blur and clears the message as soon as the value is valid', () => {
    mountSeller(<CreateCampaignScreen onCreated={vi.fn()} now={NOW} />, api({}));
    type('field-goal', '5');
    fireEvent.blur(screen.getByTestId('field-goal'));
    expect(screen.getByText('The goal must be at least €10.00.')).toBeTruthy();
    type('field-goal', '500');
    expect(screen.queryByText('The goal must be at least €10.00.')).toBeNull();
  });

  it('refuses a past deadline, a bad date and an empty form without calling the API', () => {
    const fetchMock = api({});
    mountSeller(<CreateCampaignScreen onCreated={vi.fn()} now={NOW} />, fetchMock);
    fireEvent.click(screen.getByTestId('create-campaign'));
    expect(screen.getByText('Enter a title.')).toBeTruthy();
    expect(screen.getByText('Describe what each backer receives.')).toBeTruthy();
    type('field-deadline', '2026-12-01');
    fireEvent.blur(screen.getByTestId('field-deadline'));
    expect(screen.getByText('Choose a date after today.')).toBeTruthy();
    type('field-deadline', '2027-02-31');
    fireEvent.blur(screen.getByTestId('field-deadline'));
    expect(screen.getByText('Enter a date like 2027-01-15.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says nothing was created when offline', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('network');
    });
    mountSeller(<CreateCampaignScreen onCreated={vi.fn()} now={NOW} />, fetchMock);
    fill();
    fireEvent.click(screen.getByTestId('create-campaign'));
    await waitFor(() => expect(text('submit-error')).toContain('was not created'));
  });

  it('uploads the cover photo for the campaign_cover purpose and says it is not shown yet', async () => {
    const fetchMock = api({
      'POST /v1/uploads/intents': () =>
        json(
          {
            upload_id: '018f1a00-0000-7000-8000-000000000a01',
            upload_url: 'https://storage.example/u/1',
            headers: {},
            expires_at: '2026-12-06T11:00:00Z',
          },
          201,
        ),
    });
    const pickPhoto = vi.fn(async () => ({
      body: new Blob(['x'], { type: 'image/png' }),
      contentType: 'image/png',
      sizeBytes: 1000,
    }));
    const put = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        await put();
        return new Response(null, { status: init?.method === 'PUT' ? 200 : 404 });
      }),
    );
    mountSeller(
      <CreateCampaignScreen onCreated={vi.fn()} pickPhoto={pickPhoto} now={NOW} />,
      fetchMock,
    );
    fireEvent.click(screen.getByTestId('pick-cover'));
    await waitFor(() => expect(screen.getByTestId('cover-done')).toBeTruthy());
    const [request] = calls(fetchMock, 'POST', '/v1/uploads/intents');
    expect(await request?.clone().json()).toMatchObject({
      purpose: 'campaign_cover',
      content_type: 'image/png',
    });
    expect(screen.getByText(/do not show cover photos yet/)).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe('CampaignDetailScreen', () => {
  const mountDetail = (
    fetchMock: ReturnType<typeof vi.fn>,
    props: Partial<Parameters<typeof CampaignDetailScreen>[0]> = {},
    lang: 'en' | 'fr' | 'ar-TN' = 'en',
  ) =>
    mountSeller(
      <CampaignDetailScreen
        campaignId={CAMPAIGN_ID}
        onBack={vi.fn()}
        onOpenContract={vi.fn()}
        now={NOW}
        {...props}
      />,
      fetchMock,
      lang,
    );

  it('shows goal, raised, percent in words, backers, days left, state and the share link', async () => {
    mountDetail(api({ [`GET ${PATH}`]: () => json(campaign()) }));
    await waitFor(() => expect(screen.getByTestId('campaign-title')).toBeTruthy());
    expect(text('campaign-state')).toContain('Open for pledges');
    expect(text('progress-raised')).toBe('€850.00 raised of €2,000.00');
    expect(text('progress-percent')).toBe('42 percent of the goal');
    expect(text('progress-backers')).toBe('17 backers');
    expect(text('progress-days')).toBe('41 days left');
    expect(screen.getByTestId('progress-bar').getAttribute('aria-valuenow')).toBe('42');
    expect(text('campaign-share-url')).toMatch(new RegExp(`/c/${CAMPAIGN_ID}$`));
  });

  it('hands the share link to the platform', async () => {
    const onShare = vi.fn();
    mountDetail(api({ [`GET ${PATH}`]: () => json(campaign()) }), { onShare });
    await waitFor(() => expect(screen.getByTestId('share-campaign')).toBeTruthy());
    fireEvent.click(screen.getByTestId('share-campaign'));
    expect(onShare).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/c/${CAMPAIGN_ID}$`)));
  });

  it('shows an error with retry and an offline message', async () => {
    let attempts = 0;
    mountDetail(
      api({
        [`GET ${PATH}`]: () =>
          ++attempts === 1 ? problem(500, 'internal_error') : json(campaign()),
      }),
    );
    await waitFor(() => expect(text('campaign-error')).toContain('Nothing was changed'));
    fireEvent.click(screen.getByTestId('retry-campaign'));
    await waitFor(() => expect(screen.getByTestId('campaign-title')).toBeTruthy());
    cleanup();
    mountDetail(
      vi.fn(async () => {
        throw new TypeError('network');
      }),
    );
    await waitFor(() => expect(text('campaign-error')).toContain('No internet'));
  });

  it('opens a draft for pledges with an Idempotency-Key', async () => {
    const fetchMock = api({
      [`GET ${PATH}`]: () => json(campaign({ state: 'DRAFT', pledged_minor: 0, backer_count: 0 })),
      [`POST ${PATH}/activate`]: () => json(campaign({ pledged_minor: 0, backer_count: 0 })),
    });
    mountDetail(fetchMock);
    await waitFor(() => expect(screen.getByTestId('publish-campaign')).toBeTruthy());
    expect(screen.getByTestId('share-draft-note')).toBeTruthy();
    fireEvent.click(screen.getByTestId('publish-campaign'));
    await waitFor(() => expect(text('campaign-state')).toContain('Open for pledges'));
    const [request] = calls(fetchMock, 'POST', `${PATH}/activate`);
    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(screen.queryByTestId('publish-campaign')).toBeNull();
  });

  it('cancels only after a named confirmation, and only before any pledge', async () => {
    const fetchMock = api({
      [`GET ${PATH}`]: () => json(campaign({ pledged_minor: 0, backer_count: 0 })),
      [`POST ${PATH}/cancel`]: () =>
        json(campaign({ state: 'CANCELLED', pledged_minor: 0, backer_count: 0 })),
    });
    mountDetail(fetchMock);
    await waitFor(() => expect(screen.getByTestId('cancel-campaign')).toBeTruthy());
    fireEvent.click(screen.getByTestId('cancel-campaign'));
    expect(calls(fetchMock, 'POST', `${PATH}/cancel`)).toHaveLength(0);
    expect(text('cancel-confirm')).toContain('Cancel “Atelier loom”?');
    fireEvent.click(screen.getByTestId('keep-campaign'));
    expect(screen.queryByTestId('cancel-confirm')).toBeNull();
    fireEvent.click(screen.getByTestId('cancel-campaign'));
    expect(screen.getByTestId('confirm-cancel').textContent).toContain('Cancel “Atelier loom”');
    fireEvent.click(screen.getByTestId('confirm-cancel'));
    await waitFor(() => expect(text('campaign-state')).toContain('Cancelled'));
    expect(calls(fetchMock, 'POST', `${PATH}/cancel`)).toHaveLength(1);
  });

  it('does not offer cancel once someone pledged, and explains a refusal from the server', async () => {
    mountDetail(api({ [`GET ${PATH}`]: () => json(campaign()) }));
    await waitFor(() => expect(screen.getByTestId('cancel-locked')).toBeTruthy());
    expect(screen.queryByTestId('cancel-campaign')).toBeNull();
    cleanup();

    // A pledge arrived after the screen loaded: the server refuses and the seller is told why.
    const fetchMock = api({
      [`GET ${PATH}`]: () => json(campaign({ pledged_minor: 0, backer_count: 0 })),
      [`POST ${PATH}/cancel`]: () => problem(409, 'campaign_has_pledges'),
    });
    mountDetail(fetchMock);
    await waitFor(() => expect(screen.getByTestId('cancel-campaign')).toBeTruthy());
    fireEvent.click(screen.getByTestId('cancel-campaign'));
    fireEvent.click(screen.getByTestId('confirm-cancel'));
    await waitFor(() => expect(text('action-error')).toContain('can no longer be cancelled'));
  });

  it('declares delivery for a funded campaign with a note, and reuses the key on retry', async () => {
    let attempts = 0;
    const fetchMock = api({
      [`GET ${PATH}`]: () => json(campaign({ state: 'FUNDED', pledged_minor: 210000 })),
      [`POST ${PATH}/delivery-declaration`]: () =>
        ++attempts === 1 ? problem(500, 'internal_error') : json(contract({ state: 'FUNDED' })),
    });
    mountDetail(fetchMock);
    await waitFor(() => expect(screen.getByTestId('delivery-form')).toBeTruthy());
    expect(text('progress-percent')).toContain('Goal reached: 105 percent');
    fireEvent.click(screen.getByTestId('declare-delivery'));
    expect(screen.getByText('Say what was delivered and how.')).toBeTruthy();
    expect(calls(fetchMock, 'POST', `${PATH}/delivery-declaration`)).toHaveLength(0);

    type('field-note', 'All 21 scarves were posted.');
    type('field-tracking', 'RR123456789TN');
    fireEvent.click(screen.getByTestId('declare-delivery'));
    await waitFor(() => expect(text('delivery-error')).toContain('Nothing was changed'));
    fireEvent.click(screen.getByTestId('declare-delivery'));
    await waitFor(() => expect(screen.getByTestId('delivery-done')).toBeTruthy());
    expect(text('delivery-done')).toContain('You are paid after it is approved');
    const requests = calls(fetchMock, 'POST', `${PATH}/delivery-declaration`);
    expect(requests.map((r) => r.headers.get('Idempotency-Key'))[0]).toBe(
      requests[1]?.headers.get('Idempotency-Key'),
    );
    expect(await requests[1]?.clone().json()).toEqual({
      note: 'All 21 scarves were posted.',
      tracking_reference: 'RR123456789TN',
    });
  });

  it('offers no delivery form for a campaign that is not funded', async () => {
    mountDetail(api({ [`GET ${PATH}`]: () => json(campaign()) }));
    await waitFor(() => expect(screen.getByTestId('campaign-title')).toBeTruthy());
    expect(screen.queryByTestId('delivery-form')).toBeNull();
  });

  it('shows an unknown state neutrally instead of crashing', async () => {
    mountDetail(api({ [`GET ${PATH}`]: () => json(campaign({ state: 'ON_HOLD' })) }));
    await waitFor(() => expect(text('campaign-state')).toContain('Status not shown yet'));
    expect(screen.queryByTestId('campaign-state-help')).toBeNull();
  });

  it('opens the terms page', async () => {
    const onOpenContract = vi.fn();
    mountDetail(api({ [`GET ${PATH}`]: () => json(campaign()) }), { onOpenContract });
    await waitFor(() => expect(screen.getByTestId('open-contract')).toBeTruthy());
    fireEvent.click(screen.getByTestId('open-contract'));
    expect(onOpenContract).toHaveBeenCalledWith(CAMPAIGN_ID);
  });

  it('reads in French and darija with right-to-left layout', async () => {
    const fetchMock = api({ [`GET ${PATH}`]: () => json(campaign()) });
    mountDetail(fetchMock, {}, 'fr');
    await waitFor(() => expect(text('progress-backers')).toBe('17 contributeurs'));
    expect(text('campaign-state')).toContain('Ouverte aux participations');
    cleanup();
    mountDetail(fetchMock, {}, 'ar-TN');
    await waitFor(() => expect(text('progress-backers')).toBe('17 داعمين'));
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId('progress-bar').getAttribute('aria-label')).toBe('تقدّم الجمع');
  });
});

describe('CampaignContractScreen', () => {
  const handlers = () => ({
    [`GET ${PATH}/contract`]: () => json(contract()),
    [`GET ${PATH}/contract/events`]: () => json(EVENTS),
  });

  it('explains the rules, the states and the 4% fee with the 1.00 EUR minimum', async () => {
    mountSeller(
      <CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />,
      api(handlers()),
    );
    expect(text('contract-rules')).toContain('fee of 4% of the total raised, at least €1.00');
    expect(text('contract-rules')).toContain('refunded in full');
    for (const state of [
      'Draft',
      'Active',
      'Funded',
      'Settled',
      'Failed',
      'Refunded',
      'Cancelled',
    ]) {
      expect(text('contract-states')).toContain(`${state}:`);
    }
  });

  it('says honestly that it does not talk to the smart contract', () => {
    mountSeller(<CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />, api({}));
    expect(text('contract-honest')).toContain('does not talk to a smart contract');
    expect(text('contract-honest')).toContain('not connected to the app or to payments');
  });

  it("shows this campaign's saved terms, parties, delivery step and history", async () => {
    mountSeller(
      <CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />,
      api(handlers()),
    );
    await waitFor(() => expect(screen.getByTestId('contract-current')).toBeTruthy());
    expect(text('contract-state')).toContain('Open for pledges');
    expect(text('contract-fee')).toContain('€34.00');
    expect(text('contract-fee')).toContain('Fee (4%)');
    expect(text('contract-net')).toContain('€816.00');
    expect(text('contract-parties')).toContain('Seller');
    expect(text('contract-milestones')).toContain('Waiting for delivery approval');
    expect(text('event-1')).toContain('Terms created');
    // An event or actor the app does not know degrades to a neutral label.
    expect(text('event-2')).toContain('Update recorded');
    expect(text('event-2')).toContain('System');
  });

  it('shows an error with retry and an offline message', async () => {
    let attempts = 0;
    const fetchMock = api({
      [`GET ${PATH}/contract`]: () => (++attempts === 1 ? problem(500, 'x') : json(contract())),
      [`GET ${PATH}/contract/events`]: () => json(EVENTS),
    });
    mountSeller(<CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />, fetchMock);
    await waitFor(() => expect(text('contract-error')).toContain('Nothing was changed'));
    fireEvent.click(screen.getByTestId('retry-contract'));
    await waitFor(() => expect(screen.getByTestId('contract-current')).toBeTruthy());
    cleanup();
    mountSeller(
      <CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />,
      vi.fn(async () => {
        throw new TypeError('network');
      }),
    );
    await waitFor(() => expect(text('contract-error')).toContain('No internet'));
  });

  it('reads in French and darija', async () => {
    mountSeller(
      <CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />,
      api(handlers()),
      'fr',
    );
    expect(text('contract-rules')).toContain('frais de 4 % du total collecté');
    cleanup();
    mountSeller(
      <CampaignContractScreen campaignId={CAMPAIGN_ID} onBack={vi.fn()} />,
      api(handlers()),
      'ar-TN',
    );
    expect(text('contract-rules')).toContain('عمولة 4%');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
