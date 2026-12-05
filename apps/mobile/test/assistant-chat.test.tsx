import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { AssistantScreen } from '../src/features/assistant/AssistantScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

const CONVERSATION_ID = '018f1a00-0000-7000-8000-000000000180';
const PROPOSAL_ID = '018f1a00-0000-7000-8000-000000000190';

function message(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f1a00-0000-7000-8000-0000000002${String(n).padStart(2, '0')}`,
    role: 'assistant',
    kind: 'TEXT',
    text: `Message ${n}`,
    language: 'en',
    options: [],
    proposal: null,
    info_card: null,
    secret_removed: false,
    created_at: '2026-12-05T19:40:00Z',
    ...overrides,
  };
}

function proposal(overrides: Record<string, unknown> = {}) {
  return {
    id: PROPOSAL_ID,
    status: 'PENDING',
    parameters: {
      kind: 'create_link',
      title: 'Olive oil 5 L',
      amount_minor: 8000,
      currency: 'EUR',
      shipping_minor: 1000,
      quantity: 1,
      fee_minor: 320,
      net_minor: 7680,
    },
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

const conversation = {
  id: CONVERSATION_ID,
  title: null,
  language: 'en',
  created_at: '2026-12-05T19:40:00Z',
  last_message_at: null,
};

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

function mount(fetchMock: unknown, ui: ReactNode, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

const MESSAGES = `/v1/assistant/conversations/${CONVERSATION_ID}/messages`;

function type(text: string) {
  fireEvent.change(screen.getByTestId('assistant-input'), { target: { value: text } });
}

function screenProps(overrides: Partial<Parameters<typeof AssistantScreen>[0]> = {}) {
  return {
    onOpenDraft: vi.fn(),
    onOpenVoice: vi.fn(),
    onOpenBooks: vi.fn(),
    onOpenOrder: vi.fn(),
    ...overrides,
  };
}

describe('AssistantScreen (SC-35)', () => {
  it('greets a first use with the scope line and three suggestions', async () => {
    const net = network({ 'GET /v1/assistant/conversations': () => json({ items: [] }) });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />);
    expect(screen.getByTestId('assistant-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByTestId('assistant-first')).toBeTruthy());
    expect(screen.getByTestId('assistant-scope').textContent).toContain('I cannot move money');
    expect(screen.getByTestId('assistant-first').textContent).toContain('virtual assistant');
    expect(screen.getByTestId('suggestion-link')).toBeTruthy();
    expect(screen.getByTestId('suggestion-sale')).toBeTruthy();
    expect(screen.getByTestId('suggestion-fee')).toBeTruthy();
    // No conversation is created until the seller says something.
    expect(net.of('POST /v1/assistant/conversations')).toHaveLength(0);
  });

  it('shows the earlier conversation oldest first and the draft card of a proposal', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [conversation] }),
      [`GET ${MESSAGES}`]: () =>
        json({
          // The contract returns newest first.
          items: [
            message(2, { kind: 'PROPOSAL', text: 'I prepared a link.', proposal: proposal() }),
            message(1, { role: 'user', text: 'Create a link for olive oil' }),
          ],
          next_cursor: null,
        }),
    });
    const props = screenProps();
    mount(net.fetchMock, <AssistantScreen {...props} />);

    await waitFor(() => expect(screen.getByText('Create a link for olive oil')).toBeTruthy());
    const thread = screen.getByTestId('assistant-thread').textContent ?? '';
    expect(thread.indexOf('Create a link for olive oil')).toBeLessThan(
      thread.indexOf('I prepared a link.'),
    );
    expect(screen.queryByTestId('assistant-first')).toBeNull();

    const card = screen.getByTestId(`draft-card-${PROPOSAL_ID}`);
    expect(card.textContent).toContain('Payment link');
    expect(card.textContent).toContain('Olive oil 5 L');
    expect(card.textContent).toContain('€80.00');
    fireEvent.click(screen.getByTestId(`open-draft-${PROPOSAL_ID}`));
    expect(props.onOpenDraft).toHaveBeenCalledWith(PROPOSAL_ID);
  });

  it('sends a typed message, creating the conversation first, and shows the reply', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [] }),
      'POST /v1/assistant/conversations': () => json(conversation, 201),
      [`POST ${MESSAGES}`]: () =>
        json(
          {
            user_message: message(1, { role: 'user', text: 'What is the fee on 80 euros?' }),
            reply: message(2, { text: 'The fee is 4%, €3.20. You receive €76.80.' }),
          },
          201,
        ),
    });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByTestId('assistant-first')).toBeTruthy());

    // Nothing to send yet: the button is off.
    expect((screen.getByTestId('assistant-send') as HTMLButtonElement).disabled).toBe(true);
    type('What is the fee on 80 euros?');
    fireEvent.click(screen.getByTestId('assistant-send'));

    await waitFor(() => expect(screen.getByText(/The fee is 4%/)).toBeTruthy());
    expect((screen.getByTestId('assistant-input') as HTMLInputElement).value).toBe('');

    const created = net.of('POST /v1/assistant/conversations')[0]!;
    expect(JSON.parse(created.body)).toEqual({ language: 'en' });
    expect(created.headers.get('Idempotency-Key')).toBeTruthy();
    const sent = net.of(`POST ${MESSAGES}`)[0]!;
    const body = JSON.parse(sent.body);
    expect(body.input).toEqual({ type: 'text', text: 'What is the fee on 80 euros?' });
    expect(body.client_message_id).toBeTruthy();
    expect(sent.headers.get('Idempotency-Key')).toBeTruthy();
    expect(sent.headers.get('Accept-Language')).toBe('en');
  });

  it('keeps the typed text and reuses the same ids when the seller retries', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [conversation] }),
      [`GET ${MESSAGES}`]: () => json({ items: [message(1)], next_cursor: null }),
      [`POST ${MESSAGES}`]: [
        () => problem(500, 'internal'),
        () =>
          json(
            {
              user_message: message(3, { role: 'user', text: 'Hello' }),
              reply: message(4, { text: 'Hi.' }),
            },
            201,
          ),
      ],
    });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByText('Message 1')).toBeTruthy());

    type('Hello');
    fireEvent.click(screen.getByTestId('assistant-send'));
    await waitFor(() => expect(screen.getByTestId('assistant-problem')).toBeTruthy());
    expect(screen.getByTestId('assistant-problem').textContent).toContain('Nothing was saved');
    expect((screen.getByTestId('assistant-input') as HTMLInputElement).value).toBe('Hello');

    fireEvent.click(screen.getByTestId('assistant-retry'));
    await waitFor(() => expect(screen.getByText('Hi.')).toBeTruthy());
    const [first, second] = net.of(`POST ${MESSAGES}`);
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
    expect(JSON.parse(second!.body).client_message_id).toBe(
      JSON.parse(first!.body).client_message_id,
    );
  });

  it('answers a clarifying question with the chosen button', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [conversation] }),
      [`GET ${MESSAGES}`]: () =>
        json({
          items: [
            message(1, {
              kind: 'QUESTION',
              text: 'Did you mean 2,000 DT?',
              options: [
                { id: 'yes', label: 'Yes, 2,000 DT', value: '2000 TND' },
                { id: 'no', label: 'No', value: 'no' },
              ],
            }),
          ],
          next_cursor: null,
        }),
      [`POST ${MESSAGES}`]: () =>
        json(
          {
            user_message: message(2, { role: 'user', text: '2000 TND' }),
            reply: message(3, { text: 'Thanks.' }),
          },
          201,
        ),
    });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByTestId('option-yes')).toBeTruthy());
    fireEvent.click(screen.getByTestId('option-yes'));
    await waitFor(() => expect(screen.getByText('Thanks.')).toBeTruthy());
    expect(JSON.parse(net.of(`POST ${MESSAGES}`)[0]!.body).input).toEqual({
      type: 'text',
      text: '2000 TND',
    });
  });

  it('warns when a code was removed from the message', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [conversation] }),
      [`GET ${MESSAGES}`]: () =>
        json({
          items: [message(1, { role: 'user', text: 'My code is [removed]', secret_removed: true })],
          next_cursor: null,
        }),
    });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByTestId(`secret-removed-${message(1).id}`)).toBeTruthy());
    expect(screen.getByTestId(`secret-removed-${message(1).id}`).textContent).toContain(
      'never asks for a code',
    );
  });

  it('shows the resting state with the way to Books when the model is unavailable', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [conversation] }),
      [`GET ${MESSAGES}`]: () => json({ items: [message(1)], next_cursor: null }),
      [`POST ${MESSAGES}`]: () => problem(503, 'ai_unavailable'),
    });
    const props = screenProps();
    mount(net.fetchMock, <AssistantScreen {...props} />);
    await waitFor(() => expect(screen.getByText('Message 1')).toBeTruthy());
    type('Add a sale');
    fireEvent.click(screen.getByTestId('assistant-send'));

    await waitFor(() => expect(screen.getByTestId('assistant-resting')).toBeTruthy());
    expect(screen.getByTestId('assistant-resting').textContent).toContain(
      'The assistant is resting. You can still add entries in Books.',
    );
    fireEvent.click(screen.getByTestId('open-books'));
    expect(props.onOpenBooks).toHaveBeenCalled();
    expect((screen.getByTestId('assistant-input') as HTMLInputElement).value).toBe('Add a sale');
  });

  it('says the assistant needs internet when offline and keeps the message', async () => {
    let online = true;
    const fetchMock = vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === '/v1/assistant/conversations') return json({ items: [conversation] });
      if (input.method === 'GET') return json({ items: [message(1)], next_cursor: null });
      if (!online) throw new TypeError('Failed to fetch');
      return json({}, 500);
    });
    mount(fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByText('Message 1')).toBeTruthy());
    online = false;
    type('Hello');
    fireEvent.click(screen.getByTestId('assistant-send'));
    await waitFor(() => expect(screen.getByTestId('assistant-problem')).toBeTruthy());
    expect(screen.getByTestId('assistant-problem').textContent).toContain(
      'Assistant needs internet',
    );
    expect(screen.queryByTestId('assistant-sending')).toBeNull();
    expect((screen.getByTestId('assistant-input') as HTMLInputElement).value).toBe('Hello');
  });

  it('shows an error with retry when the conversation cannot load, and signs out on 401', async () => {
    const net = network({
      'GET /v1/assistant/conversations': [
        () => problem(500, 'internal'),
        () => json({ items: [] }),
      ],
    });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByTestId('assistant-load-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('assistant-load-error-retry'));
    await waitFor(() => expect(screen.getByTestId('assistant-first')).toBeTruthy());
    cleanup();

    const refused = network({
      'GET /v1/assistant/conversations': () => problem(401, 'unauthenticated'),
    });
    mount(refused.fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('shows the offline words when the history cannot be fetched', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(fetchMock, <AssistantScreen {...screenProps()} />);
    await waitFor(() => expect(screen.getByTestId('assistant-load-error')).toBeTruthy());
    expect(screen.getByTestId('assistant-load-error').textContent).toContain('needs internet');
    expect(screen.queryByTestId('assistant-loading')).toBeNull();
  });

  it('shows a fee explanation card and opens voice capture from Speak', async () => {
    const net = network({
      'GET /v1/assistant/conversations': () => json({ items: [conversation] }),
      [`GET ${MESSAGES}`]: () =>
        json({
          items: [
            message(1, {
              kind: 'INFO_CARD',
              text: 'The fee is 4%, €3.20. You receive €76.80.',
              info_card: {
                type: 'fee_explanation',
                fee: {
                  total_minor: 8000,
                  currency: 'EUR',
                  fee_minor: 320,
                  net_minor: 7680,
                  settlement: { currency: 'EUR', amount_minor: 7680 },
                },
              },
            }),
          ],
          next_cursor: null,
        }),
    });
    const props = screenProps();
    mount(net.fetchMock, <AssistantScreen {...props} />);
    await waitFor(() => expect(screen.getByTestId('info-fee')).toBeTruthy());
    expect(screen.getByTestId('info-fee').textContent).toContain('€76.80');
    fireEvent.click(screen.getByTestId('assistant-speak'));
    expect(props.onOpenVoice).toHaveBeenCalled();
  });

  it('renders in French and in darija, right to left, with labelled buttons', async () => {
    const net = network({ 'GET /v1/assistant/conversations': () => json({ items: [] }) });
    mount(net.fetchMock, <AssistantScreen {...screenProps()} />, 'fr');
    await waitFor(() => expect(screen.getByText('Parler')).toBeTruthy());
    expect(screen.getByTestId('assistant-scope').textContent).toContain('Je peux préparer');
    cleanup();

    mount(net.fetchMock, <AssistantScreen {...screenProps()} />, 'ar-TN');
    await waitFor(() => expect(screen.getByRole('button', { name: 'احكي' })).toBeTruthy());
    expect(screen.getByTestId('assistant-scope').textContent).toContain('ما نجمش نحرّك الفلوس');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByLabelText('رسالة للمساعد')).toBeTruthy();
  });
});
