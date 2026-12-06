import { View } from 'react-native';
import { StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { LEVEL_LOOK, levelWord } from './level';

/**
 * A score as a number and a level word, with a bar for the eye. There is no drawing
 * library in the app, so the gauge is a straight bar, not a half ring. The ring colour
 * never carries the meaning: the number and the level word are always written.
 */
export function ScoreGauge({
  name,
  value,
  partial = false,
  testID,
}: {
  name: string;
  value: number;
  partial?: boolean;
  testID: string;
}) {
  const { t } = useI18n();
  const word = levelWord(value);
  const look = LEVEL_LOOK[word];
  const rounded = Math.round(value);
  const label = t('passport.scores.gauge', { name, value: rounded, level: t(look.labelKey) });
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={{ gap: space.s2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s2 }}>
        <Text variant="money-display" testID={`${testID}-number`}>
          {rounded}
        </Text>
        <Text tone="muted">/ 100</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: space.s2, flexWrap: 'wrap' }}>
        <StatusChip
          label={t(look.labelKey)}
          tone={look.tone}
          glyph={look.glyph}
          testID={`${testID}-level`}
        />
        {partial ? (
          <StatusChip
            label={t('passport.scores.partial')}
            tone="neutral"
            glyph="◔"
            testID={`${testID}-partial`}
          />
        ) : null}
      </View>
      <View
        accessibilityRole="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
        style={{
          height: 12,
          borderRadius: radius.full,
          backgroundColor: color.borderSubtle,
          overflow: 'hidden',
        }}
      >
        <View style={{ width: `${rounded}%`, height: 12, backgroundColor: color.actionPrimary }} />
      </View>
    </View>
  );
}
