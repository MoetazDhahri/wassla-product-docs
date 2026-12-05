import { useCallback } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { formatMoney } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { useResource } from '../../lib/useResource';
import { Card, EmptyBlock, ErrorBlock, Loading, RowButton, Split } from '../books/bits';
import { fetchBatches } from '../collections/collections-api';
import { accountLook, amountsDue } from './balance';
import { fetchCounterparties, type Counterparty } from './customers-api';

/** Customers list (SC-32): the people who owe or bought, with the amount due. */
export function CustomersScreen({
  onOpen,
  onAdd,
  onOpenBatch,
}: {
  onOpen: (customerId: string) => void;
  /** Opens the blank customer form (the customer screen with the id `new`). */
  onAdd: () => void;
  /** Opens the reminders approval (SC-34) for a proposed batch. The card shows only when given. */
  onOpenBatch?: (batchId: string) => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const list = usePaged(
    useCallback(
      (cursor?: string) => fetchCounterparties(client, lang, 'customer', cursor),
      [client, lang],
    ),
  );
  const batches = useResource(
    useCallback(() => fetchBatches(client, lang, 'PENDING_APPROVAL'), [client, lang]),
  );
  const proposed =
    batches.state.kind === 'ready'
      ? batches.state.value.find((batch) => batch.items.length > 0)
      : undefined;
  const empty = list.state.kind === 'ready' && list.state.items.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('books.customers.title')}</Text>
      <Button label={t('books.customers.add')} onPress={onAdd} testID="customers-add" />

      {proposed && onOpenBatch ? (
        <Card title={t('books.customers.reminders.title')} testID="customers-reminders">
          <Text tone="secondary">
            {t('books.customers.reminders.body', { count: proposed.items.length })}
          </Text>
          <Button
            label={t('books.customers.reminders.action')}
            onPress={() => onOpenBatch(proposed.id)}
            testID="customers-review-reminders"
          />
        </Card>
      ) : null}

      {list.state.kind === 'loading' ? (
        <Loading testID="customers-loading" text={t('books.loading')} />
      ) : null}
      {list.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={list.state.messageKey}
          onRetry={() => void list.reload()}
          testID="customers-error"
          retryTestID="retry-customers"
        />
      ) : null}
      {empty ? (
        <EmptyBlock
          testID="customers-empty"
          title={t('books.customers.empty.title')}
          body={t('books.customers.empty.body')}
          action={
            <Button
              label={t('books.customers.empty.action')}
              onPress={onAdd}
              testID="customers-empty-add"
            />
          }
        />
      ) : null}
      {list.state.kind === 'ready'
        ? list.state.items.map((customer) => (
            <CustomerRow key={customer.id} customer={customer} onOpen={() => onOpen(customer.id)} />
          ))
        : null}
      {list.state.kind === 'ready' && list.state.nextCursor !== null ? (
        <Button
          label={t('books.customers.more')}
          variant="secondary"
          loading={list.state.loadingMore}
          onPress={() => void list.loadMore()}
          testID="customers-more"
        />
      ) : null}
    </Screen>
  );
}

function CustomerRow({ customer, onOpen }: { customer: Counterparty; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const look = accountLook(customer.balances);
  const due = amountsDue(customer.balances);
  return (
    <RowButton testID={`customer-${customer.id}`} onPress={onOpen}>
      <Split
        left={
          <Text variant="heading" style={{ flexShrink: 1 }}>
            {customer.name}
          </Text>
        }
        right={
          <View style={{ alignItems: 'flex-end' }}>
            {due.map((line) => (
              <Text
                key={line.currency}
                variant="heading"
                testID={`due-${customer.id}-${line.currency}`}
              >
                {formatMoney(line.amountMinor, line.currency, lang)}
              </Text>
            ))}
          </View>
        }
      />
      <View style={{ flexDirection: 'row', gap: space.s2 }}>
        <StatusChip
          label={t(look.labelKey)}
          tone={look.tone}
          glyph={look.glyph}
          testID={`customer-chip-${customer.id}`}
        />
      </View>
    </RowButton>
  );
}
