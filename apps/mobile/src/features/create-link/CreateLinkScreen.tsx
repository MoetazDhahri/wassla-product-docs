import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { FEE_RATE_PERCENT, MIN_ORDER_TOTAL_MINOR, previewSellerAmounts } from '@wassla/domain';
import { Button, Screen, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatEuro, parseMoneyInput, parseWholeNumber } from '../../lib/money-input';
import { submitCreateLink, type Link } from './submit';
import {
  EMPTY_VALUES,
  previewTotal,
  validateAll,
  validateField,
  type CreateLinkField,
  type CreateLinkValues,
  type FieldError,
} from './validate';

type Status =
  { kind: 'editing' } | { kind: 'submitting' } | { kind: 'failed'; messageKey: MessageKey };

/** SC-11 Create link: name, price, quantity and shipping, with a live "You receive". */
export function CreateLinkScreen({ onViewLinks }: { onViewLinks?: () => void } = {}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const [values, setValues] = useState<CreateLinkValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Partial<Record<CreateLinkField, FieldError>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'editing' });
  const [created, setCreated] = useState<Link | null>(null);
  // One key per payload: a retry of the same form reuses it (idempotency).
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const preview = useMemo(() => {
    const price = parseMoneyInput(values.price);
    const shipping = parseMoneyInput(values.shipping);
    const quantity = parseWholeNumber(values.quantity);
    if (previewTotal(values) === null || !price.ok || !shipping.ok || quantity === null)
      return null;
    return previewSellerAmounts({
      unitPriceMinor: price.minor,
      quantity,
      shippingMinor: shipping.minor,
    });
  }, [values]);

  const set = (field: CreateLinkField) => (text: string) => {
    setValues((current) => ({ ...current, [field]: text }));
    // An error clears as soon as the seller starts fixing it (forms rule).
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };

  const check = (field: CreateLinkField) => () => {
    const error = validateField(field, values);
    setErrors((current) => ({ ...current, [field]: error }));
  };

  const errorText = (field: CreateLinkField): string | undefined => {
    const error = errors[field];
    if (!error) return undefined;
    return t(`createLink.error.${error}` as MessageKey, {
      min: formatEuro(MIN_ORDER_TOTAL_MINOR, lang),
    });
  };

  const submit = async () => {
    const result = validateAll(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }

    const fingerprint = JSON.stringify(result.body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }

    setStatus({ kind: 'submitting' });
    const outcome = await submitCreateLink(client, result.body, attempt.current.key, lang);
    if (outcome.ok) {
      setCreated(outcome.link);
      setStatus({ kind: 'editing' });
    } else {
      setStatus({ kind: 'failed', messageKey: outcome.messageKey });
    }
  };

  const startAgain = () => {
    setValues(EMPTY_VALUES);
    setErrors({});
    setCreated(null);
    attempt.current = null;
  };

  if (created) {
    return (
      <Screen>
        <Text variant="title-l">{t('createLink.ready.title')}</Text>
        <Text tone="secondary">{t('createLink.ready.body')}</Text>
        <View
          style={{
            gap: space.s2,
            padding: space.s4,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: color.borderSubtle,
            backgroundColor: color.surfaceRaised,
          }}
        >
          <Text variant="heading">{created.title}</Text>
          <Text testID="share-url" tone="secondary" selectable>
            {created.share_url}
          </Text>
        </View>
        {onViewLinks ? (
          <Button
            label={t('createLink.ready.viewLinks')}
            onPress={onViewLinks}
            testID="view-links"
          />
        ) : null}
        <Button label={t('createLink.ready.again')} variant="secondary" onPress={startAgain} />
      </Screen>
    );
  }

  return (
    <Screen>
      {onViewLinks ? (
        <Button
          label={t('createLink.ready.viewLinks')}
          variant="quiet"
          onPress={onViewLinks}
          testID="back-to-links"
        />
      ) : null}
      <Text variant="title-l">{t('createLink.title')}</Text>
      <Text tone="secondary">{t('createLink.intro')}</Text>

      <TextField
        label={t('createLink.field.title')}
        value={values.title}
        onChangeText={set('title')}
        onBlur={check('title')}
        error={errorText('title')}
        maxLength={120}
        testID="field-title"
      />
      <TextField
        label={t('createLink.field.price')}
        hint={t('createLink.field.price.hint')}
        value={values.price}
        onChangeText={set('price')}
        onBlur={check('price')}
        error={errorText('price')}
        suffix="€"
        keyboardType="decimal-pad"
        testID="field-price"
      />
      <TextField
        label={t('createLink.field.quantity')}
        value={values.quantity}
        onChangeText={set('quantity')}
        onBlur={check('quantity')}
        error={errorText('quantity')}
        keyboardType="number-pad"
        testID="field-quantity"
      />
      <TextField
        label={t('createLink.field.shipping')}
        hint={t('createLink.field.shipping.hint')}
        value={values.shipping}
        onChangeText={set('shipping')}
        onBlur={check('shipping')}
        error={errorText('shipping')}
        suffix="€"
        keyboardType="decimal-pad"
        testID="field-shipping"
      />
      <TextField
        label={t('createLink.field.description')}
        value={values.description}
        onChangeText={set('description')}
        multiline
        maxLength={1000}
        testID="field-description"
      />

      {preview ? (
        <View
          testID="amounts-preview"
          style={{
            gap: space.s2,
            padding: space.s4,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Row
            label={t('createLink.preview.buyerPays')}
            value={formatEuro(preview.totalMinor, lang)}
          />
          <Row
            label={t('createLink.preview.fee', { rate: FEE_RATE_PERCENT })}
            value={formatEuro(preview.feeMinor, lang)}
            muted
          />
          <Row
            label={t('createLink.preview.youReceive')}
            value={formatEuro(preview.netMinor, lang)}
            strong
          />
        </View>
      ) : null}

      {status.kind === 'failed' ? (
        <View
          accessibilityRole="alert"
          style={{
            padding: space.s3,
            borderRadius: radius.md,
            backgroundColor: color.dangerBackground,
          }}
        >
          <Text tone="danger" testID="submit-error">
            {t(status.messageKey)}
          </Text>
        </View>
      ) : null}

      <Button
        label={t('createLink.action.create')}
        onPress={() => void submit()}
        loading={status.kind === 'submitting'}
        testID="create-link"
      />
    </Screen>
  );
}

function Row({
  label,
  value,
  muted = false,
  strong = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text tone={muted ? 'muted' : 'primary'} variant={strong ? 'heading' : 'body'}>
        {label}
      </Text>
      <Text tone={muted ? 'muted' : 'primary'} variant={strong ? 'heading' : 'body'}>
        {value}
      </Text>
    </View>
  );
}
