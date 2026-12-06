import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { amountToText, parseAmount, parseCount } from '../books/amount';
import { Alert, Card, ErrorBlock, Fact, Loading, RowButton, Split } from '../books/bits';
import type { Currency } from '../books/books-api';
import { KeyedAttempt } from '../books/core';
import { stockReasonKey } from '../books/look';
import {
  adjustStock,
  createProduct,
  fetchProduct,
  updateProduct,
  type CreateProductBody,
  type ProductDetail,
  type StockReason,
  type UpdateProductBody,
} from './inventory-api';
import { stockLook } from './stock-look';

const UNITS = ['piece', 'kg', 'litre', 'box'] as const;
const REASONS: StockReason[] = ['RESTOCK', 'CORRECTION', 'DAMAGED'];
const CURRENCIES: Currency[] = ['EUR', 'TND'];

type Form = { name: string; unit: string; price: string; threshold: string; stock: string };
type FormErrors = Partial<Record<keyof Form, MessageKey>>;

function validateField(
  field: keyof Form,
  form: Form,
  currency: Currency,
  creating: boolean,
): MessageKey | null {
  switch (field) {
    case 'name':
      if (form.name.trim() === '') return 'books.inventory.error.nameRequired';
      return form.name.length > 120 ? 'books.inventory.error.nameLong' : null;
    case 'unit':
      if (form.unit.trim() === '') return 'books.inventory.error.unitRequired';
      return form.unit.length > 20 ? 'books.inventory.error.unitLong' : null;
    case 'price': {
      if (form.price.trim() === '') return creating ? null : 'books.inventory.error.priceInvalid';
      const parsed = parseAmount(form.price, currency);
      return parsed.ok || parsed.reason === 'zero' ? null : 'books.inventory.error.priceInvalid';
    }
    case 'threshold':
      if (form.threshold.trim() === '')
        return creating ? null : 'books.inventory.error.thresholdInvalid';
      return parseCount(form.threshold) === null ? 'books.inventory.error.thresholdInvalid' : null;
    case 'stock':
      if (!creating) return null;
      return parseCount(form.stock) === null ? 'books.inventory.error.stockInvalid' : null;
  }
}

/** Minor units from a price field that may be zero. */
function priceMinor(text: string, currency: Currency): number | null {
  const parsed = parseAmount(text, currency);
  if (parsed.ok) return parsed.minor;
  return parsed.reason === 'zero' ? 0 : null;
}

/**
 * Product stock detail (SC-31): name, stock, unit, price, linked links and movements, with
 * "Adjust stock" and "Save product". The id `new` shows the form to add a product.
 */
