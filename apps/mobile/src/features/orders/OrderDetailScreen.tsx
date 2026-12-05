import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDateTime, formatEuro } from '../../lib/money-input';
import type { PhotoPicker } from '../../lib/uploads';
import { Card, Row } from '../fulfilment/Bits';
import { DeclareDeliverySheet } from '../fulfilment/DeclareDeliverySheet';
import { formatLeft, shipByIso } from '../fulfilment/deadlines';
import { fetchDisputes, type SellerDispute } from '../fulfilment/fulfilment-api';
import { fetchOrder, type Order, type OrderEvent } from './fetch-orders';
import { actorLabelKey, eventLabelKey, orderStateLook } from './look';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; order: Order; events: OrderEvent[] }
  | { kind: 'failed'; messageKey: MessageKey };

/** One order: where it stands now, and the full history of what happened, oldest first. */
export function OrderDetailScreen({
  orderId,
  onBack,
  onShip,
  onOpenDispute,
  pickPhoto,
  now,
}: {
  orderId: string;
  onBack: () => void;
  /** Opens SC-17 for this order. The link shows only for a paid order. */
  onShip?: (orderId: string) => void;
  /** Opens the dispute (SC-18) of this order. The link shows only when one exists. */
  onOpenDispute?: (disputeId: string) => void;
  pickPhoto?: PhotoPicker;
  now?: number;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    const result = await fetchOrder(client, orderId);
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({ kind: 'ready', order: result.order, events: result.events });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'failed', messageKey: result.messageKey });
    }
  }, [client, orderId, signOut]);

  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);

  return (
    <Screen>
      <Button
        label={t('orders.detail.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-orders"
      />

      {state.kind === 'loading' ? (
        <View
          testID="order-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('orders.loading')}</Text>
        </View>
      ) : null}

      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <View
            accessibilityRole="alert"
            style={{
              padding: space.s3,
              borderRadius: radius.md,
              backgroundColor: color.dangerBackground,
            }}
          >
            <Text tone="danger" testID="order-error">
              {t(state.messageKey)}
            </Text>
          </View>
          <Button
            label={t('orders.action.retry')}
            variant="secondary"
            onPress={() => void load()}
            testID="retry-order"
          />
        </View>
      ) : null}

      {state.kind === 'ready' ? (
        <Detail
          order={state.order}
          events={state.events}
          onShip={onShip}
          onOpenDispute={onOpenDispute}
          pickPhoto={pickPhoto}
          nowMs={now ?? Date.now()}
          onChanged={() => void load()}
        />
      ) : null}
    </Screen>
  );
}

