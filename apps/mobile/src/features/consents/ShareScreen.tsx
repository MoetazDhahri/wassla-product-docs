import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Checkbox, ChipTabs, Screen, Text, color, radius, size, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { fetchPassportStatus } from '../passport/passport-api';
import { Alert, Card, Failed, Loading } from '../passport/ui';
import {
  CONSENT_STEP_UP_PURPOSE,
  createConsent,
  fetchPartners,
  type Consent,
  type ConsentField,
  type CreateConsentRequest,
  type Partner,
} from './consents-api';
import { DAY_MS, DURATIONS, SHARE_FIELDS, fieldLabelKey, type Duration } from './labels';
import { StepUpSheet } from './StepUpSheet';
import { systemNow } from '../../lib/clock';

/**
 * SC-41 Share file with partner: who, exactly which fields, for how long. Nothing is sent
 * until the seller confirms with a code (step-up). Nothing is ticked by default.
 */
export function ShareScreen({
  onBack,
  onOpenPassport,
  onOpenConsents,
  now = systemNow,
}: {
  /** "Do not share": leaves without sending anything. */
  onBack: () => void;
  /** "Open my Passport" when there is no Passport yet. */
  onOpenPassport: () => void;
  /** Opens SC-42 once the file is shared. */
  onOpenConsents: () => void;
  now?: () => Date;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const partners = useResource(useCallback(() => fetchPartners(client, lang), [client, lang]));
  const passport = useResource(
    useCallback(() => fetchPassportStatus(client, lang), [client, lang]),
  );

  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [fields, setFields] = useState<ConsentField[]>([]);
  const [duration, setDuration] = useState<Duration>('30');
  const [submitted, setSubmitted] = useState(false);
  const [stage, setStage] = useState<'form' | 'stepUp'>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState<Consent | null>(null);
  const grant = useRef<string | null>(null);
  // One key per payload: a retry of the same share reuses it.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const partnerList = partners.state.kind === 'ready' ? partners.state.value : [];
  const partner = partnerList.find((item) => item.id === partnerId) ?? null;
  const endDate = new Date(now().getTime() + Number(duration) * DAY_MS).toISOString();

  // Errors are computed from the choices, so each one clears as soon as it is fixed.
  const partnerError = submitted && partnerId === null ? 'passport.share.error.partner' : null;
  const fieldsError = submitted && fields.length === 0 ? 'passport.share.error.fields' : null;

  const toggleField = (field: ConsentField, on: boolean) =>
    setFields((current) =>
      on
        ? SHARE_FIELDS.filter((item) => item === field || current.includes(item))
        : current.filter((item) => item !== field),
    );

  const send = async (stepUpGrant: string) => {
    if (!partner) return;
    const body: CreateConsentRequest = {
      partner_id: partner.id,
      fields,
      duration_days: duration,
    };
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setError(null);
    const result = await createConsent(client, lang, body, stepUpGrant, attempt.current.key);
    setBusy(false);
    if (result.ok) {
      attempt.current = null;
      grant.current = null;
      setDone(result.consent);
      return;
    }
    if ('stepUpRequired' in result) {
      // The grant is missing or expired: ask for a new code. Nothing was shared.
      grant.current = null;
      setError('passport.share.error.stepExpired');
      setStage('stepUp');
      return;
    }
    if (result.unauthenticated) signOut();
    else setError(result.messageKey);
  };

  const share = () => {
    setSubmitted(true);
    if (partnerId === null || fields.length === 0) return;
    setError(null);
    if (grant.current) void send(grant.current);
    else setStage('stepUp');
  };

  if (done) {
    return (
      <Screen>
        <Card title={t('passport.share.done.title')} testID="share-done">
          <Text>
            {t('passport.share.done.body', {
              partner: done.partner_name,
              date: formatDate(done.expires_at, lang),
            })}
          </Text>
          <Button
            label={t('passport.action.consents')}
            onPress={onOpenConsents}
            testID="open-consents-after-share"
          />
        </Card>
      </Screen>
    );
  }

  const loading = partners.state.kind === 'loading' || passport.state.kind === 'loading';
  const noPassport =
    passport.state.kind === 'ready' && passport.state.value.last_export_at === null;

  return (
    <Screen>
      <Text variant="title-l">{t('passport.share.title')}</Text>
      <Text tone="secondary">{t('passport.share.intro')}</Text>

      {loading ? <Loading testID="share-loading" text={t('passport.share.loading')} /> : null}
      {partners.state.kind === 'failed' ? (
        <Failed
          testID="partners"
          messageKey={partners.state.messageKey}
          onRetry={() => void partners.reload()}
        />
      ) : null}
      {passport.state.kind === 'failed' ? (
        <Failed
          testID="share-passport"
          messageKey={passport.state.messageKey}
          onRetry={() => void passport.reload()}
        />
      ) : null}

      {noPassport ? (
        <Card title={t('passport.share.noPassport.title')} testID="share-no-passport">
          <Text tone="secondary">{t('passport.share.noPassport.body')}</Text>
          <Button
            label={t('passport.share.noPassport.action')}
            onPress={onOpenPassport}
            testID="open-passport"
          />
        </Card>
      ) : null}

      {partners.state.kind === 'ready' && passport.state.kind === 'ready' && !noPassport ? (
        <>
          <Card title={t('passport.share.partner.title')} testID="share-partners">
            {partnerList.length === 0 ? (
              <Text testID="partners-empty">{t('passport.share.partner.none')}</Text>
            ) : (
              <View accessibilityRole="radiogroup" style={{ gap: space.s2 }}>
                {partnerList.map((item) => (
                  <PartnerRow
                    key={item.id}
                    partner={item}
                    selected={item.id === partnerId}
                    onSelect={() => setPartnerId(item.id)}
                  />
                ))}
              </View>
            )}
            {partnerError ? (
              <Text variant="caption" tone="danger" testID="partner-error" aria-live="polite">
                {t(partnerError)}
              </Text>
            ) : null}
          </Card>

          <Card title={t('passport.share.fields.title')} testID="share-fields">
            {SHARE_FIELDS.map((field) => (
              <Checkbox
                key={field}
                label={t(fieldLabelKey(field))}
                checked={fields.includes(field)}
                onChange={(on) => toggleField(field, on)}
                testID={`field-${field}`}
              />
            ))}
            {fields.includes('SCORES') ? (
              <Text variant="caption" tone="secondary" testID="share-disclaimer">
                {t('passport.disclaimer')}
              </Text>
            ) : null}
            {fieldsError ? (
              <Text variant="caption" tone="danger" testID="fields-error" aria-live="polite">
                {t(fieldsError)}
              </Text>
            ) : null}
          </Card>

          <Card title={t('passport.share.duration.title')} testID="share-duration">
            <ChipTabs
              testID="duration"
              accessibilityLabel={t('passport.share.duration.title')}
              active={duration}
              onSelect={(key) => setDuration(key as Duration)}
              items={DURATIONS.map((days) => ({
                key: days,
                label: t('passport.share.duration.days', { days }),
              }))}
            />
          </Card>

          <Card
            title={t('passport.share.summary.title', { partner: partner?.name ?? '…' })}
            testID="share-summary"
          >
            {fields.length === 0 ? (
              <Text tone="secondary">{t('passport.share.summary.nothing')}</Text>
            ) : (
              fields.map((field) => (
                <Text key={field} testID={`summary-${field}`}>
                  • {t(fieldLabelKey(field))}
                </Text>
              ))
            )}
            <Text testID="share-until">
              {t('passport.share.summary.until', { date: formatDate(endDate, lang) })}
            </Text>
            <Text testID="share-withdraw">{t('passport.share.withdraw')}</Text>
            <Text variant="caption" tone="muted">
              {t('passport.share.seen')}
            </Text>
          </Card>

          {error ? <Alert testID="share-error" text={t(error)} /> : null}

          {stage === 'stepUp' ? (
            <StepUpSheet
              purpose={CONSENT_STEP_UP_PURPOSE}
              onGranted={(stepUpGrant) => {
                grant.current = stepUpGrant;
                setStage('form');
                void send(stepUpGrant);
              }}
              onCancel={() => setStage('form')}
            />
          ) : (
            <View style={{ gap: space.s3 }}>
              {/* Equal weight on purpose: declining is as easy as agreeing (consent rule). */}
              <Button
                label={t('passport.share.action.share')}
                variant="secondary"
                onPress={share}
                loading={busy}
                testID="share-file"
              />
              <Button
                label={t('passport.share.action.decline')}
                variant="secondary"
                onPress={onBack}
                testID="do-not-share"
              />
            </View>
          )}
        </>
      ) : null}
    </Screen>
  );
}

function PartnerRow({
  partner,
  selected,
  onSelect,
}: {
  partner: Partner;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <Pressable
      testID={`partner-${partner.id}`}
      accessibilityRole="radio"
      accessibilityLabel={partner.name}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onSelect}
      style={{
        minHeight: size.targetMin,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s3,
        paddingHorizontal: space.s3,
        borderRadius: radius.md,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? color.actionPrimary : color.borderControl,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text aria-hidden>{selected ? '◉' : '○'}</Text>
      <View style={{ flex: 1 }}>
        <Text>{partner.name}</Text>
      </View>
    </Pressable>
  );
}
