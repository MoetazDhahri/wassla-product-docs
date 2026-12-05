import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { DraftReviewScreen } from '../src/features/assistant/DraftReviewScreen';
import { isHighValue, parseAmount } from '../src/features/assistant/draft-fields';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

const ID = '018f1a00-0000-7000-8000-000000000190';
const PATH = `/v1/assistant/proposals/${ID}`;

function link(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'create_link',
    title: 'Olive oil 5 L',
    amount_minor: 8000,
    currency: 'EUR',
    shipping_minor: 1000,
    quantity: 1,
    fee_minor: 320,
    net_minor: 7680,
    ...overrides,
  };
}

function entry(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'record_entry',
    entry_kind: 'income',
    amount_minor: 150000,
    currency: 'TND',
    category_code: 'INC-PROD',
    occurred_on: '2026-12-05',
    note: null,
    counterparty_name: 'Ali',
    duplicate_candidate_id: null,
    ...overrides,
  };
}

function proposal(parameters: unknown = link(), overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
    status: 'PENDING',
    parameters,
    low_confidence_fields: [],
    requires_step_up: false,
    step_up_reason_key: null,
    source: 'assistant',
    result: null,
    expires_at: '2099-12-05T20:10:00Z',
    created_at: '2026-12-05T19:40:00Z',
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
    kyc_level: 'L1' as const,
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

type Answer = () => Response | Promise<Response>;
interface Recorded {
  key: string;
  headers: Headers;
  body: string;
}

function network(routes: Record<string, Answer | Answer[]>) {
  const calls: Recorded[] = [];
  const counters: Record<string, number> = {};
  const fetchMock = vi.fn(async (input: Request) => {
    const key = `${input.method} ${new URL(input.url).pathname}`;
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
  return { fetchMock, calls, of: (key: string) => calls.filter((call) => call.key === key) };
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

function mount(
  fetchMock: unknown,
  props: Partial<Parameters<typeof DraftReviewScreen>[0]> = {},
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
) {
  const onClose = vi.fn();
  const onOpenResult = vi.fn();
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>
          <DraftReviewScreen
            proposalId={ID}
            onClose={onClose}
            onOpenResult={onOpenResult}
            {...props}
          />
        </I18nProvider>
      </Harness>
    </SessionProvider>,
  );
  return { onClose, onOpenResult };
}

const value = (testID: string) => (screen.getByTestId(testID) as HTMLInputElement).value;
const edit = (testID: string, text: string) =>
  fireEvent.change(screen.getByTestId(testID), { target: { value: text } });
const confirmButton = () => screen.getByTestId('draft-confirm') as HTMLButtonElement;

const CATEGORIES = {
  items: [
    { code: 'INC-PROD', kind: 'income', label_key: 'books.category.INC-PROD' },
    { code: 'EXP-PACK', kind: 'expense', label_key: 'books.category.EXP-PACK' },
  ],
};

describe('amount rules (BR-AI-01)', () => {
  it('parses amounts into minor units for both currencies without rounding', () => {
    expect(parseAmount('80', 'EUR')).toBe(8000);
    expect(parseAmount('80,5', 'EUR')).toBe(8050);
    expect(parseAmount('1.234', 'TND')).toBe(1234);
    expect(parseAmount('1.234', 'EUR')).toBeNull();
    expect(parseAmount('abc', 'EUR')).toBeNull();
    expect(parseAmount('-5', 'EUR')).toBeNull();
  });

  it('flags a single amount above 1,000 TND, converting euros at the planning rate', () => {
    expect(isHighValue(1_000_000, 'TND')).toBe(false);
    expect(isHighValue(1_000_001, 'TND')).toBe(true);
    expect(isHighValue(20_000, 'EUR')).toBe(false); // about 680 TND
    expect(isHighValue(30_000, 'EUR')).toBe(true); // about 1,020 TND
  });
});

describe('DraftReviewScreen (SC-37)', () => {
  it('shows the understood fields, fee and net, and a verb button that names the result', async () => {
    const net = network({ [`GET ${PATH}`]: () => json(proposal()) });
    mount(net.fetchMock, { heard: 'create a link for olive oil, 80 euros' });
    expect(screen.getByTestId('draft-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByTestId('draft-fields')).toBeTruthy());
    expect(value('draft-field-title')).toBe('Olive oil 5 L');
    expect(value('draft-field-amount')).toBe('80');
    expect(value('draft-field-shipping')).toBe('10');
    expect(value('draft-field-quantity')).toBe('1');
    expect(screen.getByTestId('draft-fee').textContent).toContain('€3.20');
    expect(screen.getByTestId('draft-net').textContent).toContain('€76.80');
    expect(screen.getByTestId('draft-heard').textContent).toContain('olive oil');
    expect(screen.getByText('Create link')).toBeTruthy();
    expect(screen.queryByTestId('draft-question')).toBeNull();
    expect(confirmButton().disabled).toBe(false);
  });

  it('confirms with a key that is reused on retry, then says it is saved and opens the result', async () => {
    const result = { resource_type: 'link', resource_id: '018f1a00-0000-7000-8000-000000000333' };
    const net = network({
      [`GET ${PATH}`]: () => json(proposal()),
      [`POST ${PATH}/confirm`]: [
        () => problem(500, 'internal'),
        () => json(proposal(link(), { status: 'EXECUTED', result })),
      ],
    });
    const { onOpenResult } = mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-confirm')).toBeTruthy());

    fireEvent.click(screen.getByTestId('draft-confirm'));
    await waitFor(() => expect(screen.getByTestId('draft-problem')).toBeTruthy());
    expect(screen.getByTestId('draft-problem').textContent).toContain('Nothing was saved');
    // Nothing says "saved" before the server did.
    expect(screen.queryByTestId('draft-outcome')).toBeNull();

    fireEvent.click(screen.getByTestId('draft-confirm'));
    await waitFor(() => expect(screen.getByTestId('draft-outcome')).toBeTruthy());
    expect(screen.getByTestId('draft-outcome-text').textContent).toContain('Saved');

    const [first, second] = net.of(`POST ${PATH}/confirm`);
    expect(first!.headers.get('Idempotency-Key')).toBeTruthy();
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
    expect(first!.headers.get('X-Step-Up-Grant')).toBeNull();

    fireEvent.click(screen.getByTestId('draft-open-result'));
    expect(onOpenResult).toHaveBeenCalledWith(result);
  });

  it('marks low-confidence fields and asks first; the verb button waits for the answer', async () => {
    const net = network({
      [`GET ${PATH}`]: () => json(proposal(link(), { low_confidence_fields: ['amount_minor'] })),
    });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-question')).toBeTruthy());

    expect(screen.getByTestId('mark-amount_minor').textContent).toContain('Check this');
    expect(screen.queryByTestId('mark-title')).toBeNull();
    expect(screen.getByTestId('draft-question').textContent).toContain(
      'I understood €80.00. Is that right?',
    );
    expect(confirmButton().disabled).toBe(true);

    fireEvent.click(screen.getByTestId('draft-answer-no'));
    expect(screen.getByTestId('draft-answer-no-hint').textContent).toContain('Update draft');
    expect(confirmButton().disabled).toBe(true);

    fireEvent.click(screen.getByTestId('draft-answer-yes'));
    expect(confirmButton().disabled).toBe(false);
  });

  it('asks about an amount above 1,000 TND even when confidence is high, and not below it', async () => {
    const high = network({
      [`GET ${PATH}`]: () => json(proposal(entry({ amount_minor: 1_200_000 }))),
      'GET /v1/books/categories': () => json(CATEGORIES),
    });
    mount(high.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-question')).toBeTruthy());
    expect(screen.getByTestId('draft-question').textContent).toMatch(
      /above 1,000 TND\. Is .*1,?200.* correct\?/,
    );
    expect(screen.getByText('Save sale')).toBeTruthy();
    expect(confirmButton().disabled).toBe(true);
    cleanup();

    const low = network({
      [`GET ${PATH}`]: () => json(proposal(entry({ amount_minor: 500_000 }))),
      'GET /v1/books/categories': () => json(CATEGORIES),
    });
    mount(low.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-fields')).toBeTruthy());
    expect(screen.queryByTestId('draft-question')).toBeNull();
    expect(confirmButton().disabled).toBe(false);
  });

  it('edits a field, updates the draft so the server recomputes the fee, and reuses the key on retry', async () => {
    const updated = proposal(link({ amount_minor: 7500, fee_minor: 300, net_minor: 7200 }));
    const net = network({
      [`GET ${PATH}`]: () => json(proposal()),
      [`PATCH ${PATH}`]: [() => problem(500, 'internal'), () => json(updated)],
    });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-fields')).toBeTruthy());

    edit('draft-field-amount', '75');
    // An edited draft cannot be confirmed until the server has recomputed it.
    expect(screen.getByTestId('draft-dirty')).toBeTruthy();
    expect(confirmButton().disabled).toBe(true);

    fireEvent.click(screen.getByTestId('draft-update'));
    await waitFor(() => expect(screen.getByTestId('draft-problem')).toBeTruthy());
    fireEvent.click(screen.getByTestId('draft-update'));
    await waitFor(() => expect(screen.getByTestId('draft-net').textContent).toContain('€72.00'));
    expect(screen.getByTestId('draft-fee').textContent).toContain('€3.00');
    expect(screen.queryByTestId('draft-dirty')).toBeNull();
    expect(confirmButton().disabled).toBe(false);

    const [first, second] = net.of(`PATCH ${PATH}`);
    expect(JSON.parse(first!.body)).toEqual({ parameters: link({ amount_minor: 7500 }) });
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
  });

  it('checks a field on blur and clears the message as soon as it is valid', async () => {
    const net = network({ [`GET ${PATH}`]: () => json(proposal()) });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-fields')).toBeTruthy());

    edit('draft-field-amount', 'abc');
    expect(screen.queryByText('Enter an amount like 70 or 70.50.')).toBeNull();
    fireEvent.blur(screen.getByTestId('draft-field-amount'));
    expect(screen.getByText('Enter an amount like 70 or 70.50.')).toBeTruthy();
    edit('draft-field-amount', '70.50');
    expect(screen.queryByText('Enter an amount like 70 or 70.50.')).toBeNull();

    edit('draft-field-quantity', '0');
    fireEvent.blur(screen.getByTestId('draft-field-quantity'));
    expect(screen.getByText('Enter a quantity from 1 to 99.')).toBeTruthy();
    // Nothing is sent while a field is invalid.
    fireEvent.click(screen.getByTestId('draft-update'));
    expect(net.of(`PATCH ${PATH}`)).toHaveLength(0);
  });

  it('edits an entry: kind, category list and a duplicate notice', async () => {
    const net = network({
      [`GET ${PATH}`]: () =>
        json(
          proposal(
            entry({
              currency: 'EUR',
              amount_minor: 8000,
              duplicate_candidate_id: '018f1a00-0000-7000-8000-000000000444',
            }),
          ),
        ),
      'GET /v1/books/categories': () => json(CATEGORIES),
    });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-category-INC-PROD')).toBeTruthy());
    expect(screen.queryByTestId('draft-category-EXP-PACK')).toBeNull();
    expect(screen.getByTestId('draft-duplicate').textContent).toContain('Nothing was merged');
    expect(value('draft-field-date')).toBe('2026-12-05');
    expect(value('draft-field-counterparty')).toBe('Ali');

    edit('draft-field-date', '10/12/2026');
    fireEvent.blur(screen.getByTestId('draft-field-date'));
    expect(screen.getByText('Enter a date like 2026-12-10.')).toBeTruthy();

    fireEvent.click(screen.getByTestId('draft-entry-kind-expense'));
    expect(screen.getByTestId('draft-category-EXP-PACK')).toBeTruthy();
    expect(screen.queryByTestId('draft-category-INC-PROD')).toBeNull();
  });

  it('asks for a step-up first when the draft requires one, then sends the grant', async () => {
    const executed = proposal(link(), {
      status: 'EXECUTED',
      result: { resource_type: 'link', resource_id: '018f1a00-0000-7000-8000-000000000333' },
    });
    const net = network({
      [`GET ${PATH}`]: () => json(proposal(link(), { requires_step_up: true })),
      'POST /v1/auth/step-up/challenge': () =>
        json(
          {
            challenge_id: '018f1a00-0000-7000-8000-000000000001',
            methods: ['otp'],
            otp_destination_masked: '+216 ** *** 421',
            expires_at: '2099-12-05T19:45:00Z',
          },
          201,
        ),
      'POST /v1/auth/step-up/verify': () =>
        json({
          grant: 'sg_draft',
          purpose: 'assistant_confirm',
          expires_at: '2099-12-05T19:45:00Z',
        }),
      [`POST ${PATH}/confirm`]: () => json(executed),
    });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-confirm')).toBeTruthy());
    fireEvent.click(screen.getByTestId('draft-confirm'));

    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    expect(JSON.parse(net.of('POST /v1/auth/step-up/challenge')[0]!.body)).toEqual({
      purpose: 'assistant_confirm',
    });
    expect(net.of(`POST ${PATH}/confirm`)).toHaveLength(0);
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-verify'));

    await waitFor(() => expect(screen.getByTestId('draft-outcome')).toBeTruthy());
    expect(net.of(`POST ${PATH}/confirm`)[0]!.headers.get('X-Step-Up-Grant')).toBe('sg_draft');
  });

  it('shows the expired state, also when the server answers 409', async () => {
    const stale = network({ [`GET ${PATH}`]: () => json(proposal(link(), { status: 'EXPIRED' })) });
    const { onClose } = mount(stale.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-outcome')).toBeTruthy());
    expect(screen.getByTestId('draft-outcome-text').textContent).toContain('nothing was saved');
    expect(screen.queryByTestId('draft-confirm')).toBeNull();
    fireEvent.click(screen.getByTestId('draft-close'));
    expect(onClose).toHaveBeenCalled();
    cleanup();

    const raced = network({
      [`GET ${PATH}`]: () => json(proposal()),
      [`POST ${PATH}/confirm`]: () => problem(409, 'conflict'),
    });
    mount(raced.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-confirm')).toBeTruthy());
    fireEvent.click(screen.getByTestId('draft-confirm'));
    await waitFor(() => expect(screen.getByTestId('draft-outcome-text')).toBeTruthy());
    expect(screen.getByTestId('draft-outcome-text').textContent).toContain('expired');
  });

  it('cancels the draft through the server and leaves', async () => {
    const net = network({
      [`GET ${PATH}`]: () => json(proposal()),
      [`POST ${PATH}/reject`]: () => json(proposal(link(), { status: 'REJECTED' })),
    });
    const { onClose } = mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-cancel')).toBeTruthy());
    fireEvent.click(screen.getByTestId('draft-cancel'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(net.of(`POST ${PATH}/reject`)[0]!.headers.get('Idempotency-Key')).toBeTruthy();
  });

  it('shows an error with retry, the not-found words and the offline words', async () => {
    const net = network({
      [`GET ${PATH}`]: [() => problem(500, 'internal'), () => json(proposal())],
    });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('draft-error-retry'));
    await waitFor(() => expect(screen.getByTestId('draft-fields')).toBeTruthy());
    cleanup();

    const missing = network({ [`GET ${PATH}`]: () => problem(404, 'not_found') });
    mount(missing.fetchMock);
    await waitFor(() => expect(screen.getByTestId('draft-error')).toBeTruthy());
    expect(screen.getByTestId('draft-error').textContent).toContain('not available');
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(offline);
    await waitFor(() => expect(screen.getByTestId('draft-error')).toBeTruthy());
    expect(screen.getByTestId('draft-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('draft-loading')).toBeNull();
  });

  it('signs out when the token is refused', async () => {
    const net = network({ [`GET ${PATH}`]: () => problem(401, 'unauthenticated') });
    mount(net.fetchMock);
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in French and in darija, right to left, with labelled fields', async () => {
    const net = network({ [`GET ${PATH}`]: () => json(proposal()) });
    mount(net.fetchMock, {}, 'fr');
    await waitFor(() => expect(screen.getByText('Créer le lien')).toBeTruthy());
    expect(screen.getByLabelText('Nom du produit')).toBeTruthy();
    cleanup();

    mount(net.fetchMock, {}, 'ar-TN');
    await waitFor(() => expect(screen.getByText('اعمل الرابط')).toBeTruthy());
    expect(screen.getByLabelText('اسم المنتوج')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'اعمل الرابط' })).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
