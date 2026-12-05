import { useCallback, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Checkbox, Text, TextField, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatMoney } from '../../lib/money-input';
import { Alert, Card, Loading, Row, UnavailablePanel, countryName } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import { useBuyerClient } from './BuyerApiProvider';
import { createBuyerOrder, fetchPublicLink, type PublicLink } from './buyer-api';
import { rememberBuyerToken } from './buyer-session';
import {
  emptyCheckout,
  parseQuantity,
  validateCheckout,
  validateCheckoutField,
  type CheckoutError,
  type CheckoutField,
  type CheckoutValues,
} from './checkout-validate';
import { useBuyerResource } from './useBuyerResource';

type Status =
  { kind: 'editing' } | { kind: 'submitting' } | { kind: 'failed'; messageKey: MessageKey };

/** BY-02 Delivery details: who and where, with the exact total always in view. */
export function CheckoutScreen({
  slug,
  onPlaced,
  onBack,
  autoLanguage = false,
}: {
  slug: string;
  onPlaced: (orderId: string) => void;
  onBack?: () => void;
  autoLanguage?: boolean;
}) {
  const client = useBuyerClient();
  const { t, lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const link = useBuyerResource(
    useCallback(async () => {
      const result = await fetchPublicLink(client, slug, langRef.current);
      return result.ok ? { ok: true as const, value: result.link } : result;
    }, [client, slug]),
  );

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {onBack ? (
        <Button label={t('buyer.action.back')} variant="quiet" onPress={onBack} testID="back" />
      ) : null}
      {link.state.kind === 'loading' ? <Loading testID="checkout-loading" /> : null}
      {link.state.kind === 'failed' && link.state.unavailable ? (
        <UnavailablePanel text={t(link.state.messageKey)} t={t} />
      ) : null}
      {link.state.kind === 'failed' && !link.state.unavailable ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="checkout-load-error" text={t(link.state.messageKey)} />
          <Button
            label={t('buyer.action.retry')}
            variant="secondary"
            onPress={() => void link.reload()}
            testID="retry-link"
          />
        </View>
      ) : null}
      {link.state.kind === 'ready' && link.state.value.quantity_available === 0 ? (
        <UnavailablePanel text={t('buyer.unavailable.soldOut')} t={t} />
      ) : null}
      {link.state.kind === 'ready' && link.state.value.quantity_available > 0 ? (
        <Form link={link.state.value} slug={slug} onPlaced={onPlaced} />
      ) : null}
    </BuyerShell>
  );
}

