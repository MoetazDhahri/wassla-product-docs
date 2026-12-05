import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import type { AudioRecorder } from '../src/features/assistant/assistant-api';
import { VoiceCaptureScreen } from '../src/features/assistant/VoiceCaptureScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const CONVERSATION_ID = '018f1a00-0000-7000-8000-000000000180';
const PROPOSAL_ID = '018f1a00-0000-7000-8000-000000000190';
const UPLOAD_ID = '018f1a00-0000-7000-8000-000000000500';
const TRANSCRIPTION_ID = '018f1a00-0000-7000-8000-000000000600';
const MESSAGES = `/v1/assistant/conversations/${CONVERSATION_ID}/messages`;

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
  const { getAccessToken } = useSession();
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: getAccessToken,
    fetch: fetchMock as typeof fetch,
  });
  return <ApiProvider client={client}>{children}</ApiProvider>;
}

function recorder(overrides: Partial<AudioRecorder> = {}): AudioRecorder {
  return {
    available: true,
    start: vi.fn(async () => 'recording' as const),
    stop: vi.fn(async () => ({
      body: new Blob(['voice']),
      contentType: 'audio/webm' as const,
      sizeBytes: 5,
    })),
    cancel: vi.fn(),
    ...overrides,
  };
}

function mount(
  fetchMock: unknown,
  props: Partial<Parameters<typeof VoiceCaptureScreen>[0]> = {},
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
) {
  const handlers = { onTypeInstead: vi.fn(), onCancel: vi.fn(), onDraft: vi.fn() };
  const putFile = vi.fn(async () => ({ ok: true }));
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>
          <VoiceCaptureScreen {...handlers} pollMs={5} putFile={putFile} {...props} />
        </I18nProvider>
      </Harness>
    </SessionProvider>,
  );
  return { ...handlers, putFile };
}

const happyRoutes = (overrides: Record<string, Answer | Answer[]> = {}) => ({
  'POST /v1/uploads/intents': () =>
    json(
      {
        upload_id: UPLOAD_ID,
        upload_url: 'https://storage.test/put',
        method: 'PUT',
        headers: { 'Content-Type': 'audio/webm' },
        expires_at: '2099-12-05T19:45:00Z',
      },
      201,
    ),
  'POST /v1/voice/transcriptions': () =>
    json(
      { id: TRANSCRIPTION_ID, status: 'PENDING', text: null, language: null, created_at: 'x' },
      202,
    ),
  [`GET /v1/voice/transcriptions/${TRANSCRIPTION_ID}`]: [
    () =>
      json({
        id: TRANSCRIPTION_ID,
        status: 'PENDING',
        text: null,
        language: null,
        created_at: 'x',
      }),
    () =>
      json({
        id: TRANSCRIPTION_ID,
        status: 'READY',
        text: 'Record a sale of 150 dinars to Ali',
        language: 'en',
        created_at: 'x',
      }),
  ],
  'GET /v1/assistant/conversations': () => json({ items: [] }),
  'POST /v1/assistant/conversations': () =>
    json(
      { id: CONVERSATION_ID, title: null, language: 'en', created_at: 'x', last_message_at: null },
      201,
    ),
  [`POST ${MESSAGES}`]: () =>
    json(
      {
        user_message: {
          id: 'u1',
          role: 'user',
          kind: 'TEXT',
          text: 'Record a sale',
          language: 'en',
          options: [],
          proposal: null,
          info_card: null,
          secret_removed: false,
          created_at: 'x',
        },
        reply: {
          id: 'a1',
          role: 'assistant',
          kind: 'PROPOSAL',
          text: 'I prepared a sale.',
          language: 'en',
          options: [],
          proposal: {
            id: PROPOSAL_ID,
            status: 'PENDING',
            parameters: {},
            low_confidence_fields: [],
            requires_step_up: false,
            step_up_reason_key: null,
            source: 'voice',
            result: null,
            expires_at: '2099-12-05T20:10:00Z',
            created_at: 'x',
          },
          info_card: null,
          secret_removed: false,
          created_at: 'x',
        },
      },
      201,
    ),
  ...overrides,
});

