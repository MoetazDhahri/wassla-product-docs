import { useCallback } from 'react';
import { Image, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Card, FailedBlock, Loading, Row } from './Bits';
import { appealUntilIso, formatLeft, hasPassed } from './deadlines';
import { fetchDispute, type SellerDispute } from './fulfilment-api';
import { disputeEventKey, disputeStateLook, mayHappenKey, reasonKey } from './look';

/**
 * SC-18: a problem the buyer reported. Shows the reason, what the buyer said and sent, the
 * timeline, the deadline that applies now (72 hours to reply, 48 hours to appeal), what may
 * happen, and the actions the server allows.
 */
export function DisputeDetailScreen({
  disputeId,
  onBack,
  onReply,
  onAppeal,
  onOpenOrder,
  now,
}: {
  disputeId: string;
  onBack: () => void;
  onReply: (disputeId: string) => void;
  onAppeal: (disputeId: string) => void;
  onOpenOrder?: (orderId: string) => void;
  now?: number;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const dispute = useResource(
    useCallback(() => fetchDispute(client, disputeId, lang), [client, disputeId, lang]),
  );
  const nowMs = now ?? Date.now();

  return (
    <Screen>
      <Button
        label={t('fulfilment.dispute.back')}
        variant="quiet"
        onPress={onBack}
        testID="dispute-back"
      />

      {dispute.state.kind === 'loading' ? (
        <Loading testID="dispute-loading" text={t('fulfilment.loading')} />
      ) : null}
      {dispute.state.kind === 'failed' ? (
        <FailedBlock
          testID="dispute-error"
          retryTestID="retry-dispute"
          text={t(dispute.state.messageKey)}
          onRetry={() => void dispute.reload()}
        />
      ) : null}
      {dispute.state.kind === 'ready' ? (
        <Detail
          dispute={dispute.state.value}
          nowMs={nowMs}
          onReply={onReply}
          onAppeal={onAppeal}
          onOpenOrder={onOpenOrder}
        />
      ) : null}
    </Screen>
  );
}

function Detail({
  dispute,
  nowMs,
  onReply,
  onAppeal,
  onOpenOrder,
}: {
  dispute: SellerDispute;
  nowMs: number;
  onReply: (disputeId: string) => void;
  onAppeal: (disputeId: string) => void;
  onOpenOrder: ((orderId: string) => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const look = disputeStateLook(dispute.state);
  const timeline = [...dispute.timeline].sort((a, b) => a.at.localeCompare(b.at));
  const buyerPhotos = dispute.evidence.filter(
    (item) => item.from === 'BUYER' && item.kind === 'PHOTO' && item.url,
  );
  const buyerMessages = dispute.evidence.filter(
    (item) =>
      item.from === 'BUYER' &&
      item.kind === 'TEXT' &&
      item.text &&
      item.text !== dispute.buyer_text,
  );
  const sellerEvidence = dispute.evidence.filter((item) => item.from === 'SELLER');
  const open =
    dispute.state === 'OPEN' ||
    dispute.state === 'SELLER_RESPONDED' ||
    dispute.state === 'UNDER_REVIEW';

  return (
    <>
      <Text variant="title-l">
        {t('fulfilment.dispute.title', { ref: dispute.order_public_ref })}
      </Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={look.glyph}
        testID="dispute-state"
      />

      <Card testID="dispute-summary">
        <Row label={t('fulfilment.dispute.reason')} value={t(reasonKey(dispute.reason))} />
        <Row
          label={t('fulfilment.dispute.amount')}
          value={formatMoney(dispute.amount_minor, dispute.currency, lang)}
        />
        <Text variant="caption" tone="muted">
          {t('fulfilment.dispute.held')}
        </Text>
      </Card>

      <StatusBlock dispute={dispute} nowMs={nowMs} />

      <Card title={t('fulfilment.dispute.buyerSays')} testID="dispute-buyer">
        <Text testID="dispute-buyer-text">{dispute.buyer_text}</Text>
        {buyerMessages.map((item) => (
          <Text key={item.id}>{item.text}</Text>
        ))}
        {buyerPhotos.length > 0 ? (
          <View testID="dispute-buyer-photos" style={{ gap: space.s2 }}>
            <Text variant="label">{t('fulfilment.dispute.buyerPhotos')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 }}>
              {buyerPhotos.map((item, index) => (
                <Image
                  key={item.id}
                  source={{ uri: item.url as string }}
                  accessibilityLabel={t('fulfilment.photo.alt', { n: index + 1 })}
                  style={{ width: 96, height: 96, borderRadius: radius.sm }}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Card>

      {dispute.seller_choice !== null ? (
        <Card title={t('fulfilment.dispute.yourSide')} testID="dispute-seller-side">
          <Text>{t(`fulfilment.dispute.choice.${dispute.seller_choice}` as MessageKey)}</Text>
          {sellerEvidence
            .filter((item) => item.kind === 'TEXT' && item.text)
            .map((item) => (
              <Text key={item.id}>{item.text}</Text>
            ))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 }}>
            {sellerEvidence
              .filter((item) => item.kind === 'PHOTO' && item.url)
              .map((item, index) => (
                <Image
                  key={item.id}
                  source={{ uri: item.url as string }}
                  accessibilityLabel={t('fulfilment.photo.alt', { n: index + 1 })}
                  style={{ width: 96, height: 96, borderRadius: radius.sm }}
                />
              ))}
          </View>
        </Card>
      ) : null}

      {open ? (
        <Card title={t('fulfilment.dispute.mayHappen.title')} testID="dispute-may-happen">
          <Text>{t(mayHappenKey(dispute.reason))}</Text>
          {dispute.state === 'OPEN' ? (
            <Text>{t('fulfilment.dispute.mayHappen.silent')}</Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {t('fulfilment.dispute.mayHappen.neutral')}
          </Text>
        </Card>
      ) : null}

      <Text variant="heading">{t('fulfilment.dispute.timeline')}</Text>
      <View testID="dispute-timeline" style={{ gap: space.s3 }}>
        {timeline.map((entry, index) => (
          <View
            key={`${entry.type}-${entry.at}-${index}`}
            style={{
              gap: space.s1,
              paddingStart: space.s3,
              borderStartWidth: 3,
              borderStartColor: color.borderControl,
            }}
          >
            <Text variant="body-l">{t(disputeEventKey(entry.type))}</Text>
            <Text variant="caption" tone="muted">
              {formatDateTime(entry.at, lang)} · {t(`orders.actor.${entry.actor}` as MessageKey)}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ gap: space.s2 }}>
        {dispute.can_respond ? (
          <Button
            label={t('fulfilment.dispute.action.reply')}
            onPress={() => onReply(dispute.id)}
            testID="dispute-reply"
          />
        ) : null}
        {dispute.can_appeal ? (
          <Button
            label={t('fulfilment.dispute.action.appeal')}
            onPress={() => onAppeal(dispute.id)}
            testID="dispute-appeal"
          />
        ) : null}
        {onOpenOrder ? (
          <Button
            label={t('fulfilment.dispute.action.openOrder', { ref: dispute.order_public_ref })}
            variant="secondary"
            onPress={() => onOpenOrder(dispute.order_id)}
            testID="dispute-open-order"
          />
        ) : null}
      </View>
    </>
  );
}

/** The deadline or decision line that applies in this state. */
function StatusBlock({ dispute, nowMs }: { dispute: SellerDispute; nowMs: number }) {
  const { t, lang } = useI18n();
  let text: string;
  let tone: 'plain' | 'notice' = 'notice';

  switch (dispute.state) {
    case 'OPEN':
      if (hasPassed(dispute.response_due_at, nowMs)) {
        text = t('fulfilment.dispute.deadline.passed');
      } else if (dispute.can_respond) {
        text = t('fulfilment.dispute.deadline.reply', {
          date: formatDateTime(dispute.response_due_at, lang),
          left: formatLeft(t, dispute.response_due_at, nowMs),
        });
      } else {
        text = t('fulfilment.respond.cannot');
      }
      break;
    case 'SELLER_RESPONDED':
    case 'UNDER_REVIEW':
      text = t('fulfilment.dispute.review', {
        date: formatDateTime(dispute.decision_deadline, lang),
      });
      break;
    case 'DECIDED': {
      const until = appealUntilIso(dispute.timeline);
      if (!dispute.can_appeal) text = t('fulfilment.dispute.appealPassed');
      else if (until && !hasPassed(until, nowMs)) {
        text = t('fulfilment.dispute.decidedUntil', {
          date: formatDateTime(until, lang),
          left: formatLeft(t, until, nowMs),
        });
      } else text = t('fulfilment.dispute.decided');
      break;
    }
    case 'APPEALED':
      text = t('fulfilment.dispute.appealed');
      break;
    case 'CLOSED':
      text = t('fulfilment.dispute.closed');
      tone = 'plain';
      break;
    default:
      return null;
  }

  return (
    <Card testID="dispute-status" tone={tone}>
      <Text testID="dispute-status-text">{text}</Text>
    </Card>
  );
}
