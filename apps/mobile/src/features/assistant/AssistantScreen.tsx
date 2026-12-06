import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatMoney } from '../../lib/money-input';
import { Alert, Fact, FailedBlock, Loading, Notice, Panel } from '../cards/bits';
import {
  createConversation,
  fetchLatestConversation,
  fetchMessages,
  sendMessage,
  type AssistantMessage,
  type Proposal,
} from './assistant-api';
import { draftKindKey } from './draft-fields';

const SUGGESTIONS: MessageKey[] = [
  'cards.assistant.suggestion.link',
  'cards.assistant.suggestion.sale',
  'cards.assistant.suggestion.fee',
];

const MAX_LENGTH = 1000;

interface Attempt {
  text: string;
  clientMessageId: string;
  key: string;
}

/**
 * Assistant chat (SC-35): conversation, suggestion chips, voice button, text field and draft cards.
 * The assistant only proposes; a draft card opens the confirmation screen (SC-37).
 */
export function AssistantScreen({
  onOpenDraft,
  onOpenVoice,
  onOpenBooks,
  onOpenOrder,
}: {
  onOpenDraft: (proposalId: string) => void;
  onOpenVoice: () => void;
  /** Where "You can still add entries in Books" leads when the assistant is resting. */
  onOpenBooks?: () => void;
  onOpenOrder?: (orderId: string) => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();

  const [history, setHistory] = useState<
    { kind: 'loading' } | { kind: 'ready' } | { kind: 'failed'; messageKey: MessageKey }
  >({ kind: 'loading' });
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [resting, setResting] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const conversationId = useRef<string | null>(null);
  const createKey = useRef(newIdempotencyKey());
  const attempt = useRef<Attempt | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setHistory({ kind: 'loading' });
    const latest = await fetchLatestConversation(client, lang);
    if (!alive.current) return;
    if (!latest.ok) {
      if (latest.unauthenticated) signOut();
      else setHistory({ kind: 'failed', messageKey: latest.messageKey });
      return;
    }
    if (!latest.value) {
      setHistory({ kind: 'ready' });
      return;
    }
    conversationId.current = latest.value.id;
    const list = await fetchMessages(client, lang, latest.value.id);
    if (!alive.current) return;
    if (!list.ok) {
      if (list.unauthenticated) signOut();
      else setHistory({ kind: 'failed', messageKey: list.messageKey });
      return;
    }
    setMessages(list.value);
    setHistory({ kind: 'ready' });
  }, [client, lang, signOut]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (raw: string) => {
    const value = raw.trim();
    if (value === '' || sending) return;
    if (attempt.current?.text !== value) {
      attempt.current = {
        text: value,
        clientMessageId: newIdempotencyKey(),
        key: newIdempotencyKey(),
      };
    }
    const current = attempt.current;
    setSending(true);
    setProblem(null);
    setResting(false);

    if (!conversationId.current) {
      const created = await createConversation(client, lang, createKey.current);
      if (!alive.current) return;
      if (!created.ok) {
        setSending(false);
        if (created.unauthenticated) signOut();
        else setProblem(created.messageKey);
        return;
      }
      conversationId.current = created.value.id;
    }

    const result = await sendMessage(
      client,
      lang,
      conversationId.current,
      { type: 'text', text: value },
      { clientMessageId: current.clientMessageId, idempotencyKey: current.key },
    );
    if (!alive.current) return;
    setSending(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else if (result.code === 'ai_unavailable' || result.status === 503) setResting(true);
      else setProblem(result.messageKey);
      return;
    }
    attempt.current = null;
    setText('');
    setMessages((previous) => [...previous, result.value.user_message, result.value.reply]);
  };

  const first = history.kind === 'ready' && messages.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('cards.assistant.title')}</Text>
      <Text variant="caption" tone="secondary" testID="assistant-scope">
        {t('cards.assistant.scope')}
      </Text>

      {history.kind === 'loading' ? (
        <Loading testID="assistant-loading" text={t('cards.assistant.loading')} />
      ) : null}
      {history.kind === 'failed' ? (
        <FailedBlock
          messageKey={history.messageKey}
          onRetry={() => void load()}
          testID="assistant-load-error"
        />
      ) : null}

      {first ? (
        <Panel testID="assistant-first">
          <Text>{t('cards.assistant.intro')}</Text>
          <View style={{ gap: space.s2 }}>
            {SUGGESTIONS.map((key) => (
              <Button
                key={key}
                label={t(key)}
                variant="secondary"
                onPress={() => void send(t(key))}
                disabled={sending}
                testID={`suggestion-${key.split('.').pop()}`}
              />
            ))}
          </View>
        </Panel>
      ) : null}

      <View accessibilityLiveRegion="polite" style={{ gap: space.s3 }} testID="assistant-thread">
        {messages.map((message) => (
          <MessageView
            key={message.id}
            message={message}
            busy={sending}
            onAnswer={(value) => void send(value)}
            onOpenDraft={onOpenDraft}
            {...(onOpenOrder ? { onOpenOrder } : {})}
          />
        ))}
        {sending ? (
          <Loading testID="assistant-sending" text={t('cards.assistant.thinking')} />
        ) : null}
      </View>

      {resting ? (
        <Panel testID="assistant-resting">
          <Text>{t('cards.assistant.resting')}</Text>
          {onOpenBooks ? (
            <Button
              label={t('cards.assistant.openBooks')}
              onPress={onOpenBooks}
              testID="open-books"
            />
          ) : null}
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void send(text)}
            disabled={text.trim() === ''}
            testID="assistant-resting-retry"
          />
        </Panel>
      ) : null}
      {problem ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="assistant-problem" text={t(problem)} />
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void send(text)}
            disabled={text.trim() === ''}
            testID="assistant-retry"
          />
        </View>
      ) : null}

      <View style={{ gap: space.s3 }}>
        <TextField
          label={t('cards.assistant.field.message')}
          hint={t('cards.assistant.field.hint')}
          value={text}
          onChangeText={setText}
          maxLength={MAX_LENGTH}
          multiline
          testID="assistant-input"
        />
        <View style={{ flexDirection: 'row', gap: space.s3 }}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('cards.assistant.action.send')}
              onPress={() => void send(text)}
              disabled={text.trim() === ''}
              loading={sending}
              testID="assistant-send"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('cards.assistant.action.speak')}
              variant="secondary"
              onPress={onOpenVoice}
              testID="assistant-speak"
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}

