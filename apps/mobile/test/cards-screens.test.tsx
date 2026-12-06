import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { CardApprovalScreen } from '../src/features/cards/CardApprovalScreen';
import { CardHomeScreen } from '../src/features/cards/CardHomeScreen';
import { CardsScreen } from '../src/features/cards/CardsScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

const CARD_ID = '018f1a00-0000-7000-8000-000000000050';
const CHALLENGE_ID = '018f1a00-0000-7000-8000-000000000060';

function card(overrides: Record<string, unknown> = {}) {
  return {
    id: CARD_ID,
    currency: 'EUR',
    state: 'ACTIVE',
    last4: '4242',
    limits: {
      currency: 'EUR',
      per_transaction_minor: 30000,
      per_month_minor: 100000,
      max_per_transaction_minor: 30000,
      max_per_month_minor: 100000,
      month_spent_minor: 2000,
    },
    pending_partner_confirmation: false,
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function tx(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f1a00-0000-7000-8000-0000000007${String(n).padStart(2, '0')}`,
    card_id: CARD_ID,
    merchant_name: `Shop ${n}`,
    category_group: 'retail',
    amount_minor: 2500,
    currency: 'EUR',
    status: 'SETTLED',
    decline_code: null,
    created_at: '2026-12-04T10:30:00Z',
    settled_at: '2026-12-04T12:00:00Z',
    ...overrides,
  };
}

const TOKENS = {
  access_token: 'a',
  refresh_token: 'r'.repeat(20),
  token_type: 'Bearer' as const,
  expires_in: 900,
  seller: {
    id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    display_name: 'Hamdi',
    kyc_level: 'L2' as const,
    language: 'en' as const,
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function problem(status: number, code: string) {
  return json({ type: 'x', code, status, message_key: `error.${code}`, trace_id: 't-1' }, status);
}

type Handler = (() => Response | Promise<Response>) | Array<() => Response | Promise<Response>>;
interface Recorded {
  key: string;
  headers: Headers;
  body: string;
}

/** A fake network: `routes` maps "METHOD /path" to an answer (or a list answered in order). */
function network(routes: Record<string, Handler>) {
  const calls: Recorded[] = [];
  const counters: Record<string, number> = {};
  const fetchMock = vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    const key = `${input.method} ${url.pathname}`;
    calls.push({ key, headers: input.headers, body: await input.clone().text() });
    const handler = routes[key];
    if (!handler) return problem(404, 'not_found');
    if (Array.isArray(handler)) {
      const index = Math.min(counters[key] ?? 0, handler.length - 1);
      counters[key] = (counters[key] ?? 0) + 1;
      return handler[index]!();
    }
    return handler();
  });
  return {
    fetchMock,
    calls,
    of: (key: string) => calls.filter((call) => call.key === key),
  };
}

function Harness({ fetchMock, children }: { fetchMock: unknown; children: ReactNode }) {
  const { getAccessToken, session } = useSession();
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: getAccessToken,
    fetch: fetchMock as typeof fetch,
  });
  return (
    <ApiProvider client={client}>
      <span data-testid="signed-in">{session ? 'yes' : 'no'}</span>
      {children}
    </ApiProvider>
  );
}

function mount(fetchMock: unknown, ui: ReactNode, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

const STEP_UP = {
  challenge_id: '018f1a00-0000-7000-8000-000000000001',
  methods: ['otp'],
  otp_destination_masked: '+216 ** *** 421',
  expires_at: '2099-12-05T19:45:00Z',
};

function grant(purpose: string) {
  return { grant: 'sg_test_grant', purpose, expires_at: '2099-12-05T19:45:00Z' };
}

async function enterCode(code = '482913') {
  await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
  fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: code } });
  fireEvent.click(screen.getByTestId('step-up-verify'));
}

describe('CardHomeScreen (SC-26)', () => {
  function homeRoutes(extra: Record<string, Handler> = {}) {
    return {
      [`GET /v1/cards/${CARD_ID}/transactions`]: () =>
        json({ items: [tx(1), tx(2, { status: 'DECLINED', decline_code: 'LIMIT_TRANSACTION' })] }),
      ...extra,
    };
  }

  it('shows the masked face, the state in words, limits and recent card payments', async () => {
    const net = network(homeRoutes());
    mount(net.fetchMock, <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} />);

    expect(screen.getByTestId('card-masked').textContent).toContain('4242');
    expect(screen.getByTestId('card-state').textContent).toContain('Active');
    expect(screen.getByTestId('limit-per-payment').textContent).toContain('€300.00');
    expect(screen.getByTestId('limit-per-month').textContent).toContain('€1,000.00');
    expect(screen.getByTestId('limit-spent').textContent).toContain('€20.00');
    expect(screen.getByTestId('limits-bar').getAttribute('aria-valuenow')).toBe('2000');

    await waitFor(() => expect(screen.getByText('Shop 1')).toBeTruthy());
    expect(screen.getByTestId(`card-tx-${tx(1).id}`).textContent).toContain('€25.00');
    expect(screen.getByTestId(`card-tx-${tx(1).id}`).textContent).toContain('Paid');
    expect(screen.getByTestId(`card-tx-decline-${tx(2).id}`).textContent).toContain(
      'above your card limit',
    );
    // Only the last four digits are ever on screen.
    expect(document.body.textContent).not.toMatch(/\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}/);
    expect(net.of(`GET /v1/cards/${CARD_ID}/transactions`)).toHaveLength(1);
  });

  it('says so when there are no card payments yet', async () => {
    const net = network({ [`GET /v1/cards/${CARD_ID}/transactions`]: () => json({ items: [] }) });
    mount(net.fetchMock, <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('card-tx-empty')).toBeTruthy());
    expect(screen.getByText('No card payments yet')).toBeTruthy();
  });

  it('shows a retry when payments fail to load and recovers on the second try', async () => {
    const net = network({
      [`GET /v1/cards/${CARD_ID}/transactions`]: [
        () => problem(500, 'internal'),
        () => json({ items: [tx(1)] }),
      ],
    });
    mount(net.fetchMock, <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('card-tx-error')).toBeTruthy());
    expect(screen.getByTestId('card-tx-error').textContent).toContain('could not load');

    fireEvent.click(screen.getByTestId('card-tx-error-retry'));
    await waitFor(() => expect(screen.getByText('Shop 1')).toBeTruthy());
  });

  it('shows the offline words when payments cannot be fetched', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(fetchMock, <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('card-tx-error')).toBeTruthy());
    expect(screen.getByTestId('card-tx-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('card-tx-loading')).toBeNull();
  });

  it('freezes the card at once and reuses the same key when the seller retries', async () => {
    const frozen = card({ state: 'FROZEN' });
    const net = network(
      homeRoutes({
        [`POST /v1/cards/${CARD_ID}/freeze`]: [() => problem(500, 'internal'), () => json(frozen)],
      }),
    );
    const onCardChanged = vi.fn();
    mount(net.fetchMock, <CardHomeScreen card={card() as never} onCardChanged={onCardChanged} />);

    fireEvent.click(screen.getByTestId('card-freeze'));
    await waitFor(() => expect(screen.getByTestId('card-problem')).toBeTruthy());
    expect(screen.getByTestId('card-problem').textContent).toContain('not changed');

    fireEvent.click(screen.getByTestId('card-freeze'));
    await waitFor(() => expect(onCardChanged).toHaveBeenCalledWith(frozen));

    const calls = net.of(`POST /v1/cards/${CARD_ID}/freeze`);
    expect(calls).toHaveLength(2);
    const key = calls[0]!.headers.get('Idempotency-Key');
    expect(key && key.length >= 8).toBe(true);
    expect(calls[1]!.headers.get('Idempotency-Key')).toBe(key);
    expect(calls[0]!.headers.get('Accept-Language')).toBe('en');
  });

  it('shows the frozen banner and offers to unfreeze', async () => {
    const unfrozen = card();
    const net = network(
      homeRoutes({ [`POST /v1/cards/${CARD_ID}/unfreeze`]: () => json(unfrozen) }),
    );
    const onCardChanged = vi.fn();
    mount(
      net.fetchMock,
      <CardHomeScreen card={card({ state: 'FROZEN' }) as never} onCardChanged={onCardChanged} />,
    );
    expect(screen.getByTestId('card-state').textContent).toContain('Frozen');
    expect(screen.getByTestId('card-frozen-banner').textContent).toContain('declined');
    expect(screen.getByTestId('card-freeze').textContent).toContain('Unfreeze card');
    expect((screen.getByTestId('card-show-details') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByTestId('card-freeze'));
    await waitFor(() => expect(onCardChanged).toHaveBeenCalledWith(unfrozen));
    expect(net.of(`POST /v1/cards/${CARD_ID}/unfreeze`)).toHaveLength(1);
  });

  it('notes that the partner has not confirmed a freeze yet', () => {
    const net = network(homeRoutes());
    mount(
      net.fetchMock,
      <CardHomeScreen
        card={card({ state: 'FROZEN', pending_partner_confirmation: true }) as never}
        onCardChanged={vi.fn()}
      />,
    );
    expect(screen.getByTestId('card-pending').textContent).toContain('already declines');
  });

  it('shows card details only after the step-up, then hides them when the window ends', async () => {
    const net = network(
      homeRoutes({
        'POST /v1/auth/step-up/challenge': () => json(STEP_UP, 201),
        'POST /v1/auth/step-up/verify': () => json(grant('card_secret')),
        [`POST /v1/cards/${CARD_ID}/secret-session`]: () =>
          json(
            {
              widget_url: 'https://partner.test/widget',
              session_token: 'tok',
              visible_for_seconds: 1,
            },
            201,
          ),
      }),
    );
    const Widget = ({ url }: { url: string }) => <span data-testid="widget">{url}</span>;
    mount(
      net.fetchMock,
      <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} secureWidget={Widget} />,
    );

    fireEvent.click(screen.getByTestId('card-show-details'));
    await waitFor(() => expect(screen.getByTestId('step-up-sheet')).toBeTruthy());
    // Nothing secret is requested before the proof.
    expect(net.of(`POST /v1/cards/${CARD_ID}/secret-session`)).toHaveLength(0);
    expect(JSON.parse(net.of('POST /v1/auth/step-up/challenge')[0]!.body)).toEqual({
      purpose: 'card_secret',
    });

    // A short code is refused on blur, in words, and the error clears once it is valid.
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '123' } });
    fireEvent.blur(screen.getByTestId('step-up-code'));
    expect(screen.getByText('Enter the 6 digits.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '123456' } });
    expect(screen.queryByText('Enter the 6 digits.')).toBeNull();

    fireEvent.click(screen.getByTestId('step-up-verify'));
    await waitFor(() => expect(screen.getByTestId('card-details')).toBeTruthy());
    expect(screen.getByTestId('widget').textContent).toBe('https://partner.test/widget');
    expect(screen.queryByTestId('step-up-sheet')).toBeNull();

    expect(JSON.parse(net.of('POST /v1/auth/step-up/verify')[0]!.body)).toEqual({
      challenge_id: STEP_UP.challenge_id,
      method: 'otp',
      proof: '123456',
    });
    const secret = net.of(`POST /v1/cards/${CARD_ID}/secret-session`)[0]!;
    expect(secret.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(secret.headers.get('Idempotency-Key')).toBeTruthy();
    expect(screen.getByTestId('details-countdown').textContent).toMatch(/Hides in 0:0\d/);

    // The display window ends: the secure view and the session are gone from the screen.
    await waitFor(() => expect(screen.queryByTestId('card-details')).toBeNull(), { timeout: 4000 });
    expect(screen.queryByTestId('widget')).toBeNull();
    expect(document.body.textContent).not.toContain('partner.test');
  });

  it('says the code is wrong without changing anything', async () => {
    const net = network(
      homeRoutes({
        'POST /v1/auth/step-up/challenge': () => json(STEP_UP, 201),
        'POST /v1/auth/step-up/verify': () => problem(422, 'otp_invalid'),
      }),
    );
    mount(net.fetchMock, <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} />);
    fireEvent.click(screen.getByTestId('card-show-details'));
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('step-up-problem')).toBeTruthy());
    expect(screen.getByTestId('step-up-problem').textContent).toContain('not right');
    expect(net.of(`POST /v1/cards/${CARD_ID}/secret-session`)).toHaveLength(0);
    fireEvent.click(screen.getByTestId('step-up-cancel'));
    expect(screen.queryByTestId('step-up-sheet')).toBeNull();
  });

  it('renders in French and in darija, right to left, with labelled buttons', async () => {
    const net = network(homeRoutes());
    mount(
      net.fetchMock,
      <CardHomeScreen card={card({ state: 'FROZEN' }) as never} onCardChanged={vi.fn()} />,
      'fr',
    );
    expect(screen.getByText('Afficher les détails')).toBeTruthy();
    expect(screen.getByTestId('card-state').textContent).toContain('Bloquée');
    cleanup();

    mount(
      net.fetchMock,
      <CardHomeScreen card={card() as never} onCardChanged={vi.fn()} />,
      'ar-TN',
    );
    expect(screen.getByText('ورّي تفاصيل البطاقة')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'وقّف البطاقة' })).toBeTruthy();
    // Digits stay Western and left to right inside the Arabic layout.
    expect(screen.getByTestId('card-masked').textContent).toContain('4242');
    expect(document.querySelector('[style*="direction: rtl"]')).toBeTruthy();
  });
});

describe('CardsScreen entry (SC-25 or SC-26)', () => {
  it('shows the intro when the seller has no card and creates one behind a step-up', async () => {
    const created = card({ state: 'REQUESTED' });
    const net = network({
      'GET /v1/cards': [() => json({ items: [] }), () => json({ items: [created] })],
      'GET /v1/card-eligibility': () =>
        json({ currency: 'EUR', eligible: true, blockers: [], terms_version: '2026-12-01' }),
      'POST /v1/auth/step-up/challenge': () => json(STEP_UP, 201),
      'POST /v1/auth/step-up/verify': () => json(grant('card_issue')),
      'POST /v1/cards': [() => problem(500, 'internal'), () => json(created, 201)],
      [`GET /v1/cards/${CARD_ID}/transactions`]: () => json({ items: [] }),
    });
    mount(net.fetchMock, <CardsScreen />);

    await waitFor(() => expect(screen.getByTestId('card-intro')).toBeTruthy());
    await waitFor(() =>
      expect((screen.getByTestId('card-create') as HTMLButtonElement).disabled).toBe(false),
    );
    expect(net.of('GET /v1/card-eligibility')[0]!.body).toBe('');

    // The terms must be accepted first.
    fireEvent.click(screen.getByTestId('card-create'));
    expect(screen.getByText('Tick the box to accept the card terms.')).toBeTruthy();
    expect(screen.queryByTestId('step-up-sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('card-terms'));
    expect(screen.queryByText('Tick the box to accept the card terms.')).toBeNull();

    fireEvent.click(screen.getByTestId('card-create'));
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('card-issue-problem')).toBeTruthy());
    expect(screen.getByTestId('card-issue-problem').textContent).toContain('You were not charged');

    // Retry: same payload, same key.
    fireEvent.click(screen.getByTestId('card-create'));
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('card-state')).toBeTruthy());
    expect(screen.getByTestId('card-state').textContent).toContain('Being created');

    const posts = net.of('POST /v1/cards');
    expect(posts).toHaveLength(2);
    expect(JSON.parse(posts[0]!.body)).toEqual({
      currency: 'EUR',
      accepted_terms_version: '2026-12-01',
    });
    expect(posts[0]!.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(posts[1]!.headers.get('Idempotency-Key')).toBe(posts[0]!.headers.get('Idempotency-Key'));
  });

  it('explains what is missing and leads to verification instead of failing', async () => {
    const net = network({
      'GET /v1/cards': () => json({ items: [] }),
      'GET /v1/card-eligibility': () =>
        json({
          currency: 'EUR',
          eligible: false,
          blockers: [
            { code: 'kyc_level_required', message_key: 'card.blocker.kyc_level_required' },
          ],
          terms_version: '2026-12-01',
        }),
    });
    const onOpenVerification = vi.fn();
    mount(net.fetchMock, <CardsScreen onOpenVerification={onOpenVerification} />);

    await waitFor(() => expect(screen.getByTestId('blocker-kyc_level_required')).toBeTruthy());
    expect(screen.getByTestId('blocker-kyc_level_required').textContent).toContain(
      'Verify to level 2',
    );
    expect((screen.getByTestId('card-create') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('card-verify'));
    expect(onOpenVerification).toHaveBeenCalled();
  });

  it('shows card home when a card exists', async () => {
    const net = network({
      'GET /v1/cards': () => json({ items: [card()] }),
      [`GET /v1/cards/${CARD_ID}/transactions`]: () => json({ items: [tx(1)] }),
    });
    mount(net.fetchMock, <CardsScreen />);
    await waitFor(() => expect(screen.getByTestId('card-face')).toBeTruthy());
    expect(screen.queryByTestId('card-intro')).toBeNull();
    await waitFor(() => expect(screen.getByText('Shop 1')).toBeTruthy());
  });

  it('shows an error with retry, then the offline words', async () => {
    const net = network({
      'GET /v1/cards': [() => problem(500, 'internal'), () => json({ items: [card()] })],
    });
    mount(net.fetchMock, <CardsScreen />);
    await waitFor(() => expect(screen.getByTestId('cards-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('cards-error-retry'));
    await waitFor(() => expect(screen.getByTestId('card-face')).toBeTruthy());
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(offline, <CardsScreen />);
    await waitFor(() => expect(screen.getByTestId('cards-error')).toBeTruthy());
    expect(screen.getByTestId('cards-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('cards-loading')).toBeNull();
  });

  it('signs the seller out when the token is refused', async () => {
    const net = network({ 'GET /v1/cards': () => problem(401, 'unauthenticated') });
    mount(net.fetchMock, <CardsScreen />);
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });
});

describe('CardApprovalScreen (SC-27)', () => {
  const challenge = (overrides: Record<string, unknown> = {}) => ({
    id: CHALLENGE_ID,
    card_id: CARD_ID,
    merchant_name: 'Acme Store',
    amount_minor: 4590,
    currency: 'EUR',
    status: 'PENDING',
    expires_at: new Date(Date.now() + 150_000).toISOString(),
    ...overrides,
  });
  const path = `/v1/card-challenges/${CHALLENGE_ID}`;

  it('shows merchant, amount and time left, and approves behind a step-up', async () => {
    const net = network({
      [`GET ${path}`]: () => json(challenge()),
      'POST /v1/auth/step-up/challenge': () => json(STEP_UP, 201),
      'POST /v1/auth/step-up/verify': () => json(grant('card_3ds')),
      [`POST ${path}/decision`]: [
        () => problem(500, 'internal'),
        () => json(challenge({ status: 'APPROVED' })),
      ],
    });
    mount(net.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('approve-merchant')).toBeTruthy());
    expect(screen.getByTestId('approve-merchant').textContent).toContain('Acme Store');
    expect(screen.getByTestId('approve-amount').textContent).toContain('€45.90');
    expect(screen.getByTestId('approve-time-left').textContent).toMatch(/2:[3-5]\d/);

    fireEvent.click(screen.getByTestId('approve-approve'));
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('approve-problem')).toBeTruthy());
    expect(screen.getByTestId('approve-problem').textContent).toContain('not approved');

    fireEvent.click(screen.getByTestId('approve-approve'));
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('approve-outcome')).toBeTruthy());
    expect(screen.getByTestId('approve-outcome').textContent).toContain('Approved');

    const posts = net.of(`POST ${path}/decision`);
    expect(JSON.parse(posts[0]!.body)).toEqual({ decision: 'approve' });
    expect(posts[0]!.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(posts[1]!.headers.get('Idempotency-Key')).toBe(posts[0]!.headers.get('Idempotency-Key'));
  });

  it('declines without a step-up', async () => {
    const net = network({
      [`GET ${path}`]: () => json(challenge()),
      [`POST ${path}/decision`]: () => json(challenge({ status: 'REFUSED' })),
    });
    mount(net.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('approve-decline')).toBeTruthy());
    fireEvent.click(screen.getByTestId('approve-decline'));
    await waitFor(() => expect(screen.getByTestId('approve-outcome')).toBeTruthy());
    expect(screen.getByTestId('approve-outcome').textContent).toContain('You were not charged');
    const post = net.of(`POST ${path}/decision`)[0]!;
    expect(JSON.parse(post.body)).toEqual({ decision: 'refuse' });
    expect(post.headers.get('X-Step-Up-Grant')).toBeNull();
    expect(net.of('POST /v1/auth/step-up/challenge')).toHaveLength(0);
  });

  it('shows the expired state with no action buttons', async () => {
    const net = network({
      [`GET ${path}`]: () =>
        json(challenge({ status: 'EXPIRED', expires_at: '2026-12-05T10:00:00Z' })),
    });
    const onDone = vi.fn();
    mount(net.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={onDone} />);
    await waitFor(() => expect(screen.getByTestId('approve-expired')).toBeTruthy());
    expect(screen.getByTestId('approve-expired').textContent).toContain('You were not charged');
    expect(screen.queryByTestId('approve-approve')).toBeNull();
    expect(screen.queryByTestId('approve-decline')).toBeNull();
    fireEvent.click(screen.getByTestId('approve-close'));
    expect(onDone).toHaveBeenCalled();
  });

  it('shows already handled, and learns of it when the server answers 409', async () => {
    const handled = network({
      [`GET ${path}`]: () => json(challenge({ status: 'APPROVED' })),
    });
    mount(handled.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('approve-handled')).toBeTruthy());
    expect(screen.getByTestId('approve-handled').textContent).toContain('Already approved');
    expect(screen.queryByTestId('approve-approve')).toBeNull();
    cleanup();

    const raced = network({
      [`GET ${path}`]: [() => json(challenge()), () => json(challenge({ status: 'REFUSED' }))],
      [`POST ${path}/decision`]: () => problem(409, 'conflict'),
    });
    mount(raced.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('approve-decline')).toBeTruthy());
    fireEvent.click(screen.getByTestId('approve-decline'));
    await waitFor(() => expect(screen.getByTestId('approve-handled')).toBeTruthy());
    expect(screen.getByTestId('approve-handled').textContent).toContain('Already declined');
  });

  it('shows an error with retry, the not-found words and the offline words', async () => {
    const net = network({
      [`GET ${path}`]: [() => problem(500, 'internal'), () => json(challenge())],
    });
    mount(net.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('approve-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('approve-error-retry'));
    await waitFor(() => expect(screen.getByTestId('approve-merchant')).toBeTruthy());
    cleanup();

    const missing = network({ [`GET ${path}`]: () => problem(404, 'not_found') });
    mount(missing.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('approve-error')).toBeTruthy());
    expect(screen.getByTestId('approve-error').textContent).toContain('not available');
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(offline, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('approve-error')).toBeTruthy());
    expect(screen.getByTestId('approve-error').textContent).toContain('No internet');
  });

  it('renders in French and darija', async () => {
    const net = network({ [`GET ${path}`]: () => json(challenge()) });
    mount(net.fetchMock, <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />, 'fr');
    await waitFor(() => expect(screen.getByText('Approuver le paiement')).toBeTruthy());
    cleanup();
    mount(
      net.fetchMock,
      <CardApprovalScreen challengeId={CHALLENGE_ID} onDone={vi.fn()} />,
      'ar-TN',
    );
    await waitFor(() => expect(screen.getByText('وافق على الدفع')).toBeTruthy());
    const root = screen.getByTestId('approve-details');
    expect(within(root).getByTestId('approve-amount').textContent).toMatch(/45[.,]90/);
  });
});
