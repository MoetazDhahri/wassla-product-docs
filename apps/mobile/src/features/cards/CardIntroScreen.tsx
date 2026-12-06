import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, ChipTabs, Screen, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { useResource } from '../../lib/useResource';
import { Alert, FailedBlock, Loading, Notice, Panel } from './bits';
import { fetchEligibility, requestCard, type Card, type CardEligibility } from './card-api';
import { StepUpSheet, type BiometricSigner } from './StepUpSheet';

type Currency = 'EUR' | 'TND';

const BLOCKER: Record<string, MessageKey> = {
  kyc_level_required: 'cards.issue.blocker.kyc_level_required',
  device_not_bound: 'cards.issue.blocker.device_not_bound',
  biometrics_off: 'cards.issue.blocker.biometrics_off',
  account_restricted: 'cards.issue.blocker.account_restricted',
  card_exists: 'cards.issue.blocker.card_exists',
  terms_not_accepted: 'cards.issue.blocker.terms_not_accepted',
};

/**
 * Card intro and issue (SC-25): what the card is, the currency, the terms, the reasons the seller
 * cannot get one yet, and "Create virtual card" behind a step-up sheet.
 */
export function CardIntroScreen({
  onIssued,
  onOpenVerification,
  signBiometric,
}: {
  onIssued: (card: Card) => void;
  /** Where "Continue verification" leads when the level is too low. */
  onOpenVerification?: () => void;
  signBiometric?: BiometricSigner;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [currency, setCurrency] = useState<Currency>('EUR');
  const [accepted, setAccepted] = useState(false);
  const [termsError, setTermsError] = useState<MessageKey | null>(null);
  const [stepUp, setStepUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(
    () => fetchEligibility(client, lang, currency),
    [client, lang, currency],
  );
  const eligibility = useResource<CardEligibility>(load);

  const ready = eligibility.state.kind === 'ready' ? eligibility.state.value : null;

  const issue = async (grant: string) => {
    if (!ready) return;
    const fingerprint = `${currency}|${ready.terms_version}`;
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setStepUp(false);
    setBusy(true);
    setProblem(null);
    const result = await requestCard(
      client,
      lang,
      { currency, termsVersion: ready.terms_version },
      grant,
      attempt.current.key,
    );
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else if (result.status === 409) setProblem('cards.issue.error.exists');
      else if (result.status === 403) setProblem('cards.issue.error.restricted');
      else if (result.code === 'step_up_required') setStepUp(true);
      else setProblem(result.messageKey);
      return;
    }
    attempt.current = null;
    onIssued(result.value);
  };

  const onCreate = () => {
    if (!accepted) {
      setTermsError('cards.issue.error.terms');
      return;
    }
    setStepUp(true);
  };

  const kycBlocked = ready?.blockers.some((b) => b.code === 'kyc_level_required') ?? false;

  return (
    <Screen>
      <Text variant="title-l">{t('cards.issue.title')}</Text>

      <Panel testID="card-intro">
        <Text>{t('cards.issue.what')}</Text>
        <Text tone="secondary">{t('cards.issue.virtualOnly')}</Text>
        <Text tone="secondary">{t('cards.issue.limits')}</Text>
      </Panel>

      <View style={{ gap: space.s2 }}>
        <Text variant="label">{t('cards.issue.currency')}</Text>
        <ChipTabs
          testID="card-currency"
          accessibilityLabel={t('cards.issue.currency')}
          active={currency}
          onSelect={(key) => {
            setCurrency(key as Currency);
            setProblem(null);
          }}
          items={[
            { key: 'EUR', label: t('cards.issue.currency.EUR') },
            { key: 'TND', label: t('cards.issue.currency.TND') },
          ]}
        />
      </View>

      {eligibility.state.kind === 'loading' ? (
        <Loading testID="card-eligibility-loading" text={t('cards.issue.loading')} />
      ) : null}
      {eligibility.state.kind === 'failed' ? (
        <FailedBlock
          messageKey={eligibility.state.messageKey}
          onRetry={() => void eligibility.reload()}
          testID="card-eligibility-error"
        />
      ) : null}

      {ready && ready.blockers.length > 0 ? (
        <Panel title={t('cards.issue.blockers.title')} testID="card-blockers">
          {ready.blockers.map((blocker) => (
            <Text key={blocker.code} testID={`blocker-${blocker.code}`}>
              {t(BLOCKER[blocker.code] ?? 'cards.issue.blocker.other')}
            </Text>
          ))}
          {kycBlocked && onOpenVerification ? (
            <Button
              label={t('cards.issue.action.verify')}
              variant="secondary"
              onPress={onOpenVerification}
              testID="card-verify"
            />
          ) : null}
        </Panel>
      ) : null}

      {ready ? (
        <Checkbox
          label={t('cards.issue.terms', { version: ready.terms_version })}
          checked={accepted}
          onChange={(next) => {
            setAccepted(next);
            // Blur-first: the error clears as soon as the value is valid.
            if (next) setTermsError(null);
          }}
          error={termsError ? t(termsError) : undefined}
          testID="card-terms"
        />
      ) : null}

      {stepUp ? (
        <StepUpSheet
          purpose="card_issue"
          onGranted={(grant) => void issue(grant)}
          onCancel={() => setStepUp(false)}
          {...(signBiometric ? { signBiometric } : {})}
        />
      ) : null}

      {problem ? <Alert testID="card-issue-problem" text={t(problem)} /> : null}
      {busy ? <Notice text={t('cards.issue.creating')} testID="card-creating" /> : null}

      <Button
        label={t('cards.issue.action.create')}
        onPress={onCreate}
        disabled={!ready || !ready.eligible || stepUp}
        loading={busy}
        testID="card-create"
      />
    </Screen>
  );
}
