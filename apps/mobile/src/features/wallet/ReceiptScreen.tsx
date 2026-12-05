import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, space, type ChipTone, type Lang } from '@wassla/ui';
import type { ApiClient } from '@wassla/api-client';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource, type ResourceResult } from '../../lib/useResource';
import { currencyOfDirection, formatRate } from './amount';
import { entryLook } from './entry-look';
import { recallConversion, recallEntry, rememberEntries } from './receipt-cache';
import { defaultShareText, type ShareText } from './share-text';
import { Alert, Card, ErrorWithRetry, Fact, Loading, Row } from './ui-bits';
import {
  fetchPayout,
  fetchTopup,
  fetchWalletEntries,
  type Conversion,
  type Payout,
  type Topup,
  type WalletEntry,
} from './wallet-api';

export type ReceiptKind = 'entry' | 'payout';

interface ReceiptData {
  entry: WalletEntry | null;
  payout: Payout | null;
  topup: Topup | null;
  conversion: Conversion | null;
  /** True when the extra details (payout, top-up) could not load; the receipt still shows. */
  detailMissing: boolean;
}

const SCAN_PAGES = 5;

/** Finds a wallet line: the session cache first, then the history, a page of 100 at a time. */
async function findEntry(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<ResourceResult<WalletEntry | null>> {
  const known = recallEntry(id);
  if (known) return { ok: true, value: known };
  let cursor: string | undefined;
  for (let page = 0; page < SCAN_PAGES; page++) {
    const result = await fetchWalletEntries(client, lang, { limit: 100 }, cursor);
    if (!result.ok) return result;
    rememberEntries(result.items);
    const hit = result.items.find((item) => item.id === id);
    if (hit) return { ok: true, value: hit };
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return { ok: true, value: null };
}

async function loadReceipt(
  client: ApiClient,
  lang: Lang,
  id: string,
  kind: ReceiptKind,
): Promise<ResourceResult<ReceiptData>> {
  const base: ReceiptData = {
    entry: null,
    payout: null,
    topup: null,
    conversion: null,
    detailMissing: false,
  };
  if (kind === 'payout') {
    const payout = await fetchPayout(client, lang, id);
    if (!payout.ok) return payout;
    return { ok: true, value: { ...base, payout: payout.value } };
  }
  const found = await findEntry(client, lang, id);
  if (!found.ok) return found;
  const entry = found.value;
  if (!entry)
    return { ok: false, messageKey: 'wallet.receipt.error.notFound', unauthenticated: false };
  const data: ReceiptData = { ...base, entry };
  const ref = entry.reference;
  if (ref?.type === 'payout') {
    const payout = await fetchPayout(client, lang, ref.id);
    if (payout.ok) data.payout = payout.value;
    else if (payout.unauthenticated) return payout;
    else data.detailMissing = true;
  } else if (ref?.type === 'topup') {
    const topup = await fetchTopup(client, lang, ref.id);
    if (topup.ok) data.topup = topup.value;
    else if (topup.unauthenticated) return topup;
    else data.detailMissing = true;
  } else if (ref?.type === 'conversion') {
    // No "get conversion" operation exists: the rate shows only for a conversion made this session.
    data.conversion = recallConversion(ref.id) ?? null;
  }
  return { ok: true, value: data };
}

interface Status {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
}

function statusOf(data: ReceiptData): Status {
  const { payout, topup, entry } = data;
  if (payout) {
    if (payout.status === 'FAILED')
      return { tone: 'danger', glyph: '!', labelKey: 'wallet.receipt.status.failed' };
    if (payout.status === 'PAID')
      return { tone: 'success', glyph: '✓', labelKey: 'wallet.receipt.status.paid' };
    return { tone: 'warning', glyph: '◷', labelKey: 'wallet.receipt.status.pending' };
  }
  if (topup) {
    const map: Record<Topup['status'], Status> = {
      AWAITING_TRANSFER: { tone: 'warning', glyph: '◷', labelKey: 'wallet.receipt.status.pending' },
      RECEIVED: { tone: 'success', glyph: '✓', labelKey: 'wallet.receipt.status.completed' },
      EXPIRED: { tone: 'neutral', glyph: '✕', labelKey: 'wallet.topup.status.EXPIRED' },
      RETURNED: { tone: 'neutral', glyph: '↺', labelKey: 'wallet.topup.status.RETURNED' },
    };
    return map[topup.status] ?? map.AWAITING_TRANSFER;
  }
  if (entry && (entry.kind === 'payout_failed' || entry.kind === 'chargeback')) {
    return { tone: 'danger', glyph: '!', labelKey: 'wallet.receipt.status.failed' };
  }
  return { tone: 'success', glyph: '✓', labelKey: 'wallet.receipt.status.completed' };
}

/**
 * Receipt (SC-22): one money movement explained. Opens a wallet line (`kind` "entry") or a
 * withdrawal that was just requested (`kind` "payout"). The PDF download needs an endpoint
 * the contract does not have; "Share receipt" sends a text summary instead.
 */
export function ReceiptScreen({
  id,
  kind = 'entry',
  onBack,
  onOpenOrder,
  shareText = defaultShareText,
}: {
  id: string;
  kind?: ReceiptKind;
  onBack: () => void;
  onOpenOrder?: (orderId: string) => void;
  shareText?: ShareText;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const receipt = useResource(
    useCallback(() => loadReceipt(client, lang, id, kind), [client, lang, id, kind]),
  );
  const [note, setNote] = useState<MessageKey | null>(null);

  return (
    <Screen>
      <Button
        label={t('wallet.receipt.back')}
        variant="quiet"
        onPress={onBack}
        testID="receipt-back"
      />
      <Text variant="title-l">{t('wallet.receipt.title')}</Text>
      {receipt.state.kind === 'loading' ? (
        <Loading testID="receipt-loading" text={t('wallet.receipt.loading')} />
      ) : null}
      {receipt.state.kind === 'failed' ? (
        <ErrorWithRetry
          text={t(receipt.state.messageKey)}
          retryLabel={t('wallet.action.retry')}
          onRetry={() => void receipt.reload()}
          testID="receipt-error"
          retryTestID="retry-receipt"
        />
      ) : null}
      {receipt.state.kind === 'ready' ? (
        <ReceiptBody
          data={receipt.state.value}
          onOpenOrder={onOpenOrder}
          note={note}
          onShare={(text) =>
            void shareText(text).then((ok) => setNote(ok ? null : 'wallet.receipt.shareFailed'))
          }
        />
      ) : null}
    </Screen>
  );
}

function ReceiptBody({
  data,
  onOpenOrder,
  note,
  onShare,
}: {
  data: ReceiptData;
  onOpenOrder: ((orderId: string) => void) | undefined;
  note: MessageKey | null;
  onShare: (text: string) => void;
}) {
  const { t, lang } = useI18n();
  const { entry, payout, topup, conversion } = data;
  const status = statusOf(data);

  // The amount, currency, date and reference come from the line, or from the payout alone.
  const currency = entry?.currency ?? payout?.currency ?? 'EUR';
  const amountMinor = entry?.amount_minor ?? payout?.amount_minor ?? 0;
  const credit = entry ? entry.direction === 'credit' : false;
  const date = entry?.created_at ?? payout?.requested_at ?? '';
  const reference = entry?.id ?? payout?.id ?? '';
  const typeLabel = t(entry ? entryLook(entry.kind).labelKey : 'wallet.kind.payout');
  const amountText = `${credit ? '+' : '−'} ${formatMoney(amountMinor, currency, lang)}`;
  const failed =
    status.tone === 'danger' && (payout?.status === 'FAILED' || entry?.kind === 'payout_failed');
  const pending = payout !== null && (payout.status === 'REQUESTED' || payout.status === 'SENT');
  const orderRef = entry?.reference?.type === 'order' ? entry.reference.id : null;
  const dir = conversion ? currencyOfDirection(conversion.direction) : null;

  const summary = t('wallet.receipt.shareText', {
    type: typeLabel,
    amount: amountText,
    date: date ? formatDateTime(date, lang) : '',
    status: t(status.labelKey),
    reference,
  });

  return (
    <View style={{ gap: space.s4 }} testID="receipt-body">
      <Card>
        <Text tone="secondary" testID="receipt-type">
          {typeLabel}
        </Text>
        <Text variant="money-display" testID="receipt-amount">
          {amountText}
        </Text>
        <StatusChip
          label={t(status.labelKey)}
          tone={status.tone}
          glyph={status.glyph}
          testID="receipt-status"
        />
        {pending ? (
          <Text tone="secondary" testID="receipt-pending">
            {t('wallet.receipt.pending')}
          </Text>
        ) : null}
        {failed ? <Alert text={t('wallet.receipt.failed')} testID="receipt-failed" /> : null}
      </Card>

      <Card title={t('wallet.receipt.details')}>
        {date ? (
          <Row
            label={t('wallet.receipt.date')}
            value={formatDateTime(date, lang)}
            testID="receipt-date"
          />
        ) : null}
        {entry ? (
          <Row
            label={t('wallet.receipt.balanceAfter')}
            value={formatMoney(entry.balance_after_minor, entry.currency, lang)}
            testID="receipt-balance-after"
          />
        ) : null}
        {payout?.paid_at ? (
          <Row label={t('wallet.receipt.paidAt')} value={formatDateTime(payout.paid_at, lang)} />
        ) : null}
        {topup ? (
          <Row
            label={t('wallet.receipt.topupReference')}
            value={topup.instructions.reference}
            testID="receipt-topup-reference"
          />
        ) : null}
        {topup && topup.received_amount_minor !== null ? (
          <Row
            label={t('wallet.topup.receivedAmount')}
            value={formatMoney(topup.received_amount_minor, topup.currency, lang)}
          />
        ) : null}
        <Fact label={t('wallet.receipt.reference')} value={reference} testID="receipt-reference" />
      </Card>

      {conversion && dir ? (
        <Card title={t('wallet.receipt.conversion')} testID="receipt-conversion">
          <Row
            label={t('wallet.convert.youConvert')}
            value={formatMoney(conversion.source_minor, dir.source, lang)}
          />
          <Row
            label={t('wallet.convert.rate')}
            value={t('wallet.convert.rateValue', {
              source: dir.source,
              rate: formatRate(conversion.rate_micro),
              target: dir.target,
            })}
            testID="receipt-rate"
          />
          <Row
            label={t('wallet.convert.fee')}
            value={formatMoney(conversion.fee_minor, dir.target, lang)}
            testID="receipt-fee"
          />
          <Row
            label={t('wallet.convert.youReceive')}
            value={formatMoney(conversion.target_minor, dir.target, lang)}
          />
        </Card>
      ) : null}

      {data.detailMissing ? (
        <Text variant="caption" tone="muted" testID="receipt-detail-missing">
          {t('wallet.receipt.detailMissing')}
        </Text>
      ) : null}

      {orderRef && onOpenOrder ? (
        <Button
          label={t('wallet.receipt.openOrder')}
          variant="secondary"
          onPress={() => onOpenOrder(orderRef)}
          testID="receipt-open-order"
        />
      ) : null}
      {note ? <Alert text={t(note)} testID="receipt-note" /> : null}
      <Button
        label={t('wallet.receipt.share')}
        variant="secondary"
        onPress={() => onShare(summary)}
        testID="receipt-share"
      />
    </View>
  );
}
