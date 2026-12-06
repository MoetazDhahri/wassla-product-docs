import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { Identifier } from '../../components/Identifier';
import { displayGlyph } from '../../components/glyphs';
import { useI18n } from '../../i18n/I18nProvider';
import { SimulationNotice } from '../../components/SimulationBanner';
import type { MessageKey } from '../../i18n/messages';
import { formatDate, formatDateTime, formatEuro } from '../../lib/money-input';
import { fetchOrder, type Order, type OrderEvent } from './fetch-orders';
import { actorLabelKey, eventLabelKey, orderNextKey, orderStateLook } from './look';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; order: Order; events: OrderEvent[] }
  | { kind: 'failed'; messageKey: MessageKey };

/** One order: where it stands now, and the full history of what happened, oldest first. */
export function OrderDetailScreen({ orderId, onBack }: { orderId: string; onBack: () => void }) {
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
      <SimulationNotice />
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

      {state.kind === 'ready' ? <Detail order={state.order} events={state.events} /> : null}
    </Screen>
  );
}

function Detail({ order, events }: { order: Order; events: OrderEvent[] }) {
  const { t, lang } = useI18n();
  const look = orderStateLook(order.state);
  const nextKey = orderNextKey(order.state);
  let nextLine: string | undefined;
  if (nextKey !== undefined) {
    if (nextKey === 'orders.detail.next.RELEASED') {
      // The fee is only known once the order is released; never print €0.00.
      nextLine =
        order.fee_minor === null
          ? t('orders.detail.next.RELEASED.unknownFee')
          : t(nextKey, { fee: formatEuro(order.fee_minor, lang) });
    } else if (nextKey === 'orders.detail.next.PAID_HELD') {
      // The catalog sentence names the deadline; say it when the order has one.
      nextLine = order.ship_by
        ? t(nextKey, { date: formatDate(order.ship_by, lang) })
        : t('orders.detail.next.PAID_HELD.noDate');
    } else if (nextKey === 'orders.detail.next.DELIVERED_PENDING') {
      nextLine = order.confirm_deadline
        ? t(nextKey, { date: formatDate(order.confirm_deadline, lang) })
        : t('orders.detail.next.DELIVERED_PENDING.noDate');
    } else if (nextKey === 'orders.detail.noFee') {
      // The contract has no PARTIALLY_REFUNDED state: a partial refund is
      // REFUNDED with less than the total back. Claiming "the full amount"
      // there would be wrong, so the sentence follows the amount.
      const refunded = order.refunded_minor;
      if (refunded === undefined || refunded <= 0) {
        nextLine = undefined;
      } else if (refunded >= order.total_minor) {
        nextLine = t('orders.detail.noFee');
      } else if (typeof order.net_minor === 'number') {
        nextLine = t('orders.detail.next.partialRefund', {
          refunded: formatEuro(refunded, lang),
          kept: formatEuro(order.net_minor, lang),
        });
      } else {
        nextLine = t('orders.detail.next.partialRefund.unknownNet', {
          refunded: formatEuro(refunded, lang),
        });
      }
    } else {
      nextLine = t(nextKey);
    }
  }
  // The API returns the timeline in order; sorting keeps it right if that ever changes.
  const timeline = [...events].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <>
      <Text variant="title-l">{t('orders.detail.title', { ref: order.public_ref })}</Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={displayGlyph(look.glyph, lang)}
        testID="order-state"
      />
      {nextLine === undefined ? null : (
        <Text tone="secondary" testID="order-next">
          {nextLine}
        </Text>
      )}

      <View
        testID="order-summary"
        style={{
          gap: space.s2,
          padding: space.s4,
          borderRadius: radius.lg,
          backgroundColor: color.surface,
        }}
      >
        {order.item_title === undefined ? null : (
          <SummaryRow
            label={t('orders.detail.item')}
            value={
              order.quantity === undefined
                ? order.item_title
                : `${order.item_title} × ${order.quantity}`
            }
          />
        )}
        {order.unit_price_minor === undefined ? null : (
          <SummaryRow
            label={t('orders.detail.unitPrice')}
            value={formatEuro(order.unit_price_minor, lang)}
          />
        )}
        {order.shipping_minor === undefined ? null : (
          <SummaryRow
            label={t('orders.detail.shipping')}
            value={formatEuro(order.shipping_minor, lang)}
          />
        )}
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

      <Text variant="heading">{t('orders.detail.receipt')}</Text>
      <View
        testID="order-receipt"
        style={{
          gap: space.s2,
          padding: space.s4,
          borderRadius: radius.lg,
          backgroundColor: color.surface,
        }}
      >
        <SummaryRow
          label={t('orders.detail.orderNumber')}
          value={order.public_ref}
          testID="receipt-order-number"
          identifier
        />
        {order.released_at === undefined || order.released_at === null ? null : (
          <SummaryRow
            label={t('orders.detail.released')}
            value={formatDateTime(order.released_at, lang)}
            testID="receipt-released"
          />
        )}
        {order.refunded_minor !== undefined && order.refunded_minor > 0 ? (
          <SummaryRow
            label={t('orders.detail.refunded')}
            value={formatEuro(order.refunded_minor, lang)}
            testID="receipt-refunded"
          />
        ) : null}
        {order.refunded_minor !== undefined && order.refunded_minor >= order.total_minor ? (
          // A fully refunded order charges no fee (BR-FEE-06).
          <Text tone="secondary" testID="receipt-no-fee">
            {t('orders.detail.noFee')}
          </Text>
        ) : order.fee_minor === null || order.fee_minor === undefined ? (
          // The fee is not known until release (BR-FEE-01); say so rather than
          // showing a zero that would be wrong.
          <Text tone="secondary" testID="receipt-fee-pending">
            {t('orders.detail.feePending')}
          </Text>
        ) : (
          <>
            <SummaryRow label={t('orders.detail.fee')} value={formatEuro(order.fee_minor, lang)} />
            {order.net_minor === null || order.net_minor === undefined ? null : (
              <SummaryRow
                label={t('orders.detail.net')}
                value={formatEuro(order.net_minor, lang)}
              />
            )}
          </>
        )}
      </View>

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

function SummaryRow({
  label,
  value,
  testID,
  identifier = false,
}: {
  label: string;
  value: string;
  testID?: string;
  /** True for machine text such as an order reference. */
  identifier?: boolean;
}) {
  return (
    <View
      {...(testID === undefined ? {} : { testID })}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}
    >
      <Text tone="secondary">{label}</Text>
      {identifier ? <Identifier>{value}</Identifier> : <Text>{value}</Text>}
    </View>
  );
}
