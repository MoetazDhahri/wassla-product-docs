import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { Alert, Card, Loading } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import { confirmBuyerDelivery } from './buyer-api';
import { buyerStateLook, canConfirmArrival } from './order-look';
import { useBuyerOrder } from './useBuyerOrder';

type Step =
  | { kind: 'ask' }
  | { kind: 'sure' }
  | { kind: 'saving' }
  | { kind: 'failed'; messageKey: MessageKey }
  | { kind: 'done' };

/**
 * BY-06 Confirm arrival. Confirming pays the seller and cannot be undone, so it
 * takes two deliberate steps and the second one says so in plain words.
 */
export function ConfirmArrivalScreen({
  orderId,
  token,
  onViewOrder,
  onProblem,
  autoLanguage = false,
}: {
  orderId: string;
  token?: string | null;
  onViewOrder: () => void;
  onProblem: () => void;
  autoLanguage?: boolean;
}) {
  const { t } = useI18n();
  const order = useBuyerOrder(orderId, token);
  const [step, setStep] = useState<Step>({ kind: 'ask' });
  // One key for this decision: a retry after a lost answer cannot confirm twice.
  const key = useRef(newIdempotencyKey());

  const confirm = async () => {
    setStep({ kind: 'saving' });
    const result = await confirmBuyerDelivery(order.client, orderId, key.current);
    setStep(result.ok ? { kind: 'done' } : { kind: 'failed', messageKey: result.messageKey });
  };

  const state = order.state;
  const confirmable = state.kind === 'ready' && canConfirmArrival(state.value.state);

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {state.kind === 'loading' ? <Loading testID="confirm-loading" /> : null}

      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="confirm-load-error" text={t(state.messageKey)} />
          <Button
            label={t('buyer.action.retry')}
            variant="secondary"
            onPress={() => void order.reload()}
            testID="retry-order"
          />
        </View>
      ) : null}

      {state.kind === 'ready' && step.kind !== 'done' && !confirmable ? (
        <Card testID="confirm-not-available">
          <Text variant="title-l">{t('buyer.confirm.title')}</Text>
          <Text tone="secondary" testID="confirm-not-available-text">
            {t(
              state.value.state === 'PAID_HELD'
                ? 'buyer.confirm.notYet'
                : buyerStateLook(state.value.state).nextKey,
            )}
          </Text>
          <Button
            label={t('buyer.confirm.done.action')}
            variant="secondary"
            onPress={onViewOrder}
            testID="view-order"
          />
        </Card>
      ) : null}

      {step.kind === 'done' ? (
        <Card testID="confirm-done">
          <Text variant="title-l">{t('buyer.confirm.done.title')}</Text>
          <Text tone="secondary">{t('buyer.confirm.done.body')}</Text>
          <Button
            label={t('buyer.confirm.done.action')}
            onPress={onViewOrder}
            testID="view-order"
          />
        </Card>
      ) : null}

      {confirmable && step.kind === 'ask' ? (
        <>
          <Text variant="title-l">{t('buyer.confirm.title')}</Text>
          <Text tone="secondary">{t('buyer.confirm.body')}</Text>
          <Button
            label={t('buyer.confirm.yes')}
            onPress={() => setStep({ kind: 'sure' })}
            testID="arrived-yes"
          />
          <Button
            label={t('buyer.order.action.problem')}
            variant="secondary"
            onPress={onProblem}
            testID="problem"
          />
        </>
      ) : null}

      {confirmable && (step.kind === 'sure' || step.kind === 'saving' || step.kind === 'failed') ? (
        <>
          <Text variant="title-l">{t('buyer.confirm.sure.title')}</Text>
          <Text tone="secondary">{t('buyer.confirm.sure.body')}</Text>
          {step.kind === 'failed' ? (
            <Alert testID="confirm-error" text={t(step.messageKey)} />
          ) : null}
          <Button
            label={t('buyer.confirm.sure.action')}
            onPress={() => void confirm()}
            loading={step.kind === 'saving'}
            testID="confirm-yes"
          />
          <Button
            label={t('buyer.confirm.sure.cancel')}
            variant="secondary"
            onPress={() => setStep({ kind: 'ask' })}
            disabled={step.kind === 'saving'}
            testID="confirm-cancel"
          />
          {step.kind === 'failed' && step.messageKey === 'buyer.confirm.error.conflict' ? (
            <Button
              label={t('buyer.confirm.done.action')}
              variant="quiet"
              onPress={onViewOrder}
              testID="view-order"
            />
          ) : null}
        </>
      ) : null}
    </BuyerShell>
  );
}
