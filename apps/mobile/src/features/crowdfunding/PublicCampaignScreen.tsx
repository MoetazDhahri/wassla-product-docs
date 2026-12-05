import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { Button, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { Alert, Card, Loading, UnavailablePanel } from '../buyer/BuyerBits';
import { useBuyerClient } from '../buyer/BuyerApiProvider';
import { BuyerShell } from '../buyer/BuyerShell';
import { useBuyerResource } from '../buyer/useBuyerResource';
import { CampaignProgress } from './CampaignProgress';
import { fetchPublicCampaign, type PublicCampaign } from './public-api';
import { daysLeft, isKnownState } from './progress';

/** Why a visitor cannot pledge, or null when the campaign is open. */
export function closedReason(campaign: PublicCampaign, now: Date): MessageKey | null {
  if (campaign.state === 'ACTIVE') {
    return daysLeft(campaign.deadline, now).kind === 'ended'
      ? 'crowdfunding.pub.closed.deadline'
      : null;
  }
  return isKnownState(campaign.state)
    ? (`crowdfunding.pub.closed.${campaign.state}` as MessageKey)
    : 'crowdfunding.pub.closed.unknown';
}

/**
 * Public campaign page (no account): what it funds, progress, deadline, reward, and the pledge
 * button. Buyer wording: money is "held". A campaign that is not open is shown read-only.
 */
export function PublicCampaignScreen({
  slug,
  onPledge,
  autoLanguage = false,
  now,
}: {
  /** The campaign id from the shared link (`/c/{slug}`). */
  slug: string;
  onPledge: () => void;
  autoLanguage?: boolean;
  now?: Date;
}) {
  const client = useBuyerClient();
  const { t, lang } = useI18n();
  // The campaign does not change with the language, so switching language must not reload it.
  const langRef = useRef(lang);
  langRef.current = lang;
  const campaign = useBuyerResource(
    useCallback(async () => {
      const result = await fetchPublicCampaign(client, slug, langRef.current);
      return result.ok ? { ok: true as const, value: result.campaign } : result;
    }, [client, slug]),
  );
  const { state } = campaign;

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {state.kind === 'loading' ? <Loading testID="campaign-loading" /> : null}
      {state.kind === 'failed' && state.unavailable ? (
        <UnavailablePanel text={t(state.messageKey)} t={t} />
      ) : null}
      {state.kind === 'failed' && !state.unavailable ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="campaign-error" text={t(state.messageKey)} />
          <Button
            label={t('crowdfunding.action.retry')}
            variant="secondary"
            onPress={() => void campaign.reload()}
            testID="retry-campaign"
          />
        </View>
      ) : null}
      {state.kind === 'ready' ? (
        <Page campaign={state.value} onPledge={onPledge} now={now ?? new Date()} />
      ) : null}
    </BuyerShell>
  );
}

function Page({
  campaign,
  onPledge,
  now,
}: {
  campaign: PublicCampaign;
  onPledge: () => void;
  now: Date;
}) {
  const { t } = useI18n();
  const closed = closedReason(campaign, now);
  const verified = campaign.seller.level !== 'L0';

  return (
    <>
      <Text variant="title-l" testID="campaign-title">
        {campaign.title}
      </Text>
      <Text tone="secondary" testID="campaign-seller">
        {t('crowdfunding.pub.by', { name: campaign.seller.display_name })}
      </Text>

      <Card testID="campaign-progress" strong>
        <CampaignProgress
          pledgedMinor={campaign.pledged_minor}
          goalMinor={campaign.goal_minor}
          currency={campaign.currency}
          backerCount={campaign.backer_count}
          deadline={campaign.deadline}
          now={now}
        />
      </Card>

      {campaign.description !== '' ? (
        <Card testID="campaign-story">
          <Text variant="heading">{t('crowdfunding.pub.story')}</Text>
          <Text tone="secondary">{campaign.description}</Text>
        </Card>
      ) : null}

      <Card testID="campaign-reward">
        <Text variant="heading">{t('crowdfunding.pub.reward')}</Text>
        <Text tone="secondary">{campaign.reward_description}</Text>
      </Card>

      <Card testID="seller-card">
        <Text tone="secondary" testID="seller-verified">
          {verified ? '✓ ' : '○ '}
          {t(verified ? 'buyer.link.verified' : 'buyer.link.unverified')}
        </Text>
        <Text tone="secondary" testID="seller-orders">
          {campaign.seller.completed_orders === 0
            ? t('buyer.link.orders.none')
            : t('buyer.link.orders.count', { count: campaign.seller.completed_orders })}
        </Text>
      </Card>

      <Card testID="protect">
        <Text variant="heading">{t('crowdfunding.pub.protect.title')}</Text>
        <Text tone="secondary">{t('crowdfunding.pub.protect.hold')}</Text>
        <Text tone="secondary">{t('crowdfunding.pub.protect.goal')}</Text>
        <Text tone="secondary">{t('crowdfunding.pub.protect.paid')}</Text>
        <Text tone="secondary">{t('crowdfunding.pub.protect.refund')}</Text>
      </Card>

      {closed ? (
        <Card testID="campaign-closed" strong>
          <Text variant="heading">{t('crowdfunding.pub.closed.title')}</Text>
          <Text tone="secondary" testID="campaign-closed-reason">
            {t(closed)}
          </Text>
        </Card>
      ) : (
        <Button
          label={t('crowdfunding.pub.action.pledge')}
          onPress={onPledge}
          testID="pledge-now"
        />
      )}
    </>
  );
}
