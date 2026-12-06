import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { PutFile } from '../../lib/uploads';
import { failureFrom, offlineFailure, type ApiResult } from '../cards/api-result';

export type AssistantConversation = components['schemas']['AssistantConversation'];
export type AssistantMessage = components['schemas']['AssistantMessage'];
export type AssistantTurn = components['schemas']['AssistantTurn'];
export type Proposal = components['schemas']['Proposal'];
export type ProposalParameters = components['schemas']['ProposalParameters'];
export type Transcription = components['schemas']['Transcription'];
export type BookCategory = components['schemas']['BookCategory'];

export const HISTORY_PAGE_SIZE = 50;

/** GET /v1/assistant/conversations, newest first; the screen resumes the first one. */
export async function fetchLatestConversation(
  client: ApiClient,
  lang: Lang,
): Promise<ApiResult<AssistantConversation | null>> {
  try {
    const { data, error, response } = await client.GET('/v1/assistant/conversations', {
      params: { query: { limit: 1 }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.items[0] ?? null };
    return failureFrom(error, response.status, 'cards.assistant.error.load');
  } catch {
    return offlineFailure('cards.assistant.error.offline');
  }
}

/** POST /v1/assistant/conversations. */
export async function createConversation(
  client: ApiClient,
  lang: Lang,
  idempotencyKey: string,
): Promise<ApiResult<AssistantConversation>> {
  try {
    const { data, error, response } = await client.POST('/v1/assistant/conversations', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { language: lang },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.assistant.error.send');
  } catch {
    return offlineFailure('cards.assistant.error.offline');
  }
}

/** GET /v1/assistant/conversations/{id}/messages. Returned oldest first for display. */
export async function fetchMessages(
  client: ApiClient,
  lang: Lang,
  conversationId: string,
): Promise<ApiResult<AssistantMessage[]>> {
  try {
    const { data, error, response } = await client.GET(
      '/v1/assistant/conversations/{id}/messages',
      {
        params: {
          path: { id: conversationId },
          query: { limit: HISTORY_PAGE_SIZE },
          header: { 'Accept-Language': lang },
        },
      },
    );
    if (data) return { ok: true, value: [...data.items].reverse() };
    return failureFrom(error, response.status, 'cards.assistant.error.load');
  } catch {
    return offlineFailure('cards.assistant.error.offline');
  }
}

export type AssistantInput = components['schemas']['AssistantInput'];

/**
 * POST /v1/assistant/conversations/{id}/messages. `clientMessageId` and `idempotencyKey` stay the
 * same when the seller retries the same message. A 503 `ai_unavailable` means the models are down.
 */
export async function sendMessage(
  client: ApiClient,
  lang: Lang,
  conversationId: string,
  input: AssistantInput,
  ids: { clientMessageId: string; idempotencyKey: string },
): Promise<ApiResult<AssistantTurn>> {
  try {
    const { data, error, response } = await client.POST(
      '/v1/assistant/conversations/{id}/messages',
      {
        params: {
          path: { id: conversationId },
          header: { 'Idempotency-Key': ids.idempotencyKey, 'Accept-Language': lang },
        },
        body: { client_message_id: ids.clientMessageId, input },
      },
    );
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.assistant.error.send');
  } catch {
    return offlineFailure('cards.assistant.error.offline');
  }
}

/** GET /v1/assistant/proposals/{id}. */
export async function fetchProposal(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<ApiResult<Proposal>> {
  try {
    const { data, error, response } = await client.GET('/v1/assistant/proposals/{id}', {
      params: { path: { id }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(
      error,
      response.status,
      response.status === 404 ? 'cards.draft.error.notFound' : 'cards.draft.error.load',
    );
  } catch {
    return offlineFailure('cards.draft.error.offline');
  }
}

/** PATCH /v1/assistant/proposals/{id}: the server re-validates and recomputes fee and net. */
export async function updateProposal(
  client: ApiClient,
  lang: Lang,
  id: string,
  parameters: ProposalParameters,
  idempotencyKey: string,
): Promise<ApiResult<Proposal>> {
  try {
    const { data, error, response } = await client.PATCH('/v1/assistant/proposals/{id}', {
      params: {
        path: { id },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
      body: { parameters },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.draft.error.update');
  } catch {
    return offlineFailure('cards.draft.error.offline');
  }
}

/** POST /v1/assistant/proposals/{id}/confirm: the only way a draft becomes real. */
export async function confirmProposal(
  client: ApiClient,
  lang: Lang,
  id: string,
  idempotencyKey: string,
  grant?: string,
): Promise<ApiResult<Proposal>> {
  try {
    const { data, error, response } = await client.POST('/v1/assistant/proposals/{id}/confirm', {
      params: {
        path: { id },
        header: {
          'Idempotency-Key': idempotencyKey,
          'Accept-Language': lang,
          ...(grant ? { 'X-Step-Up-Grant': grant } : {}),
        },
      },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.draft.error.confirm');
  } catch {
    return offlineFailure('cards.draft.error.offline');
  }
}

/** POST /v1/assistant/proposals/{id}/reject. */
export async function rejectProposal(
  client: ApiClient,
  lang: Lang,
  id: string,
  idempotencyKey: string,
): Promise<ApiResult<Proposal>> {
  try {
    const { data, error, response } = await client.POST('/v1/assistant/proposals/{id}/reject', {
      params: {
        path: { id },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.draft.error.reject');
  } catch {
    return offlineFailure('cards.draft.error.offline');
  }
}

/** GET /v1/books/categories: the fixed list used to pick a category on an entry draft. */
export async function fetchCategories(
  client: ApiClient,
  lang: Lang,
): Promise<ApiResult<BookCategory[]>> {
  try {
    const { data, error, response } = await client.GET('/v1/books/categories', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.items };
    return failureFrom(error, response.status, 'cards.draft.error.load');
  } catch {
    return offlineFailure('cards.draft.error.offline');
  }
}

/** A voice note the recorder produced. */
export interface RecordedAudio {
  body: Blob;
  contentType: 'audio/mp4' | 'audio/webm';
  sizeBytes: number;
}

/**
 * Records one spoken sentence. No audio package is installed, so the default reports
 * `available: false` and the voice screen falls back to "Type instead". A platform build supplies
 * a real recorder through the screen's `recordAudio` prop.
 */
export interface AudioRecorder {
  available: boolean;
  start: () => Promise<'recording' | 'denied' | 'unavailable'>;
  /** Ends the recording and returns it, or null when nothing was captured. */
  stop: () => Promise<RecordedAudio | null>;
  cancel?: () => void;
}

export const unavailableRecorder: AudioRecorder = {
  available: false,
  start: async () => 'unavailable',
  stop: async () => null,
};

const defaultPut: PutFile = async (url, headers, body) => {
  const response = await fetch(url, { method: 'PUT', headers, body });
  return { ok: response.ok };
};

/** Uploads a voice note (`voice_note` intent, then PUT) and returns its upload id. */
export async function uploadVoiceNote(
  client: ApiClient,
  lang: Lang,
  audio: RecordedAudio,
  idempotencyKey: string,
  put: PutFile = defaultPut,
): Promise<ApiResult<string>> {
  try {
    const { data, error, response } = await client.POST('/v1/uploads/intents', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: {
        purpose: 'voice_note',
        content_type: audio.contentType,
        size_bytes: audio.sizeBytes,
      },
    });
    if (!data) return failureFrom(error, response.status, 'cards.voice.error.generic');
    // The contract mock returns a documentation-only storage host. The transcription mock only
    // needs the upload id, so do not block the demo on a PUT that host will never accept.
    const mockUpload = data.upload_url.includes('wassla.example');
    let sent: { ok: boolean } = { ok: false };
    try {
      sent = await put(data.upload_url, data.headers, audio.body);
    } catch {
      sent = { ok: false };
    }
    if (!sent.ok && !mockUpload) return failureFrom(null, 500, 'cards.voice.error.generic');
    return { ok: true, value: data.upload_id };
  } catch {
    return offlineFailure('cards.voice.error.offline');
  }
}

/** POST /v1/voice/transcriptions: starts transcribing an uploaded voice note. */
export async function startTranscription(
  client: ApiClient,
  lang: Lang,
  uploadId: string,
  idempotencyKey: string,
): Promise<ApiResult<Transcription>> {
  try {
    const { data, error, response } = await client.POST('/v1/voice/transcriptions', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { upload_id: uploadId, language_hint: lang },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.voice.error.generic');
  } catch {
    return offlineFailure('cards.voice.error.offline');
  }
}

/** GET /v1/voice/transcriptions/{id}. */
export async function fetchTranscription(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<ApiResult<Transcription>> {
  try {
    const { data, error, response } = await client.GET('/v1/voice/transcriptions/{id}', {
      params: { path: { id }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failureFrom(error, response.status, 'cards.voice.error.generic');
  } catch {
    return offlineFailure('cards.voice.error.offline');
  }
}