function Form({
  link,
  slug,
  onPlaced,
}: {
  link: PublicLink;
  slug: string;
  onPlaced: (orderId: string) => void;
}) {
  const client = useBuyerClient();
  const { t, lang } = useI18n();
  const rules = useMemo(
    () => ({ maxQuantity: Math.min(99, link.quantity_available) }),
    [link.quantity_available],
  );
  const [values, setValues] = useState<CheckoutValues>(() =>
    emptyCheckout(link.destination_countries[0] ?? 'FR'),
  );
  const [errors, setErrors] = useState<Partial<Record<CheckoutField, CheckoutError>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'editing' });
  // One key per payload: a retry of the same form reuses it, so a lost answer never makes two orders.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const quantity = parseQuantity(values.quantity, rules);
  const total = quantity === null ? null : link.amount_minor * quantity + link.shipping_minor;

  const set =
    <K extends CheckoutField>(field: K) =>
    (value: CheckoutValues[K]) => {
      setValues((current) => ({ ...current, [field]: value }));
      // An error clears as soon as the buyer starts fixing it.
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    };
  const check = (field: CheckoutField) => () =>
    setErrors((current) => ({ ...current, [field]: validateCheckoutField(field, values, rules) }));
  const errorText = (field: CheckoutField): string | undefined => {
    const error = errors[field];
    return error
      ? t(`buyer.checkout.error.${error}` as MessageKey, { max: rules.maxQuantity })
      : undefined;
  };

  const submit = async () => {
    const result = validateCheckout(values, rules, lang);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const fingerprint = JSON.stringify(result.body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setStatus({ kind: 'submitting' });
    const outcome = await createBuyerOrder(client, slug, result.body, attempt.current.key, lang);
    if (outcome.ok) {
      rememberBuyerToken(outcome.created.order.id, outcome.created.buyer_token);
      setStatus({ kind: 'editing' });
      onPlaced(outcome.created.order.id);
    } else {
      setStatus({ kind: 'failed', messageKey: outcome.messageKey });
    }
  };

  return (
    <>
      <Text variant="title-l">{t('buyer.checkout.title')}</Text>

      <Card testID="order-summary" strong>
        <Text variant="heading">{t('buyer.checkout.summary')}</Text>
        <Text>{link.title}</Text>
        <Row
          testID="summary-total"
          label={t('buyer.checkout.total')}
          value={total === null ? '' : formatMoney(total, link.currency, lang)}
          strong
        />
      </Card>

      <TextField
        label={t('buyer.checkout.field.email')}
        hint={t('buyer.checkout.field.email.hint')}
        value={values.email}
        onChangeText={set('email')}
        onBlur={check('email')}
        error={errorText('email')}
        keyboardType="email-address"
        autoComplete="email"
        testID="field-email"
      />
      <TextField
        label={t('buyer.checkout.field.name')}
        value={values.name}
        onChangeText={set('name')}
        onBlur={check('name')}
        error={errorText('name')}
        autoComplete="name"
        maxLength={120}
        testID="field-name"
      />

      <View style={{ gap: space.s1 }}>
        <Text variant="label">{t('buyer.checkout.field.country')}</Text>
        <ChipTabs
          testID="country"
          accessibilityLabel={t('buyer.checkout.field.country')}
          items={link.destination_countries.map((code: string) => ({
            key: code,
            label: countryName(code, t),
          }))}
          active={values.country}
          onSelect={set('country')}
        />
      </View>

      <TextField
        label={t('buyer.checkout.field.line1')}
        value={values.line1}
        onChangeText={set('line1')}
        onBlur={check('line1')}
        error={errorText('line1')}
        autoComplete="street-address"
        maxLength={200}
        testID="field-line1"
      />
      <TextField
        label={t('buyer.checkout.field.line2')}
        value={values.line2}
        onChangeText={set('line2')}
        maxLength={200}
        testID="field-line2"
      />
      <TextField
        label={t('buyer.checkout.field.postalCode')}
        value={values.postalCode}
        onChangeText={set('postalCode')}
        onBlur={check('postalCode')}
        error={errorText('postalCode')}
        autoComplete="postal-code"
        maxLength={20}
        testID="field-postalCode"
      />
      <TextField
        label={t('buyer.checkout.field.city')}
        value={values.city}
        onChangeText={set('city')}
        onBlur={check('city')}
        error={errorText('city')}
        maxLength={100}
        testID="field-city"
      />
      <TextField
        label={t('buyer.checkout.field.quantity')}
        value={values.quantity}
        onChangeText={set('quantity')}
        onBlur={check('quantity')}
        error={errorText('quantity')}
        keyboardType="number-pad"
        testID="field-quantity"
      />

      <Text variant="caption" tone="muted">
        {t('buyer.checkout.privacy')}
      </Text>
      <Checkbox
        label={t('buyer.checkout.terms')}
        checked={values.terms}
        onChange={set('terms')}
        error={errorText('terms')}
        testID="field-terms"
      />

      {status.kind === 'failed' ? (
        <Alert testID="submit-error" text={t(status.messageKey)} />
      ) : null}

      <Button
        label={t('buyer.checkout.action.place')}
        onPress={() => void submit()}
        loading={status.kind === 'submitting'}
        testID="place-order"
      />
    </>
  );
}