function MessageView({
  message,
  busy,
  onAnswer,
  onOpenDraft,
  onOpenOrder,
}: {
  message: AssistantMessage;
  busy: boolean;
  onAnswer: (value: string) => void;
  onOpenDraft: (proposalId: string) => void;
  onOpenOrder?: (orderId: string) => void;
}) {
  const { t } = useI18n();
  const mine = message.role === 'user';
  return (
    <View testID={`message-${message.id}`} style={{ gap: space.s2 }}>
      <View
        accessible
        accessibilityLabel={`${t(mine ? 'cards.assistant.who.you' : 'cards.assistant.who.assistant')}: ${message.text}`}
        style={{
          alignSelf: mine ? 'flex-end' : 'flex-start',
          maxWidth: '90%',
          gap: space.s1,
          padding: space.s3,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: mine ? color.actionPrimary : color.borderSubtle,
          backgroundColor: mine ? color.actionSubtle : color.surfaceRaised,
        }}
      >
        <Text variant="caption" tone="muted">
          {t(mine ? 'cards.assistant.who.you' : 'cards.assistant.who.assistant')}
        </Text>
        <Text>{message.text}</Text>
      </View>

      {message.secret_removed ? (
        <Notice testID={`secret-removed-${message.id}`} text={t('cards.assistant.secretRemoved')} />
      ) : null}

      {message.kind === 'QUESTION' && message.options.length > 0 ? (
        <View style={{ gap: space.s2 }}>
          {message.options.map((option) => (
            <Button
              key={option.id}
              label={option.label}
              variant="secondary"
              disabled={busy}
              onPress={() => onAnswer(option.value)}
              testID={`option-${option.id}`}
            />
          ))}
        </View>
      ) : null}

      {message.kind === 'PROPOSAL' && message.proposal ? (
        <DraftCard proposal={message.proposal} onOpen={() => onOpenDraft(message.proposal!.id)} />
      ) : null}

      {message.kind === 'INFO_CARD' && message.info_card ? (
        <InfoCard card={message.info_card} {...(onOpenOrder ? { onOpenOrder } : {})} />
      ) : null}
    </View>
  );
}

