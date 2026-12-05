import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Alert, Card, ErrorBlock, Fact, Loading, RowButton, Split } from '../books/bits';
import { categoryLabelKey } from '../books/categories';
import { KeyedAttempt } from '../books/core';
import { dayInstant } from '../books/dates';
import { fetchBatches, type CollectionItem } from '../collections/collections-api';
import { accountLook, amountsDue, amountsOverpaid } from './balance';
import {
  createCounterparty,
  fetchCounterparty,
  fetchPurchases,
  type Counterparty,
} from './customers-api';

/**
 * Customer detail (SC-33): contact, amount due, overdue items and purchases. The id `new` shows the
 * form to add a customer.
 */
export function CustomerScreen({
  customerId,
  onBack,
  onOpenBatch,
  onOpenEntry,
}: {
  customerId: string;
  onBack: () => void;
  /** Opens the reminders approval (SC-34) for the batch that holds this customer. */
  onOpenBatch: (batchId: string) => void;
  onOpenEntry?: (entryId: string) => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const creating = customerId === 'new';
  const loaded = useResource<Counterparty | null>(
    useCallback(
      async () =>
        creating ? { ok: true as const, value: null } : fetchCounterparty(client, lang, customerId),
      [client, lang, customerId, creating],
    ),
  );

  return (
    <Screen>
      <Button
        label={t('books.customers.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-customers"
      />
      {loaded.state.kind === 'loading' ? (
        <Loading testID="customer-loading" text={t('books.loading')} />
      ) : null}
      {loaded.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={loaded.state.messageKey}
          onRetry={() => void loaded.reload()}
          testID="customer-error"
          retryTestID="retry-customer"
        />
      ) : null}
      {loaded.state.kind === 'ready' && loaded.state.value === null ? (
        <NewCustomer onDone={onBack} />
      ) : null}
      {loaded.state.kind === 'ready' && loaded.state.value !== null ? (
        <CustomerDetail
          customer={loaded.state.value}
          onOpenBatch={onOpenBatch}
          onOpenEntry={onOpenEntry}
        />
      ) : null}
    </Screen>
  );
}

function NewCustomer({ onDone }: { onDone: () => void }) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [nameError, setNameError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const attempt = useRef(new KeyedAttempt(newIdempotencyKey));

  const checkName = (text: string): MessageKey | null =>
    text.trim() === '' ? 'books.customers.error.nameRequired' : null;

  const save = async () => {
    const problem = checkName(name);
    setNameError(problem);
    if (problem) return;
    const body = {
      kind: 'customer' as const,
      name: name.trim(),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    setBusy(true);
    setError(null);
    const result = await createCounterparty(client, lang, body, attempt.current.keyFor(body));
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
      <Text variant="title-l">{t('books.customers.newTitle')}</Text>
      {error ? <Alert text={t(error)} testID="customer-save-error" /> : null}
      <TextField
        label={t('books.customers.field.name')}
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (nameError && !checkName(text)) setNameError(null);
        }}
        onBlur={() => setNameError(checkName(name))}
        maxLength={120}
        error={nameError ? t(nameError) : undefined}
        testID="customer-name"
      />
      <TextField
        label={t('books.customers.field.phone')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={32}
        testID="customer-phone"
      />
      <TextField
        label={t('books.customers.field.note')}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
        testID="customer-note"
      />
      <Button
        label={t('books.customers.save')}
        loading={busy}
        onPress={() => void save()}
        testID="customer-save"
      />
    </>
  );
}

function CustomerDetail({
  customer,
  onOpenBatch,
  onOpenEntry,
}: {
  customer: Counterparty;
  onOpenBatch: (batchId: string) => void;
  onOpenEntry: ((entryId: string) => void) | undefined;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const look = accountLook(customer.balances);
  const due = amountsDue(customer.balances);
  const over = amountsOverpaid(customer.balances);

  const reminders = useResource(
    useCallback(async () => {
      const result = await fetchBatches(client, lang, 'PENDING_APPROVAL');
      if (!result.ok) return result;
      const hits = result.value.flatMap((batch) =>
        batch.items
          .filter((item) => item.counterparty_id === customer.id)
          .map((item) => ({ batchId: batch.id, item })),
      );
      return { ok: true as const, value: hits };
    }, [client, lang, customer.id]),
  );
  const purchases = useResource(
    useCallback(() => fetchPurchases(client, lang, customer.id), [client, lang, customer.id]),
  );

  const firstBatch =
    reminders.state.kind === 'ready' ? reminders.state.value[0]?.batchId : undefined;

  return (
    <>
      <Text variant="title-l" testID="customer-title">
        {customer.name}
      </Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={look.glyph}
        testID="customer-chip"
      />

      <Card title={t('books.customers.contact.title')} testID="customer-contact">
        <Fact
          label={t('books.customers.field.phone')}
          value={customer.phone ?? t('books.customers.contact.none')}
        />
        {customer.note ? (
          <Fact label={t('books.customers.field.note')} value={customer.note} />
        ) : null}
      </Card>

      <Card title={t('books.customers.balance.title')} testID="customer-balance">
        {due.length === 0 && over.length === 0 ? (
          <Text tone="secondary">{t('books.customers.balance.clear')}</Text>
        ) : null}
        {due.map((line) => (
          <Fact
            key={`due-${line.currency}`}
            label={t('books.customers.balance.due')}
            value={formatMoney(line.amountMinor, line.currency, lang)}
            testID={`balance-due-${line.currency}`}
          />
        ))}
        {over.map((line) => (
          <Fact
            key={`over-${line.currency}`}
            label={t('books.customers.balance.over')}
            value={formatMoney(line.amountMinor, line.currency, lang)}
          />
        ))}
      </Card>

      <Card title={t('books.customers.overdue.title')} testID="customer-overdue">
        {reminders.state.kind === 'loading' ? (
          <Loading testID="overdue-loading" text={t('books.loading')} />
        ) : null}
        {reminders.state.kind === 'failed' ? (
          <ErrorBlock
            messageKey={reminders.state.messageKey}
            onRetry={() => void reminders.reload()}
            testID="overdue-error"
            retryTestID="retry-overdue"
          />
        ) : null}
        {reminders.state.kind === 'ready' && reminders.state.value.length === 0 ? (
          <Text tone="secondary" testID="reminder-hidden-reason">
            {t('books.customers.reminder.none')}
          </Text>
        ) : null}
        {reminders.state.kind === 'ready'
          ? reminders.state.value.map(({ batchId, item }) => (
              <OverdueItem key={batchId} item={item} />
            ))
          : null}
        {firstBatch ? (
          <Button
            label={t('books.customers.reminder.send')}
            onPress={() => onOpenBatch(firstBatch)}
            testID="customer-send-reminder"
          />
        ) : null}
      </Card>

      <Card title={t('books.customers.payments.title')} testID="customer-payments">
        <Text tone="secondary" testID="payment-unavailable">
          {t('books.customers.payments.unavailable')}
        </Text>
        <Button
          label={t('books.customers.payments.add')}
          variant="secondary"
          disabled
          onPress={() => undefined}
          testID="customer-add-payment"
        />
      </Card>

      <Card title={t('books.customers.purchases.title')} testID="customer-purchases">
        {purchases.state.kind === 'loading' ? (
          <Loading testID="purchases-loading" text={t('books.loading')} />
        ) : null}
        {purchases.state.kind === 'failed' ? (
          <ErrorBlock
            messageKey={purchases.state.messageKey}
            onRetry={() => void purchases.reload()}
            testID="purchases-error"
            retryTestID="retry-purchases"
          />
        ) : null}
        {purchases.state.kind === 'ready' && purchases.state.value.length === 0 ? (
          <Text tone="secondary">{t('books.customers.purchases.none')}</Text>
        ) : null}
        {purchases.state.kind === 'ready'
          ? purchases.state.value.map((entry) => {
              const body = (
                <>
                  <Split
                    left={
                      <Text style={{ flexShrink: 1 }}>
                        {entry.title || t(categoryLabelKey(entry.category_code))}
                      </Text>
                    }
                    right={
                      <Text variant="heading">
                        {formatMoney(entry.amount_minor, entry.currency, lang)}
                      </Text>
                    }
                  />
                  <Text variant="caption" tone="muted">
                    {formatDate(dayInstant(entry.occurred_on), lang)}
                  </Text>
                </>
              );
              return onOpenEntry ? (
                <RowButton
                  key={entry.id}
                  testID={`purchase-${entry.id}`}
                  onPress={() => onOpenEntry(entry.id)}
                >
                  {body}
                </RowButton>
              ) : (
                <View key={entry.id} testID={`purchase-${entry.id}`} style={{ gap: space.s1 }}>
                  {body}
                </View>
              );
            })
          : null}
      </Card>
    </>
  );
}

function OverdueItem({ item }: { item: CollectionItem }) {
  const { t, lang } = useI18n();
  return (
    <View testID="overdue-item" style={{ gap: space.s1 }}>
      <Text variant="body-l">{formatMoney(item.amount_due_minor, item.currency, lang)}</Text>
      <Text tone="secondary">
        {t('books.customers.overdue.days', { count: item.days_overdue })}
      </Text>
    </View>
  );
}
