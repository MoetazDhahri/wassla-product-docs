import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Screen, Text, TextField, color, radius, size, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatMoney } from '../../lib/money-input';
import type { PhotoPicker } from '../../lib/uploads';
import { useResource } from '../../lib/useResource';
import { Alert, Card, FailedBlock, Loading, PhotoField } from './Bits';
import { hasPassed } from './deadlines';
import {
  appealDispute,
  fetchDispute,
  respondToDispute,
  type DisputeResponseChoice,
  type SellerDispute,
} from './fulfilment-api';
import { usePhotoUploads } from './usePhotoUploads';

/** Shortest explanation when the seller disagrees (a few real sentences, not a word). */
export const REPLY_MIN = 20;
/** Shortest appeal reason (the appeal rule asks for a written reason of 50 characters). */
export const APPEAL_MIN = 50;
const TEXT_MAX = 2000;
const PHOTOS_MAX = 5;

/**
 * SC-19: reply to a problem ("I agree to refund" or "I disagree and will send evidence"), or
 * appeal a decision with a reason and new evidence. Agreeing to a refund asks for a named
 * confirmation first. When the time has passed it explains the consequence instead.
 */
export function RespondScreen({
  disputeId,
  mode = 'respond',
  onBack,
  onDone,
  pickPhoto,
  now,
}: {
  disputeId: string;
  mode?: 'respond' | 'appeal';
  onBack: (disputeId: string) => void;
  onDone: (disputeId: string) => void;
  pickPhoto?: PhotoPicker;
  now?: number;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const dispute = useResource(
    useCallback(() => fetchDispute(client, disputeId, lang), [client, disputeId, lang]),
  );
  const nowMs = now ?? Date.now();
  const appeal = mode === 'appeal';

  return (
    <Screen>
      <Button
        label={t('fulfilment.respond.action.backToDispute')}
        variant="quiet"
        onPress={() => onBack(disputeId)}
        testID="respond-back"
      />
      <Text variant="title-l">
        {t(appeal ? 'fulfilment.appeal.title' : 'fulfilment.respond.title')}
      </Text>

      {dispute.state.kind === 'loading' ? (
        <Loading testID="respond-loading" text={t('fulfilment.loading')} />
      ) : null}
      {dispute.state.kind === 'failed' ? (
        <FailedBlock
          testID="respond-load-error"
          retryTestID="retry-respond-load"
          text={t(dispute.state.messageKey)}
          onRetry={() => void dispute.reload()}
        />
      ) : null}
      {dispute.state.kind === 'ready' ? (
        <Form
          dispute={dispute.state.value}
          appeal={appeal}
          nowMs={nowMs}
          pickPhoto={pickPhoto}
          onDone={() => onDone(disputeId)}
        />
      ) : null}
    </Screen>
  );
}

function Form({
  dispute,
  appeal,
  nowMs,
  pickPhoto,
  onDone,
}: {
  dispute: SellerDispute;
  appeal: boolean;
  nowMs: number;
  pickPhoto: PhotoPicker | undefined;
  onDone: () => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [choice, setChoice] = useState<DisputeResponseChoice | null>(null);
  const [choiceError, setChoiceError] = useState(false);
  const [text, setText] = useState('');
  const [textError, setTextError] = useState<MessageKey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [sent, setSent] = useState<DisputeResponseChoice | 'APPEAL' | null>(null);
  const photos = usePhotoUploads(client, 'dispute_evidence', pickPhoto, PHOTOS_MAX);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const amount = formatMoney(dispute.amount_minor, dispute.currency, lang);
  const minLength = appeal ? APPEAL_MIN : REPLY_MIN;
  const trimmed = text.trim();
  const textRequired = appeal || choice === 'DISAGREE';
  const textOk = !textRequired || trimmed.length >= minLength;
  const textErrorKey: MessageKey = appeal
    ? 'fulfilment.appeal.text.error'
    : 'fulfilment.respond.text.error';

  // The server decides who may act; the deadline note covers the time having passed.
  const blocked = appeal
    ? !dispute.can_appeal
    : !dispute.can_respond ||
      (dispute.state === 'OPEN' && hasPassed(dispute.response_due_at, nowMs));

  if (sent) {
    return (
      <Card
        testID="respond-done"
        tone="notice"
        title={t(
          sent === 'APPEAL' ? 'fulfilment.appeal.done.title' : 'fulfilment.respond.done.title',
        )}
      >
        <Text>
          {t(
            sent === 'APPEAL'
              ? 'fulfilment.appeal.done.body'
              : sent === 'AGREE_REFUND'
                ? 'fulfilment.respond.done.agree'
                : 'fulfilment.respond.done.disagree',
          )}
        </Text>
        <Button
          label={t('fulfilment.respond.action.backToDispute')}
          onPress={onDone}
          testID="respond-open-dispute"
        />
      </Card>
    );
  }

  if (blocked) {
    const key: MessageKey = appeal
      ? dispute.state === 'DECIDED'
        ? 'fulfilment.appeal.passed'
        : 'fulfilment.appeal.cannot'
      : dispute.seller_choice !== null
        ? 'fulfilment.respond.alreadyReplied'
        : dispute.state === 'OPEN'
          ? 'fulfilment.dispute.deadline.passed'
          : 'fulfilment.respond.cannot';
    return (
      <Card testID="respond-blocked">
        <Text testID="respond-blocked-text">{t(key)}</Text>
      </Card>
    );
  }

  const validate = (): boolean => {
    let valid = true;
    if (!appeal && choice === null) {
      setChoiceError(true);
      valid = false;
    }
    if (!textOk) {
      setTextError(textErrorKey);
      valid = false;
    }
    return valid;
  };

  const submit = async () => {
    const ids = photos.uploadIds;
    const agree = !appeal && choice === 'AGREE_REFUND';
    const body = appeal
      ? { text: trimmed, ...(ids.length > 0 ? { upload_ids: ids } : {}) }
      : {
          choice: choice as DisputeResponseChoice,
          ...(trimmed !== '' ? { text: trimmed } : {}),
          ...(!agree && ids.length > 0 ? { upload_ids: ids } : {}),
        };
    // One key per payload: a retry of the same answer reuses it.
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setError(null);
    const result = appeal
      ? await appealDispute(
          client,
          dispute.id,
          body as { text: string; upload_ids?: string[] },
          attempt.current.key,
          lang,
        )
      : await respondToDispute(
          client,
          dispute.id,
          body as { choice: DisputeResponseChoice; text?: string; upload_ids?: string[] },
          attempt.current.key,
          lang,
        );
    setBusy(false);
    if (result.ok) {
      setOffline(false);
      setSent(appeal ? 'APPEAL' : (choice as DisputeResponseChoice));
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setOffline(result.offline);
      setError(result.messageKey);
    }
  };

  const onSend = () => {
    if (!validate()) return;
    if (!appeal && choice === 'AGREE_REFUND' && !confirming) {
      setConfirming(true);
      return;
    }
    void submit();
  };

  const sendLabel = offline
    ? t('fulfilment.needsInternet')
    : t(appeal ? 'fulfilment.appeal.action.send' : 'fulfilment.respond.action.send');

  return (
    <>
      <Text tone="secondary">
        {t(appeal ? 'fulfilment.appeal.intro' : 'fulfilment.respond.intro', {
          ref: dispute.order_public_ref,
          amount,
        })}
      </Text>

      {!appeal ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('fulfilment.respond.choice.label')}
          style={{ gap: space.s2 }}
          testID="respond-choice"
        >
          <Text variant="label">{t('fulfilment.respond.choice.label')}</Text>
          <ChoiceRow
            testID="respond-choice-agree"
            label={t('fulfilment.respond.choice.agree')}
            checked={choice === 'AGREE_REFUND'}
            onPress={() => {
              setChoice('AGREE_REFUND');
              setChoiceError(false);
              setTextError(null);
              setConfirming(false);
            }}
          />
          <ChoiceRow
            testID="respond-choice-disagree"
            label={t('fulfilment.respond.choice.disagree')}
            checked={choice === 'DISAGREE'}
            onPress={() => {
              setChoice('DISAGREE');
              setChoiceError(false);
              setConfirming(false);
            }}
          />
          {choiceError ? (
            <Text variant="caption" tone="danger" testID="respond-choice-error" aria-live="polite">
              {t('fulfilment.respond.choice.error')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {!appeal && choice === 'AGREE_REFUND' ? (
        <Text tone="secondary" testID="respond-agree-note">
          {t('fulfilment.respond.agree.note', { amount })}
        </Text>
      ) : null}

      {appeal || choice !== null ? (
        <TextField
          testID="respond-text"
          label={t(
            appeal
              ? 'fulfilment.appeal.text.label'
              : choice === 'AGREE_REFUND'
                ? 'fulfilment.respond.text.labelAgree'
                : 'fulfilment.respond.text.labelDisagree',
          )}
          hint={
            appeal
              ? t('fulfilment.appeal.text.hint', { min: APPEAL_MIN })
              : t('fulfilment.respond.text.hint')
          }
          value={text}
          onChangeText={(value) => {
            setText(value);
            if (textError && (!textRequired || value.trim().length >= minLength)) {
              setTextError(null);
            }
          }}
          onBlur={() => {
            if (!textOk) setTextError(textErrorKey);
          }}
          error={textError ? t(textError, { min: minLength }) : undefined}
          maxLength={TEXT_MAX}
          multiline
        />
      ) : null}

      {appeal || choice === 'DISAGREE' ? (
        <>
          <PhotoField
            testID="respond-photos"
            label={t(appeal ? 'fulfilment.appeal.photos.label' : 'fulfilment.respond.photos.label')}
            hint={t(appeal ? 'fulfilment.appeal.photos.hint' : 'fulfilment.respond.photos.hint')}
            uploads={photos}
          />
          {!appeal ? (
            <Text variant="caption" tone="muted">
              {t('fulfilment.respond.tracking')}
            </Text>
          ) : null}
        </>
      ) : null}

      {error ? <Alert testID="respond-error" text={t(error)} /> : null}

      {confirming ? (
        <Card testID="respond-confirm" title={t('fulfilment.respond.confirm.title', { amount })}>
          <Text>
            {t('fulfilment.respond.confirm.body', { ref: dispute.order_public_ref, amount })}
          </Text>
          <Button
            testID="respond-confirm-refund"
            variant="danger"
            label={
              offline
                ? t('fulfilment.needsInternet')
                : t('fulfilment.respond.confirm.action', { amount })
            }
            onPress={() => void submit()}
            loading={busy}
          />
          <Button
            testID="respond-confirm-cancel"
            variant="quiet"
            label={t('fulfilment.action.back')}
            onPress={() => setConfirming(false)}
          />
        </Card>
      ) : (
        <View style={{ gap: space.s2 }}>
          <Button
            testID="respond-send"
            label={sendLabel}
            onPress={onSend}
            disabled={photos.uploading || photos.failed}
            loading={busy}
          />
          {photos.uploading ? (
            <Text variant="caption" tone="secondary">
              {t('fulfilment.photos.busy')}
            </Text>
          ) : null}
          {photos.failed ? (
            <Text variant="caption" tone="secondary">
              {t('fulfilment.photos.failed')}
            </Text>
          ) : null}
        </View>
      )}
    </>
  );
}

function ChoiceRow({
  label,
  checked,
  onPress,
  testID,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={onPress}
      style={{
        minHeight: size.targetMin,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s3,
        padding: space.s3,
        borderRadius: radius.md,
        borderWidth: checked ? 2 : 1,
        borderColor: checked ? color.actionPrimary : color.borderControl,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text>{checked ? '◉' : '○'}</Text>
      <View style={{ flex: 1 }}>
        <Text>{label}</Text>
      </View>
    </Pressable>
  );
}
