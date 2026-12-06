import { useCallback, useRef, useState } from 'react';
import { Button, Screen, Text, TextField, space } from '@wassla/ui';
import { View } from 'react-native';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { useResource } from '../../lib/useResource';
import { saveProfile, fetchProfile, type SellerProfile } from '../settings/settings-api';
import { Alert, BlockError, Card, Loading } from '../verification/ui';
import { ActivityChooser } from './ActivityChooser';
import { ChoiceList } from './ChoiceList';
import { WILAYAS, isAllowedActivity, isProhibitedActivity, wilayaKey } from './profile-options';

/**
 * SC-04 Profile basics: first name, what the seller sells (allowed goods groups only, BR-GDS-01 and
 * BR-GDS-02) and wilaya. Saved with `PATCH /v1/me`.
 */
export function ProfileBasicsScreen({ onDone }: { onDone?: () => void }) {
  const client = useApi();
  const { t } = useI18n();
  const profile = useResource(useCallback(() => fetchProfile(client), [client]));

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.profile.title')}
      </Text>
      {profile.state.kind === 'loading' ? (
        <Loading testID="basics-loading" text={t('verification.loading')} />
      ) : null}
      {profile.state.kind === 'failed' ? (
        <BlockError
          testID="basics"
          messageKey={profile.state.messageKey}
          onRetry={() => void profile.reload()}
        />
      ) : null}
      {profile.state.kind === 'ready' ? (
        <BasicsForm profile={profile.state.value} onDone={onDone} />
      ) : null}
    </Screen>
  );
}

function BasicsForm({
  profile,
  onDone,
}: {
  profile: SellerProfile;
  onDone: (() => void) | undefined;
}) {
  const client = useApi();
  const { t } = useI18n();
  const { signOut } = useSession();
  const [name, setName] = useState(profile.display_name);
  const [activity, setActivity] = useState(
    isAllowedActivity(profile.activity_type) || isProhibitedActivity(profile.activity_type)
      ? profile.activity_type
      : '',
  );
  const [wilaya, setWilaya] = useState(
    (WILAYAS as readonly string[]).includes(profile.governorate) ? profile.governorate : '',
  );
  const [nameError, setNameError] = useState<MessageKey | null>(null);
  const [activityError, setActivityError] = useState<MessageKey | null>(null);
  const [wilayaError, setWilayaError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<MessageKey | null>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const checkName = (value: string) => {
    const trimmed = value.trim();
    if (trimmed === '' || trimmed.length > 80) {
      setNameError('verification.profile.error.nameRequired');
      return false;
    }
    setNameError(null);
    return true;
  };

  const submit = async () => {
    const okName = checkName(name);
    const okActivity = isAllowedActivity(activity);
    setActivityError(
      okActivity
        ? null
        : isProhibitedActivity(activity)
          ? 'verification.profile.error.activityProhibited'
          : 'verification.profile.error.activityRequired',
    );
    const okWilaya = wilaya !== '';
    setWilayaError(okWilaya ? null : 'verification.profile.error.wilayaRequired');
    if (!okName || !okActivity || !okWilaya) return;

    const body = { display_name: name.trim(), activity_type: activity, governorate: wilaya };
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setSaveError(null);
    const result = await saveProfile(client, body, attempt.current.key);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setSaveError(result.messageKey);
      return;
    }
    attempt.current = null;
    onDone?.();
  };

  return (
    <>
      <Text tone="secondary">{t('verification.profile.intro')}</Text>
      {saveError ? <Alert testID="basics-save-error" text={t(saveError)} /> : null}
      <Card testID="basics-card">
        <TextField
          label={t('verification.profile.field.firstName')}
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (nameError && text.trim() !== '') setNameError(null);
          }}
          onBlur={() => checkName(name)}
          error={nameError ? t(nameError) : undefined}
          maxLength={80}
          testID="field-first-name"
        />
        <ActivityChooser
          value={activity}
          onChange={(key) => {
            setActivity(key);
            setActivityError(null);
          }}
          error={activityError ? t(activityError) : undefined}
        />
        <ChoiceList
          testID="wilaya"
          label={t('verification.profile.wilaya')}
          collapsed
          openLabel={t('verification.profile.wilaya.choose')}
          items={WILAYAS.map((key) => {
            const messageKey = wilayaKey(key);
            return { key, label: messageKey ? t(messageKey) : key };
          })}
          value={wilaya}
          onSelect={(key) => {
            setWilaya(key);
            setWilayaError(null);
          }}
          error={wilayaError ? t(wilayaError) : undefined}
        />
      </Card>
      <View style={{ gap: space.s3 }}>
        <Button
          label={t('verification.profile.continue')}
          loading={busy}
          onPress={() => void submit()}
          testID="basics-continue"
        />
      </View>
    </>
  );
}
