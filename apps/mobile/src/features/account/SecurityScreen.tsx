import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, Toggle, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { useSession } from '../../auth/SessionProvider';
import { useSignOut } from '../sign-in/useSignOut';
import { fetchSessions, revokeSession, type DeviceSession } from './account-api';
import { Alert, BackButton, Card, Failed, Loading, Note } from './ui';

/** What the phone can do for app lock. Without a biometric module the switch is explained, not offered. */
export interface AppLock {
  available: boolean;
  enabled: boolean;
  onChange: (next: boolean) => void;
}

type Confirm = { kind: 'remove'; session: DeviceSession } | { kind: 'all' } | null;

const PLATFORM_KEY: Record<string, MessageKey> = {
  ios: 'account.security.platform.ios',
  android: 'account.security.platform.android',
  web: 'account.security.platform.web',
};

/** SC-47 Security and devices: app lock, the devices signed in, remove one, sign out of all. */
export function SecurityScreen({
  appLock = { available: false, enabled: false, onChange: () => undefined },
  onBack,
}: {
  appLock?: AppLock;
  onBack?: () => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const signOutHere = useSignOut();
  const { t, lang } = useI18n();
  const sessions = useResource(useCallback(() => fetchSessions(client, lang), [client, lang]));

  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // One key per device, kept until that device is gone, so a retry is the same request.
  const keys = useRef(new Map<string, string>());

  const keyFor = (id: string) => {
    const existing = keys.current.get(id);
    if (existing) return existing;
    const fresh = newIdempotencyKey();
    keys.current.set(id, fresh);
    return fresh;
  };

  const label = (session: DeviceSession) =>
    session.device_label.trim() || t('account.security.platform.other');

  const remove = async (session: DeviceSession) => {
    setBusy(true);
    setError(null);
    setNote(null);
    const result = await revokeSession(client, lang, session.id, keyFor(session.id));
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else {
        setConfirm(null);
        setError(t(result.messageKey));
      }
      return;
    }
    keys.current.delete(session.id);
    sessions.set(result.value);
    setConfirm(null);
    setNote(t('account.security.removed', { device: label(session) }));
  };

  /** Signs every other device out one by one, then this one. Stops and says so if one fails. */
  const signOutAll = async (list: DeviceSession[]) => {
    setBusy(true);
    setError(null);
    setNote(null);
    const others = list.filter((session) => !session.current);
    const removed = new Set<string>();
    let done = 0;
    for (const session of others) {
      const result = await revokeSession(client, lang, session.id, keyFor(session.id));
      if (!result.ok) {
        setBusy(false);
        if (result.unauthenticated) {
          signOut();
          return;
        }
        setConfirm(null);
        setError(
          result.messageKey === 'account.security.error.removeOffline' && done === 0
            ? t('account.security.error.signOutAllOffline')
            : t('account.security.error.signOutAll', { done, left: others.length - done }),
        );
        if (done > 0) sessions.set(list.filter((s) => !removed.has(s.id)));
        return;
      }
      keys.current.delete(session.id);
      removed.add(session.id);
      done += 1;
    }
    setBusy(false);
    await signOutHere();
  };

  const ready = sessions.state.kind === 'ready' ? sessions.state.value : null;

  return (
    <Screen>
      <BackButton onBack={onBack} />
      <Text variant="title-l" accessibilityRole="header">
        {t('account.security.title')}
      </Text>
      <Text tone="secondary">{t('account.security.intro')}</Text>

      <Card title={t('account.security.appLock.title')} testID="app-lock-card">
        <Toggle
          label={t('account.security.appLock.label')}
          value={appLock.available && appLock.enabled}
          disabled={!appLock.available}
          onChange={appLock.onChange}
          testID="toggle-app-lock"
        />
        {!appLock.available ? (
          <Text variant="caption" tone="secondary" testID="app-lock-unavailable">
            {t('account.security.appLock.unavailable')}
          </Text>
        ) : null}
      </Card>

      {error ? <Alert testID="security-action-error" text={error} /> : null}
      {note ? <Note testID="security-note" text={note} /> : null}

      <Card title={t('account.security.sessions.title')} testID="sessions-card">
        {sessions.state.kind === 'loading' ? (
          <Loading testID="sessions-loading" text={t('account.security.sessions.loading')} />
        ) : null}
        {sessions.state.kind === 'failed' ? (
          <Failed
            testID="sessions-error"
            retryTestID="retry-sessions"
            text={t(sessions.state.messageKey)}
            onRetry={() => void sessions.reload()}
          />
        ) : null}
        {ready && ready.length === 0 ? (
          <Text tone="secondary" testID="sessions-empty">
            {t('account.security.sessions.empty')}
          </Text>
        ) : null}
        {ready?.map((session) => (
          <DeviceRow
            key={session.id}
            session={session}
            name={label(session)}
            onRemove={() => {
              setError(null);
              setNote(null);
              setConfirm({ kind: 'remove', session });
            }}
          />
        ))}
      </Card>

      {confirm?.kind === 'remove' ? (
        <ConfirmCard
          testID="confirm-remove"
          title={t('account.security.remove.title', { device: label(confirm.session) })}
          body={t('account.security.remove.body')}
          confirmLabel={t('account.security.remove.confirm', { device: label(confirm.session) })}
          keepLabel={t('account.security.remove.keep')}
          busy={busy}
          onConfirm={() => void remove(confirm.session)}
          onKeep={() => setConfirm(null)}
        />
      ) : null}

      {confirm?.kind === 'all' && ready ? (
        <ConfirmCard
          testID="confirm-sign-out-all"
          title={t('account.security.signOutAll.title')}
          body={t('account.security.signOutAll.body', { count: ready.length })}
          confirmLabel={t('account.security.signOutAll.confirm')}
          keepLabel={t('account.security.signOutAll.keep')}
          busy={busy}
          onConfirm={() => void signOutAll(ready)}
          onKeep={() => setConfirm(null)}
        />
      ) : null}

      {ready && confirm === null ? (
        <Button
          label={t('account.security.action.signOutAll')}
          variant="secondary"
          onPress={() => {
            setError(null);
            setNote(null);
            setConfirm({ kind: 'all' });
          }}
          testID="sign-out-all"
        />
      ) : null}
    </Screen>
  );
}

