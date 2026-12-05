import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, StatusChip, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatMoney } from '../../lib/money-input';
import { Alert, Card, Loading } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import { useBuyerClient } from './BuyerApiProvider';
import { buyerTokenFor } from './buyer-session';
import { fetchPaymentSession, isFinalPaymentState, type PaymentSession } from './payment-api';

type View_ =
  | { kind: 'checking' }
  | { kind: 'slow' }
  | { kind: 'failed'; messageKey: MessageKey }
  | { kind: 'final'; session: PaymentSession };

/**
 * BY-04 Processing and return, with BY-09 (payment not completed) when the session ends
 * without a payment. The page asks the API, never the return URL: `PAID` only appears once
 * the partner has confirmed. While it is unknown the buyer is told not to pay again.
 */
export function PaymentReturnScreen({
  orderId,
  token,
  onViewOrder,
  onRetryPay,
  pollMs = 3000,
  maxPolls = 20,
  autoLanguage = false,
}: {
  orderId: string;
  token?: string | null;
  onViewOrder: () => void;
  onRetryPay: () => void;
  pollMs?: number;
  maxPolls?: number;
  autoLanguage?: boolean;
}) {
  const { t, lang } = useI18n();
  const buyerToken = useMemo(() => buyerTokenFor(orderId, token), [orderId, token]);
  const client = useBuyerClient(buyerToken);
  const [view, setView] = useState<View_>({ kind: 'checking' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (buyerToken === null) {
      setView({ kind: 'failed', messageKey: 'buyer.order.error.link' });
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    setView({ kind: 'checking' });
    const tick = async () => {
      const result = await fetchPaymentSession(client, orderId, lang);
      if (!alive) return;
      if (!result.ok) {
        setView({ kind: 'failed', messageKey: result.messageKey });
        return;
      }
      if (isFinalPaymentState(result.session.state)) {
        setView({ kind: 'final', session: result.session });
        return;
      }
      polls += 1;
      if (polls >= maxPolls) {
        setView({ kind: 'slow' });
        return;
      }
      timer = setTimeout(() => void tick(), pollMs);
    };
    void tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [client, orderId, lang, buyerToken, pollMs, maxPolls, round]);

  const checkAgain = () => setRound((current) => current + 1);

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {view.kind === 'checking' ? (
        <>
          <Text variant="title-l">{t('buyer.return.title')}</Text>
          <Loading testID="return-loading" />
          <Text tone="secondary" testID="return-checking">
            {t('buyer.return.checking')}
          </Text>
        </>
      ) : null}

      {view.kind === 'slow' ? (
        <>
          <Text variant="title-l">{t('buyer.return.title')}</Text>
          <Alert testID="return-slow" text={t('buyer.return.slow')} />
          <Button
            label={t('buyer.return.action.check')}
            onPress={checkAgain}
            testID="check-again"
          />
          <Button
            label={t('buyer.return.action.order')}
            variant="quiet"
            onPress={onViewOrder}
            testID="view-order"
          />
        </>
      ) : null}

      {view.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Text variant="title-l">{t('buyer.return.title')}</Text>
          <Alert testID="return-error" text={t(view.messageKey)} />
          {view.messageKey !== 'buyer.order.error.link' ? (
            <Button
              label={t('buyer.return.action.check')}
              variant="secondary"
              onPress={checkAgain}
              testID="check-again"
            />
          ) : null}
        </View>
      ) : null}

      {view.kind === 'final' && view.session.state === 'PAID' ? (
        <Card testID="return-paid" strong>
          <StatusChip
            testID="return-paid-chip"
            label={t('buyer.return.paid.title')}
            tone="success"
            glyph="✓"
          />
          <Text variant="title-l">{t('buyer.return.paid.title')}</Text>
          <Text tone="secondary">
            {t('buyer.return.paid.body', {
              total: formatMoney(view.session.amount_minor, view.session.currency, lang),
            })}
          </Text>
          <Button
            label={t('buyer.return.action.order')}
            onPress={onViewOrder}
            testID="view-order"
          />
        </Card>
      ) : null}

      {view.kind === 'final' && view.session.state !== 'PAID' ? (
        <Card testID="payment-failed" strong>
          <StatusChip
            testID="payment-failed-chip"
            label={t('buyer.payFailed.title')}
            tone="danger"
            glyph="!"
          />
          <Text variant="title-l">{t('buyer.payFailed.title')}</Text>
          <Text tone="secondary" testID="payment-failed-reason">
            {t(
              view.session.state === 'EXPIRED'
                ? 'buyer.payFailed.EXPIRED'
                : 'buyer.payFailed.NOT_COMPLETED',
            )}
          </Text>
          <Text variant="caption" tone="muted">
            {t('buyer.payFailed.help')}
          </Text>
          <Button
            label={t('buyer.payFailed.action.retry')}
            onPress={onRetryPay}
            testID="retry-pay"
          />
          <Button
            label={t('buyer.payFailed.action.order')}
            variant="secondary"
            onPress={onViewOrder}
            testID="view-order"
          />
        </Card>
      ) : null}
    </BuyerShell>
  );
}
