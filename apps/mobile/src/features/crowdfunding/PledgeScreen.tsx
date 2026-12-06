import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, Text, TextField, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatMoney, parseMoneyInput } from '../../lib/money-input';
import { Alert, Card, Loading, Row, UnavailablePanel } from '../buyer/BuyerBits';
import { useBuyerClient } from '../buyer/BuyerApiProvider';
import { BuyerShell } from '../buyer/BuyerShell';
import { useBuyerResource } from '../buyer/useBuyerResource';
import { rememberBackerToken } from './backer-session';
import { closedReason } from './PublicCampaignScreen';
import {
  createPledge,
  fetchPublicCampaign,
  type PaymentSession,
  type PublicCampaign,
} from './public-api';
import {
  EMPTY_PLEDGE,
  validatePledge,
  validatePledgeField,
  type PledgeError,
  type PledgeField,
  type PledgeValues,
} from './validate';

type Status =
  { kind: 'editing' } | { kind: 'submitting' } | { kind: 'failed'; messageKey: MessageKey };

/**
 * Pledge sheet and payment hand-off: amount, rewards, email and name, the promise that the money
 * is held, then the partner's own page. `onStarted` receives the payment session so the route can
 * open `redirect_url`; the card is never entered here.
 */
export function PledgeScreen({
  slug,
  returnUrl,
  onStarted,
  onBack,
  autoLanguage = false,
  now,
}: {
  slug: string;
  /** Where the partner sends the backer back. Informational: the result is read from the API. */
  returnUrl: string;
  onStarted: (session: PaymentSession, pledgeId: string) => void;
  onBack?: () => void;
  autoLanguage?: boolean;
  now?: Date;
}) {
  const client = useBuyerClient();
  const { t, lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const campaign = useBuyerResource(
    useCallback(async () => {
      const result = await fetchPublicCampaign(client, slug, langRef.current);
      return result.ok ? { ok: true as const, value: result.campaign } : result;
    }, [client, slug]),
  );
  const { state } = campaign;
  const clock = now ?? new Date();

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {onBack ? (
        <Button
          label={t('crowdfunding.action.back')}
          variant="quiet"
          onPress={onBack}
          testID="back"
        />
      ) : null}
      {state.kind === 'loading' ? <Loading testID="pledge-loading" /> : null}
      {state.kind === 'failed' && state.unavailable ? (
        <UnavailablePanel text={t(state.messageKey)} t={t} />
      ) : null}
      {state.kind === 'failed' && !state.unavailable ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="pledge-load-error" text={t(state.messageKey)} />
          <Button
            label={t('crowdfunding.action.retry')}
            variant="secondary"
            onPress={() => void campaign.reload()}
            testID="retry-campaign"
          />
        </View>
      ) : null}
      {state.kind === 'ready' && closedReason(state.value, clock) !== null ? (
        <Card testID="pledge-closed" strong>
          <Text variant="heading">{t('crowdfunding.pub.closed.title')}</Text>
          <Text tone="secondary" testID="pledge-closed-reason">
            {t(closedReason(state.value, clock) ?? 'crowdfunding.pub.closed.unknown')}
          </Text>
        </Card>
      ) : null}
      {state.kind === 'ready' && closedReason(state.value, clock) === null ? (
        <Form campaign={state.value} slug={slug} returnUrl={returnUrl} onStarted={onStarted} />
      ) : null}
    </BuyerShell>
  );
}

