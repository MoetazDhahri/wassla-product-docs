import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatMoney } from '../../lib/money-input';
import { Alert, Card, Loading, Row } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import type { BuyerOrder } from './buyer-api';
import { canPay, startPaymentSession, type PaymentSession } from './payment-api';
import { useBuyerOrder } from './useBuyerOrder';

type Step = { kind: 'idle' } | { kind: 'starting' } | { kind: 'failed'; messageKey: MessageKey };

/**
 * BY-03 Pay hand-off. Shows the exact total, says the card is never seen here, then opens the
 * partner's own page. `onStarted` receives the session so the route can open `redirect_url`.
 */
export function PayScreen({
  orderId,
  token,
  returnUrl,
  onStarted,
  onViewOrder,
  onCheck,
  autoLanguage = false,
}: {
  orderId: string;
  token?: string | null;
  /** Where the partner sends the buyer back. Informational: the result is read from the API. */
  returnUrl: string;
  onStarted: (session: PaymentSession) => void;
  onViewOrder: () => void;
  onCheck: () => void;
  autoLanguage?: boolean;
}) {
  const { t } = useI18n();
  const order = useBuyerOrder(orderId, token);

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      <Text variant="title-l">{t('buyer.pay.title')}</Text>
      {order.state.kind === 'loading' ? <Loading testID="pay-loading" /> : null}
      {order.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="pay-load-error" text={t(order.state.messageKey)} />
          <Button
            label={t('buyer.action.retry')}
            variant="secondary"
            onPress={() => void order.reload()}
            testID="retry-order"
          />
        </View>
      ) : null}
      {order.state.kind === 'ready' ? (
        <Body
          order={order.state.value}
          client={order.client}
          returnUrl={returnUrl}
          onStarted={onStarted}
          onViewOrder={onViewOrder}
          onCheck={onCheck}
        />
      ) : null}
    </BuyerShell>
  );
}

function Body({
  order,
  client,
  returnUrl,
  onStarted,
  onViewOrder,
  onCheck,
}: {
  order: BuyerOrder;
  client: ReturnType<typeof useBuyerOrder>['client'];
  returnUrl: string;
  onStarted: (session: PaymentSession) => void;
  onViewOrder: () => void;
  onCheck: () => void;
}) {
  const { t, lang } = useI18n();
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [simulated, setSimulated] = useState(false);
  // One key for this payment: a second tap or a retry after a lost answer reuses the session.
  const key = useRef(newIdempotencyKey());
  const total = formatMoney(order.total_minor, order.currency, lang);

  if (!canPay(order.state)) {
    return (
      <Card testID="pay-not-payable">
        <Text tone="secondary" testID="pay-not-payable-text">
          {t('buyer.pay.notPayable')}
        </Text>
        <Button
          label={t('buyer.pay.action.order')}
          variant="secondary"
          onPress={onViewOrder}
          testID="view-order"
        />
      </Card>
    );
  }

  const pay = async () => {
    setStep({ kind: 'starting' });
    const result = await startPaymentSession(client, order.id, returnUrl, key.current, lang);
    if (!result.ok) {
      setStep({ kind: 'failed', messageKey: result.messageKey });
      return;
    }
    setSimulated(result.session.simulated);
    setStep({ kind: 'idle' });
    onStarted(result.session);
  };

  return (
    <>
      <Card testID="pay-summary" strong>
        <Text testID="pay-ref">{t('buyer.order.ref', { ref: order.public_ref })}</Text>
        <Row testID="pay-total" label={t('buyer.order.total')} value={total} strong />
      </Card>
      <Text tone="secondary" testID="pay-intro">
        {t('buyer.pay.intro', { total })}
      </Text>
      <Text variant="caption" tone="muted" testID="pay-no-card">
        {t('buyer.pay.noCard')}
      </Text>
      {order.state === 'AWAITING_PAYMENT' ? (
        <Card testID="pay-pending">
          <Text>{t('buyer.pay.pending')}</Text>
          <Button
            label={t('buyer.pay.action.check')}
            variant="secondary"
            onPress={onCheck}
            testID="check-payment"
          />
        </Card>
      ) : null}
      {simulated ? (
        <Text variant="caption" tone="muted" testID="pay-simulated">
          {t('buyer.pay.simulated')}
        </Text>
      ) : null}
      {step.kind === 'failed' ? <Alert testID="pay-error" text={t(step.messageKey)} /> : null}
      <Button
        label={t('buyer.pay.action', { total })}
        onPress={() => void pay()}
        loading={step.kind === 'starting'}
        testID="pay"
      />
    </>
  );
}
