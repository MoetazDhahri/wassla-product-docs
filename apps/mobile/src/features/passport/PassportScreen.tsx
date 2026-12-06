import { useCallback, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Screen, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { MissingList } from './MissingList';
import {
  fetchPassportStatus,
  generatePassport,
  type PassportExport,
  type PassportStatus,
} from './passport-api';
import { PASSPORT_FIELD_KEYS, isOutdated, missing } from './readiness';
import { Alert, Bar, Card, Failed, Fact, Loading } from './ui';
import { systemNow } from '../../lib/clock';

/** SC-38 Passport: how ready the activity record is, what it contains, and the PDF. */
export function PassportScreen({
  onShare,
  onOpenConsents,
  openUrl = (url) => Linking.openURL(url),
  now = systemNow,
}: {
  /** Opens SC-41 "Share file with partner". */
  onShare: () => void;
  /** Opens SC-42 "Who has my file". */
  onOpenConsents?: () => void;
  /** Opens the signed PDF link; tests pass their own. */
  openUrl?: (url: string) => Promise<unknown> | void;
  now?: () => Date;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const status = useResource(useCallback(() => fetchPassportStatus(client, lang), [client, lang]));
  const [fresh, setFresh] = useState<PassportExport | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<MessageKey | null>(null);
  // One key per attempt: tapping again after a failure retries the same request.
  const attempt = useRef<string | null>(null);

  const generate = async () => {
    attempt.current ??= newIdempotencyKey();
    setBusy(true);
    setActionError(null);
    const result = await generatePassport(client, lang, attempt.current);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setActionError(result.messageKey);
      return;
    }
    attempt.current = null;
    setFresh(result.value);
  };

  const download = async (url: string) => {
    setActionError(null);
    try {
      await openUrl(url);
    } catch {
      setActionError('passport.download.error');
    }
  };

  const ready = status.state.kind === 'ready' ? status.state.value : null;

  return (
    <Screen>
      <Text variant="title-l">{t('passport.title')}</Text>
      <Text tone="secondary">{t('passport.intro')}</Text>

      {status.state.kind === 'loading' ? (
        <Loading testID="passport-loading" text={t('passport.common.loading')} />
      ) : null}
      {status.state.kind === 'failed' ? (
        <Failed
          testID="passport"
          messageKey={status.state.messageKey}
          onRetry={() => void status.reload()}
        />
      ) : null}

      {ready ? (
        <Body
          status={ready}
          fresh={fresh}
          busy={busy}
          actionError={actionError}
          now={now()}
          onGenerate={() => void generate()}
          onDownload={(url) => void download(url)}
          onShare={onShare}
          onOpenConsents={onOpenConsents}
        />
      ) : null}

      <Text variant="caption" tone="muted" testID="passport-statement">
        {t('passport.statement')}
      </Text>
    </Screen>
  );
}

function Body({
  status,
  fresh,
  busy,
  actionError,
  now,
  onGenerate,
  onDownload,
  onShare,
  onOpenConsents,
}: {
  status: PassportStatus;
  fresh: PassportExport | null;
  busy: boolean;
  actionError: MessageKey | null;
  now: Date;
  onGenerate: () => void;
  onDownload: (url: string) => void;
  onShare: () => void;
  onOpenConsents: (() => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const left = missing(status);
  const generatedAt = fresh?.generated_at ?? status.last_export_at;
  const outdated = fresh === null && isOutdated(status.last_export_at, now);
  const hasPassport = generatedAt !== null;
  const linkLive = fresh !== null && new Date(fresh.expires_at).getTime() > now.getTime();
  const linkExpired = fresh !== null && !linkLive;
  const percent = t('passport.readiness.percent', { pct: Math.round(status.readiness_pct) });

  return (
    <>
      <Card title={t('passport.readiness.title')} testID="passport-readiness">
        <Bar testID="readiness-bar" value={status.readiness_pct} label={percent} />
        <Text variant="label">{percent}</Text>
        <Fact
          label={t('passport.readiness.weeks', {
            done: status.weeks_active,
            need: status.weeks_required,
          })}
          value={left.weeks === 0 ? '✓' : ''}
        />
        <Fact
          label={t('passport.readiness.transactions', {
            done: status.transactions,
            need: status.transactions_required,
          })}
          value={left.transactions === 0 ? '✓' : ''}
        />
        {status.ready ? (
          <Text testID="passport-ready">{t('passport.readiness.ready')}</Text>
        ) : (
          <MissingList
            testID="passport-missing"
            weeks={left.weeks}
            transactions={left.transactions}
          />
        )}
      </Card>

      <Card title={t('passport.fields.title')} testID="passport-fields">
        {PASSPORT_FIELD_KEYS.map((key, index) => (
          <Text key={key} testID={`passport-field-${index + 1}`}>
            {index + 1}. {t(key)}
          </Text>
        ))}
        <Text variant="caption" tone="muted">
          {t('passport.fields.note')}
        </Text>
      </Card>

      <Card testID="passport-generated">
        <Text testID="passport-generated-text">
          {generatedAt
            ? t('passport.generated.on', { date: formatDateTime(generatedAt, lang) })
            : t('passport.generated.none')}
        </Text>
        {outdated ? (
          <Text testID="passport-outdated" tone="secondary">
            ⚠ {t('passport.outdated')}
          </Text>
        ) : null}
        {linkLive && fresh ? (
          <Text variant="caption" tone="muted" testID="passport-link-until">
            {t('passport.download.until', { when: formatDateTime(fresh.expires_at, lang) })}
          </Text>
        ) : null}
        {linkExpired ? (
          <Text variant="caption" tone="muted" testID="passport-link-expired">
            {t('passport.download.expired')}
          </Text>
        ) : null}
      </Card>

      <Card title={t('passport.qr.title')} testID="passport-qr">
        <View
          accessibilityRole="image"
          accessibilityLabel={t('passport.qr.placeholder')}
          style={{
            alignSelf: 'flex-start',
            width: 112,
            height: 112,
            borderRadius: radius.md,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: color.borderControl,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text tone="muted">{t('passport.qr.placeholder')}</Text>
        </View>
        <Text variant="caption" tone="secondary">
          {t('passport.qr.body')}
        </Text>
      </Card>

      {actionError ? <Alert testID="passport-action-error" text={t(actionError)} /> : null}
      {busy ? <Loading testID="passport-generating" text={t('passport.generating')} /> : null}

      <View style={{ gap: space.s3 }}>
        <Button
          label={outdated ? t('passport.action.update') : t('passport.action.generate')}
          onPress={onGenerate}
          disabled={!status.ready}
          loading={busy}
          testID="generate-passport"
        />
        {!status.ready ? (
          <Text variant="caption" tone="muted">
            {t('passport.generate.blocked')}
          </Text>
        ) : null}
        <Button
          label={t('passport.action.download')}
          variant="secondary"
          onPress={() => fresh && onDownload(fresh.url)}
          disabled={!linkLive}
          testID="download-passport"
        />
        {!linkLive ? (
          <Text variant="caption" tone="muted">
            {t('passport.download.hint')}
          </Text>
        ) : null}
        <Button
          label={t('passport.action.share')}
          variant="secondary"
          onPress={onShare}
          disabled={!status.ready || !hasPassport}
          testID="share-passport"
        />
        {!hasPassport ? (
          <Text variant="caption" tone="muted">
            {t('passport.share.blocked')}
          </Text>
        ) : null}
        {onOpenConsents ? (
          <Button
            label={t('passport.action.consents')}
            variant="quiet"
            onPress={onOpenConsents}
            testID="open-consents"
          />
        ) : null}
      </View>
    </>
  );
}
