import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, Screen, StatusChip, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatDateTime } from '../../lib/money-input';
import { fetchDispute, fetchDisputes, respondToDispute, type Dispute } from './disputes-api';
import { canReply, disputeReasonKey, disputeStateLook } from './look';

type ListState =
  | { kind: 'loading' }
  | { kind: 'ready'; items: Dispute[]; nextCursor: string | null; loadingMore: boolean }
  | { kind: 'failed'; messageKey: MessageKey };

type Selected =
  | { kind: 'none' }
  | { kind: 'loading'; id: string }
  | { kind: 'ready'; dispute: Dispute }
  | { kind: 'failed'; id: string; messageKey: MessageKey };

/** P3-028 minimal seller side: the list, the buyer's report, and the reply. */
export function DisputesScreen({ onBack }: { onBack: () => void }) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [selected, setSelected] = useState<Selected>({ kind: 'none' });
  // Ignores a page that arrives after the list reloaded or the screen left.
  const generation = useRef(0);
  const detailGeneration = useRef(0);

  const loadFirst = useCallback(async () => {
    const mine = ++generation.current;
    setList({ kind: 'loading' });
    const result = await fetchDisputes(client);
    if (mine !== generation.current) return;
    if (result.ok) {
      setList({
        kind: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setList({ kind: 'failed', messageKey: result.messageKey });
    }
  }, [client, signOut]);

  useEffect(() => {
    void loadFirst();
    return () => {
      generation.current++;
      detailGeneration.current++;
    };
  }, [loadFirst]);

  const loadMore = async () => {
    if (list.kind !== 'ready' || list.nextCursor === null || list.loadingMore) return;
    const { items, nextCursor } = list;
    const mine = generation.current;
    setList({ kind: 'ready', items, nextCursor, loadingMore: true });
    const result = await fetchDisputes(client, nextCursor);
    if (mine !== generation.current) return;
    if (result.ok) {
      setList({
        kind: 'ready',
        items: [...items, ...result.items],
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setList({ kind: 'ready', items, nextCursor, loadingMore: false });
    }
  };

  const open = async (id: string) => {
    const mine = ++detailGeneration.current;
    setSelected({ kind: 'loading', id });
    const result = await fetchDispute(client, id);
    if (mine !== detailGeneration.current) return;
    if (result.ok) setSelected({ kind: 'ready', dispute: result.dispute });
    else if (result.unauthenticated) signOut();
    else setSelected({ kind: 'failed', id, messageKey: result.messageKey });
  };

  const backToList = () => {
    detailGeneration.current++;
    setSelected({ kind: 'none' });
    void loadFirst();
  };

  if (selected.kind !== 'none') {
    return (
      <Screen>
        <Button
          label={t('disputes.back')}
          variant="quiet"
          onPress={backToList}
          testID="back-to-disputes"
        />
        {selected.kind === 'loading' ? (
          <View
            testID="dispute-loading"
            accessibilityRole="progressbar"
            style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
          >
            <ActivityIndicator color={color.actionPrimary} />
            <Text tone="secondary">{t('disputes.loading')}</Text>
          </View>
        ) : null}
        {selected.kind === 'failed' ? (
          <View style={{ gap: space.s3 }}>
            <View
              accessibilityRole="alert"
              style={{
                padding: space.s3,
                borderRadius: radius.md,
                backgroundColor: color.dangerBackground,
              }}
            >
              <Text tone="danger" testID="dispute-error">
                {t(selected.messageKey)}
              </Text>
            </View>
            <Button
              label={t('disputes.action.retry')}
              variant="secondary"
              onPress={() => void open(selected.id)}
              testID="retry-dispute"
            />
          </View>
        ) : null}
        {selected.kind === 'ready' ? (
          <DisputeDetail
            key={selected.dispute.id}
            dispute={selected.dispute}
            onReplied={(dispute) => setSelected({ kind: 'ready', dispute })}
          />
        ) : null}
      </Screen>
    );
  }

  const empty = list.kind === 'ready' && list.items.length === 0;

  return (
    <Screen>
      <Button
        label={t('disputes.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-from-disputes"
      />
      <Text variant="title-l">{t('disputes.title')}</Text>

      {list.kind === 'loading' ? (
        <View
          testID="disputes-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('disputes.loading')}</Text>
        </View>
      ) : null}

      {list.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <View
            accessibilityRole="alert"
            style={{
              padding: space.s3,
              borderRadius: radius.md,
              backgroundColor: color.dangerBackground,
            }}
          >
            <Text tone="danger" testID="disputes-error">
              {t(list.messageKey)}
            </Text>
          </View>
          <Button
            label={t('disputes.action.retry')}
            variant="secondary"
            onPress={() => void loadFirst()}
            testID="retry-disputes"
          />
        </View>
      ) : null}

      {empty ? (
        <View
          testID="disputes-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">{t('disputes.empty.title')}</Text>
          <Text tone="secondary">{t('disputes.empty.body')}</Text>
        </View>
      ) : null}

      {list.kind === 'ready'
        ? list.items.map((dispute) => {
            const look = disputeStateLook(dispute.state);
            return (
              <Pressable
                key={dispute.id}
                testID={`dispute-${dispute.id}`}
                accessibilityRole="button"
                onPress={() => void open(dispute.id)}
                style={({ pressed }) => ({
                  gap: space.s2,
                  padding: space.s4,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: color.borderSubtle,
                  backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
                })}
              >
                <View
                  style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}
                >
                  <Text variant="heading">{t(disputeReasonKey(dispute.reason))}</Text>
                  <StatusChip
                    label={t(look.labelKey)}
                    tone={look.tone}
                    glyph={look.glyph}
                    testID={`dispute-state-${dispute.id}`}
                  />
                </View>
                <Text tone="secondary">
                  {t('disputes.opened', { date: formatDateTime(dispute.opened_at, lang) })}
                </Text>
              </Pressable>
            );
          })
        : null}

      {list.kind === 'ready' && list.nextCursor !== null ? (
        <Button
          label={t('disputes.action.more')}
          variant="secondary"
          onPress={() => void loadMore()}
          loading={list.loadingMore}
          testID="more-disputes"
        />
      ) : null}
    </Screen>
  );
}

function DisputeDetail({
  dispute,
  onReplied,
}: {
  dispute: Dispute;
  onReplied: (dispute: Dispute) => void;
}) {
  const { t, lang } = useI18n();
  const look = disputeStateLook(dispute.state);
  const reportable = canReply(dispute.state);

  return (
    <>
      <View style={{ gap: space.s2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
          <Text variant="title-l">{t(disputeReasonKey(dispute.reason))}</Text>
          <StatusChip
            label={t(look.labelKey)}
            tone={look.tone}
            glyph={look.glyph}
            testID="dispute-detail-state"
          />
        </View>
        <Text tone="secondary">
          {t('disputes.opened', { date: formatDateTime(dispute.opened_at, lang) })}
        </Text>
      </View>

      <View
        testID="dispute-report"
        style={{
          gap: space.s2,
          padding: space.s4,
          borderRadius: radius.lg,
          backgroundColor: color.surface,
        }}
      >
        <Text variant="heading">{t('disputes.report.title')}</Text>
        <Text>{dispute.text ?? t('disputes.report.empty')}</Text>
      </View>

      {dispute.seller_response === null || dispute.seller_response === undefined ? null : (
        <View
          testID="dispute-response"
          style={{
            gap: space.s2,
            padding: space.s4,
            borderRadius: radius.lg,
            backgroundColor: color.surfaceRaised,
          }}
        >
          <Text variant="heading">{t('disputes.response.title')}</Text>
          <Text>{dispute.seller_response}</Text>
        </View>
      )}

      {reportable ? (
        <ReplyForm dispute={dispute} onReplied={onReplied} />
      ) : (
        <Text tone="secondary" testID="dispute-closed">
          {t('disputes.closed')}
        </Text>
      )}

      {reportable ? (
        <Text tone="secondary" testID="dispute-deadline">
          {t('disputes.deadline', { date: formatDate(dispute.response_due_at, lang) })}
        </Text>
      ) : null}
    </>
  );
}

function ReplyForm({
  dispute,
  onReplied,
}: {
  dispute: Dispute;
  onReplied: (dispute: Dispute) => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per payload: retrying the same reply reuses it.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const send = async () => {
    const body = text.trim();
    if (body.length === 0) {
      setError('disputes.reply.required');
      return;
    }
    if (attempt.current?.fingerprint !== body) {
      attempt.current = { fingerprint: body, key: newIdempotencyKey() };
    }
    setBusy(true);
    setError(null);
    const result = await respondToDispute(client, dispute.id, body, attempt.current.key);
    setBusy(false);
    if (result.ok) onReplied(result.dispute);
    else if (result.unauthenticated) signOut();
    else setError(result.messageKey);
  };

  return (
    <View style={{ gap: space.s3 }}>
      <Text variant="heading">{t('disputes.reply.title')}</Text>
      <Text tone="secondary">{t('disputes.reply.hint')}</Text>
      <TextField
        label={t('disputes.reply.field')}
        value={text}
        onChangeText={(next) => {
          setText(next);
          setError(null);
        }}
        multiline
        maxLength={2000}
        error={error === null ? undefined : t(error)}
        testID="field-reply"
      />
      <Button
        label={t('disputes.action.send')}
        onPress={() => void send()}
        loading={busy}
        testID="send-reply"
      />
    </View>
  );
}
