import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import {
  Button,
  ChipTabs,
  Screen,
  StatusChip,
  Text,
  TextField,
  Toggle,
  color,
  isRtl,
  radius,
  size,
  space,
  type Lang,
  useTextSize,
  type TextSize,
} from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatEuro } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { useSignOut } from '../sign-in/useSignOut';
import { fetchEnvironment } from '../account/account-api';
import {
  fetchLimits,
  fetchProfile,
  saveProfile,
  type Limits,
  type NotificationPreferences,
  type SellerProfile,
  type SellerProfileUpdate,
} from './settings-api';

/** Language names are shown in their own language so a seller can always find theirs. */
const LANGUAGES: { key: Lang; label: string }[] = [
  { key: 'ar-TN', label: 'العربية' },
  { key: 'fr', label: 'Français' },
  { key: 'en', label: 'English' },
];

/** Where each row of Settings leads. A row is shown only when its handler is given. */
export interface SettingsLinks {
  onOpenProfile?: () => void;
  onOpenPayout?: () => void;
  onOpenVerification?: () => void;
  onOpenConsents?: () => void;
  onOpenSecurity?: () => void;
  onOpenHelp?: () => void;
  onOpenAbout?: () => void;
  onOpenNotifications?: () => void;
}

/** Settings: profile, limits, language and notifications, and links to the account screens. */
export function SettingsScreen(links: SettingsLinks) {
  const client = useApi();
  const { t, setLang } = useI18n();
  const { size: textSize, setSize: setTextSize } = useTextSize();
  const signOut = useSignOut();
  const profile = useResource(useCallback(() => fetchProfile(client), [client]));
  const limits = useResource(useCallback(() => fetchLimits(client), [client]));
  const environment = useResource(useCallback(() => fetchEnvironment(client), [client]));

  const [name, setName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<MessageKey | null>(null);
  const [savedNote, setSavedNote] = useState(false);
  // One key per payload: a retry of the same save reuses it.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  /** Sends one change and shows the profile exactly as the server now has it. */
  const save = async (body: SellerProfileUpdate): Promise<boolean> => {
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setSaveError(null);
    setSavedNote(false);
    const result = await saveProfile(client, body, attempt.current.key);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) void signOut();
      else setSaveError(result.messageKey);
      return false;
    }
    attempt.current = null;
    profile.set(result.value);
    setSavedNote(true);
    return true;
  };

  const saveName = async (current: SellerProfile) => {
    const value = (name ?? current.display_name).trim();
    if (value === '' || value.length > 80) {
      setNameError('settings.error.nameRequired');
      return;
    }
    if (await save({ display_name: value })) setName(null);
  };

  const chooseLanguage = async (language: Lang) => {
    if (await save({ language })) setLang(language);
  };

  const toggle = (
    current: SellerProfile,
    channel: keyof NotificationPreferences,
    next: boolean,
  ) => {
    // The contract replaces the whole object, so send all three channels.
    void save({
      notification_preferences: { ...current.notification_preferences, [channel]: next },
    });
  };

  const ready = profile.state.kind === 'ready' ? profile.state.value : null;

  return (
    <Screen>
      <Text variant="title-l">{t('settings.title')}</Text>

      {saveError ? (
        <Alert testID="settings-save-error" text={t(saveError)} />
      ) : savedNote ? (
        <View accessibilityRole="alert" testID="settings-saved">
          <Text tone="secondary">{t('settings.saved')}</Text>
        </View>
      ) : null}

      {profile.state.kind === 'loading' ? (
        <Loading testID="profile-loading" text={t('settings.loading')} />
      ) : null}
      {profile.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="profile-error" text={t(profile.state.messageKey)} />
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void profile.reload()}
            testID="retry-profile"
          />
        </View>
      ) : null}

      {ready ? (
        <ProfileSections
          profile={ready}
          name={name ?? ready.display_name}
          nameError={nameError}
          busy={busy}
          onName={(text) => {
            setName(text);
            setNameError(null);
          }}
          onSaveName={() => void saveName(ready)}
          onLanguage={(language) => void chooseLanguage(language)}
          onToggle={(channel, next) => toggle(ready, channel, next)}
          textSize={textSize}
          onTextSize={setTextSize}
        />
      ) : null}

      <Card title={t('account.about.env.title')} testID="settings-environment">
        {environment.state.kind === 'loading' ? (
          <Loading testID="environment-loading" text={t('account.about.env.loading')} />
        ) : null}
        {environment.state.kind === 'failed' ? (
          <View style={{ gap: space.s3 }}>
            <Alert testID="environment-error" text={t(environment.state.messageKey)} />
            <Button
              label={t('links.action.retry')}
              variant="secondary"
              onPress={() => void environment.reload()}
              testID="retry-environment"
            />
          </View>
        ) : null}
        {environment.state.kind === 'ready' ? (
          <View style={{ gap: space.s2 }}>
            <StatusChip
              label={t(
                environment.state.value.simulation
                  ? 'account.about.env.simulation'
                  : 'account.about.env.live',
              )}
              tone={environment.state.value.simulation ? 'warning' : 'neutral'}
              glyph="•"
              testID="settings-environment-chip"
            />
            <Text tone="secondary" testID="settings-environment-name">
              {environment.state.value.environment}
            </Text>
          </View>
        ) : null}
      </Card>

      <AccountLinks {...links} />

      <Card title={t('settings.limits.title')} testID="limits-card">
        {limits.state.kind === 'loading' ? (
          <Loading testID="limits-loading" text={t('settings.loading')} />
        ) : null}
        {limits.state.kind === 'failed' ? (
          <View style={{ gap: space.s3 }}>
            <Alert testID="limits-error" text={t(limits.state.messageKey)} />
            <Button
              label={t('links.action.retry')}
              variant="secondary"
              onPress={() => void limits.reload()}
              testID="retry-limits"
            />
          </View>
        ) : null}
        {limits.state.kind === 'ready' ? <LimitsBody limits={limits.state.value} /> : null}
      </Card>

      <Button
        label={t('signIn.action.signOut')}
        variant="secondary"
        onPress={() => void signOut()}
        testID="sign-out-settings"
      />
    </Screen>
  );
}

