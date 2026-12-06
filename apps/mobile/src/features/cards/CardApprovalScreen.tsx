import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Screen, StatusChip, Text } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Alert, Fact, FailedBlock, Loading, Panel, clock, useNow } from './bits';
import { decideChallenge, fetchChallenge, type ThreeDsChallenge } from './card-api';
import { StepUpSheet, type BiometricSigner } from './StepUpSheet';

type Outcome = 'approved' | 'declined' | null;

/**
 * Card payment approval (SC-27), opened from the push: merchant, amount and the time left. Approving
 * needs a step-up; declining does not. Silence for 3 minutes counts as a refusal (BR-CRD-11).
 */
export function CardApprovalScreen({
  challengeId,
  onDone,
  signBiometric,
}: {
  challengeId: string;
  onDone: () => void;
  signBiometric?: BiometricSigner;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const now = useNow(1000);
  const load = useCallback(
    () => fetchChallenge(client, lang, challengeId),
    [client, lang, challengeId],
  );
  const challenge = useResource<ThreeDsChallenge>(load);
  const [stepUp, setStepUp] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'refuse' | null>(null);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [handledElsewhere, setHandledElsewhere] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  if (challenge.state.kind === 'loading') {
    return (
      <Screen>
        <Text variant="title-l">{t('cards.approve.title')}</Text>
        <Loading testID="approve-loading" text={t('cards.approve.loading')} />
      </Screen>
    );
  }
  if (challenge.state.kind === 'failed') {
    return (
      <Screen>
        <Text variant="title-l">{t('cards.approve.title')}</Text>
        <FailedBlock
          messageKey={challenge.state.messageKey}
          onRetry={() => void challenge.reload()}
          testID="approve-error"
        />
        <Button
          label={t('cards.approve.action.close')}
          variant="quiet"
          onPress={onDone}
          testID="approve-close"
        />
      </Screen>
    );
  }

  const value = challenge.state.value;
  const msLeft = new Date(value.expires_at).getTime() - now;
  const expired = value.status === 'EXPIRED' || (value.status === 'PENDING' && msLeft <= 0);
  const handled = value.status === 'APPROVED' || value.status === 'REFUSED';
  const pending = value.status === 'PENDING' && !expired && !handledElsewhere && outcome === null;

  const decide = async (decision: 'approve' | 'refuse', grant?: string) => {
    const fingerprint = `${challengeId}|${decision}|${grant ?? ''}`;
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setStepUp(false);
    setBusy(decision);
    setProblem(null);
    const result = await decideChallenge(
      client,
      lang,
      challengeId,
      decision,
      attempt.current.key,
      grant,
    );
    if (!alive.current) return;
    setBusy(null);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else if (result.status === 409) {
        // Expired or already decided: show what the server now holds.
        setHandledElsewhere(true);
        void challenge.reload();
      } else if (result.code === 'step_up_required') setStepUp(true);
      else setProblem(result.messageKey);
      return;
    }
    attempt.current = null;
    setOutcome(decision === 'approve' ? 'approved' : 'declined');
  };

  return (
    <Screen>
      <Text variant="title-l">{t('cards.approve.title')}</Text>

      <Panel testID="approve-details">
        <Fact
          testID="approve-merchant"
          label={t('cards.approve.merchant')}
          value={value.merchant_name}
        />
        <Fact
          testID="approve-amount"
          label={t('cards.approve.amount')}
          value={formatMoney(value.amount_minor, value.currency, lang)}
        />
        {pending ? (
          <Fact
            testID="approve-time-left"
            label={t('cards.approve.timeLeft')}
            value={clock(msLeft / 1000)}
          />
        ) : null}
      </Panel>

      {outcome ? (
        <Panel testID="approve-outcome">
          <StatusChip
            label={t(
              outcome === 'approved'
                ? 'cards.approve.done.approved'
                : 'cards.approve.done.declined',
            )}
            tone={outcome === 'approved' ? 'success' : 'neutral'}
            glyph={outcome === 'approved' ? '✓' : '✕'}
          />
          <Text>
            {t(
              outcome === 'approved'
                ? 'cards.approve.done.approvedBody'
                : 'cards.approve.done.declinedBody',
            )}
          </Text>
        </Panel>
      ) : null}

      {!outcome && expired ? (
        <Panel testID="approve-expired">
          <StatusChip label={t('cards.approve.state.expired')} tone="neutral" glyph="○" />
          <Text>{t('cards.approve.expiredBody')}</Text>
        </Panel>
      ) : null}

      {!outcome && !expired && (handled || handledElsewhere) ? (
        <Panel testID="approve-handled">
          <StatusChip
            label={t(
              value.status === 'APPROVED'
                ? 'cards.approve.state.approved'
                : value.status === 'REFUSED'
                  ? 'cards.approve.state.refused'
                  : 'cards.approve.state.handled',
            )}
            tone="neutral"
            glyph="✓"
          />
          <Text>{t('cards.approve.handledBody')}</Text>
        </Panel>
      ) : null}

      {stepUp ? (
        <StepUpSheet
          purpose="card_3ds"
          onGranted={(grant) => void decide('approve', grant)}
          onCancel={() => setStepUp(false)}
          {...(signBiometric ? { signBiometric } : {})}
        />
      ) : null}

      {problem ? <Alert testID="approve-problem" text={t(problem)} /> : null}

      {pending ? (
        <>
          <Button
            label={t('cards.approve.action.approve')}
            onPress={() => setStepUp(true)}
            disabled={busy !== null || stepUp}
            loading={busy === 'approve'}
            testID="approve-approve"
          />
          <Button
            label={t('cards.approve.action.decline')}
            variant="secondary"
            onPress={() => void decide('refuse')}
            disabled={busy !== null}
            loading={busy === 'refuse'}
            testID="approve-decline"
          />
          <Text variant="caption" tone="muted">
            {t('cards.approve.silence')}
          </Text>
        </>
      ) : (
        <Button label={t('cards.approve.action.close')} onPress={onDone} testID="approve-close" />
      )}
    </Screen>
  );
}