export function ProductScreen({
  productId,
  onBack,
  onOpenLink,
  onOpenOrder,
  defaultCurrency = 'EUR',
}: {
  productId: string;
  onBack: () => void;
  onOpenLink?: (linkId: string) => void;
  onOpenOrder?: (orderId: string) => void;
  defaultCurrency?: Currency;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const creating = productId === 'new';
  const loaded = useResource<ProductDetail | null>(
    useCallback(
      async () =>
        creating ? { ok: true as const, value: null } : fetchProduct(client, lang, productId),
      [client, lang, productId, creating],
    ),
  );

  return (
    <Screen>
      <Button
        label={t('books.inventory.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-inventory"
      />
      {loaded.state.kind === 'loading' ? (
        <Loading testID="product-loading" text={t('books.loading')} />
      ) : null}
      {loaded.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={loaded.state.messageKey}
          onRetry={() => void loaded.reload()}
          testID="product-error"
          retryTestID="retry-product"
        />
      ) : null}
      {loaded.state.kind === 'ready' && loaded.state.value === null ? (
        <NewProduct onDone={onBack} defaultCurrency={defaultCurrency} />
      ) : null}
      {loaded.state.kind === 'ready' && loaded.state.value !== null ? (
        <ProductDetailView
          product={loaded.state.value}
          reload={loaded.reload}
          onOpenLink={onOpenLink}
          onOpenOrder={onOpenOrder}
        />
      ) : null}
    </Screen>
  );
}

function useFormState(initial: Form, currency: Currency, creating: boolean) {
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const set = (field: keyof Form, text: string) => {
    const next = { ...form, [field]: text };
    setForm(next);
    if (errors[field] && !validateField(field, next, currency, creating)) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };
  const blur = (field: keyof Form) =>
    setErrors((current) => ({
      ...current,
      [field]: validateField(field, form, currency, creating) ?? undefined,
    }));
  const validateAll = (): boolean => {
    const found: FormErrors = {};
    for (const field of ['name', 'unit', 'price', 'threshold', 'stock'] as const) {
      const error = validateField(field, form, currency, creating);
      if (error) found[field] = error;
    }
    setErrors(found);
    return Object.keys(found).length === 0;
  };
  return { form, errors, set, blur, validateAll };
}

function Fields({
  state,
  creating,
  currency,
}: {
  state: ReturnType<typeof useFormState>;
  creating: boolean;
  currency: Currency;
}) {
  const { t } = useI18n();
  const { form, errors, set, blur } = state;
  const text = (key: MessageKey | undefined) => (key ? t(key) : undefined);
  return (
    <>
      <TextField
        label={t('books.inventory.field.name')}
        value={form.name}
        onChangeText={(v) => set('name', v)}
        onBlur={() => blur('name')}
        maxLength={120}
        error={text(errors.name)}
        testID="product-name"
      />
      <ChipTabs
        testID="product-unit-presets"
        accessibilityLabel={t('books.inventory.field.unit')}
        active={form.unit}
        onSelect={(key) => set('unit', key)}
        items={UNITS.map((key) => ({ key, label: t(`books.inventory.unit.${key}`) }))}
      />
      <TextField
        label={t('books.inventory.field.unit')}
        value={form.unit}
        onChangeText={(v) => set('unit', v)}
        onBlur={() => blur('unit')}
        maxLength={20}
        error={text(errors.unit)}
        testID="product-unit"
      />
      <TextField
        label={t('books.inventory.field.price')}
        value={form.price}
        onChangeText={(v) => set('price', v)}
        onBlur={() => blur('price')}
        keyboardType="decimal-pad"
        suffix={currency}
        error={text(errors.price)}
        testID="product-price"
      />
      <TextField
        label={t('books.inventory.field.threshold')}
        value={form.threshold}
        onChangeText={(v) => set('threshold', v)}
        onBlur={() => blur('threshold')}
        keyboardType="number-pad"
        hint={t('books.inventory.field.threshold.hint')}
        error={text(errors.threshold)}
        testID="product-threshold"
      />
      {creating ? (
        <TextField
          label={t('books.inventory.field.stock')}
          value={form.stock}
          onChangeText={(v) => set('stock', v)}
          onBlur={() => blur('stock')}
          keyboardType="number-pad"
          error={text(errors.stock)}
          testID="product-stock"
        />
      ) : null}
    </>
  );
}

function NewProduct({
  onDone,
  defaultCurrency,
}: {
  onDone: () => void;
  defaultCurrency: Currency;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const state = useFormState(
    { name: '', unit: 'piece', price: '', threshold: '', stock: '0' },
    currency,
    true,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const attempt = useRef(new KeyedAttempt(newIdempotencyKey));

  const save = async () => {
    if (!state.validateAll()) return;
    const { form } = state;
    const price = form.price.trim() === '' ? null : priceMinor(form.price, currency);
    const body: CreateProductBody = {
      name: form.name.trim(),
      unit: form.unit.trim(),
      stock: parseCount(form.stock) ?? 0,
      ...(price !== null ? { price_minor: price, currency } : {}),
      ...(form.threshold.trim() !== ''
        ? { low_stock_threshold: parseCount(form.threshold) ?? 0 }
        : {}),
    };
    setBusy(true);
    setError(null);
    const result = await createProduct(client, lang, body, attempt.current.keyFor(body));
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    attempt.current.clear();
    onDone();
  };

  return (
    <>
      <Text variant="title-l">{t('books.inventory.newTitle')}</Text>
      {error ? <Alert text={t(error)} testID="product-save-error" /> : null}
      <Fields state={state} creating currency={currency} />
      <ChipTabs
        testID="product-currency"
        accessibilityLabel={t('books.currency.label')}
        active={currency}
        onSelect={(key) => setCurrency(key as Currency)}
        items={CURRENCIES.map((key) => ({ key, label: key }))}
      />
      <Button
        label={t('books.inventory.create')}
        loading={busy}
        onPress={() => void save()}
        testID="product-save"
      />
    </>
  );
}

function ProductDetailView({
  product,
  reload,
  onOpenLink,
  onOpenOrder,
}: {
  product: ProductDetail;
  reload: () => Promise<void>;
  onOpenLink: ((linkId: string) => void) | undefined;
  onOpenOrder: ((orderId: string) => void) | undefined;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const look = stockLook(product);
  const state = useFormState(
    {
      name: product.name,
      unit: product.unit,
      price: amountToText(product.price_minor, product.currency),
      threshold: String(product.low_stock_threshold),
      stock: '',
    },
    product.currency,
    false,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);
  const saveAttempt = useRef(new KeyedAttempt(newIdempotencyKey));

  const save = async () => {
    if (!state.validateAll()) return;
    const { form } = state;
    const body: UpdateProductBody = {};
    if (form.name.trim() !== product.name) body.name = form.name.trim();
    if (form.unit.trim() !== product.unit) body.unit = form.unit.trim();
    const price = priceMinor(form.price, product.currency);
    if (price !== null && price !== product.price_minor) body.price_minor = price;
    const threshold = parseCount(form.threshold);
    if (threshold !== null && threshold !== product.low_stock_threshold) {
      body.low_stock_threshold = threshold;
    }
    if (Object.keys(body).length === 0) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const result = await updateProduct(
      client,
      lang,
      product.id,
      body,
      saveAttempt.current.keyFor(body),
    );
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    saveAttempt.current.clear();
    setSaved(true);
    await reload();
  };

  const linked = product.linked_link_ids;
  return (
    <>
      <Text variant="title-l" testID="product-title">
        {product.name}
      </Text>
      <Card testID="product-summary">
        <Text variant="money-display" testID="product-stock-now">
          {t('books.inventory.stock', { count: product.stock, unit: product.unit })}
        </Text>
        {look ? (
          <StatusChip
            label={t(look.labelKey)}
            tone={look.tone}
            glyph={look.glyph}
            testID="product-chip"
          />
        ) : null}
        <Fact
          label={t('books.inventory.field.price')}
          value={formatMoney(product.price_minor, product.currency, lang)}
        />
        <Fact
          label={t('books.inventory.field.threshold')}
          value={String(product.low_stock_threshold)}
        />
      </Card>

      {product.stock === 0 ? (
        <Card testID="product-zero-effect">
          <Text variant="heading">{t('books.inventory.zero.title')}</Text>
          <Text tone="secondary">
            {linked.length > 0
              ? t('books.inventory.zero.linked', { count: linked.length })
              : t('books.inventory.zero.none')}
          </Text>
        </Card>
      ) : product.low_stock ? (
        <Text tone="secondary" testID="product-low-effect">
          {t('books.inventory.low.effect')}
        </Text>
      ) : null}

      <AdjustStock product={product} reload={reload} />

      <Card title={t('books.inventory.edit.title')} testID="product-edit">
        {error ? <Alert text={t(error)} testID="product-save-error" /> : null}
        {saved ? (
          <Text tone="secondary" testID="product-saved">
            {t('books.inventory.saved')}
          </Text>
        ) : null}
        <Fields state={state} creating={false} currency={product.currency} />
        <Button
          label={t('books.inventory.save')}
          loading={busy}
          onPress={() => void save()}
          testID="product-save"
        />
      </Card>

      <Card title={t('books.inventory.links.title')} testID="product-links">
        {linked.length === 0 ? (
          <Text tone="secondary">{t('books.inventory.links.none')}</Text>
        ) : (
          linked.map((id, index) =>
            onOpenLink ? (
              <RowButton
                key={id}
                testID={`linked-link-${id}`}
                onPress={() => onOpenLink(id)}
                label={t('books.inventory.links.open', { n: index + 1 })}
              >
                <Text>{t('books.inventory.links.open', { n: index + 1 })}</Text>
              </RowButton>
            ) : (
              <Text key={id}>{t('books.inventory.links.item', { n: index + 1 })}</Text>
            ),
          )
        )}
      </Card>

      <Card title={t('books.inventory.movements.title')} testID="product-movements">
        {product.movements.length === 0 ? (
          <Text tone="secondary">{t('books.inventory.movements.none')}</Text>
        ) : (
          product.movements.map((movement) => (
            <View key={movement.id} testID={`movement-${movement.id}`} style={{ gap: space.s1 }}>
              <Split
                left={<Text>{t(stockReasonKey(movement.reason))}</Text>}
                right={
                  <Text variant="heading">
                    {movement.delta > 0 ? '+' : ''}
                    {movement.delta}
                  </Text>
                }
              />
              <Text variant="caption" tone="muted">
                {formatDateTime(movement.at, lang)}
              </Text>
              {movement.order_id && onOpenOrder ? (
                <Button
                  label={t('books.inventory.movements.order')}
                  variant="quiet"
                  onPress={() => onOpenOrder(movement.order_id as string)}
                  testID={`movement-order-${movement.id}`}
                />
              ) : null}
            </View>
          ))
        )}
      </Card>
    </>
  );
}

function AdjustStock({ product, reload }: { product: ProductDetail; reload: () => Promise<void> }) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<StockReason>('RESTOCK');
  const [direction, setDirection] = useState<'add' | 'remove'>('add');
  const [quantity, setQuantity] = useState('');
  const [quantityError, setQuantityError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState(false);
  const attempt = useRef(new KeyedAttempt(newIdempotencyKey));

  const sign = reason === 'RESTOCK' ? 1 : reason === 'DAMAGED' ? -1 : direction === 'add' ? 1 : -1;

  const check = (text: string): MessageKey | null => {
    const count = parseCount(text, 1);
    if (count === null) return 'books.inventory.adjust.error.quantity';
    if (sign < 0 && count > product.stock) return 'books.inventory.adjust.error.tooMany';
    return null;
  };

  const submit = async () => {
    const problem = check(quantity);
    setQuantityError(problem);
    if (problem) return;
    const body = { delta: sign * (parseCount(quantity, 1) ?? 0), reason };
    setBusy(true);
    setError(null);
    setDone(false);
    const result = await adjustStock(
      client,
      lang,
      product.id,
      body,
      attempt.current.keyFor([product.id, body]),
    );
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    attempt.current.clear();
    setQuantity('');
    setOpen(false);
    setDone(true);
    await reload();
  };

  if (!open) {
    return (
      <View style={{ gap: space.s2 }}>
        {done ? (
          <Text tone="secondary" testID="adjust-done">
            {t('books.inventory.adjust.done')}
          </Text>
        ) : null}
        <Button
          label={t('books.inventory.adjust.open')}
          onPress={() => setOpen(true)}
          testID="adjust-open"
        />
      </View>
    );
  }

  return (
    <Card title={t('books.inventory.adjust.title')} testID="adjust-panel">
      {error ? <Alert text={t(error)} testID="adjust-error" /> : null}
      <ChipTabs
        testID="adjust-reason"
        accessibilityLabel={t('books.inventory.adjust.reason')}
        active={reason}
        onSelect={(key) => {
          setReason(key as StockReason);
          setQuantityError(null);
        }}
        items={REASONS.map((key) => ({ key, label: t(stockReasonKey(key)) }))}
      />
      {reason === 'CORRECTION' ? (
        <ChipTabs
          testID="adjust-direction"
          accessibilityLabel={t('books.inventory.adjust.direction')}
          active={direction}
          onSelect={(key) => setDirection(key as 'add' | 'remove')}
          items={[
            { key: 'add', label: t('books.inventory.adjust.add') },
            { key: 'remove', label: t('books.inventory.adjust.remove') },
          ]}
        />
      ) : null}
      <TextField
        label={t('books.inventory.adjust.quantity')}
        value={quantity}
        onChangeText={(text) => {
          setQuantity(text);
          if (quantityError && !check(text)) setQuantityError(null);
        }}
        onBlur={() => setQuantityError(quantity === '' ? null : check(quantity))}
        keyboardType="number-pad"
        suffix={product.unit}
        error={quantityError ? t(quantityError) : undefined}
        testID="adjust-quantity"
      />
      <Button
        label={t('books.inventory.adjust.confirm')}
        loading={busy}
        onPress={() => void submit()}
        testID="adjust-confirm"
      />
      <Button
        label={t('books.inventory.adjust.cancel')}
        variant="quiet"
        onPress={() => setOpen(false)}
        testID="adjust-cancel"
      />
    </Card>
  );
}
