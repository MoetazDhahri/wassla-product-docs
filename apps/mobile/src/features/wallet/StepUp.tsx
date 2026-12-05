import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { useAttemptKey } from './attempt-key';
import { Sheet } from './Sheet';
import { Alert, Loading } from './ui-bits';
import { startStepUp, verifyStepUp, type StepUpChallenge, type StepUpPurpose } from './wallet-api';

/**
 * Asks the phone's biometric to sign the challenge and returns the proof, or null when the
 * seller cancels or the phone cannot do it. No biometric package is installed yet, so the
 * default is absent and the sheet offers the code only.
 */
export type BiometricVerifier = (challengeId: string) => Promise<string | null>;

interface Pending {
  purpose: StepUpPurpose;
  resolve: (grant: string | null) => void;
}

/**
 * Step-up for a sensitive money action. `ask(purpose)` resolves with a grant, or null when
 * the seller closes the sheet. A grant is reused for its purpose until it expires
 * (5 minutes), so retrying the same action does not ask again. `forget(purpose)` drops it
 * after the server says it is no longer good. Render `sheet` once in the screen.
 */
export function useStepUp(biometric?: BiometricVerifier) {
  const [pending, setPending] = useState<Pending | null>(null);
  const grants = useRef(new Map<StepUpPurpose, { grant: string; expiresAt: number }>());

  const ask = useCallback((purpose: StepUpPurpose): Promise<string | null> => {
    const cached = grants.current.get(purpose);
    if (cached && cached.expiresAt - 5000 > Date.now()) return Promise.resolve(cached.grant);
    return new Promise((resolve) => setPending({ purpose, resolve }));
  }, []);

  const forget = useCallback((purpose: StepUpPurpose) => {
    grants.current.delete(purpose);
  }, []);

  const finish = (grant: { grant: string; expiresAt: string } | null) => {
    if (!pending) return;
    if (grant) {
      grants.current.set(pending.purpose, {
        grant: grant.grant,
        expiresAt: new Date(grant.expiresAt).getTime(),
      });
    }
    const { resolve } = pending;
    setPending(null);
    resolve(grant ? grant.grant : null);
  };

  const sheet: ReactNode = pending ? (
    <StepUpSheet
      purpose={pending.purpose}
      {...(biometric ? { biometric } : {})}
      onGranted={finish}
      onCancel={() => finish(null)}
    />
  ) : null;

  return { ask, forget, sheet, active: pending !== null };
}

type ChallengeState =
  | { kind: 'loading' }
  | { kind: 'ready'; challenge: StepUpChallenge }
  | { kind: 'failed'; messageKey: MessageKey };

/** The step-up sheet: biometric when the phone offers it, otherwise the 6-digit code. */
export function StepUpSheet({
  purpose,
  biometric,
  onGranted,
  onCancel,
}: {
  purpose: StepUpPurpose;
  biometric?: BiometricVerifier;
  onGranted: (grant: { grant: string; expiresAt: string }) => void;
  onCancel: () => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [state, setState] = useState<ChallengeState>({ kind: 'loading' });
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<MessageKey | null>(null);
  const challengeKey = useAttemptKey();
  const verifyKey = useAttemptKey();
  const generation = useRef(0);
  // "Send a new code" is a new payload, so it gets a new challenge key.
  const round = useRef(0);

  const begin = useCallback(
    async (again = false) => {
      const mine = ++generation.current;
      if (again) round.current++;
      setState({ kind: 'loading' });
      setCode('');
      setVerifyError(null);
      const result = await startStepUp(
        client,
        lang,
        purpose,
        challengeKey.keyFor({ purpose, round: round.current }),
      );
      if (mine !== generation.current) return;
      if (result.ok) {
        setState({ kind: 'ready', challenge: result.value });
      } else if (result.unauthenticated) {
        signOut();
      } else {
        setState({ kind: 'failed', messageKey: result.messageKey });
      }
    },
    // The key helpers keep their state in refs; only these inputs restart the challenge.
    [client, lang, purpose, signOut],
  );

  useEffect(() => {
    void begin();
    return () => {
      generation.current++;
    };
  }, [begin]);

  const send = async (challenge: StepUpChallenge, method: 'biometric' | 'otp', proof: string) => {
    const body = { challenge_id: challenge.challenge_id, method, proof };
    setBusy(true);
    setVerifyError(null);
    const result = await verifyStepUp(client, lang, body, verifyKey.keyFor(body));
    setBusy(false);
    if (result.ok) {
      verifyKey.clear();
      onGranted({ grant: result.value.grant, expiresAt: result.value.expires_at });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setVerifyError(result.messageKey);
    }
  };

  const validateCode = (): boolean => {
    if (!/^\d{6}$/.test(code.trim())) {
      setCodeError('wallet.stepUp.error.codeFormat');
      return false;
    }
    setCodeError(null);
    return true;
  };

  const useBiometric = async (challenge: StepUpChallenge) => {
    if (!biometric) return;
    const proof = await biometric(challenge.challenge_id);
    if (proof) await send(challenge, 'biometric', proof);
  };

  const challenge = state.kind === 'ready' ? state.challenge : null;
  const canBiometric = challenge !== null && challenge.methods.includes('biometric') && !!biometric;
  const canOtp = challenge !== null && challenge.methods.includes('otp');

  return (
    <Sheet
      title={t('wallet.stepUp.title')}
      closeLabel={t('wallet.stepUp.cancel')}
      onClose={onCancel}
      testID="step-up-sheet"
    >
      <Text tone="secondary">{t('wallet.stepUp.intro')}</Text>
      {state.kind === 'loading' ? (
        <Loading testID="step-up-loading" text={t('wallet.stepUp.loading')} />
      ) : null}
      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert text={t(state.messageKey)} testID="step-up-error" />
          <Button
            label={t('wallet.action.retry')}
            variant="secondary"
            onPress={() => void begin()}
            testID="step-up-retry"
          />
        </View>
      ) : null}
      {challenge ? (
        <View style={{ gap: space.s3 }}>
          {canBiometric ? (
            <Button
              label={t('wallet.stepUp.useBiometric')}
              variant="secondary"
              disabled={busy}
              onPress={() => void useBiometric(challenge)}
              testID="step-up-biometric"
            />
          ) : null}
          {canOtp ? (
            <>
              {challenge.otp_destination_masked ? (
                <Text tone="secondary" testID="step-up-destination">
                  {t('wallet.stepUp.codeSentTo', { phone: challenge.otp_destination_masked })}
                </Text>
              ) : null}
              <TextField
                label={t('wallet.stepUp.codeLabel')}
                value={code}
                onChangeText={(text) => {
                  setCode(text);
                  if (codeError && /^\d{6}$/.test(text.trim())) setCodeError(null);
                }}
                onBlur={() => {
                  if (code !== '') validateCode();
                }}
                error={codeError ? t(codeError) : undefined}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                maxLength={6}
                testID="step-up-code"
              />
              <Button
                label={t('wallet.stepUp.confirm')}
                loading={busy}
                onPress={() => {
                  if (validateCode()) void send(challenge, 'otp', code.trim());
                }}
                testID="step-up-confirm"
              />
              <Button
                label={t('wallet.stepUp.newCode')}
                variant="quiet"
                disabled={busy}
                onPress={() => void begin(true)}
                testID="step-up-new-code"
              />
            </>
          ) : null}
          {verifyError ? <Alert text={t(verifyError)} testID="step-up-verify-error" /> : null}
        </View>
      ) : null}
    </Sheet>
  );
}
