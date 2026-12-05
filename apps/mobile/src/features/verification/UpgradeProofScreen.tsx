import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import type { PhotoPicker, PutFile } from '../../lib/uploads';
import { useResource } from '../../lib/useResource';
import {
  fetchKycStatus,
  fetchReleasedCount,
  submitKyc,
  type KycChecklistItem,
  type KycStatus,
} from './kyc-api';
import { ORDERS_FOR_L2 } from './level-limits';
import { PhotoBlock } from './PhotoBlock';
import { rejectMessage } from './reject-reason';
import { Alert, BlockError, Card, Loading, Note } from './ui';
import { useKycDocument } from './useKycDocument';

type ProofKind = 'ACTIVITY_PROOF' | 'COMPANY_DOCUMENT';

const IDENTITY_KINDS = ['ID_FRONT', 'ID_BACK', 'SELFIE', 'RIB'];

/**
 * SC-09 Upgrade proof: proof of activity for level 2 (with the progress of released orders) or the
 * company or tax document for level 3. The contract has no field for a typed tax or registration
 * number, so level 3 takes the document photo only.
 */
export function UpgradeProofScreen({
  pickPhoto,
  putFile,
  onDone,
  onBack,
}: {
  pickPhoto?: PhotoPicker;
  putFile?: PutFile;
  onDone?: () => void;
  onBack?: () => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const status = useResource(useCallback(() => fetchKycStatus(client, lang), [client, lang]));

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.proof.title')}
      </Text>
      {status.state.kind === 'loading' ? (
        <Loading testID="proof-loading" text={t('verification.loading')} />
      ) : null}
      {status.state.kind === 'failed' ? (
        <BlockError
          testID="proof"
          messageKey={status.state.messageKey}
          onRetry={() => void status.reload()}
        />
      ) : null}
      {status.state.kind === 'ready' ? (
        <ProofBody
          status={status.state.value}
          pickPhoto={pickPhoto}
          putFile={putFile}
          onDone={onDone}
        />
      ) : null}
      <Button
        label={t('verification.action.toHub')}
        variant="quiet"
        onPress={() => onBack?.()}
        testID="proof-back"
      />
    </Screen>
  );
}

function ProofBody({
  status,
  pickPhoto,
  putFile,
  onDone,
}: {
  status: KycStatus;
  pickPhoto: PhotoPicker | undefined;
  putFile: PutFile | undefined;
  onDone: (() => void) | undefined;
}) {
  const { t } = useI18n();
  if (status.checklist.some((item) => IDENTITY_KINDS.includes(item.kind))) {
    return <Note text={t('verification.proof.identityFirst')} testID="proof-identity-first" />;
  }
  const item = status.checklist.find(
    (i): i is KycChecklistItem & { kind: ProofKind } =>
      i.kind === 'ACTIVITY_PROOF' || i.kind === 'COMPANY_DOCUMENT',
  );
  if (!item) {
    return <Note text={t('verification.proof.top')} testID="proof-top" />;
  }
  return (
    <ProofForm
      key={item.kind}
      item={item}
      level={status.level}
      pickPhoto={pickPhoto}
      putFile={putFile}
      onDone={onDone}
    />
  );
}

