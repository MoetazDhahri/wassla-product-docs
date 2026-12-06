import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, color, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatMoney } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { useResource } from '../../lib/useResource';
import { Card, EmptyBlock, ErrorBlock, Fact, Loading, RowButton, Split } from './bits';
import {
  fetchEntries,
  fetchSummary,
  syncEntries,
  type BookEntry,
  type BookSummary,
  type Currency,
} from './books-api';
import { categoryLabelKey } from './categories';
import { dayInstant, periodRange, type Period } from './dates';
import { defaultEntryQueue, type EntryQueue, type QueuedEntry } from './entry-queue';
import { KeyedAttempt } from './core';
import { gradeLook, sourceLabelKey } from './look';
import { systemNow } from '../../lib/clock';

const PERIODS: Period[] = ['week', 'month'];
const CURRENCIES: Currency[] = ['EUR', 'TND'];

/** Wassla Books overview (SC-28): income, expenses and net for a period, and the latest entries. */
export function BooksScreen({
  onOpenEntry,
  onVoice,
  defaultCurrency = 'EUR',
  now = systemNow,
  queue = defaultEntryQueue,
}: {
  /** Opens one entry, or the blank form with the id `new`. */
  onOpenEntry: (id: string) => void;
  /** Opens voice capture (SC-36). The button shows only when this is given. */
  onVoice?: () => void;
  defaultCurrency?: Currency;
  now?: () => Date;
  queue?: EntryQueue;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const [period, setPeriod] = useState<Period>('week');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const range = useMemo(() => periodRange(period, now()), [period, now]);

  const summary = useResource(
    useCallback(
      () => fetchSummary(client, lang, { currency, ...range }),
      [client, lang, currency, range],
    ),
  );
  const entries = usePaged(
    useCallback(
      (cursor?: string) => fetchEntries(client, lang, { currency, ...range }, cursor),
      [client, lang, currency, range],
    ),
  );

  const waiting = useWaitingEntries(queue, summary.reload, entries.reload);

  const rangeText = `${formatDate(dayInstant(range.from), lang)} - ${formatDate(dayInstant(range.to), lang)}`;
  const listEmpty = entries.state.kind === 'ready' && entries.state.items.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('books.title')}</Text>

      <ChipTabs
        testID="books-period"
        accessibilityLabel={t('books.period.label')}
        active={period}
        onSelect={(key) => setPeriod(key as Period)}
        items={PERIODS.map((key) => ({ key, label: t(`books.period.${key}`) }))}
      />
      <ChipTabs
        testID="books-currency"
        accessibilityLabel={t('books.currency.label')}
        active={currency}
        onSelect={(key) => setCurrency(key as Currency)}
        items={CURRENCIES.map((key) => ({ key, label: key }))}
      />
      <Text variant="caption" tone="muted" testID="books-range">
        {rangeText}
      </Text>

      <Button label={t('books.action.add')} onPress={() => onOpenEntry('new')} testID="books-add" />
      {onVoice ? (
        <Button
          label={t('books.action.voice')}
          variant="secondary"
          onPress={onVoice}
          testID="books-voice"
        />
      ) : null}

      {waiting.items.length > 0 ? (
        <WaitingBlock
          items={waiting.items}
          sending={waiting.sending}
          onRemove={(id) => queue.remove(id)}
        />
      ) : null}

      {summary.state.kind === 'loading' ? (
        <Loading testID="books-summary-loading" text={t('books.loading')} />
      ) : null}
      {summary.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={summary.state.messageKey}
          onRetry={() => void summary.reload()}
          testID="books-summary-error"
          retryTestID="retry-summary"
        />
      ) : null}
      {summary.state.kind === 'ready' ? <SummaryBlocks summary={summary.state.value} /> : null}

      <Text variant="heading">{t('books.recent.title')}</Text>
      {entries.state.kind === 'loading' ? (
        <Loading testID="books-entries-loading" text={t('books.loading')} />
      ) : null}
      {entries.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={entries.state.messageKey}
          onRetry={() => void entries.reload()}
          testID="books-entries-error"
          retryTestID="retry-entries"
        />
      ) : null}
      {listEmpty && waiting.items.length === 0 ? (
        <EmptyBlock
          testID="books-empty"
          title={t('books.empty.title')}
          body={t('books.empty.body')}
          action={
            <Button
              label={t('books.empty.action')}
              onPress={() => onOpenEntry('new')}
              testID="books-empty-add"
            />
          }
        />
      ) : null}
      {entries.state.kind === 'ready'
        ? entries.state.items.map((entry) => (
            <EntryRow key={entry.id} entry={entry} onOpen={() => onOpenEntry(entry.id)} />
          ))
        : null}
      {entries.state.kind === 'ready' && entries.state.nextCursor !== null ? (
        <Button
          label={t('books.action.more')}
          variant="secondary"
          loading={entries.state.loadingMore}
          onPress={() => void entries.loadMore()}
          testID="books-more"
        />
      ) : null}
    </Screen>
  );
}

/**
 * Watches the offline queue. Whenever entries are waiting it tries to send them in one batch; sent
 * entries leave the queue, refused ones stay marked so the seller can remove them.
 */
