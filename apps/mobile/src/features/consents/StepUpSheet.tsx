import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { Alert, Loading } from '../passport/ui';
import {
  startStepUp,
  verifyStepUp,
  type StepUpChallenge,
  type StepUpPurpose,
} from './consents-api';

type State =
  | { kind: 'starting' }
  | { kind: 'ready'; challenge: StepUpChallenge }
  | { kind: 'failed'; messageKey: MessageKey };

/**
 * Step-up with the 6-digit code sent to the seller's phone. The grant it returns goes in
 * `X-Step-Up-Grant`. No biometric package is installed, so a challenge that offers only
 * biometric ends with a clear message and nothing is shared.
 */
export function StepUpSheet({
  purpose,
  onGranted,
  onCancel,
}: {
  purpose: StepUpPurpose;
  onGranted: (grant: string) => void;
  onCancel: () => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [state, setState] = useState<State>({ kind: 'starting' });
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<MessageKey | null>(null);
  const [verifying, setVerifying] = useState(false);
  const generation = useRef(0);
  // A retry of the same code reuses the key; a new challenge or a new code gets a new one.
  const verifyAttempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const start = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'starting' });
    setCode('');
    setCodeError(null);
    const result = await startStepUp(client, lang, purpose, newIdempotencyKey());
    if (mine !== generation.current) return;
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setState({ kind: 'failed', messageKey: result.messageKey });
      return;
    }
    if (!result.value.methods.includes('otp')) {
      setState({ kind: 'failed', messageKey: 'passport.stepUp.error.noOtp' });
      return;
    }
    setState({ kind: 'ready', challenge: result.value });
  }, [client, lang, purpose, signOut]);

  useEffect(() => {
    void start();
    return () => {
      generation.current++;
    };
  }, [start]);

  const verify = async (challenge: StepUpChallenge) => {
    const proof = code.trim();
    if (!/^\d{6}$/.test(proof)) {
      setCodeError('passport.stepUp.error.codeInvalid');
      return;
    }
    const fingerprint = `${challenge.challenge_id}:${proof}`;
    if (verifyAttempt.current?.fingerprint !== fingerprint) {
      verifyAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setVerifying(true);
    setCodeError(null);
    const result = await verifyStepUp(
      client,
      lang,
      { challenge_id: challenge.challenge_id, proof },
      verifyAttempt.current.key,
    );
    setVerifying(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setCodeError(result.messageKey);
      return;
    }
    onGranted(result.value);
  };

  return (
    <View
      testID="step-up"
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: color.actionPrimary,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{t('passport.stepUp.title')}</Text>

      {state.kind === 'starting' ? (
        <Loading testID="step-up-starting" text={t('passport.stepUp.starting')} />
      ) : null}

      {state.kind === 'failed' ? (
        <>
          <Alert testID="step-up-error" text={t(state.messageKey)} />
          {state.messageKey !== 'passport.stepUp.error.noOtp' ? (
            <Button
              label={t('passport.common.retry')}
              variant="secondary"
              onPress={() => void start()}
              testID="step-up-retry"
            />
          ) : null}
        </>
      ) : null}

      {state.kind === 'ready' ? (
        <>
          <Text tone="secondary">
            {state.challenge.otp_destination_masked
              ? t('passport.stepUp.body', { destination: state.challenge.otp_destination_masked })
              : t('passport.stepUp.bodyNoDestination')}
          </Text>
          <TextField
            label={t('passport.stepUp.field')}
            value={code}
            onChangeText={(text) => {
              setCode(text.replace(/\D/g, '').slice(0, 6));
              // Clears as soon as the value is valid again.
              if (codeError) setCodeError(null);
            }}
            error={codeError ? t(codeError) : undefined}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            maxLength={6}
            testID="step-up-code"
          />
          <Button
            label={t('passport.stepUp.action.verify')}
            onPress={() => void verify(state.challenge)}
            loading={verifying}
            testID="step-up-verify"
          />
          <Button
            label={t('passport.stepUp.action.resend')}
            variant="quiet"
            onPress={() => void start()}
            testID="step-up-resend"
          />
        </>
      ) : null}

      <Button
        label={t('passport.stepUp.action.cancel')}
        variant="secondary"
        onPress={onCancel}
        testID="step-up-cancel"
      />
    </View>
  );
}
