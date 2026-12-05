import { View } from 'react-native';
import type { CurrencyCode } from '@wassla/domain';
import { Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate, formatMoney } from '../../lib/money-input';
import { backersKey, barPercent, daysLeft, percentFunded } from './progress';

/**
 * How a campaign is doing: a bar, then the same facts in words so the bar is never the only
 * carrier (goal and amount raised, percent in words, backers, days left).
 */
export function CampaignProgress({
  pledgedMinor,
  goalMinor,
  currency,
  backerCount,
  deadline,
  now,
  idPrefix = 'progress',
}: {
  pledgedMinor: number;
  goalMinor: number;
  currency: CurrencyCode;
  backerCount: number;
  deadline: string;
  now: Date;
  /** Keeps test ids unique when several campaigns are on one screen. */
  idPrefix?: string;
}) {
  const { t, lang } = useI18n();
  const percent = percentFunded(pledgedMinor, goalMinor);
  const left = daysLeft(deadline, now);
  const reached = goalMinor > 0 && pledgedMinor >= goalMinor;

  const percentText =
    percent === 0 && pledgedMinor === 0
      ? t('crowdfunding.progress.percent.none')
      : t(reached ? 'crowdfunding.progress.percent.reached' : 'crowdfunding.progress.percent', {
          percent,
        });
  const daysText =
    left.kind === 'ended'
      ? t('crowdfunding.progress.days.ended', { date: formatDate(deadline, lang) })
      : left.kind === 'today'
        ? t('crowdfunding.progress.days.today')
        : t(
            left.days === 1 ? 'crowdfunding.progress.days.one' : 'crowdfunding.progress.days.other',
            { days: left.days },
          );

  return (
    <View style={{ gap: space.s2 }}>
      <View
        testID={`${idPrefix}-bar`}
        role="progressbar"
        aria-label={t('crowdfunding.progress.label')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={barPercent(pledgedMinor, goalMinor)}
        aria-valuetext={percentText}
        style={{
          height: 12,
          borderRadius: radius.full,
          backgroundColor: color.borderSubtle,
          overflow: 'hidden',
          flexDirection: 'row',
        }}
      >
        <View
          style={{
            width: `${barPercent(pledgedMinor, goalMinor)}%`,
            backgroundColor: color.actionPrimary,
            borderRadius: radius.full,
          }}
        />
      </View>
      <Text variant="heading" testID={`${idPrefix}-raised`}>
        {t('crowdfunding.progress.raised', {
          raised: formatMoney(pledgedMinor, currency, lang),
          goal: formatMoney(goalMinor, currency, lang),
        })}
      </Text>
      <Text tone="secondary" testID={`${idPrefix}-percent`}>
        {percentText}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s3 }}>
        <Text tone="secondary" testID={`${idPrefix}-backers`}>
          {t(backersKey(backerCount), { count: backerCount })}
        </Text>
        <Text tone="secondary" testID={`${idPrefix}-days`}>
          {daysText}
        </Text>
      </View>
    </View>
  );
}