function useWaitingEntries(
  queue: EntryQueue,
  reloadSummary: () => Promise<void>,
  reloadList: () => Promise<void>,
) {
  const client = useApi();
  const { lang } = useI18n();
  const [items, setItems] = useState<QueuedEntry[]>(() => queue.list());
  const [sending, setSending] = useState(false);
  const attempt = useRef(new KeyedAttempt(newIdempotencyKey));
  const busy = useRef(false);

  useEffect(() => queue.subscribe(() => setItems(queue.list())), [queue]);

  const pending = items.filter((entry) => !entry.rejected);
  const fingerprint = pending.map((entry) => entry.clientEntryId).join(',');

  useEffect(() => {
    if (pending.length === 0 || busy.current) return;
    busy.current = true;
    setSending(true);
    const batch = pending.slice(0, 50).map((entry) => ({
      ...entry.body,
      client_entry_id: entry.clientEntryId,
    }));
    void (async () => {
      const result = await syncEntries(client, lang, batch, attempt.current.keyFor(batch));
      busy.current = false;
      setSending(false);
      if (!result.ok) return;
      attempt.current.clear();
      for (const item of result.value.items) {
        if (item.status === 'REJECTED') queue.markRejected(item.client_entry_id);
        else queue.remove(item.client_entry_id);
      }
      await Promise.all([reloadSummary(), reloadList()]);
    })();
    // Only the set of waiting entries decides when to send.
  }, [fingerprint, client]);

  return { items, sending };
}

function WaitingBlock({
  items,
  sending,
  onRemove,
}: {
  items: QueuedEntry[];
  sending: boolean;
  onRemove: (id: string) => void;
}) {
  const { t, lang } = useI18n();
  return (
    <Card title={t('books.waiting.title')} testID="books-waiting">
      <Text tone="secondary">{t(sending ? 'books.waiting.sending' : 'books.waiting.body')}</Text>
      {items.map((entry) => (
        <View
          key={entry.clientEntryId}
          testID={`waiting-${entry.clientEntryId}`}
          style={{ gap: space.s2 }}
        >
          <Split
            left={
              <Text variant="body-l">
                {entry.body.title || t(categoryLabelKey(entry.body.category_code))}
              </Text>
            }
            right={
              <Text variant="body-l">
                {formatMoney(entry.body.amount_minor, entry.body.currency, lang)}
              </Text>
            }
          />
          <StatusChip
            label={t(entry.rejected ? 'books.waiting.rejected' : 'books.waiting.chip')}
            tone={entry.rejected ? 'danger' : 'warning'}
            glyph={entry.rejected ? '!' : '…'}
          />
          {entry.rejected ? (
            <Button
              label={t('books.waiting.remove')}
              variant="secondary"
              onPress={() => onRemove(entry.clientEntryId)}
              testID={`remove-waiting-${entry.clientEntryId}`}
            />
          ) : null}
        </View>
      ))}
    </Card>
  );
}

function SummaryBlocks({ summary }: { summary: BookSummary }) {
  const { t, lang } = useI18n();
  const money = (minor: number) => formatMoney(minor, summary.currency, lang);
  const grades = [
    [1, summary.by_grade.grade_1],
    [2, summary.by_grade.grade_2],
    [3, summary.by_grade.grade_3],
  ] as const;
  return (
    <>
      <Card testID="books-summary">
        <Fact
          label={t('books.summary.income')}
          value={money(summary.income_minor)}
          testID="sum-income"
        />
        <Fact
          label={t('books.summary.expenses')}
          value={money(summary.expense_minor)}
          testID="sum-expense"
        />
        <Fact label={t('books.summary.net')} value={money(summary.net_minor)} testID="sum-net" />
        <Text variant="caption" tone="muted">
          {t('books.summary.count', { count: summary.entry_count })}
        </Text>
      </Card>

      <Card title={t('books.grades.title')} testID="books-grades">
        {grades.map(([grade, count]) => (
          <Split
            key={grade}
            left={
              <StatusChip
                label={t(gradeLook(grade).labelKey)}
                tone={gradeLook(grade).tone}
                glyph={gradeLook(grade).glyph}
              />
            }
            right={<Text testID={`grade-count-${grade}`}>{count}</Text>}
          />
        ))}
      </Card>

      {summary.by_category.length > 0 ? (
        <Card title={t('books.categories.title')} testID="books-categories">
          {summary.by_category.map((row) => (
            <Fact
              key={`${row.kind}-${row.category_code}`}
              label={t(categoryLabelKey(row.category_code))}
              value={money(row.total_minor)}
            />
          ))}
        </Card>
      ) : null}

      <Text variant="caption" tone="muted" testID="books-disclaimer">
        {t('books.disclaimer')}
      </Text>
    </>
  );
}

function EntryRow({ entry, onOpen }: { entry: BookEntry; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const grade = gradeLook(entry.evidence_grade);
  const voided = entry.status === 'VOIDED';
  const sign = entry.kind === 'income' ? '+' : '-';
  return (
    <RowButton testID={`entry-${entry.id}`} onPress={onOpen}>
      <Split
        left={
          <Text variant="heading" style={{ flexShrink: 1 }}>
            {entry.title || t(categoryLabelKey(entry.category_code))}
          </Text>
        }
        right={
          <Text
            variant="heading"
            style={
              voided ? { textDecorationLine: 'line-through', color: color.textMuted } : undefined
            }
          >
            {sign}
            {formatMoney(entry.amount_minor, entry.currency, lang)}
          </Text>
        }
      />
      <Text variant="caption" tone="muted">
        {t(entry.kind === 'income' ? 'books.kind.income' : 'books.kind.expense')} ·{' '}
        {t(categoryLabelKey(entry.category_code))} ·{' '}
        {formatDate(dayInstant(entry.occurred_on), lang)}
        {' · '}
        {t(sourceLabelKey(entry.source))}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 }}>
        <StatusChip
          label={t(grade.labelKey)}
          tone={grade.tone}
          glyph={grade.glyph}
          testID={`grade-${entry.id}`}
        />
        {voided ? <StatusChip label={t('books.entry.voided')} tone="neutral" glyph="×" /> : null}
      </View>
    </RowButton>
  );
}