function ProofForm({
  item,
  level,
  pickPhoto,
  putFile,
  onDone,
}: {
  item: KycChecklistItem & { kind: ProofKind };
  level: string;
  pickPhoto: PhotoPicker | undefined;
  putFile: PutFile | undefined;
  onDone: (() => void) | undefined;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const isL2 = item.kind === 'ACTIVITY_PROOF';
  const doc = useKycDocument(item.kind, pickPhoto, putFile);
  const [added, setAdded] = useState(false);
  const [sentStatus, setSentStatus] = useState<KycStatus | null>(null);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const submitKey = useRef(newIdempotencyKey());

  const submit = async () => {
    setBusy(true);
    setSubmitError(null);
    const result = await submitKyc(client, submitKey.current, lang);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setSubmitError(result.messageKey);
      return;
    }
    setSentStatus(result.value);
  };

  const upload = async () => {
    if (await doc.send()) {
      setAdded(true);
      await submit();
    }
  };

  const upgraded = sentStatus !== null && sentStatus.level !== level;
  const waiting = item.state === 'UPLOADED' && !added;
  const rejected = item.state === 'REJECTED' && doc.phase === 'idle';
  const canUpload = item.state === 'MISSING' || item.state === 'REJECTED';

  return (
    <>
      <Card
        testID="proof-card"
        title={t(isL2 ? 'verification.proof.l2.title' : 'verification.proof.l3.title')}
      >
        <Text tone="secondary">
          {t(isL2 ? 'verification.proof.l2.intro' : 'verification.proof.l3.intro')}
        </Text>
      </Card>

      {isL2 ? <OrdersProgress /> : null}

      {rejected ? (
        <Alert testID="proof-rejected" text={t(rejectMessage(item.reject_reason_key, item.kind))} />
      ) : null}
      {waiting ? <Note text={t('verification.proof.waiting')} testID="proof-waiting" /> : null}
      {item.state === 'ACCEPTED' ? (
        <Note text={t('verification.proof.accepted')} testID="proof-accepted" />
      ) : null}

      {canUpload && !added ? (
        <Card testID="proof-upload">
          <PhotoBlock doc={doc} testID="proof" showUse={false} />
          {doc.phase === 'picked' || doc.phase === 'sending' ? (
            <Button
              label={t('verification.proof.upload')}
              loading={doc.phase === 'sending'}
              onPress={() => void upload()}
              testID="proof-upload-button"
            />
          ) : null}
        </Card>
      ) : null}

      {added ? (
        <View style={{ gap: space.s3 }}>
          {sentStatus ? (
            <Note
              text={t(upgraded ? 'verification.proof.upgraded' : 'verification.proof.sent', {
                level: sentStatus.level.replace('L', ''),
              })}
              testID="proof-sent"
            />
          ) : (
            <Note text={t('verification.proof.addedNotSent')} testID="proof-not-sent" />
          )}
          {submitError ? <Alert testID="proof-submit-error" text={t(submitError)} /> : null}
          {sentStatus ? (
            <Button
              label={t('verification.action.toHub')}
              onPress={() => onDone?.()}
              testID="proof-done"
            />
          ) : (
            <Button
              label={t('verification.proof.sendForReview')}
              loading={busy}
              onPress={() => void submit()}
              testID="proof-send"
            />
          )}
        </View>
      ) : null}
    </>
  );
}

/** "2 of 3 orders released with no dispute", loaded on its own so a failure leaves the upload usable. */
function OrdersProgress() {
  const client = useApi();
  const { t } = useI18n();
  const released = useResource(useCallback(() => fetchReleasedCount(client), [client]));

  if (released.state.kind === 'loading') {
    return <Loading testID="progress-loading" text={t('verification.loading')} />;
  }
  if (released.state.kind === 'failed') {
    return (
      <BlockError
        testID="progress"
        messageKey={released.state.messageKey}
        onRetry={() => void released.reload()}
      />
    );
  }
  const count = Math.min(released.state.value, ORDERS_FOR_L2);
  const missing = ORDERS_FOR_L2 - count;
  return (
    <Card testID="progress-card">
      <Text testID="progress-text">
        {t('verification.proof.progress', { count, total: ORDERS_FOR_L2 })}
      </Text>
      <View
        testID="progress-bar"
        accessibilityRole="progressbar"
        accessibilityLabel={t('verification.proof.progress.label')}
        aria-valuemin={0}
        aria-valuemax={ORDERS_FOR_L2}
        aria-valuenow={count}
        style={{
          height: 8,
          borderRadius: radius.full,
          backgroundColor: color.borderSubtle,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            width: `${Math.round((count / ORDERS_FOR_L2) * 100)}%`,
            height: 8,
            backgroundColor: color.actionPrimary,
          }}
        />
      </View>
      {missing > 0 ? (
        <Text tone="secondary" testID="progress-missing">
          {t('verification.proof.notYet', { missing })}
        </Text>
      ) : null}
    </Card>
  );
}
