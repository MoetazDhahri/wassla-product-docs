import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetBuyerLanguageForTests } from '../src/features/buyer/BuyerShell';
import { rememberBackerToken } from '../src/features/crowdfunding/backer-session';
import { PledgeScreen } from '../src/features/crowdfunding/PledgeScreen';
import { PledgeStatusScreen } from '../src/features/crowdfunding/PledgeStatusScreen';
import { PublicCampaignScreen } from '../src/features/crowdfunding/PublicCampaignScreen';
import {
  CAMPAIGN_ID,
  NOW,
  PLEDGE_ID,
  SESSION,
  api,
  backerPledge,
  calls,
  json,
  mountPublic,
  problem,
  publicCampaign,
  text,
} from './crowdfunding-harness';

afterEach(() => {
  cleanup();
  resetBuyerLanguageForTests();
});

const PUBLIC = `/v1/public/campaigns/${CAMPAIGN_ID}`;
const PLEDGE_PATH = `/v1/public/pledges/${PLEDGE_ID}`;
const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

describe('PublicCampaignScreen', () => {
  const mountPage = (
    fetchMock: ReturnType<typeof vi.fn>,
    onPledge = vi.fn(),
    lang: 'en' | 'fr' | 'ar-TN' = 'en',
  ) =>
    mountPublic(
      <PublicCampaignScreen slug={CAMPAIGN_ID} onPledge={onPledge} now={NOW} />,
      fetchMock,
      lang,
    );

  it('shows what it funds, progress in words, the reward and the seller, with no account', async () => {
    const fetchMock = api({ [`GET ${PUBLIC}`]: () => json(publicCampaign()) });
    mountPage(fetchMock);
    expect(screen.getByTestId('campaign-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('campaign-title')).toBeTruthy());
    expect(text('campaign-story')).toContain('A second loom for the atelier.');
    expect(text('campaign-reward')).toContain('One handwoven scarf per 40 EUR');
    expect(text('progress-raised')).toBe('€850.00 raised of €2,000.00');
    expect(text('progress-percent')).toBe('42 percent of the goal');
    expect(text('progress-backers')).toBe('17 backers');
    expect(text('progress-days')).toBe('41 days left');
    expect(text('campaign-seller')).toBe('By Hamdi');
    expect(text('seller-verified')).toContain('Verified seller');
    // No account: the call carries no Authorization header.
    const [request] = calls(fetchMock, 'GET', PUBLIC);
    expect(request?.headers.get('Authorization')).toBeNull();
  });

  it('uses buyer wording: money is held, never "fee" or "release"', async () => {
    mountPage(api({ [`GET ${PUBLIC}`]: () => json(publicCampaign()) }));
    await waitFor(() => expect(screen.getByTestId('protect')).toBeTruthy());
    expect(text('protect')).toContain('The bank holds your money');
    expect(text('protect')).toContain('refunded in full');
    const page = document.body.textContent?.toLowerCase() ?? '';
    expect(page).not.toMatch(/\bfee\b/);
    expect(page).not.toContain('release');
  });

  it('opens the pledge sheet', async () => {
    const onPledge = vi.fn();
    mountPage(api({ [`GET ${PUBLIC}`]: () => json(publicCampaign()) }), onPledge);
    await waitFor(() => expect(screen.getByTestId('pledge-now')).toBeTruthy());
    fireEvent.click(screen.getByTestId('pledge-now'));
    expect(onPledge).toHaveBeenCalledOnce();
  });

  it.each([
    ['FUNDED', 'pledges are closed'],
    ['FAILED', 'Every pledge is being refunded'],
    ['REFUNDED', 'Every pledge was refunded'],
    ['CANCELLED', 'Nobody was charged'],
    ['DRAFT', 'not open yet'],
    ['SETTLED', 'finished'],
    ['PAUSED_BY_STAFF', 'not taking pledges'],
  ])('shows a %s campaign read-only without a pledge button', async (state, phrase) => {
    mountPage(api({ [`GET ${PUBLIC}`]: () => json(publicCampaign({ state })) }));
    await waitFor(() => expect(screen.getByTestId('campaign-closed')).toBeTruthy());
    expect(text('campaign-closed-reason')).toContain(phrase);
    expect(screen.queryByTestId('pledge-now')).toBeNull();
  });

  it('closes pledges client-side once the deadline has passed', async () => {
    mountPage(
      api({
        [`GET ${PUBLIC}`]: () => json(publicCampaign({ deadline: '2026-12-01T22:59:59Z' })),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('campaign-closed')).toBeTruthy());
    expect(text('campaign-closed-reason')).toContain('deadline has passed');
    expect(text('progress-days')).toContain('Ended 1 Dec 2026');
  });

  it('says a campaign that does not exist is not found, not an error', async () => {
    mountPage(api({}));
    await waitFor(() => expect(screen.getByTestId('unavailable')).toBeTruthy());
    expect(text('unavailable-reason')).toContain('could not find this campaign');
    expect(screen.queryByTestId('retry-campaign')).toBeNull();
  });

  it('shows an error with retry and an offline message', async () => {
    let attempts = 0;
    mountPage(
      api({
        [`GET ${PUBLIC}`]: () =>
          ++attempts === 1 ? problem(500, 'internal_error') : json(publicCampaign()),
      }),
    );
    await waitFor(() => expect(text('campaign-error')).toContain('Nothing was charged'));
    fireEvent.click(screen.getByTestId('retry-campaign'));
    await waitFor(() => expect(screen.getByTestId('campaign-title')).toBeTruthy());
    cleanup();
    mountPage(
      vi.fn(async () => {
        throw new TypeError('network');
      }),
    );
    await waitFor(() => expect(text('campaign-error')).toContain('No internet'));
    expect(screen.queryByTestId('campaign-loading')).toBeNull();
  });

  it('reads in French and darija with right-to-left layout and a labelled progress bar', async () => {
    const fetchMock = api({ [`GET ${PUBLIC}`]: () => json(publicCampaign()) });
    mountPage(fetchMock, vi.fn(), 'fr');
    await waitFor(() => expect(text('campaign-seller')).toBe('Par Hamdi'));
    expect(text('progress-percent')).toBe('42 pour cent de l’objectif');
    cleanup();
    mountPage(fetchMock, vi.fn(), 'ar-TN');
    await waitFor(() => expect(text('campaign-seller')).toBe('من Hamdi'));
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    const bar = screen.getByTestId('progress-bar');
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('42');
  });
});

describe('PledgeScreen', () => {
  const returnUrl = 'https://wassla.example/c/x/pledge';
  const mountSheet = (
    fetchMock: ReturnType<typeof vi.fn>,
    onStarted = vi.fn(),
    lang: 'en' | 'fr' | 'ar-TN' = 'en',
  ) =>
    mountPublic(
      <PledgeScreen slug={CAMPAIGN_ID} returnUrl={returnUrl} onStarted={onStarted} now={NOW} />,
      fetchMock,
      lang,
    );
  const fill = () => {
    type('field-amount', '40');
    type('field-email', 'lea@example.fr');
    type('field-name', 'Lea Martin');
    fireEvent.click(screen.getByTestId('field-terms'));
  };
  const created = () =>
    json(
      {
        backer_token: 'bt_9f3a7c1e5d2b4a68',
        pledge: backerPledge({ state: 'AWAITING_PAYMENT' }),
        payment_session: SESSION,
      },
      201,
    );

  it('promises the money is held, shows the amount and sends the pledge with a key', async () => {
    const onStarted = vi.fn();
    const fetchMock = api({
      [`GET ${PUBLIC}`]: () => json(publicCampaign()),
      [`POST ${PUBLIC}/pledges`]: created,
    });
    mountSheet(fetchMock, onStarted);
    await waitFor(() => expect(screen.getByTestId('pledge')).toBeTruthy());
    expect(text('pledge-held')).toContain('held by our partner bank until delivery is approved');
    expect(text('pledge-held')).toContain('refunded in full');
    expect(text('pledge-no-card')).toContain('never see your card');
    type('field-amount', '40');
    expect(text('pledge-total')).toContain('€40.00');
    expect(screen.getByTestId('pledge').textContent).toContain('Pledge €40.00');
    type('field-email', 'lea@example.fr');
    type('field-name', 'Lea Martin');
    fireEvent.click(screen.getByTestId('field-terms'));
    fireEvent.click(screen.getByTestId('pledge'));

    await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
    expect(onStarted.mock.calls[0]?.[0]).toMatchObject({ redirect_url: SESSION.redirect_url });
    expect(onStarted.mock.calls[0]?.[1]).toBe(PLEDGE_ID);
    const [request] = calls(fetchMock, 'POST', `${PUBLIC}/pledges`);
    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(request?.headers.get('Authorization')).toBeNull();
    expect(await request?.clone().json()).toEqual({
      backer_email: 'lea@example.fr',
      backer_name: 'Lea Martin',
      amount_minor: 4000,
      reward_units: 1,
      language: 'en',
      return_url: returnUrl,
      accept_terms: true,
    });
  });

  it('reuses one Idempotency-Key when the backer taps again after a failure', async () => {
    let attempts = 0;
    const onStarted = vi.fn();
    const fetchMock = api({
      [`GET ${PUBLIC}`]: () => json(publicCampaign()),
      [`POST ${PUBLIC}/pledges`]: () =>
        ++attempts === 1 ? problem(500, 'internal_error') : created(),
    });
    mountSheet(fetchMock, onStarted);
    await waitFor(() => expect(screen.getByTestId('pledge')).toBeTruthy());
    fill();
    fireEvent.click(screen.getByTestId('pledge'));
    await waitFor(() => expect(text('submit-error')).toContain('You were not charged'));
    fireEvent.click(screen.getByTestId('pledge'));
    await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
    const keys = calls(fetchMock, 'POST', `${PUBLIC}/pledges`).map((r) =>
      r.headers.get('Idempotency-Key'),
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('validates on blur, clears as soon as valid, and never pre-ticks the terms', async () => {
    const fetchMock = api({ [`GET ${PUBLIC}`]: () => json(publicCampaign()) });
    mountSheet(fetchMock);
    await waitFor(() => expect(screen.getByTestId('pledge')).toBeTruthy());
    expect(screen.getByTestId('field-terms').getAttribute('aria-checked')).toBe('false');
    type('field-email', 'nope');
    fireEvent.blur(screen.getByTestId('field-email'));
    expect(screen.getByText('Enter an email like name@example.com.')).toBeTruthy();
    type('field-email', 'lea@example.fr');
    expect(screen.queryByText('Enter an email like name@example.com.')).toBeNull();
    fireEvent.click(screen.getByTestId('pledge'));
    expect(screen.getByText('Enter an amount like 40 or 40.50.')).toBeTruthy();
    expect(screen.getByText('Enter your name.')).toBeTruthy();
    expect(screen.getByText('Tick the box to continue.')).toBeTruthy();
    type('field-units', '100');
    fireEvent.blur(screen.getByTestId('field-units'));
    expect(screen.getByText('Enter a number from 1 to 99.')).toBeTruthy();
    expect(calls(fetchMock, 'POST', `${PUBLIC}/pledges`)).toHaveLength(0);
  });

  it.each([
    ['campaign_not_active', 409, 'no longer open for pledges'],
    ['campaign_deadline_passed', 409, 'deadline has passed'],
    ['goal_below_minimum', 422, 'Check the amount'],
  ])('explains a refusal (%s) and says nothing was charged', async (code, status, phrase) => {
    mountSheet(
      api({
        [`GET ${PUBLIC}`]: () => json(publicCampaign()),
        [`POST ${PUBLIC}/pledges`]: () => problem(status, code),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('pledge')).toBeTruthy());
    fill();
    fireEvent.click(screen.getByTestId('pledge'));
    await waitFor(() => expect(text('submit-error')).toContain(phrase));
    expect(text('submit-error')).toContain('not charged');
  });

  it('says nothing was charged when offline', async () => {
    mountSheet(
      vi.fn(async (request: Request) => {
        if (new URL(request.url).pathname === PUBLIC) return json(publicCampaign());
        if (request.method === 'GET') return problem(404, 'not_found');
        throw new TypeError('network');
      }),
    );
    await waitFor(() => expect(screen.getByTestId('pledge')).toBeTruthy());
    fill();
    fireEvent.click(screen.getByTestId('pledge'));
    await waitFor(() =>
      expect(text('submit-error')).toContain('No internet. You were not charged'),
    );
  });

  it('does not show the form for a campaign that is closed', async () => {
    mountSheet(api({ [`GET ${PUBLIC}`]: () => json(publicCampaign({ state: 'FUNDED' })) }));
    await waitFor(() => expect(screen.getByTestId('pledge-closed')).toBeTruthy());
    expect(screen.queryByTestId('pledge')).toBeNull();
  });

  it('shows a load error with retry', async () => {
    let attempts = 0;
    mountSheet(
      api({
        [`GET ${PUBLIC}`]: () =>
          ++attempts === 1 ? problem(500, 'internal_error') : json(publicCampaign()),
      }),
    );
    await waitFor(() => expect(text('pledge-load-error')).toContain('Nothing was charged'));
    fireEvent.click(screen.getByTestId('retry-campaign'));
    await waitFor(() => expect(screen.getByTestId('pledge')).toBeTruthy());
  });

  it('reads in French and darija', async () => {
    const fetchMock = api({ [`GET ${PUBLIC}`]: () => json(publicCampaign()) });
    mountSheet(fetchMock, vi.fn(), 'fr');
    await waitFor(() => expect(text('pledge-held')).toContain('conservé par notre banque'));
    cleanup();
    mountSheet(fetchMock, vi.fn(), 'ar-TN');
    await waitFor(() => expect(text('pledge-held')).toContain('محفوظة عند البنك الشريك'));
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('PledgeStatusScreen', () => {
  const mountStatus = (
    fetchMock: ReturnType<typeof vi.fn>,
    props: Partial<Parameters<typeof PledgeStatusScreen>[0]> = {},
    lang: 'en' | 'fr' | 'ar-TN' = 'en',
  ) =>
    mountPublic(
      <PledgeStatusScreen pledgeId={PLEDGE_ID} onViewCampaign={vi.fn()} pollMs={5} {...props} />,
      fetchMock,
      lang,
    );

  it('tells a backer without a link to use the email link and calls nothing', () => {
    const fetchMock = api({});
    mountStatus(fetchMock, { pledgeId: null });
    expect(text('status-no-link')).toContain('Open the link in your email');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says "do not pay again" while waiting, then shows the held pledge', async () => {
    rememberBackerToken(PLEDGE_ID, 'bt_1');
    let reads = 0;
    const fetchMock = api({
      [`GET ${PLEDGE_PATH}`]: () =>
        json(backerPledge({ state: ++reads < 3 ? 'AWAITING_PAYMENT' : 'PLEDGED' })),
    });
    mountStatus(fetchMock);
    await waitFor(() => expect(screen.getByTestId('pledge-result')).toBeTruthy());
    expect(reads).toBe(3);
    expect(text('pledge-state')).toContain('Pledge received');
    expect(text('pledge-body')).toContain('€40.00 is held by our partner bank');
    const [request] = calls(fetchMock, 'GET', PLEDGE_PATH);
    expect(request?.headers.get('Authorization')).toBe('Bearer bt_1');
  });

  it('stops asking after the limit and offers a manual check', async () => {
    rememberBackerToken(PLEDGE_ID, 'bt_2');
    const fetchMock = api({
      [`GET ${PLEDGE_PATH}`]: () => json(backerPledge({ state: 'AWAITING_PAYMENT' })),
    });
    mountStatus(fetchMock, { maxPolls: 3, pollMs: 1 });
    await waitFor(() => expect(screen.getByTestId('check-pledge')).toBeTruthy());
    expect(text('pledge-body')).toContain('Do not pay again');
    expect(calls(fetchMock, 'GET', PLEDGE_PATH)).toHaveLength(3);
    fireEvent.click(screen.getByTestId('check-pledge'));
    await waitFor(() => expect(calls(fetchMock, 'GET', PLEDGE_PATH).length).toBeGreaterThan(3));
  });

  it('uses the token from the emailed link', async () => {
    const fetchMock = api({ [`GET ${PLEDGE_PATH}`]: () => json(backerPledge()) });
    mountStatus(fetchMock, { token: 'bt_from_email' });
    await waitFor(() => expect(screen.getByTestId('pledge-result')).toBeTruthy());
    expect(calls(fetchMock, 'GET', PLEDGE_PATH)[0]?.headers.get('Authorization')).toBe(
      'Bearer bt_from_email',
    );
  });

  it('shows a refund on its way when the campaign missed its goal', async () => {
    rememberBackerToken(PLEDGE_ID, 'bt_3');
    mountStatus(
      api({
        [`GET ${PLEDGE_PATH}`]: () =>
          json(backerPledge({ campaign_state: 'FAILED', refund_expected: true })),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('pledge-refund')).toBeTruthy());
    expect(text('pledge-refund')).toContain('on its way back to you');
    expect(screen.queryByTestId('pledge-body')).toBeNull();
  });

  it('shows refunded and an unknown state without crashing', async () => {
    rememberBackerToken(PLEDGE_ID, 'bt_4');
    mountStatus(api({ [`GET ${PLEDGE_PATH}`]: () => json(backerPledge({ state: 'REFUNDED' })) }));
    await waitFor(() => expect(text('pledge-body')).toContain('refunded in full'));
    cleanup();
    mountStatus(api({ [`GET ${PLEDGE_PATH}`]: () => json(backerPledge({ state: 'ON_HOLD' })) }));
    await waitFor(() => expect(text('pledge-state')).toContain('Pledge status'));
    expect(text('pledge-body')).toContain('Your money is held');
  });

  it('shows errors with a way to try again, and an offline message', async () => {
    rememberBackerToken(PLEDGE_ID, 'bt_5');
    let attempts = 0;
    mountStatus(
      api({
        [`GET ${PLEDGE_PATH}`]: () =>
          ++attempts === 1 ? problem(500, 'internal_error') : json(backerPledge()),
      }),
    );
    await waitFor(() => expect(text('status-error')).toContain('Your money is not affected'));
    fireEvent.click(screen.getByTestId('check-again'));
    await waitFor(() => expect(screen.getByTestId('pledge-result')).toBeTruthy());
    cleanup();
    mountStatus(
      vi.fn(async () => {
        throw new TypeError('network');
      }),
    );
    await waitFor(() => expect(text('status-error')).toContain('No internet'));
    cleanup();
    mountStatus(api({ [`GET ${PLEDGE_PATH}`]: () => problem(401, 'unauthenticated') }));
    await waitFor(() => expect(text('status-error')).toContain('not valid'));
    expect(screen.queryByTestId('check-again')).toBeNull();
  });

  it('keeps buyer wording and reads in French and darija', async () => {
    rememberBackerToken(PLEDGE_ID, 'bt_6');
    const fetchMock = api({ [`GET ${PLEDGE_PATH}`]: () => json(backerPledge()) });
    mountStatus(fetchMock);
    await waitFor(() => expect(screen.getByTestId('pledge-result')).toBeTruthy());
    const page = document.body.textContent?.toLowerCase() ?? '';
    expect(page).not.toMatch(/\bfee\b/);
    expect(page).not.toContain('release');
    cleanup();
    mountStatus(fetchMock, {}, 'fr');
    await waitFor(() => expect(text('pledge-state')).toContain('Participation reçue'));
    cleanup();
    mountStatus(fetchMock, {}, 'ar-TN');
    await waitFor(() => expect(text('pledge-state')).toContain('المساهمة وصلت'));
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