/** A draft in the chat: what was understood in a line or two, and the way to review it. */
export function DraftCard({ proposal, onOpen }: { proposal: Proposal; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const p = proposal.parameters;
  const expired =
    proposal.status === 'PENDING' && new Date(proposal.expires_at).getTime() < Date.now();
  const status = expired ? 'EXPIRED' : proposal.status;

  let summary = '';
  if (p.kind === 'create_link') {
    summary = `${p.title} · ${formatMoney(p.amount_minor, p.currency, lang)}`;
  } else if (p.kind === 'record_entry') {
    summary = [p.counterparty_name, formatMoney(p.amount_minor, p.currency, lang)]
      .filter(Boolean)
      .join(' · ');
  } else if (p.kind === 'bill_payment') {
    summary = `${p.biller_name} · ${formatMoney(p.amount_minor, p.currency, lang)}`;
  } else if (p.kind === 'biller_change') {
    summary = p.biller_name;
  }

  const done: Record<
    string,
    { label: MessageKey; glyph: string; tone: 'success' | 'neutral' | 'danger' }
  > = {
    EXECUTED: { label: 'cards.draft.status.EXECUTED', glyph: '✓', tone: 'success' },
    REJECTED: { label: 'cards.draft.status.REJECTED', glyph: '✕', tone: 'neutral' },
    EXPIRED: { label: 'cards.draft.status.EXPIRED', glyph: '○', tone: 'neutral' },
    FAILED: { label: 'cards.draft.status.FAILED', glyph: '!', tone: 'danger' },
  };
  const look = done[status];

  return (
    <Panel testID={`draft-card-${proposal.id}`}>
      <Text variant="label" tone="secondary">
        {t(draftKindKey(p))}
      </Text>
      {summary ? <Text variant="heading">{summary}</Text> : null}
      {look ? (
        <StatusChip label={t(look.label)} tone={look.tone} glyph={look.glyph} />
      ) : (
        <Button
          label={t('cards.assistant.action.reviewDraft')}
          onPress={onOpen}
          testID={`open-draft-${proposal.id}`}
        />
      )}
    </Panel>
  );
}

function InfoCard({
  card,
  onOpenOrder,
}: {
  card: NonNullable<AssistantMessage['info_card']>;
  onOpenOrder?: (orderId: string) => void;
}) {
  const { t, lang } = useI18n();
  if (card.type === 'wallet_balance') {
    return (
      <Panel title={t('cards.assistant.info.wallet')} testID="info-wallet">
        {(card.balances ?? []).map((b) => (
          <View key={b.currency} style={{ gap: space.s1 }}>
            <Fact
              label={t('cards.assistant.info.available')}
              value={formatMoney(b.available_minor, b.currency, lang)}
            />
            <Fact
              label={t('cards.assistant.info.held')}
              value={formatMoney(b.held_minor, b.currency, lang)}
            />
          </View>
        ))}
      </Panel>
    );
  }
  if (card.type === 'books_summary' && card.books) {
    const b = card.books;
    return (
      <Panel title={t('cards.assistant.info.books')} testID="info-books">
        <Fact
          label={t('cards.assistant.info.income')}
          value={formatMoney(b.income_minor, b.currency, lang)}
        />
        <Fact
          label={t('cards.assistant.info.expense')}
          value={formatMoney(b.expense_minor, b.currency, lang)}
        />
        <Fact
          label={t('cards.assistant.info.net')}
          value={formatMoney(b.net_minor, b.currency, lang)}
        />
      </Panel>
    );
  }
  if (card.type === 'fee_explanation' && card.fee) {
    const f = card.fee;
    return (
      <Panel title={t('cards.assistant.info.fee')} testID="info-fee">
        <Fact
          label={t('cards.assistant.info.buyerPays')}
          value={formatMoney(f.total_minor, f.currency, lang)}
        />
        <Fact
          label={t('cards.assistant.info.feeAmount')}
          value={formatMoney(f.fee_minor, f.currency, lang)}
        />
        <Fact
          label={t('cards.assistant.info.youReceive')}
          value={formatMoney(f.net_minor, f.currency, lang)}
        />
      </Panel>
    );
  }
  if (card.type === 'order_summary' && card.order_id && onOpenOrder) {
    const orderId = card.order_id;
    return (
      <Panel testID="info-order">
        <Button
          label={t('cards.assistant.info.openOrder')}
          variant="secondary"
          onPress={() => onOpenOrder(orderId)}
          testID="open-order"
        />
      </Panel>
    );
  }
  return null;
}