function Form({
  campaign,
  slug,
  returnUrl,
  onStarted,
}: {
  campaign: PublicCampaign;
  slug: string;
  returnUrl: string;
  onStarted: (session: PaymentSession, pledgeId: string) => void;
}) {
  const client = useBuyerClient();
  const { t, lang } = useI18n();
  const [values, setValues] = useState<PledgeValues>(EMPTY_PLEDGE);
  const [errors, setErrors] = useState<Partial<Record<PledgeField, PledgeError>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'editing' });
  const [simulated, setSimulated] = useState(false);
  // One key per payload: a retry of the same form reuses it, so a lost answer never makes two pledges.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const amount = parseMoneyInput(values.amount);
  const amountText =
    amount.ok && amount.minor > 0 ? formatMoney(amount.minor, campaign.currency, lang) : null;

  const set =
    <K extends PledgeField>(field: K) =>
    (value: PledgeValues[K]) => {
      setValues((current) => ({ ...current, [field]: value }));
      // An error clears as soon as the backer starts fixing it.
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    };
  const check = (field: PledgeField) => () =>
    setErrors((current) => ({ ...current, [field]: validatePledgeField(field, values) }));
  const errorText = (field: PledgeField): string | undefined => {
    const error = errors[field];
    return error ? t(`crowdfunding.pledge.error.${error}` as MessageKey) : undefined;
  };

  const submit = async () => {
    const result = validatePledge(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const fingerprint = JSON.stringify(result.body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setStatus({ kind: 'submitting' });
    const outcome = await createPledge(
      client,
      slug,
      result.body,
      returnUrl,
      attempt.current.key,
      lang,
    );
    if (!outcome.ok) {
      setStatus({ kind: 'failed', messageKey: outcome.messageKey });
      return;
    }
    const { created } = outcome;
    rememberBackerToken(created.pledge.id, created.backer_token);
    setSimulated(created.payment_session.simulated);
    setStatus({ kind: 'editing' });
    onStarted(created.payment_session, created.pledge.id);
  };

  return (
    <>
      <Text variant="title-l">{t('crowdfunding.pledge.title')}</Text>
      <Card testID="pledge-summary" strong>
        <Text tone="secondary">{t('crowdfunding.pledge.summary')}</Text>
        <Text variant="heading" testID="pledge-campaign">
          {campaign.title}
        </Text>
        <Row
          testID="pledge-total"
          label={t('crowdfunding.pledge.total')}
          value={amountText ?? ''}
          strong
        />
      </Card>

      <TextField
        label={t('crowdfunding.pledge.field.amount')}
        hint={t('crowdfunding.pledge.field.amount.hint')}
        value={values.amount}
        onChangeText={set('amount')}
        onBlur={check('amount')}
        error={errorText('amount')}
        suffix="€"
        keyboardType="decimal-pad"
        testID="field-amount"
      />
      <TextField
        label={t('crowdfunding.pledge.field.units')}
        hint={t('crowdfunding.pledge.field.units.hint')}
        value={values.units}
        onChangeText={set('units')}
        onBlur={check('units')}
        error={errorText('units')}
        keyboardType="number-pad"
        testID="field-units"
      />
      <TextField
        label={t('crowdfunding.pledge.field.email')}
        hint={t('crowdfunding.pledge.field.email.hint')}
        value={values.email}
        onChangeText={set('email')}
        onBlur={check('email')}
        error={errorText('email')}
        keyboardType="email-address"
        autoComplete="email"
        testID="field-email"
      />
      <TextField
        label={t('crowdfunding.pledge.field.name')}
        value={values.name}
        onChangeText={set('name')}
        onBlur={check('name')}
        error={errorText('name')}
        autoComplete="name"
        maxLength={120}
        testID="field-name"
      />

      <Text tone="secondary" testID="pledge-held">
        {t('crowdfunding.pledge.held')}
      </Text>
      <Text variant="caption" tone="muted" testID="pledge-no-card">
        {t('buyer.pay.noCard')}
      </Text>
      <Checkbox
        label={t('crowdfunding.pledge.terms')}
        checked={values.terms}
        onChange={set('terms')}
        error={errorText('terms')}
        testID="field-terms"
      />

      {simulated ? (
        <Text variant="caption" tone="muted" testID="pledge-simulated">
          {t('buyer.pay.simulated')}
        </Text>
      ) : null}
      {status.kind === 'failed' ? (
        <Alert testID="submit-error" text={t(status.messageKey)} />
      ) : null}

      <Button
        label={
          amountText
            ? t('crowdfunding.pledge.action', { amount: amountText })
            : t('crowdfunding.pledge.action.empty')
        }
        onPress={() => void submit()}
        loading={status.kind === 'submitting'}
        testID="pledge"
      />
    </>
  );
}
