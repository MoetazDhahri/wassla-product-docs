import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Text, TextField, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime } from '../../lib/money-input';
import { Alert, Card, Loading } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import { openBuyerDispute, type Dispute, type DisputeReason } from './buyer-api';
import { buyerStateLook, canReportProblem } from './order-look';
import {
  DISPUTE_REASONS,
  PROBLEM_TEXT_MAX,
  emptyProblem,
  validateProblem,
  validateProblemField,
  type ProblemError,
  type ProblemField,
  type ProblemValues,
} from './problem-validate';
import { useBuyerOrder } from './useBuyerOrder';

type Status =
  | { kind: 'editing' }
  | { kind: 'sending' }
  | { kind: 'failed'; messageKey: MessageKey }
  | { kind: 'sent'; dispute: Dispute };

/** BY-07 Report a problem. Says up front what happens to the money and how long each side has. */
export function ReportProblemScreen({
  orderId,
  token,
  onViewOrder,
  autoLanguage = false,
}: {
  orderId: string;
  token?: string | null;
  onViewOrder: () => void;
  autoLanguage?: boolean;
}) {
  const { t, lang } = useI18n();
  const order = useBuyerOrder(orderId, token);
  const [values, setValues] = useState<ProblemValues>(emptyProblem);
  const [errors, setErrors] = useState<Partial<Record<ProblemField, ProblemError>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'editing' });
  // One key per payload: sending the same report again reuses it, so it never opens two disputes.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const set =
    <K extends ProblemField>(field: K) =>
    (value: ProblemValues[K]) => {
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    };
  const check = (field: ProblemField) => () =>
    setErrors((current) => ({ ...current, [field]: validateProblemField(field, values) }));
  const errorText = (field: ProblemField): string | undefined => {
    const error = errors[field];
    return error ? t(`buyer.problem.error.${error}` as MessageKey) : undefined;
  };

  const send = async () => {
    const result = validateProblem(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const fingerprint = JSON.stringify(result.body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setStatus({ kind: 'sending' });
    const outcome = await openBuyerDispute(
      order.client,
      orderId,
      result.body,
      attempt.current.key,
      lang,
    );
    setStatus(
      outcome.ok
        ? { kind: 'sent', dispute: outcome.dispute }
        : { kind: 'failed', messageKey: outcome.messageKey },
    );
  };

  const state = order.state;
  const reportable = state.kind === 'ready' && canReportProblem(state.value.state);

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {state.kind === 'loading' ? <Loading testID="problem-loading" /> : null}

      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="problem-load-error" text={t(state.messageKey)} />
          <Button
            label={t('buyer.action.retry')}
            variant="secondary"
            onPress={() => void order.reload()}
            testID="retry-order"
          />
        </View>
      ) : null}

      {state.kind === 'ready' && status.kind !== 'sent' && !reportable ? (
        <Card testID="problem-not-available">
          <Text variant="title-l">{t('buyer.problem.title')}</Text>
          <Text tone="secondary" testID="problem-not-available-text">
            {t(buyerStateLook(state.value.state).nextKey)}
          </Text>
          <Button
            label={t('buyer.problem.done.action')}
            variant="secondary"
            onPress={onViewOrder}
            testID="view-order"
          />
        </Card>
      ) : null}

      {status.kind === 'sent' ? (
        <Card testID="problem-done">
          <Text variant="title-l">{t('buyer.problem.done.title')}</Text>
          <Text tone="secondary" testID="problem-done-body">
            {t('buyer.problem.done.body', {
              reply: formatDateTime(status.dispute.response_due_at, lang),
              decision: formatDateTime(status.dispute.decision_deadline, lang),
            })}
          </Text>
          <Button
            label={t('buyer.problem.done.action')}
            onPress={onViewOrder}
            testID="view-order"
          />
        </Card>
      ) : null}

      {reportable && status.kind !== 'sent' ? (
        <>
          <Text variant="title-l">{t('buyer.problem.title')}</Text>

          <Card testID="problem-next">
            <Text variant="heading">{t('buyer.problem.next.title')}</Text>
            <Text tone="secondary">{t('buyer.problem.next.freeze')}</Text>
            <Text tone="secondary">{t('buyer.problem.next.reply')}</Text>
            <Text tone="secondary">{t('buyer.problem.next.decide')}</Text>
          </Card>

          <ReasonPicker
            value={values.reason}
            onChange={set('reason')}
            error={errorText('reason')}
          />

          <TextField
            label={t('buyer.problem.field.text')}
            hint={t('buyer.problem.field.text.hint')}
            value={values.text}
            onChangeText={set('text')}
            onBlur={check('text')}
            error={errorText('text')}
            multiline
            maxLength={PROBLEM_TEXT_MAX}
            testID="field-text"
          />
          <TextField
            label={t('buyer.problem.field.contact')}
            hint={t('buyer.problem.field.contact.hint')}
            value={values.contact}
            onChangeText={set('contact')}
            onBlur={check('contact')}
            error={errorText('contact')}
            autoComplete="email"
            maxLength={200}
            testID="field-contact"
          />

          {status.kind === 'failed' ? (
            <Alert testID="problem-error" text={t(status.messageKey)} />
          ) : null}

          <Button
            label={t('buyer.problem.action.send')}
            onPress={() => void send()}
            loading={status.kind === 'sending'}
            testID="send-problem"
          />
        </>
      ) : null}
    </BuyerShell>
  );
}

/** One choice of several: a ring that fills with a dot, so the state is shape and not colour alone. */
function ReasonPicker({
  value,
  onChange,
  error,
}: {
  value: DisputeReason | null;
  onChange: (next: DisputeReason) => void;
  error: string | undefined;
}) {
  const { t } = useI18n();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: space.s1 }} testID="reason">
      <Text variant="label">{t('buyer.problem.reason')}</Text>
      {DISPUTE_REASONS.map((reason) => {
        const selected = value === reason;
        const label = t(`buyer.problem.reason.${reason}` as MessageKey);
        return (
          <Pressable
            key={reason}
            testID={`reason-${reason}`}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            onPress={() => onChange(reason)}
            style={{
              minHeight: size.targetMin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.s3,
            }}
          >
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: radius.full,
                borderWidth: 2,
                borderColor: error
                  ? color.danger
                  : selected
                    ? color.actionPrimary
                    : color.borderControl,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selected ? (
                <View
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: radius.full,
                    backgroundColor: color.actionPrimary,
                  }}
                />
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text>{label}</Text>
            </View>
          </Pressable>
        );
      })}
      {error ? (
        <Text variant="caption" tone="danger" aria-live="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