async function speakAndStop() {
  fireEvent.click(screen.getByTestId('voice-toggle'));
  await waitFor(() => expect(screen.getByTestId('voice-state').textContent).toContain('Listening'));
  fireEvent.click(screen.getByTestId('voice-toggle'));
}

describe('VoiceCaptureScreen (SC-36)', () => {
  it('falls back to "Type instead" when there is no recorder', () => {
    const net = network({});
    const { onTypeInstead, onCancel } = mount(net.fetchMock);
    expect(screen.getByTestId('voice-unavailable').textContent).toContain('not available');
    expect((screen.getByTestId('voice-toggle') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByTestId('voice-type'));
    expect(onTypeInstead).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('voice-cancel'));
    expect(onCancel).toHaveBeenCalled();
    expect(net.fetchMock).not.toHaveBeenCalled();
  });

  it('explains how to turn the microphone on when permission is denied', async () => {
    const net = network({});
    const { onTypeInstead } = mount(net.fetchMock, {
      recordAudio: recorder({ start: vi.fn(async () => 'denied' as const) }),
    });
    expect(screen.getByTestId('voice-example').textContent).toContain('Record a sale');
    fireEvent.click(screen.getByTestId('voice-toggle'));
    await waitFor(() => expect(screen.getByTestId('voice-denied')).toBeTruthy());
    expect(screen.getByTestId('voice-denied').textContent).toContain('phone settings');
    fireEvent.click(screen.getByTestId('voice-type'));
    expect(onTypeInstead).toHaveBeenCalled();
  });

  it('records, transcribes, shows what it heard and opens the draft', async () => {
    const net = network(happyRoutes());
    const { onDraft, putFile } = mount(net.fetchMock, { recordAudio: recorder() });

    await speakAndStop();
    await waitFor(() =>
      expect(onDraft).toHaveBeenCalledWith(PROPOSAL_ID, 'Record a sale of 150 dinars to Ali'),
    );
    expect(screen.getByTestId('voice-heard').textContent).toContain('150 dinars');

    const intent = JSON.parse(net.of('POST /v1/uploads/intents')[0]!.body);
    expect(intent).toEqual({ purpose: 'voice_note', content_type: 'audio/webm', size_bytes: 5 });
    expect(putFile).toHaveBeenCalledTimes(1);
    expect(JSON.parse(net.of('POST /v1/voice/transcriptions')[0]!.body)).toEqual({
      upload_id: UPLOAD_ID,
      language_hint: 'en',
    });
    expect(net.of(`GET /v1/voice/transcriptions/${TRANSCRIPTION_ID}`).length).toBe(2);
    const sent = JSON.parse(net.of(`POST ${MESSAGES}`)[0]!.body);
    expect(sent.input).toEqual({ type: 'transcript', transcription_id: TRANSCRIPTION_ID });
    expect(net.of('POST /v1/uploads/intents')[0]!.headers.get('Idempotency-Key')).toBeTruthy();
  });

  it('says "Still working" after three seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const net = network(
      happyRoutes({
        [`GET /v1/voice/transcriptions/${TRANSCRIPTION_ID}`]: () =>
          json({
            id: TRANSCRIPTION_ID,
            status: 'PENDING',
            text: null,
            language: null,
            created_at: 'x',
          }),
      }),
    );
    mount(net.fetchMock, { recordAudio: recorder(), pollMs: 500 });
    await speakAndStop();
    await waitFor(() =>
      expect(screen.getByTestId('voice-state').textContent).toContain('Understanding'),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(screen.getByTestId('voice-state').textContent).toContain('Still working');
    // Leaving mid-way must not leave work running: unmount quietly.
    cleanup();
  });

  it('asks the seller to try again when nothing was heard', async () => {
    const empty = network(
      happyRoutes({
        [`GET /v1/voice/transcriptions/${TRANSCRIPTION_ID}`]: () =>
          json({
            id: TRANSCRIPTION_ID,
            status: 'READY',
            text: '  ',
            language: 'en',
            created_at: 'x',
          }),
      }),
    );
    mount(empty.fetchMock, { recordAudio: recorder() });
    await speakAndStop();
    await waitFor(() => expect(screen.getByTestId('voice-nospeech')).toBeTruthy());
    expect(screen.getByTestId('voice-nospeech').textContent).toContain('did not hear anything');
    expect(empty.of(`POST ${MESSAGES}`)).toHaveLength(0);
    cleanup();

    const silent = network({});
    mount(silent.fetchMock, { recordAudio: recorder({ stop: vi.fn(async () => null) }) });
    await speakAndStop();
    await waitFor(() => expect(screen.getByTestId('voice-nospeech')).toBeTruthy());
    expect(silent.fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the recording and reuses the same keys when the seller retries', async () => {
    const net = network(
      happyRoutes({
        [`POST ${MESSAGES}`]: [
          () => problem(500, 'internal'),
          happyRoutes()[`POST ${MESSAGES}`] as Answer,
        ],
      }),
    );
    const { onDraft } = mount(net.fetchMock, { recordAudio: recorder() });
    await speakAndStop();
    await waitFor(() => expect(screen.getByTestId('voice-error')).toBeTruthy());
    expect(screen.getByTestId('voice-error').textContent).toContain('Nothing was saved');

    fireEvent.click(screen.getByTestId('voice-retry'));
    await waitFor(() => expect(onDraft).toHaveBeenCalled());
    const [first, second] = net.of(`POST ${MESSAGES}`);
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
    expect(JSON.parse(second!.body).client_message_id).toBe(
      JSON.parse(first!.body).client_message_id,
    );
    // The recording was uploaded once, not again.
    expect(net.of('POST /v1/uploads/intents')).toHaveLength(1);
  });

  it('offers typing when the speech service is down', async () => {
    const net = network(
      happyRoutes({ 'POST /v1/voice/transcriptions': () => problem(503, 'ai_unavailable') }),
    );
    mount(net.fetchMock, { recordAudio: recorder() });
    await speakAndStop();
    await waitFor(() => expect(screen.getByTestId('voice-resting')).toBeTruthy());
    expect(screen.getByTestId('voice-resting').textContent).toContain('The assistant is resting');
  });

  it('shows the offline words instead of a spinner', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(fetchMock, { recordAudio: recorder() });
    await speakAndStop();
    await waitFor(() => expect(screen.getByTestId('voice-error')).toBeTruthy());
    expect(screen.getByTestId('voice-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('voice-state')).toBeNull();
  });

  it('shows a reply that is not a draft, in the voice screen', async () => {
    const base = happyRoutes();
    const net = network({
      ...base,
      [`POST ${MESSAGES}`]: () =>
        json(
          {
            user_message: {
              id: 'u1',
              role: 'user',
              kind: 'TEXT',
              text: 'x',
              language: 'en',
              options: [],
              proposal: null,
              info_card: null,
              secret_removed: false,
              created_at: 'x',
            },
            reply: {
              id: 'a1',
              role: 'assistant',
              kind: 'TEXT',
              text: 'The fee is 4%, €3.20.',
              language: 'en',
              options: [],
              proposal: null,
              info_card: null,
              secret_removed: false,
              created_at: 'x',
            },
          },
          201,
        ),
    });
    const { onDraft } = mount(net.fetchMock, { recordAudio: recorder() });
    await speakAndStop();
    await waitFor(() => expect(screen.getByTestId('voice-reply')).toBeTruthy());
    expect(screen.getByTestId('voice-reply').textContent).toContain('The fee is 4%');
    expect(onDraft).not.toHaveBeenCalled();
  });

  it('renders in French and in darija, right to left, with labelled buttons', () => {
    const net = network({});
    mount(net.fetchMock, { recordAudio: recorder() }, 'fr');
    expect(screen.getByText('Touchez pour parler')).toBeTruthy();
    expect(screen.getByText('Écrire à la place')).toBeTruthy();
    cleanup();

    mount(net.fetchMock, { recordAudio: recorder() }, 'ar-TN');
    expect(screen.getByRole('button', { name: 'اضغط باش تحكي' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'اكتب بدلها' })).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
