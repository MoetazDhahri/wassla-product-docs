import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDateTime, formatEuro } from '../../lib/money-input';
import { fetchOrder, type Order, type OrderEvent } from './fetch-orders';
import { actorLabelKey, eventLabelKey, orderStateLook } from './look';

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

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}
