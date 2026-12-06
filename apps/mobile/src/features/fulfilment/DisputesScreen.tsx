import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { FailedBlock, Loading } from './Bits';
import { formatLeft, hasPassed } from './deadlines';
import { fetchDisputes, type SellerDispute } from './fulfilment-api';
import {
  DISPUTE_FILTERS,
  disputeStateLook,
  filterState,
  reasonKey,
  type DisputeFilter,
} from './look';

/** The seller's reported problems, newest first, filterable by state. */
export function DisputesScreen({
  onOpen,
  onBack,
  now,
}: {
  onOpen: (disputeId: string) => void;
  onBack?: () => void;
  now?: number;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<DisputeFilter>('ALL');
  const list = usePaged<SellerDispute>(
    useCallback(
      async (cursor?: string) => {
        const state = filterState(filter);
        const result = await fetchDisputes(client, lang, {
          ...(state ? { state } : {}),
          ...(cursor ? { cursor } : {}),
        });
        return result;
      },
      [client, lang, filter],
    ),
  );
  const nowMs = now ?? Date.now();
  const { state } = list;
  const empty = state.kind === 'ready' && state.items.length === 0;

  return (
    <Screen>
      {onBack ? (
        <Button
          label={t('fulfilment.disputes.back')}
          variant="quiet"
          onPress={onBack}
          testID="disputes-back"
        />
      ) : null}
      <Text variant="title-l">{t('fulfilment.disputes.title')}</Text>
      <Text tone="secondary">{t('fulfilment.disputes.intro')}</Text>

      <ChipTabs
        testID="dispute-filter"
        accessibilityLabel={t('fulfilment.disputes.filter.label')}
        active={filter}
        onSelect={(key) => setFilter(key as DisputeFilter)}
        items={DISPUTE_FILTERS.map((key) => ({
          key,
          label: t(`fulfilment.disputes.filter.${key}` as MessageKey),
        }))}
      />

      {state.kind === 'loading' ? (
        <Loading testID="disputes-loading" text={t('fulfilment.loading')} />
      ) : null}
      {state.kind === 'failed' ? (
        <FailedBlock
          testID="disputes-error"
          retryTestID="retry-disputes"
          text={t(state.messageKey)}
          onRetry={() => void list.reload()}
        />
      ) : null}

      {empty ? (
        <View
          testID="disputes-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">
            {t(
              filter === 'ALL'
                ? 'fulfilment.disputes.empty.title'
                : 'fulfilment.disputes.emptyFiltered.title',
            )}
          </Text>
          <Text tone="secondary">
            {t(
              filter === 'ALL'
                ? 'fulfilment.disputes.empty.body'
                : 'fulfilment.disputes.emptyFiltered.body',
            )}
          </Text>
        </View>
      ) : null}

      {state.kind === 'ready'
        ? state.items.map((dispute) => (
            <DisputeRow
              key={dispute.id}
              dispute={dispute}
              nowMs={nowMs}
              onOpen={() => onOpen(dispute.id)}
            />
          ))
        : null}

      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('fulfilment.disputes.action.more')}
          variant="secondary"
          onPress={() => void list.loadMore()}
          loading={state.loadingMore}
          testID="more-disputes"
        />
      ) : null}
    </Screen>
  );
}

function DisputeRow({
  dispute,
  nowMs,
  onOpen,
}: {
  dispute: SellerDispute;
  nowMs: number;
  onOpen: () => void;
}) {
  const { t, lang } = useI18n();
  const look = disputeStateLook(dispute.state);
  const waiting = dispute.state === 'OPEN';
  return (
    <Pressable
      testID={`dispute-${dispute.id}`}
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => ({
        gap: space.s2,
        minHeight: 48,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
        <Text variant="heading">{dispute.order_public_ref}</Text>
        <Text variant="heading">{formatMoney(dispute.amount_minor, dispute.currency, lang)}</Text>
      </View>
      <Text tone="secondary">{t(reasonKey(dispute.reason))}</Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={look.glyph}
        testID={`dispute-state-${dispute.id}`}
      />
      {waiting ? (
        <Text variant="caption" tone="muted" testID={`dispute-deadline-${dispute.id}`}>
          {hasPassed(dispute.response_due_at, nowMs)
            ? t('fulfilment.disputes.row.passed')
            : t('fulfilment.disputes.row.reply', {
                date: formatDateTime(dispute.response_due_at, lang),
                left: formatLeft(t, dispute.response_due_at, nowMs),
              })}
        </Text>
      ) : null}
    </Pressable>
  );
}
