import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, StatusChip, Text, space, type ChipTone } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatMoney } from '../../lib/money-input';
import { Alert, Card, Loading } from '../buyer/BuyerBits';
import { useBuyerClient } from '../buyer/BuyerApiProvider';
import { BuyerShell } from '../buyer/BuyerShell';
import { backerTokenFor } from './backer-session';
import { fetchBackerPledge, type BackerPledge } from './public-api';

type View_ =
  | { kind: 'checking' }
  | { kind: 'noLink' }
  | { kind: 'slow'; pledge: BackerPledge }
  | { kind: 'failed'; messageKey: MessageKey }
  | { kind: 'ready'; pledge: BackerPledge };

const LOOK: Record<string, { tone: ChipTone; glyph: string }> = {
  AWAITING_PAYMENT: { tone: 'warning', glyph: '◷' },
  PLEDGED: { tone: 'success', glyph: '●' },
  RELEASED: { tone: 'success', glyph: '✓' },
  REFUNDED: { tone: 'neutral', glyph: '↺' },
};

/**
 * Where the backer lands after the partner page. It asks the API, never the return address:
 * a pledge counts only once the partner confirms capture. While the payment is unknown the
 * backer is told not to pay again. An unknown pledge state degrades to a neutral message.
 */
export function PledgeStatusScreen({
  pledgeId,
  token,
  onViewCampaign,
  pollMs = 3000,
  maxPolls = 20,
  autoLanguage = false,
}: {
  /** Null when the partner sent the backer back without a pledge id. */
  pledgeId: string | null;
  /** The token from the emailed link. Otherwise the one saved when the pledge was made. */
  token?: string | null;
  onViewCampaign: () => void;
  pollMs?: number;
  maxPolls?: number;
  autoLanguage?: boolean;
}) {
  const { t, lang } = useI18n();
  const backerToken = useMemo(
    () => (pledgeId ? backerTokenFor(pledgeId, token) : null),
    [pledgeId, token],
  );
  const client = useBuyerClient(backerToken);
  const [view, setView] = useState<View_>({ kind: 'checking' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (pledgeId === null || backerToken === null) {
      setView({ kind: 'noLink' });
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    setView({ kind: 'checking' });
    const tick = async () => {
      const result = await fetchBackerPledge(client, pledgeId, lang);
      if (!alive) return;
      if (!result.ok) {
        setView({ kind: 'failed', messageKey: result.messageKey });
        return;
      }
      if (result.pledge.state !== 'AWAITING_PAYMENT') {
        setView({ kind: 'ready', pledge: result.pledge });
        return;
      }
      polls += 1;
      if (polls >= maxPolls) {
        setView({ kind: 'slow', pledge: result.pledge });
        return;
      }
      timer = setTimeout(() => void tick(), pollMs);
    };
    void tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [client, pledgeId, backerToken, lang, pollMs, maxPolls, round]);

  const checkAgain = () => setRound((current) => current + 1);

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      <Text variant="title-l">{t('crowdfunding.pledgeStatus.title')}</Text>

      {view.kind === 'checking' ? (
        <>
          <Loading testID="status-loading" />
          <Text tone="secondary" testID="status-checking">
            {t('crowdfunding.pledgeStatus.loading')}
          </Text>
        </>
      ) : null}

      {view.kind === 'noLink' ? (
        <Alert testID="status-no-link" text={t('crowdfunding.pledgeStatus.noLink')} />
      ) : null}

      {view.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="status-error" text={t(view.messageKey)} />
          {view.messageKey !== 'crowdfunding.pledgeStatus.error.link' ? (
            <Button
              label={t('crowdfunding.pledgeStatus.action.check')}
              variant="secondary"
              onPress={checkAgain}
              testID="check-again"
            />
          ) : null}
        </View>
      ) : null}

      {view.kind === 'slow' || view.kind === 'ready' ? (
        <Result pledge={view.pledge} onCheck={view.kind === 'slow' ? checkAgain : undefined} />
      ) : null}

      {view.kind === 'slow' || view.kind === 'ready' ? (
        <Button
          label={t('crowdfunding.pledgeStatus.action.campaign')}
          variant="secondary"
          onPress={onViewCampaign}
          testID="view-campaign"
        />
      ) : null}
    </BuyerShell>
  );
}

function Result({ pledge, onCheck }: { pledge: BackerPledge; onCheck: (() => void) | undefined }) {
  const { t, lang } = useI18n();
  const known = pledge.state in LOOK;
  const look = LOOK[pledge.state] ?? { tone: 'neutral' as const, glyph: '○' };
  const prefix = `crowdfunding.pledgeStatus.${known ? pledge.state : 'unknown'}`;
  const amount = formatMoney(pledge.amount_minor, pledge.currency, lang);
  const title = t(`${prefix}.title` as MessageKey);

  return (
    <Card testID="pledge-result" strong>
      <StatusChip testID="pledge-state" label={title} tone={look.tone} glyph={look.glyph} />
      <Text variant="heading">{pledge.campaign_title}</Text>
      {pledge.refund_expected ? (
        <Text tone="secondary" testID="pledge-refund">
          {t('crowdfunding.pledgeStatus.refundExpected', { amount })}
        </Text>
      ) : (
        <Text tone="secondary" testID="pledge-body">
          {t(`${prefix}.body` as MessageKey, { amount })}
        </Text>
      )}
      <Text variant="caption" tone="muted">
        {t('crowdfunding.pledgeStatus.units', { count: pledge.reward_units })}
      </Text>
      {onCheck ? (
        <Button
          label={t('crowdfunding.pledgeStatus.action.check')}
          onPress={onCheck}
          testID="check-pledge"
        />
      ) : null}
    </Card>
  );
}
