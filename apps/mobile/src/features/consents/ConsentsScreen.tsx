import { useCallback, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { Alert, Failed, Loading } from '../passport/ui';
import { fetchConsentsPage, revokeConsent, type Consent } from './consents-api';
import { DAY_MS, fieldLabelKey } from './labels';
import { systemNow } from '../../lib/clock';

/** A share ending within this many days is highlighted (NT-P03 reminds three days before). */
export const EXPIRING_WITHIN_DAYS = 3;

/** Whole days left, rounded up, or null when the share is not active (or already past its end). */
export function daysLeft(consent: Consent, now: Date): number | null {
  if (consent.state !== 'ACTIVE') return null;
  const left = new Date(consent.expires_at).getTime() - now.getTime();
  if (Number.isNaN(left) || left <= 0) return null;
  return Math.ceil(left / DAY_MS);
}

/** SC-42 Consents list: who has the seller's file, active and past, with "Stop sharing". */
export function ConsentsScreen({
  onOpenPassport,
  onNew,
  now = systemNow,
}: {
  /** "Open my Passport" from the empty state. */
  onOpenPassport: () => void;
  /** Opens SC-41. */
  onNew: () => void;
  now?: () => Date;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const list = usePaged(
    useCallback((cursor?: string) => fetchConsentsPage(client, lang, cursor), [client, lang]),
  );
  // Rows the seller stopped in this session, as the server now has them.
  const [updated, setUpdated] = useState<Record<string, Consent>>({});
  const [confirming, setConfirming] = useState<Consent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // One key per consent: tapping again after a failure retries the same request.
  const attempts = useRef(new Map<string, string>());

  const stop = async (consent: Consent) => {
    let key = attempts.current.get(consent.id);
    if (!key) {
      key = newIdempotencyKey();
      attempts.current.set(consent.id, key);
    }
    setBusy(true);
    setError(null);
    const result = await revokeConsent(client, lang, consent.id, key);
    setBusy(false);
    if (result.ok) {
      attempts.current.delete(consent.id);
      setUpdated((current) => ({ ...current, [consent.id]: result.consent }));
      setConfirming(null);
      setNotice(t('passport.consents.stop.done', { partner: consent.partner_name }));
      return;
    }
    if ('alreadyEnded' in result) {
      attempts.current.delete(consent.id);
      setConfirming(null);
      setNotice(t('passport.consents.stop.ended'));
      void list.reload();
      return;
    }
    if (result.unauthenticated) signOut();
    else setError(result.messageKey);
  };

  const items =
    list.state.kind === 'ready' ? list.state.items.map((item) => updated[item.id] ?? item) : [];
  const current = now();
  const isActive = (item: Consent) =>
    item.state === 'ACTIVE' && new Date(item.expires_at).getTime() > current.getTime();
  const active = items.filter(isActive);
  const past = items.filter((item) => !isActive(item));
  const empty = list.state.kind === 'ready' && items.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('passport.consents.title')}</Text>

      {list.state.kind === 'loading' ? (
        <Loading testID="consents-loading" text={t('passport.common.loading')} />
      ) : null}
      {list.state.kind === 'failed' ? (
        <Failed
          testID="consents"
          messageKey={list.state.messageKey}
          onRetry={() => void list.reload()}
        />
      ) : null}

      {notice ? (
        <View accessibilityRole="alert" testID="consents-notice">
          <Text tone="secondary">{notice}</Text>
        </View>
      ) : null}

      {empty ? (
        <View
          testID="consents-empty"
          style={{
            gap: space.s3,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">{t('passport.consents.empty.title')}</Text>
          <Button
            label={t('passport.consents.empty.action')}
            onPress={onOpenPassport}
            testID="empty-open-passport"
          />
        </View>
      ) : null}

      {active.length > 0 ? (
        <Section title={t('passport.consents.active')} testID="consents-active">
          {active.map((item) => (
            <ConsentRow
              key={item.id}
              consent={item}
              now={current}
              confirming={confirming?.id === item.id}
              busy={busy}
              error={confirming?.id === item.id ? error : null}
              onStop={() => {
                setConfirming(item);
                setError(null);
                setNotice(null);
              }}
              onConfirm={() => void stop(item)}
              onKeep={() => {
                setConfirming(null);
                setError(null);
              }}
            />
          ))}
        </Section>
      ) : null}

      {past.length > 0 ? (
        <Section title={t('passport.consents.past')} testID="consents-past">
          {past.map((item) => (
            <ConsentRow
              key={item.id}
              consent={item}
              now={current}
              confirming={false}
              busy={false}
              error={null}
              onStop={() => undefined}
              onConfirm={() => undefined}
              onKeep={() => undefined}
            />
          ))}
        </Section>
      ) : null}

      {list.state.kind === 'ready' && list.state.nextCursor !== null ? (
        <Button
          label={t('passport.consents.action.more')}
          variant="secondary"
          onPress={() => void list.loadMore()}
          loading={list.state.loadingMore}
          testID="more-consents"
        />
      ) : null}

      <Button
        label={t('passport.consents.action.new')}
        variant="secondary"
        onPress={onNew}
        testID="new-consent"
      />
    </Screen>
  );
}

function Section({
  title,
  testID,
  children,
}: {
  title: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID} style={{ gap: space.s3 }}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function ConsentRow({
  consent,
  now,
  confirming,
  busy,
  error,
  onStop,
  onConfirm,
  onKeep,
}: {
  consent: Consent;
  now: Date;
  confirming: boolean;
  busy: boolean;
  error: MessageKey | null;
  onStop: () => void;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  const { t, lang } = useI18n();
  const left = daysLeft(consent, now);
  const active = left !== null;
  const expiring = left !== null && left <= EXPIRING_WITHIN_DAYS;
  const fields = consent.fields.map((field) => t(fieldLabelKey(field))).join(', ');

  return (
    <View
      testID={`consent-${consent.id}`}
      style={{
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: expiring ? 2 : 1,
        borderColor: expiring ? color.danger : color.borderSubtle,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{consent.partner_name}</Text>
      <Text tone="secondary">{t('passport.consents.row.fields', { fields })}</Text>
      <Text variant="caption" tone="muted">
        {t('passport.consents.row.started', { date: formatDate(consent.granted_at, lang) })}
      </Text>
      <Text variant="caption" tone="muted">
        {t('passport.consents.row.ends', { date: formatDate(consent.expires_at, lang) })}
      </Text>

      {active ? (
        expiring ? (
          <StatusChip
            label={t(
              left === 1 ? 'passport.consents.expiringOne' : 'passport.consents.expiringOther',
              { days: left },
            )}
            tone="warning"
            glyph="⚠"
            testID={`expiring-${consent.id}`}
          />
        ) : (
          <StatusChip
            label={t('passport.consents.status.ACTIVE')}
            tone="success"
            glyph="✓"
            testID={`state-${consent.id}`}
          />
        )
      ) : (
        <StatusChip
          label={pastLabel(consent, t, lang)}
          tone="neutral"
          glyph="○"
          testID={`state-${consent.id}`}
        />
      )}

      {active && !confirming ? (
        <Button
          label={t('passport.consents.action.stop')}
          variant="secondary"
          onPress={onStop}
          testID={`stop-${consent.id}`}
        />
      ) : null}

      {confirming ? (
        <View
          testID="stop-confirm"
          accessibilityRole="alert"
          style={{
            gap: space.s3,
            padding: space.s4,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: color.danger,
            backgroundColor: color.surfaceRaised,
          }}
        >
          <Text variant="heading">
            {t('passport.consents.stop.title', { partner: consent.partner_name })}
          </Text>
          <Text tone="secondary">
            {t('passport.consents.stop.body', { partner: consent.partner_name })}
          </Text>
          {error ? <Alert testID="stop-error" text={t(error)} /> : null}
          <Button
            label={t('passport.consents.stop.confirm')}
            variant="danger"
            onPress={onConfirm}
            loading={busy}
            testID="confirm-stop"
          />
          <Button
            label={t('passport.consents.stop.keep')}
            variant="secondary"
            onPress={onKeep}
            testID="keep-sharing"
          />
        </View>
      ) : null}
    </View>
  );
}

function pastLabel(
  consent: Consent,
  t: (key: MessageKey, values?: Record<string, string | number>) => string,
  lang: Parameters<typeof formatDate>[1],
): string {
  if (consent.state === 'REVOKED') {
    return t('passport.consents.status.REVOKED', {
      date: formatDate(consent.revoked_at ?? consent.expires_at, lang),
    });
  }
  if (consent.state === 'EXPIRED' || consent.state === 'ACTIVE') {
    return t('passport.consents.status.EXPIRED', { date: formatDate(consent.expires_at, lang) });
  }
  return t('passport.consents.status.unknown');
}
