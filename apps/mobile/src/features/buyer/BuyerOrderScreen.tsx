import { View } from 'react-native';
import { Button, StatusChip, Text, space } from '@wassla/ui';
import { displayGlyph } from '../../components/glyphs';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate, formatMoney } from '../../lib/money-input';
import { Alert, Card, Loading, Row } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import type { BuyerOrder } from './buyer-api';
import { buyerStateLook, canConfirmArrival, canReportProblem } from './order-look';
import { canPay } from './payment-api';
import { useBuyerOrder } from './useBuyerOrder';

/** BY-05 Order status: where the order and the buyer's money stand, and what the buyer can do next. */
export function BuyerOrderScreen({
  orderId,
  token,
  onArrived,
  onProblem,
  onPay,
  autoLanguage = false,
}: {
  orderId: string;
  /** The buyer token from the emailed link. Without it the token saved at checkout is used. */
  token?: string | null;
  onArrived: () => void;
  onProblem: () => void;
  /** Opens the payment step for an order that is not paid yet. */
  onPay?: () => void;
  autoLanguage?: boolean;
}) {
  const { t } = useI18n();
  const order = useBuyerOrder(orderId, token);

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      <Text variant="title-l">{t('buyer.order.title')}</Text>

      {order.state.kind === 'loading' ? <Loading testID="order-loading" /> : null}

      {order.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="order-error" text={t(order.state.messageKey)} />
          {order.state.messageKey === 'buyer.order.error.generic' ||
          order.state.messageKey === 'buyer.order.error.offline' ||
          order.state.messageKey === 'error.rate_limited' ? (
            <Button
              label={t('buyer.action.retry')}
              variant="secondary"
              onPress={() => void order.reload()}
              testID="retry-order"
            />
          ) : null}
        </View>
      ) : null}

      {order.state.kind === 'ready' ? (
        <Status
          order={order.state.value}
          onRefresh={() => void order.reload()}
          onArrived={onArrived}
          onProblem={onProblem}
          onPay={onPay}
        />
      ) : null}
    </BuyerShell>
  );
}

function Status({
  order,
  onRefresh,
  onArrived,
  onProblem,
  onPay,
}: {
  order: BuyerOrder;
  onRefresh: () => void;
  onArrived: () => void;
  onProblem: () => void;
  onPay?: (() => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const look = buyerStateLook(order.state);
  // Without a deadline the copy must not promise a date.
  const nextText =
    order.state === 'DELIVERED_PENDING'
      ? order.confirm_deadline
        ? t('buyer.next.DELIVERED_PENDING', { date: formatDate(order.confirm_deadline, lang) })
        : t('buyer.next.DELIVERED_PENDING.nodate')
      : t(look.nextKey);

  return (
    <>
      <Card testID="order-card" strong>
        <Text variant="heading" testID="order-ref">
          {t('buyer.order.ref', { ref: order.public_ref })}
        </Text>
        <Text tone="secondary" testID="order-placed">
          {t('buyer.order.placed', { date: formatDate(order.created_at, lang) })}
        </Text>
        <Row
          testID="order-total"
          label={t('buyer.order.total')}
          value={formatMoney(order.total_minor, order.currency, lang)}
          strong
        />
      </Card>

      <Card testID="order-status">
        <StatusChip
          testID="order-state"
          label={t(look.stateKey)}
          tone={look.tone}
          glyph={displayGlyph(look.glyph, lang)}
        />
        <Text testID="order-next">{nextText}</Text>
      </Card>

      {canPay(order.state) && onPay ? (
        <Button label={t('buyer.order.action.pay')} onPress={onPay} testID="pay-now" />
      ) : null}
      {canConfirmArrival(order.state) ? (
        <Button label={t('buyer.order.action.arrived')} onPress={onArrived} testID="arrived" />
      ) : null}
      {canReportProblem(order.state) ? (
        <Button
          label={t('buyer.order.action.problem')}
          variant="secondary"
          onPress={onProblem}
          testID="problem"
        />
      ) : null}
      <Button
        label={t('buyer.order.action.refresh')}
        variant="quiet"
        onPress={onRefresh}
        testID="refresh-order"
      />

      <Text variant="caption" tone="muted" testID="private-link">
        {t('buyer.order.privateLink')}
      </Text>
    </>
  );
}
