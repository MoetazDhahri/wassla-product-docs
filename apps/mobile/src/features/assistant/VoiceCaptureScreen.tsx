import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import type { PutFile } from '../../lib/uploads';
import { Alert, Notice, Panel } from '../cards/bits';
import {
  createConversation,
  fetchLatestConversation,
  fetchTranscription,
  sendMessage,
  startTranscription,
  unavailableRecorder,
  uploadVoiceNote,
  type AudioRecorder,
  type RecordedAudio,
} from './assistant-api';

type Phase =
  | { kind: 'idle' }
  | { kind: 'listening' }
  | { kind: 'working'; step: 'upload' | 'transcribe' | 'send' }
  | { kind: 'denied' }
  | { kind: 'noSpeech' }
  | { kind: 'resting' }
  | { kind: 'failed'; messageKey: MessageKey }
  | { kind: 'reply'; text: string };

interface Job {
  audio: RecordedAudio;
  uploadKey: string;
  transcriptionKey: string;
  conversationKey: string;
  clientMessageId: string;
  messageKey: string;
  uploadId?: string;
  transcriptionId?: string;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Voice capture (SC-36): speak one sentence, see the words it heard, and go to the confirmation
 * screen. The phone passes a native recorder through `recordAudio`; web and tests keep the typed
 * fallback and can always use "Type instead".
 */
export function VoiceCaptureScreen({
  recordAudio = unavailableRecorder,
  onTypeInstead,
  onCancel,
  onDraft,
  pollMs = 800,
  maxPolls = 40,
  putFile,
}: {
  recordAudio?: AudioRecorder;
  onTypeInstead: () => void;
  onCancel: () => void;
  /** A draft is ready to review. `heard` is the transcript, shown on the review screen. */
  onDraft: (proposalId: string, heard: string) => void;
  pollMs?: number;
  maxPolls?: number;
  /** Replaces the upload to the signed URL (tests). */
  putFile?: PutFile;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [heard, setHeard] = useState('');
  const [stillWorking, setStillWorking] = useState(false);
  const job = useRef<Job | null>(null);
  const alive = useRef(true);
  const recorder = useRef(recordAudio);
  recorder.current = recordAudio;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      recorder.current.cancel?.();
    };
  }, []);

  const working = phase.kind === 'working';
  useEffect(() => {
    if (!working) {
      setStillWorking(false);
      return;
    }
    const timer = setTimeout(() => setStillWorking(true), 3000);
    return () => clearTimeout(timer);
  }, [working]);

  const fail = (failure: {
    unauthenticated: boolean;
    messageKey: MessageKey;
    code: string | null;
    status: number;
  }) => {
    if (failure.unauthenticated) signOut();
    else if (failure.code === 'ai_unavailable' || failure.status === 503)
      setPhase({ kind: 'resting' });
    else setPhase({ kind: 'failed', messageKey: failure.messageKey });
  };

  /** Runs, or resumes after a failure, the upload, transcription and message steps of one recording. */
  const process = async () => {
    const current = job.current;
    if (!current) return;

    if (!current.uploadId) {
      setPhase({ kind: 'working', step: 'upload' });
      const uploaded = await uploadVoiceNote(
        client,
        lang,
        current.audio,
        current.uploadKey,
        putFile,
      );
      if (!alive.current) return;
      if (!uploaded.ok) return fail(uploaded);
      current.uploadId = uploaded.value;
    }

    if (!current.transcriptionId) {
      setPhase({ kind: 'working', step: 'transcribe' });
      const started = await startTranscription(
        client,
        lang,
        current.uploadId,
        current.transcriptionKey,
      );
      if (!alive.current) return;
      if (!started.ok) return fail(started);
      current.transcriptionId = started.value.id;
    }

    let text: string | null = null;
    for (let attempt = 0; attempt < maxPolls; attempt += 1) {
      const result = await fetchTranscription(client, lang, current.transcriptionId);
      if (!alive.current) return;
      if (!result.ok) return fail(result);
      if (result.value.status === 'FAILED') {
        setPhase({ kind: 'noSpeech' });
        return;
      }
      if (result.value.status === 'READY') {
        text = (result.value.text ?? '').trim();
        break;
      }
      await sleep(pollMs);
      if (!alive.current) return;
    }
    if (text === null) {
      setPhase({ kind: 'failed', messageKey: 'cards.voice.error.slow' });
      return;
    }
    if (text === '') {
      setPhase({ kind: 'noSpeech' });
      return;
    }
    setHeard(text);

    setPhase({ kind: 'working', step: 'send' });
    const latest = await fetchLatestConversation(client, lang);
    if (!alive.current) return;
    if (!latest.ok) return fail(latest);
    let conversationId = latest.value?.id ?? null;
    if (!conversationId) {
      const created = await createConversation(client, lang, current.conversationKey);
      if (!alive.current) return;
      if (!created.ok) return fail(created);
      conversationId = created.value.id;
    }
    const sent = await sendMessage(
      client,
      lang,
      conversationId,
      { type: 'transcript', transcription_id: current.transcriptionId },
      { clientMessageId: current.clientMessageId, idempotencyKey: current.messageKey },
    );
    if (!alive.current) return;
    if (!sent.ok) return fail(sent);

    job.current = null;
    const reply = sent.value.reply;
    if (reply.kind === 'PROPOSAL' && reply.proposal) onDraft(reply.proposal.id, text);
    else setPhase({ kind: 'reply', text: reply.text });
  };

  const start = async () => {
    setHeard('');
    const outcome = await recordAudio.start();
    if (!alive.current) return;
    if (outcome === 'denied') setPhase({ kind: 'denied' });
    else if (outcome === 'unavailable') setPhase({ kind: 'idle' });
    else setPhase({ kind: 'listening' });
  };

  const stop = async () => {
    const audio = await recordAudio.stop();
    if (!alive.current) return;
    if (!audio || audio.sizeBytes < 1) {
      setPhase({ kind: 'noSpeech' });
      return;
    }
    job.current = {
      audio,
      uploadKey: newIdempotencyKey(),
      transcriptionKey: newIdempotencyKey(),
      conversationKey: newIdempotencyKey(),
      clientMessageId: newIdempotencyKey(),
      messageKey: newIdempotencyKey(),
    };
    await process();
  };

  const unavailable = !recordAudio.available;
  const listening = phase.kind === 'listening';

  const stateWord: { key: MessageKey; glyph: string } | null =
    phase.kind === 'listening'
      ? { key: 'cards.voice.state.listening', glyph: '●' }
      : phase.kind === 'working'
        ? {
            key: stillWorking
              ? 'cards.voice.state.stillWorking'
              : 'cards.voice.state.understanding',
            glyph: '…',
          }
        : null;

  return (
    <Screen>
      <Text variant="title-l">{t('cards.voice.title')}</Text>

      {unavailable ? (
        <Notice testID="voice-unavailable" text={t('cards.voice.unavailable')} />
      ) : null}

      <View style={{ alignItems: 'center', gap: space.s3 }}>
        <Pressable
          testID="voice-mic"
          accessibilityRole="button"
          accessibilityLabel={t('cards.voice.mic')}
          accessibilityState={{ disabled: unavailable || working }}
          disabled={unavailable || working}
          onPress={() => void (listening ? stop() : start())}
          style={({ pressed }) => ({
            width: 104,
            height: 104,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: listening ? color.danger : color.actionSubtle,
            borderWidth: 2,
            borderColor: listening ? color.danger : color.actionPrimary,
            opacity: pressed ? 0.82 : unavailable || working ? 0.5 : 1,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          })}
        >
          <Text variant="title-l" tone={listening ? 'onAction' : 'primary'}>
            {listening ? '■' : '●'}
          </Text>
        </Pressable>
        {stateWord ? (
          <StatusChip
            label={t(stateWord.key)}
            tone="neutral"
            glyph={stateWord.glyph}
            testID="voice-state"
          />
        ) : null}
      </View>

      {phase.kind === 'idle' && !unavailable ? (
        <Text tone="secondary" testID="voice-example">
          {t('cards.voice.example')}
        </Text>
      ) : null}

      {heard ? (
        <Panel title={t('cards.voice.heard')} testID="voice-heard">
          <Text>{heard}</Text>
        </Panel>
      ) : null}

      {phase.kind === 'denied' ? (
        <Alert testID="voice-denied" text={t('cards.voice.denied')} />
      ) : null}
      {phase.kind === 'noSpeech' ? (
        <Alert testID="voice-nospeech" text={t('cards.voice.noSpeech')} />
      ) : null}
      {phase.kind === 'resting' ? (
        <Alert testID="voice-resting" text={t('cards.voice.resting')} />
      ) : null}
      {phase.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="voice-error" text={t(phase.messageKey)} />
          {job.current ? (
            <Button
              label={t('links.action.retry')}
              variant="secondary"
              onPress={() => void process()}
              testID="voice-retry"
            />
          ) : null}
        </View>
      ) : null}
      {phase.kind === 'reply' ? (
        <Panel testID="voice-reply">
          <Text>{phase.text}</Text>
        </Panel>
      ) : null}

      <Button
        label={t(listening ? 'cards.voice.action.stop' : 'cards.voice.action.speak')}
        onPress={() => void (listening ? stop() : start())}
        disabled={unavailable || working}
        testID="voice-toggle"
      />
      <Button
        label={t('cards.voice.action.type')}
        variant={
          unavailable || phase.kind === 'denied' || phase.kind === 'resting'
            ? 'primary'
            : 'secondary'
        }
        onPress={onTypeInstead}
        testID="voice-type"
      />
      <Button
        label={t('cards.voice.action.cancel')}
        variant="quiet"
        onPress={() => {
          recordAudio.cancel?.();
          onCancel();
        }}
        testID="voice-cancel"
      />
    </Screen>
  );
}
