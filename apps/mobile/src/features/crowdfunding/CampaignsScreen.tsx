import { useCallback, useRef } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { CampaignProgress } from './CampaignProgress';
import { fetchCampaigns, type Campaign } from './campaign-api';
import { campaignStateLook } from './progress';

/** The seller's campaigns, newest first. Each row shows state, progress and the deadline. */
export function CampaignsScreen({
  onOpen,
  onCreate,
  now,
}: {
  onOpen: (campaignId: string) => void;
  onCreate: () => void;
  /** The clock for "days left"; tests pass a fixed one. */
  now?: Date;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const clock = now ?? new Date();

  const list = usePaged<Campaign>(
    useCallback(
      (cursor) => fetchCampaigns(client, { lang: langRef.current, ...(cursor ? { cursor } : {}) }),
      [client],
    ),
  );
  const { state } = list;
  const empty = state.kind === 'ready' && state.items.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('crowdfunding.list.title')}</Text>
      <Button label={t('crowdfunding.list.action.new')} onPress={onCreate} testID="new-campaign" />

      {state.kind === 'loading' ? (
        <View
          testID="campaigns-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('crowdfunding.list.loading')}</Text>
        </View>
      ) : null}

      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <View
            accessibilityRole="alert"
            style={{
              padding: space.s3,
              borderRadius: radius.md,
              backgroundColor: color.dangerBackground,
            }}
          >
            <Text tone="danger" testID="campaigns-error">
              {t(state.messageKey)}
            </Text>
          </View>
          <Button
            label={t('crowdfunding.action.retry')}
            variant="secondary"
            onPress={() => void list.reload()}
            testID="retry-campaigns"
          />
        </View>
      ) : null}

      {empty ? (
        <View
          testID="campaigns-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">{t('crowdfunding.list.empty.title')}</Text>
          <Text tone="secondary">{t('crowdfunding.list.empty.body')}</Text>
        </View>
      ) : null}

      {state.kind === 'ready'
        ? state.items.map((campaign) => {
            const look = campaignStateLook(campaign.state);
            return (
              <Pressable
                key={campaign.id}
                testID={`campaign-${campaign.id}`}
                accessibilityRole="button"
                accessibilityLabel={campaign.title}
                onPress={() => onOpen(campaign.id)}
                style={({ pressed }) => ({
                  gap: space.s3,
                  minHeight: 48,
                  padding: space.s4,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: color.borderSubtle,
                  backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
                })}
              >
                <Text variant="heading">{campaign.title}</Text>
                <StatusChip
                  label={t(look.labelKey)}
                  tone={look.tone}
                  glyph={look.glyph}
                  testID={`state-${campaign.id}`}
                />
                <CampaignProgress
                  idPrefix={`row-${campaign.id}`}
                  pledgedMinor={campaign.pledged_minor}
                  goalMinor={campaign.goal_minor}
                  currency={campaign.currency}
                  backerCount={campaign.backer_count}
                  deadline={campaign.deadline}
                  now={clock}
                />
                <Text variant="caption" tone="muted">
                  {t('crowdfunding.list.row.ends', { date: formatDate(campaign.deadline, lang) })}
                </Text>
              </Pressable>
            );
          })
        : null}

      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('crowdfunding.list.action.more')}
          variant="secondary"
          onPress={() => void list.loadMore()}
          loading={state.loadingMore}
          testID="more-campaigns"
        />
      ) : null}
    </Screen>
  );
}