function AccountLinks(links: SettingsLinks) {
  const { t, lang } = useI18n();
  const groups: {
    key: string;
    title: MessageKey;
    rows: { id: string; label: MessageKey; onPress: (() => void) | undefined }[];
  }[] = [
    {
      key: 'account',
      title: 'account.settings.group.account',
      rows: [
        { id: 'profile', label: 'account.settings.profile', onPress: links.onOpenProfile },
        { id: 'payout', label: 'account.settings.payout', onPress: links.onOpenPayout },
        {
          id: 'verification',
          label: 'account.settings.verification',
          onPress: links.onOpenVerification,
        },
      ],
    },
    {
      key: 'safety',
      title: 'account.settings.group.safety',
      rows: [
        { id: 'security', label: 'account.settings.security', onPress: links.onOpenSecurity },
        { id: 'consents', label: 'account.settings.consents', onPress: links.onOpenConsents },
      ],
    },
    {
      key: 'preferences',
      title: 'account.settings.group.preferences',
      rows: [
        {
          id: 'notifications',
          label: 'account.settings.notifications',
          onPress: links.onOpenNotifications,
        },
      ],
    },
    {
      key: 'help',
      title: 'account.settings.group.help',
      rows: [
        { id: 'help', label: 'account.settings.help', onPress: links.onOpenHelp },
        { id: 'about', label: 'account.settings.about', onPress: links.onOpenAbout },
      ],
    },
  ];
  return (
    <>
      {groups.map((group) => {
        const rows = group.rows.filter((row) => row.onPress);
        if (rows.length === 0) return null;
        return (
          <Card key={group.key} title={t(group.title)} testID={`links-${group.key}`}>
            {rows.map((row) => (
              <Pressable
                key={row.id}
                testID={`settings-link-${row.id}`}
                accessibilityRole="link"
                accessibilityLabel={t(row.label)}
                onPress={row.onPress}
                style={{
                  minHeight: size.targetMin,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: space.s3,
                }}
              >
                <Text>{t(row.label)}</Text>
                <Text tone="muted" aria-hidden>
                  {isRtl(lang) ? '‹' : '›'}
                </Text>
              </Pressable>
            ))}
          </Card>
        );
      })}
    </>
  );
}

