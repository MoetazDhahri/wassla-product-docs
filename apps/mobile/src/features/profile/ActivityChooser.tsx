import { View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { ChoiceList } from './ChoiceList';
import {
  ALLOWED_ACTIVITIES,
  PROHIBITED_ACTIVITIES,
  activityKey,
  isProhibitedActivity,
} from './profile-options';

/**
 * What the seller sells, chosen from the allowed goods groups (BR-GDS-01). The groups Wassla Pay
 * cannot sell (BR-GDS-02) are listed too: choosing one explains why and offers another activity.
 */
export function ActivityChooser({
  value,
  onChange,
  error,
  unknownLabel,
}: {
  value: string;
  onChange: (key: string) => void;
  error?: string | undefined;
  /** A stored value that is not in the list, shown so the seller sees what is saved now. */
  unknownLabel?: string | undefined;
}) {
  const { t } = useI18n();
  const label = (key: string) => {
    const messageKey = activityKey(key);
    return messageKey ? t(messageKey) : key;
  };
  const prohibited = isProhibitedActivity(value);

  return (
    <View style={{ gap: space.s3 }} testID="activity-chooser">
      <Text variant="heading">{t('verification.profile.activity')}</Text>
      <Text variant="caption" tone="muted">
        {t('verification.profile.activity.hint')}
      </Text>
      {unknownLabel ? (
        <Text variant="caption" tone="secondary" testID="activity-current">
          {t('verification.profile.activity.current', { value: unknownLabel })}
        </Text>
      ) : null}
      <ChoiceList
        testID="activity"
        label={t('verification.profile.activity.allowed')}
        items={ALLOWED_ACTIVITIES.map((key) => ({ key, label: label(key) }))}
        value={value}
        onSelect={onChange}
        error={error}
      />
      <ChoiceList
        testID="activity-no"
        label={t('verification.profile.activity.prohibited')}
        items={PROHIBITED_ACTIVITIES.map((key) => ({ key, label: label(key) }))}
        value={value}
        onSelect={onChange}
      />
      {prohibited ? (
        <View
          accessibilityRole="alert"
          testID="activity-prohibited"
          style={{
            gap: space.s3,
            padding: space.s3,
            borderRadius: radius.md,
            backgroundColor: color.dangerBackground,
          }}
        >
          <Text variant="heading" tone="danger">
            {t('verification.profile.prohibited.title')}
          </Text>
          <Text tone="danger">
            {t('verification.profile.prohibited.body', { activity: label(value) })}
          </Text>
          <Button
            label={t('verification.profile.prohibited.other')}
            variant="secondary"
            onPress={() => onChange('')}
            testID="activity-choose-other"
          />
        </View>
      ) : null}
    </View>
  );
}