function DeviceRow({
  session,
  name,
  onRemove,
}: {
  session: DeviceSession;
  name: string;
  onRemove: () => void;
}) {
  const { t, lang } = useI18n();
  const platform = t(PLATFORM_KEY[session.platform] ?? 'account.security.platform.other');
  return (
    <View
      testID={`session-${session.id}`}
      style={{
        gap: space.s2,
        paddingTop: space.s2,
        borderTopWidth: 1,
        borderTopColor: color.borderSubtle,
      }}
    >
      <Text variant="heading">{name}</Text>
      <Text tone="secondary">{platform}</Text>
      <Text variant="caption" tone="muted">
        {t('account.security.session.lastActive', {
          date: formatDateTime(session.last_active_at, lang),
        })}
      </Text>
      {session.current ? (
        <StatusChip
          label={t('account.security.session.current')}
          tone="success"
          glyph="✓"
          testID={`current-${session.id}`}
        />
      ) : (
        <View style={{ alignItems: 'flex-start' }}>
          <Button
            label={t('account.security.action.remove')}
            variant="secondary"
            onPress={onRemove}
            testID={`remove-${session.id}`}
          />
        </View>
      )}
    </View>
  );
}

/** A named destructive confirmation: says what will happen, the verb button is the danger one. */
function ConfirmCard({
  testID,
  title,
  body,
  confirmLabel,
  keepLabel,
  busy,
  onConfirm,
  onKeep,
}: {
  testID: string;
  title: string;
  body: string;
  confirmLabel: string;
  keepLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: color.danger,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{title}</Text>
      <Text tone="secondary">{body}</Text>
      <Button label={keepLabel} variant="secondary" onPress={onKeep} testID={`${testID}-keep`} />
      <Button
        label={confirmLabel}
        variant="danger"
        loading={busy}
        onPress={onConfirm}
        testID={`${testID}-confirm`}
      />
    </View>
  );
}