function ProfileSections({
  profile,
  name,
  nameError,
  busy,
  onName,
  onSaveName,
  onLanguage,
  onToggle,
  textSize,
  onTextSize,
}: {
  profile: SellerProfile;
  name: string;
  nameError: MessageKey | null;
  busy: boolean;
  onName: (text: string) => void;
  onSaveName: () => void;
  onLanguage: (language: Lang) => void;
  onToggle: (channel: keyof NotificationPreferences, next: boolean) => void;
  textSize: TextSize;
  onTextSize: (size: TextSize) => void;
}) {
  const { t } = useI18n();
  const prefs = profile.notification_preferences;
  return (
    <>
      <Card title={t('settings.profile.title')} testID="profile-card">
        <TextField
          label={t('settings.field.displayName')}
          value={name}
          onChangeText={onName}
          error={nameError ? t(nameError) : undefined}
          maxLength={80}
          testID="field-display-name"
        />
        <Button
          label={t('settings.action.saveName')}
          variant="secondary"
          disabled={name.trim() === profile.display_name}
          loading={busy}
          onPress={onSaveName}
          testID="save-name"
        />
        <Fact label={t('settings.profile.activity')} value={profile.activity_type} />
        <Fact label={t('settings.profile.governorate')} value={profile.governorate} />
        <View style={{ gap: space.s1 }}>
          <Text tone="secondary">{t('settings.profile.kyc')}</Text>
          <StatusChip
            label={t('settings.kyc.level', { level: profile.kyc_level.replace('L', '') })}
            tone={profile.kyc_level === 'L0' ? 'warning' : 'success'}
            glyph={profile.kyc_level === 'L0' ? '○' : '✓'}
            testID="kyc-level"
          />
        </View>
      </Card>

      <Card title={t('settings.language.title')} testID="language-card">
        <ChipTabs
          testID="language"
          accessibilityLabel={t('settings.language.label')}
          active={profile.language}
          onSelect={(key) => !busy && onLanguage(key as Lang)}
          items={LANGUAGES}
        />
      </Card>

      <Card title={t('settings.textSize.title')} testID="text-size-card">
        <ChipTabs
          testID="text-size"
          accessibilityLabel={t('settings.textSize.title')}
          active={textSize}
          onSelect={(key) => onTextSize(key as TextSize)}
          items={[
            { key: 'normal', label: t('settings.textSize.normal') },
            { key: 'large', label: t('settings.textSize.large') },
            { key: 'xlarge', label: t('settings.textSize.xlarge') },
          ]}
        />
      </Card>

      <Card title={t('settings.notifications.title')} testID="notifications-card">
        <Text tone="secondary" testID="notifications-locked">
          {t('settings.notifications.locked')}
        </Text>
        <Toggle
          label={t('settings.notifications.push')}
          value={prefs.push}
          disabled={busy}
          onChange={(next) => onToggle('push', next)}
          testID="toggle-push"
        />
        <Toggle
          label={t('settings.notifications.sms')}
          value={prefs.sms}
          disabled={busy}
          onChange={(next) => onToggle('sms', next)}
          testID="toggle-sms"
        />
        <Toggle
          label={t('settings.notifications.email')}
          value={prefs.email}
          disabled={busy}
          onChange={(next) => onToggle('email', next)}
          testID="toggle-email"
        />
      </Card>
    </>
  );
}

function LimitsBody({ limits }: { limits: Limits }) {
  const { t, lang } = useI18n();
  const share =
    limits.monthly_minor > 0
      ? Math.min(100, Math.round((limits.used_this_month_minor / limits.monthly_minor) * 100))
      : 0;
  return (
    <>
      <Fact
        label={t('settings.limits.perOrder')}
        value={formatEuro(limits.per_order_minor, lang)}
      />
      <Fact label={t('settings.limits.monthly')} value={formatEuro(limits.monthly_minor, lang)} />
      <View
        testID="limits-bar"
        accessibilityRole="progressbar"
        aria-valuemin={0}
        aria-valuemax={limits.monthly_minor}
        aria-valuenow={limits.used_this_month_minor}
        style={{
          height: 8,
          borderRadius: radius.full,
          backgroundColor: color.borderSubtle,
          overflow: 'hidden',
        }}
      >
        <View style={{ width: `${share}%`, height: 8, backgroundColor: color.actionPrimary }} />
      </View>
      <Fact
        label={t('settings.limits.used')}
        value={formatEuro(limits.used_this_month_minor, lang)}
      />
      <Fact
        label={t('settings.limits.remaining')}
        value={formatEuro(limits.remaining_this_month_minor, lang)}
      />
      <Text variant="caption" tone="muted">
        {t('settings.limits.resets', { date: formatDate(limits.resets_at, lang) })}
      </Text>
      {limits.level !== 'L3' ? (
        <Text variant="caption" tone="secondary" testID="limits-raise">
          {t('settings.limits.raise')}
        </Text>
      ) : null}
    </>
  );
}

function Card({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

function Loading({ text, testID }: { text: string; testID: string }) {
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
    >
      <ActivityIndicator color={color.actionPrimary} />
      <Text tone="secondary">{text}</Text>
    </View>
  );
}

function Alert({ text, testID }: { text: string; testID: string }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        backgroundColor: color.dangerBackground,
      }}
    >
      <Text tone="danger" testID={testID}>
        {text}
      </Text>
    </View>
  );
}
