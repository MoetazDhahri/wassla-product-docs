import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatEuro } from '../../lib/money-input';
import type { PhotoPicker } from '../../lib/uploads';
import { Alert, Card, PhotoField } from './Bits';
import { INSURANCE_ABOVE_MINOR } from './deadlines';
import { declareDelivery, type Order } from './fulfilment-api';
import { usePhotoUploads } from './usePhotoUploads';

const NOTE_MAX = 500;

/**
 * The "Declare delivery" sheet on order detail: the seller says the parcel arrived, with an
 * optional note and up to 2 proof photos. The buyer then has 5 days to confirm or report a problem.
 */
export function DeclareDeliverySheet({
  order,
  onDeclared,
  onClose,
  pickPhoto,
}: {
  order: Order;
  /** Called after the server accepted the declaration. */
  onDeclared: () => void;
  onClose: () => void;
  pickPhoto?: PhotoPicker;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [note, setNote] = useState('');
  const proof = usePhotoUploads(client, 'shipping_proof', pickPhoto, 2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [offline, setOffline] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const needsReviewNote =
    order.currency === 'EUR' &&
    order.total_minor > INSURANCE_ABOVE_MINOR &&
    proof.uploadIds.length === 0;

  const confirm = async () => {
    const trimmed = note.trim();
    const body = {
      ...(trimmed !== '' ? { note: trimmed } : {}),
      proof_upload_ids: proof.uploadIds,
    };
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setError(null);
    const result = await declareDelivery(client, order.id, body, attempt.current.key, lang);
    setBusy(false);
    if (result.ok) {
      setOffline(false);
      onDeclared();
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setOffline(result.offline);
      setError(result.messageKey);
    }
  };

  return (
    <Card testID="declare-sheet" title={t('fulfilment.declare.title')}>
      <Text>{t('fulfilment.declare.body')}</Text>
      <TextField
        testID="declare-note"
        label={t('fulfilment.declare.note.label')}
        hint={t('fulfilment.declare.note.hint')}
        value={note}
        onChangeText={setNote}
        maxLength={NOTE_MAX}
        multiline
      />
      <PhotoField
        testID="declare-proof"
        label={t('fulfilment.declare.proof.label')}
        hint={t('fulfilment.declare.proof.hint')}
        uploads={proof}
      />
      {needsReviewNote ? (
        <Text tone="secondary" testID="declare-review">
          {t('fulfilment.declare.review', { amount: formatEuro(INSURANCE_ABOVE_MINOR, lang) })}
        </Text>
      ) : null}
      {error ? <Alert testID="declare-error" text={t(error)} /> : null}
      <View style={{ gap: space.s2 }}>
        <Button
          testID="declare-confirm"
          label={offline ? t('fulfilment.needsInternet') : t('fulfilment.declare.action.confirm')}
          onPress={() => void confirm()}
          disabled={proof.uploading || proof.failed}
          loading={busy}
        />
        <Button
          testID="declare-close"
          label={t('fulfilment.action.back')}
          variant="quiet"
          onPress={onClose}
        />
        {proof.uploading ? (
          <Text variant="caption" tone="secondary">
            {t('fulfilment.photos.busy')}
          </Text>
        ) : null}
        {proof.failed ? (
          <Text variant="caption" tone="secondary">
            {t('fulfilment.photos.failed')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
