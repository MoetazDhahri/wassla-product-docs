import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, Text, TextField, color, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime, formatEuro } from '../../lib/money-input';
import type { PhotoPicker } from '../../lib/uploads';
import { useResource } from '../../lib/useResource';
import { fetchOrder } from '../orders/fetch-orders';
import { Alert, Card, FailedBlock, Loading, PhotoField } from './Bits';
import { INSURANCE_ABOVE_MINOR, formatLeft, hasPassed, shipByIso } from './deadlines';
import { CARRIERS, addShipment, type Carrier } from './fulfilment-api';
import { usePhotoUploads } from './usePhotoUploads';

const TRACKING_MIN = 4;
const TRACKING_MAX = 60;

/**
 * SC-17: carrier, tracking number and two photos for a paid order. "Confirm shipment" is
 * enabled only when all four items exist, and the missing ones are listed beside it.
 */
export function ShipScreen({
  orderId,
  onBack,
  onDone,
  pickPhoto,
  now,
}: {
  orderId: string;
  onBack: () => void;
  /** Called with the order id to open the order after shipping (or when it is not shippable). */
  onDone: (orderId: string) => void;
  pickPhoto?: PhotoPicker;
  /** Current time in ms; tests pass a fixed value. */
  now?: number;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const nowMs = now ?? Date.now();
  const order = useResource(
    useCallback(async () => {
      const result = await fetchOrder(client, orderId);
      return result.ok
        ? { ok: true as const, value: { order: result.order, events: result.events } }
        : result;
    }, [client, orderId]),
  );

  const [carrier, setCarrier] = useState<Carrier | null>(null);
  const [tracking, setTracking] = useState('');
  const [trackingError, setTrackingError] = useState<MessageKey | null>(null);
  const parcel = usePhotoUploads(client, 'shipping_proof', pickPhoto, 1);
  const receipt = usePhotoUploads(client, 'shipping_proof', pickPhoto, 1);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [shipped, setShipped] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const trackingText = tracking.trim();
  const trackingValid = trackingText.length >= TRACKING_MIN && trackingText.length <= TRACKING_MAX;
  const parcelDone = parcel.items.some((item) => item.status === 'done');
  const receiptDone = receipt.items.some((item) => item.status === 'done');

  const checks: { key: string; done: boolean; short: MessageKey; long: MessageKey }[] = [
    {
      key: 'carrier',
      done: carrier !== null,
      short: 'fulfilment.ship.carrier.label',
      long: 'fulfilment.ship.check.carrier',
    },
    {
      key: 'tracking',
      done: trackingValid,
      short: 'fulfilment.ship.tracking.label',
      long: 'fulfilment.ship.check.tracking',
    },
    {
      key: 'parcel',
      done: parcelDone,
      short: 'fulfilment.ship.parcel.label',
      long: 'fulfilment.ship.check.parcel',
    },
    {
      key: 'receipt',
      done: receiptDone,
      short: 'fulfilment.ship.receipt.label',
      long: 'fulfilment.ship.check.receipt',
    },
  ];
  const missing = checks.filter((check) => !check.done);
  const uploading = parcel.uploading || receipt.uploading;
  const failedPhoto = parcel.failed || receipt.failed;

  const blurTracking = () => {
    if (tracking !== '' && !trackingValid) setTrackingError('fulfilment.ship.tracking.error');
  };

  const confirm = async () => {
    if (carrier === null || !trackingValid || !parcelDone || !receiptDone) return;
    const body = {
      carrier,
      tracking_number: trackingText,
      photo_upload_ids: [...parcel.uploadIds, ...receipt.uploadIds],
    };
    // One key per payload: a retry of the same shipment reuses it.
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setError(null);
    const result = await addShipment(client, orderId, body, attempt.current.key, lang);
    setBusy(false);
    if (result.ok) {
      setOffline(false);
      setShipped(true);
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setOffline(result.offline);
      setError(result.messageKey);
    }
  };

  return (
    <Screen>
      <Button label={t('orders.detail.back')} variant="quiet" onPress={onBack} testID="ship-back" />
      <Text variant="title-l">{t('fulfilment.ship.title')}</Text>

      {order.state.kind === 'loading' ? (
        <Loading testID="ship-loading" text={t('fulfilment.loading')} />
      ) : null}
      {order.state.kind === 'failed' ? (
        <FailedBlock
          testID="ship-load-error"
          retryTestID="ship-retry-load"
          text={t(order.state.messageKey)}
          onRetry={() => void order.reload()}
        />
      ) : null}

      {order.state.kind === 'ready' && shipped ? (
        <Card testID="ship-done" title={t('fulfilment.ship.done.title')} tone="notice">
          <Text>{t('fulfilment.ship.done.body')}</Text>
          <Button
            label={t('fulfilment.ship.action.openOrder')}
            onPress={() => onDone(orderId)}
            testID="ship-open-order"
          />
        </Card>
      ) : null}

      {order.state.kind === 'ready' && !shipped && order.state.value.order.state !== 'PAID_HELD' ? (
        <Card testID="ship-not-waiting">
          <Text>{t('fulfilment.ship.notWaiting')}</Text>
          <Button
            label={t('fulfilment.ship.action.openOrder')}
            onPress={() => onDone(orderId)}
            testID="ship-open-order"
          />
        </Card>
      ) : null}

      {order.state.kind === 'ready' && !shipped && order.state.value.order.state === 'PAID_HELD'
        ? (() => {
            const { order: current, events } = order.state.value;
            const shipBy = shipByIso(events);
            const late = shipBy !== null && hasPassed(shipBy, nowMs);
            return (
              <>
                <Text tone="secondary">
                  {t('fulfilment.ship.intro', { ref: current.public_ref })}
                </Text>

                {shipBy ? (
                  <View testID="ship-deadline" style={{ gap: space.s1 }}>
                    <Text variant="label">
                      {t('fulfilment.ship.deadline', {
                        date: formatDateTime(shipBy, lang),
                        left: formatLeft(t, shipBy, nowMs),
                      })}
                    </Text>
                    {late ? (
                      <Text tone="danger" testID="ship-late">
                        {t('fulfilment.ship.deadlinePassed')}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {current.currency === 'EUR' && current.total_minor > INSURANCE_ABOVE_MINOR ? (
                  <Card
                    testID="ship-insurance"
                    title={t('fulfilment.ship.insurance.title')}
                    tone="notice"
                  >
                    <Text>
                      {t('fulfilment.ship.insurance.body', {
                        amount: formatEuro(INSURANCE_ABOVE_MINOR, lang),
                      })}
                    </Text>
                  </Card>
                ) : null}

                <View style={{ gap: space.s2 }}>
                  <Text variant="label">{t('fulfilment.ship.carrier.label')}</Text>
                  <ChipTabs
                    testID="ship-carrier"
                    accessibilityLabel={t('fulfilment.ship.carrier.label')}
                    active={carrier ?? ''}
                    onSelect={(key) => setCarrier(key as Carrier)}
                    items={CARRIERS.map((key) => ({
                      key,
                      label: t(`fulfilment.carrier.${key}` as MessageKey),
                    }))}
                  />
                </View>

                <TextField
                  testID="ship-tracking"
                  label={t('fulfilment.ship.tracking.label')}
                  hint={t('fulfilment.ship.tracking.hint')}
                  value={tracking}
                  onChangeText={(text) => {
                    setTracking(text);
                    const trimmed = text.trim();
                    if (trimmed.length >= TRACKING_MIN && trimmed.length <= TRACKING_MAX) {
                      setTrackingError(null);
                    }
                  }}
                  onBlur={blurTracking}
                  error={trackingError ? t(trackingError) : undefined}
                  maxLength={TRACKING_MAX}
                />

                <PhotoField
                  testID="ship-parcel"
                  label={t('fulfilment.ship.parcel.label')}
                  hint={t('fulfilment.ship.parcel.hint')}
                  uploads={parcel}
                />
                <PhotoField
                  testID="ship-receipt"
                  label={t('fulfilment.ship.receipt.label')}
                  hint={t('fulfilment.ship.receipt.hint')}
                  uploads={receipt}
                />

                <Card testID="ship-checklist" title={t('fulfilment.ship.checklist.title')}>
                  {checks.map((check) => (
                    <Text
                      key={check.key}
                      testID={`ship-check-${check.key}`}
                      tone={check.done ? 'primary' : 'secondary'}
                    >
                      {check.done ? '✓' : '○'} {t(check.long)}
                      {' · '}
                      {t(check.done ? 'fulfilment.check.done' : 'fulfilment.check.missing')}
                    </Text>
                  ))}
                </Card>

                {error ? <Alert testID="ship-error" text={t(error)} /> : null}

                <View style={{ gap: space.s2 }}>
                  <Button
                    testID="ship-confirm"
                    label={
                      offline ? t('fulfilment.needsInternet') : t('fulfilment.ship.action.confirm')
                    }
                    onPress={() => void confirm()}
                    disabled={missing.length > 0 || uploading}
                    loading={busy}
                  />
                  {missing.length > 0 ? (
                    <Text variant="caption" tone="secondary" testID="ship-missing">
                      {t('fulfilment.ship.missing', {
                        items: missing.map((check) => t(check.short)).join(', '),
                      })}
                    </Text>
                  ) : null}
                  {uploading ? (
                    <Text variant="caption" tone="secondary" testID="ship-uploading">
                      {t('fulfilment.photos.busy')}
                    </Text>
                  ) : null}
                  {failedPhoto ? (
                    <Text variant="caption" style={{ color: color.dangerForeground }}>
                      {t('fulfilment.photos.failed')}
                    </Text>
                  ) : null}
                </View>
              </>
            );
          })()
        : null}
    </Screen>
  );
}
