import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import type { ApiFailure } from './api-result';
import { Alert, Loading } from './bits';
import { startStepUp, verifyStepUp, type StepUpChallenge, type StepUpPurpose } from './card-api';

/**
 * Signs a step-up challenge with the device's biometrics and returns the proof, or null when the
 * seller cancels. There is no biometric package yet, so screens pass nothing and the sheet offers
 * the SMS code only.
 */
export type BiometricSigner = (challenge: StepUpChallenge) => Promise<string | null>;

type Phase =
  | { kind: 'starting' }
  | { kind: 'ready'; challenge: StepUpChallenge }
  | { kind: 'failed'; messageKey: MessageKey };

const TITLE: Partial<Record<StepUpPurpose, MessageKey>> = {
  card_issue: 'cards.stepUp.purpose.card_issue',
  card_secret: 'cards.stepUp.purpose.card_secret',
  card_3ds: 'cards.stepUp.purpose.card_3ds',
  assistant_confirm: 'cards.stepUp.purpose.assistant_confirm',
};

/**
 * The step-up sheet (biometric or OTP): proves the seller is present before a sensitive action,
 * then hands back a 5-minute grant for `onGranted`. The code the seller types is held only until
 * it is sent, and never logged.
 */
export function StepUpSheet({
  purpose,
  onGranted,
  onCancel,
  signBiometric,
}: {
  purpose: StepUpPurpose;
  onGranted: (grant: string) => void;
  onCancel: () => void;
  signBiometric?: BiometricSigner;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' });
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const startKey = useRef(newIdempotencyKey());
  const verifyAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const start = useCallback(async () => {
    setPhase({ kind: 'starting' });
    const result = await startStepUp(client, lang, purpose, startKey.current);
    if (!alive.current) return;
    if (result.ok) setPhase({ kind: 'ready', challenge: result.value });
    else if (result.unauthenticated) signOut();
    else setPhase({ kind: 'failed', messageKey: result.messageKey });
  }, [client, lang, purpose, signOut]);

  useEffect(() => {
    void start();
  }, [start]);

  const fail = (failure: ApiFailure) => {
    if (failure.unauthenticated) {
      signOut();
      return;
    }
    setProblem(failure.code === 'otp_invalid' ? 'cards.stepUp.error.otpWrong' : failure.messageKey);
  };

  const verify = async (challenge: StepUpChallenge, method: 'otp' | 'biometric', proof: string) => {
    const fingerprint = `${challenge.challenge_id}|${method}|${proof}`;
    if (verifyAttempt.current?.fingerprint !== fingerprint) {
      verifyAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setProblem(null);
    const result = await verifyStepUp(
      client,
      lang,
      { challengeId: challenge.challenge_id, method, proof },
      verifyAttempt.current.key,
    );
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) {
      fail(result);
      return;
    }
    verifyAttempt.current = null;
    setCode('');
    onGranted(result.value.grant);
  };

  const checkCode = (value: string): MessageKey | null =>
    /^\d{6}$/.test(value) ? null : 'cards.stepUp.error.codeInvalid';

  const submitCode = (challenge: StepUpChallenge) => {
    const invalid = checkCode(code);
    setCodeError(invalid);
    if (invalid) return;
    void verify(challenge, 'otp', code);
  };

  const useBiometric = async (challenge: StepUpChallenge) => {
    if (!signBiometric) return;
    setProblem(null);
    const proof = await signBiometric(challenge);
    if (!alive.current || proof === null) return;
    await verify(challenge, 'biometric', proof);
  };

  return (
    <View
      testID="step-up-sheet"
      accessibilityViewIsModal
      accessibilityLabel={t(TITLE[purpose] ?? 'cards.stepUp.purpose.generic')}
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: color.actionPrimary,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{t(TITLE[purpose] ?? 'cards.stepUp.purpose.generic')}</Text>

      {phase.kind === 'starting' ? (
        <Loading testID="step-up-loading" text={t('cards.stepUp.starting')} />
      ) : null}

      {phase.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="step-up-error" text={t(phase.messageKey)} />
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void start()}
            testID="step-up-retry"
          />
        </View>
      ) : null}

      {phase.kind === 'ready' ? (
        <>
          {phase.challenge.methods.includes('otp') ? (
            <View style={{ gap: space.s3 }}>
              <Text tone="secondary">
                {t('cards.stepUp.otp.sent', {
                  phone: phase.challenge.otp_destination_masked ?? '',
                })}
              </Text>
              <TextField
                label={t('cards.stepUp.otp.label')}
                value={code}
                onChangeText={(value) => {
                  const digits = value.replace(/\D/g, '').slice(0, 6);
                  setCode(digits);
                  // Blur-first: an error clears as soon as the value is valid.
                  if (codeError && checkCode(digits) === null) setCodeError(null);
                }}
                onBlur={() => setCodeError(code === '' ? null : checkCode(code))}
                error={codeError ? t(codeError) : undefined}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                maxLength={6}
                testID="step-up-code"
              />
              <Button
                label={t('cards.stepUp.action.verify')}
                onPress={() => submitCode(phase.challenge)}
                loading={busy}
                testID="step-up-verify"
              />
            </View>
          ) : null}

          {phase.challenge.methods.includes('biometric') && signBiometric ? (
            <Button
              label={t('cards.stepUp.action.biometric')}
              variant="secondary"
              onPress={() => void useBiometric(phase.challenge)}
              disabled={busy}
              testID="step-up-biometric"
            />
          ) : null}

          {!phase.challenge.methods.includes('otp') && !signBiometric ? (
            <Text tone="secondary" testID="step-up-no-method">
              {t('cards.stepUp.noMethod')}
            </Text>
          ) : null}
        </>
      ) : null}

      {problem ? <Alert testID="step-up-problem" text={t(problem)} /> : null}

      <Button
        label={t('cards.stepUp.action.cancel')}
        variant="quiet"
        onPress={onCancel}
        testID="step-up-cancel"
      />
    </View>
  );
}