function Detail({
  order,
  events,
  onShip,
  onOpenDispute,
  pickPhoto,
  nowMs,
  onChanged,
}: {
  order: Order;
  events: OrderEvent[];
  onShip: ((orderId: string) => void) | undefined;
  onOpenDispute: ((disputeId: string) => void) | undefined;
  pickPhoto: PhotoPicker | undefined;
  nowMs: number;
  onChanged: () => void;
}) {
  const { t, lang } = useI18n();
  const client = useApi();
  const [declaring, setDeclaring] = useState(false);
  const [dispute, setDispute] = useState<SellerDispute | null>(null);
  const disputed = order.state === 'DISPUTED' || events.some((e) => e.type === 'order.disputed');
  const shipBy = order.state === 'PAID_HELD' ? shipByIso(events) : null;
  const shippedEvent = events.find((e) => e.type === 'order.shipped');

  // The contract has no "dispute of this order" call, so the list is searched for it.
  useEffect(() => {
    if (!disputed || !onOpenDispute) return;
    let current = true;
    void fetchDisputes(client, lang).then((result) => {
      if (!current || !result.ok) return;
      setDispute(result.items.find((item) => item.order_id === order.id) ?? null);
    });
    return () => {
      current = false;
    };
  }, [client, lang, disputed, onOpenDispute, order.id]);

  const look = orderStateLook(order.state);
  // The API returns the timeline in order; sorting keeps it right if that ever changes.
  const timeline = [...events].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <>
      <Text variant="title-l">{t('orders.detail.title', { ref: order.public_ref })}</Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={look.glyph}
        testID="order-state"
      />

      <View
        testID="order-summary"
        style={{
          gap: space.s2,
          padding: space.s4,
          borderRadius: radius.lg,
          backgroundColor: color.surface,
        }}
      >
        <SummaryRow label={t('orders.detail.total')} value={formatEuro(order.total_minor, lang)} />
        <SummaryRow
          label={t('orders.detail.placed')}
          value={formatDateTime(order.created_at, lang)}
        />
        <SummaryRow
          label={t('orders.detail.updated')}
          value={formatDateTime(order.updated_at, lang)}
        />
      </View>

      {shipBy ? (
        <Text variant="label" testID="order-ship-by">
          {t('fulfilment.ship.deadline', {
            date: formatDateTime(shipBy, lang),
            left: formatLeft(t, shipBy, nowMs),
          })}
        </Text>
      ) : null}

      {order.state === 'PAID_HELD' && onShip ? (
        <Button
          label={t('fulfilment.order.action.ship')}
          onPress={() => onShip(order.id)}
          testID="order-ship"
        />
      ) : null}

      {order.state === 'SHIPPED' && !declaring ? (
        <Button
          label={t('fulfilment.order.action.declare')}
          onPress={() => setDeclaring(true)}
          testID="order-declare"
        />
      ) : null}
      {order.state === 'SHIPPED' && declaring ? (
        <DeclareDeliverySheet
          order={order}
          pickPhoto={pickPhoto}
          onClose={() => setDeclaring(false)}
          onDeclared={() => {
            setDeclaring(false);
            onChanged();
          }}
        />
      ) : null}

      {shippedEvent ? <ShippingProof event={shippedEvent} /> : null}

      {dispute && onOpenDispute ? (
        <Card testID="order-dispute" title={t('fulfilment.order.dispute.title')} tone="notice">
          <Text>{t('fulfilment.order.dispute.body')}</Text>
          <Button
            label={t(
              dispute.can_respond
                ? 'fulfilment.dispute.action.reply'
                : 'fulfilment.order.action.openDispute',
            )}
            onPress={() => onOpenDispute(dispute.id)}
            testID="order-open-dispute"
          />
        </Card>
      ) : null}

      <Text variant="heading">{t('orders.detail.timeline')}</Text>
      <View testID="order-timeline" style={{ gap: space.s3 }}>
        {timeline.map((event) => (
          <View
            key={event.id}
            testID={`event-${event.id}`}
            style={{
              gap: space.s1,
              paddingStart: space.s3,
              borderStartWidth: 3,
              borderStartColor: color.borderControl,
            }}
          >
            <Text variant="body-l">{t(eventLabelKey(event.type))}</Text>
            <Text variant="caption" tone="muted">
              {formatDateTime(event.created_at, lang)} · {t(actorLabelKey(event.actor_type))}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

/**
 * The shipping proof saved with the order. The contract does not return it as fields, so the
 * carrier and tracking number show only when the shipped event carries them.
 */
function ShippingProof({ event }: { event: OrderEvent }) {
  const { t, lang } = useI18n();
  const carrier = typeof event.payload['carrier'] === 'string' ? event.payload['carrier'] : null;
  const tracking =
    typeof event.payload['tracking_number'] === 'string' ? event.payload['tracking_number'] : null;
  return (
    <Card testID="order-shipping-proof" title={t('fulfilment.order.shipping.title')}>
      <Text>
        {t('fulfilment.order.shipping.shippedOn', { date: formatDateTime(event.created_at, lang) })}
      </Text>
      {carrier ? (
        <Row
          label={t('fulfilment.order.shipping.carrier')}
          value={
            ['LA_POSTE', 'ARAMEX', 'DHL', 'OTHER'].includes(carrier)
              ? t(`fulfilment.carrier.${carrier}` as MessageKey)
              : carrier
          }
        />
      ) : null}
      {tracking ? <Row label={t('fulfilment.order.shipping.tracking')} value={tracking} /> : null}
      <Text variant="caption" tone="muted">
        {t('fulfilment.order.shipping.saved')}
      </Text>
    </Card>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}
