import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Alert, Card, EmptyBlock, ErrorBlock, Fact, Loading, Split } from '../books/bits';
import { KeyedAttempt } from '../books/core';
import { tunisHour } from '../books/dates';
import { batchStateKey, channelKey } from '../books/look';
import {
  approveBatch,
  fetchBatch,
  type CollectionBatch,
  type CollectionItem,
} from './collections-api';
import { systemNow } from '../../lib/clock';

/** Reminders go out between 08:00 and 20:00 Tunis time only (BR-AI-09). */
export const SEND_WINDOW = { from: 8, to: 20 } as const;

/** True when a reminder approved at `now` is sent at once rather than held until 08:00. */
export function insideSendWindow(now: Date): boolean {
  const hour = tunisHour(now);
  return hour >= SEND_WINDOW.from && hour < SEND_WINDOW.to;
}

/**
 * Collections reminders approval (SC-34): the seller approves one batch of reminders, leaving some
 * customers out. The message text is the standard template; the contract has no field to edit it.
 */
export function CollectionsScreen({
  batchId,
  onBack,
  onOpenCustomer,
  now = systemNow,
}: {
  batchId: string;
  onBack: () => void;
  onOpenCustomer?: (customerId: string) => void;
  now?: () => Date;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const loaded = useResource(
    useCallback(() => fetchBatch(client, lang, batchId), [client, lang, batchId]),
  );

  return (
    <Screen>
      <Button
        label={t('books.collections.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-from-collections"
      />
      <Text variant="title-l">{t('books.collections.title')}</Text>
      {loaded.state.kind === 'loading' ? (
        <Loading testID="batch-loading" text={t('books.loading')} />
      ) : null}
      {loaded.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={loaded.state.messageKey}
          onRetry={() => void loaded.reload()}
          testID="batch-error"
          retryTestID="retry-batch"
        />
      ) : null}
      {loaded.state.kind === 'ready' ? (
        <BatchView
          batch={loaded.state.value}
          onBack={onBack}
          onOpenCustomer={onOpenCustomer}
          now={now}
          lang={lang}
        />
      ) : null}
    </Screen>
  );
}

function BatchView({
  batch,
  onBack,
  onOpenCustomer,
  now,
  lang,
}: {
  batch: CollectionBatch;
  onBack: () => void;
  onOpenCustomer: ((customerId: string) => void) | undefined;
  now: () => Date;
  lang: 'en' | 'fr' | 'ar-TN';
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t } = useI18n();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [approved, setApproved] = useState<{ count: number; sendNow: boolean } | null>(null);
  const attempt = useRef(new KeyedAttempt(newIdempotencyKey));

  const items = batch.items;
  const kept = items.filter((item) => !removed.has(item.counterparty_id));
  const pending = batch.state === 'PENDING_APPROVAL';
  const sendNow = insideSendWindow(now());

  const toggle = (id: string) => {
    setRemoved((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const approve = async () => {
    if (kept.length === 0) return;
    const excluded = [...removed].sort();
    setBusy(true);
    setError(null);
    const result = await approveBatch(
      client,
      lang,
      batch.id,
      excluded,
      attempt.current.keyFor([batch.id, excluded]),
    );
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    attempt.current.clear();
    setApproved({ count: kept.length, sendNow });
  };

  if (approved) {
    return (
      <Card testID="batch-approved">
        <StatusChip label={t('books.collections.state.APPROVED')} tone="success" glyph="✓" />
        <Text variant="heading">
          {t('books.collections.approved.title', { count: approved.count })}
        </Text>
        <Text tone="secondary">
          {t(
            approved.sendNow
              ? 'books.collections.approved.now'
              : 'books.collections.approved.later',
          )}
        </Text>
        <Button label={t('books.collections.approved.done')} onPress={onBack} testID="batch-done" />
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyBlock
        testID="batch-empty"
        title={t('books.collections.empty.title')}
        body={t('books.collections.empty.body')}
        action={
          <Button
            label={t('books.collections.empty.action')}
            onPress={onBack}
            testID="batch-empty-back"
          />
        }
      />
    );
  }

  const totals = new Map<string, number>();
  for (const item of kept) {
    totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amount_due_minor);
  }

  return (
    <>
      <StatusChip
        label={t(batchStateKey(batch.state))}
        tone={pending ? 'warning' : batch.state === 'EXPIRED' ? 'danger' : 'success'}
        glyph={pending ? '…' : batch.state === 'EXPIRED' ? '!' : '✓'}
        testID="batch-state"
      />
      {pending ? (
        <Text variant="caption" tone="muted">
          {t('books.collections.expires', { when: formatDateTime(batch.expires_at, lang) })}
        </Text>
      ) : null}

      <Card title={t('books.collections.rules.title')} testID="batch-rules">
        <Text tone="secondary" testID="batch-window">
          {t(sendNow ? 'books.collections.window.inside' : 'books.collections.window.outside')}
        </Text>
        <Text tone="secondary">{t('books.collections.rules.limit')}</Text>
      </Card>

      {error ? <Alert text={t(error)} testID="batch-approve-error" /> : null}

      <Card
        title={t('books.collections.customers.title', { count: kept.length })}
        testID="batch-items"
      >
        {items.map((item) => (
          <ItemRow
            key={item.counterparty_id}
            item={item}
            removed={removed.has(item.counterparty_id)}
            canEdit={pending && !busy}
            onToggle={() => toggle(item.counterparty_id)}
            onOpen={onOpenCustomer ? () => onOpenCustomer(item.counterparty_id) : undefined}
          />
        ))}
      </Card>

      <Card title={t('books.collections.message.title')} testID="batch-message">
        <Text testID="batch-message-text">{t('books.collections.message.template')}</Text>
        <Text variant="caption" tone="muted">
          {t('books.collections.message.note')}
        </Text>
      </Card>

      {kept.length === 0 ? (
        <Text tone="secondary" testID="batch-none-left">
          {t('books.collections.noneLeft')}
        </Text>
      ) : (
        [...totals].map(([currency, minor]) => (
          <Fact
            key={currency}
            label={t('books.collections.total')}
            value={formatMoney(minor, currency as 'EUR' | 'TND', lang)}
          />
        ))
      )}

      {pending ? (
        <Button
          label={t('books.collections.approve', { count: kept.length })}
          loading={busy}
          disabled={kept.length === 0}
          onPress={() => void approve()}
          testID="batch-approve"
        />
      ) : (
        <Text tone="secondary" testID="batch-not-pending">
          {t('books.collections.notPending')}
        </Text>
      )}
    </>
  );
}

function ItemRow({
  item,
  removed,
  canEdit,
  onToggle,
  onOpen,
}: {
  item: CollectionItem;
  removed: boolean;
  canEdit: boolean;
  onToggle: () => void;
  onOpen: (() => void) | undefined;
}) {
  const { t, lang } = useI18n();
  return (
    <View testID={`batch-item-${item.counterparty_id}`} style={{ gap: space.s2 }}>
      <Split
        left={
          <Text variant="body-l" style={{ flexShrink: 1 }}>
            {item.name}
          </Text>
        }
        right={
          <Text variant="body-l">{formatMoney(item.amount_due_minor, item.currency, lang)}</Text>
        }
      />
      <Text variant="caption" tone="muted">
        {t('books.collections.item.days', { count: item.days_overdue })} ·{' '}
        {t(channelKey(item.channel))}
      </Text>
      {removed ? (
        <StatusChip
          label={t('books.collections.item.removed')}
          tone="neutral"
          glyph="×"
          testID={`removed-${item.counterparty_id}`}
        />
      ) : null}
      {canEdit ? (
        <Button
          label={t(removed ? 'books.collections.item.addBack' : 'books.collections.item.remove')}
          variant="secondary"
          onPress={onToggle}
          testID={`toggle-${item.counterparty_id}`}
        />
      ) : null}
      {onOpen ? (
        <Button
          label={t('books.collections.item.open')}
          variant="quiet"
          onPress={onOpen}
          testID={`open-customer-${item.counterparty_id}`}
        />
      ) : null}
    </View>
  );
}
