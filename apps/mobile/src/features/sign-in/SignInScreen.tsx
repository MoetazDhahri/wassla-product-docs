import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { Identifier } from '../../components/Identifier';
import { useI18n } from '../../i18n/I18nProvider';
import { SimulationNotice } from '../../components/SimulationBanner';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { normalizeCode, normalizePhone } from './phone';
import { requestOtp, verifyOtp, type OtpChallenge } from './submit';

type Step = { kind: 'phone' } | { kind: 'code'; phone: string; challenge: OtpChallenge };

/** Counts down once per second; stops at zero. */
function useCountdown(start: number, resetKey: unknown): number {
  const [tick, setTick] = useState({ key: resetKey, left: start });
  useEffect(() => {
    setTick({ key: resetKey, left: start });
    if (start <= 0) return undefined;
    const timer = setInterval(
      () => setTick((current) => ({ ...current, left: Math.max(0, current.left - 1) })),
      1000,
    );
    return () => clearInterval(timer);
  }, [start, resetKey]);
  // A new challenge shows its full wait in the same render, so resend is never
  // available for a frame before the countdown starts.
  return tick.key === resetKey ? tick.left : start;
}

/** Sign in with a mobile number and a 6-digit code (POST /v1/auth/otp/*). */
export function SignInScreen() {
  const client = useApi();
  const { signIn } = useSession();
  const { t, lang } = useI18n();
  const [step, setStep] = useState<Step>({ kind: 'phone' });
  const [phoneText, setPhoneText] = useState('');
  const [codeText, setCodeText] = useState('');
  const [fieldError, setFieldError] = useState<MessageKey | null>(null);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per number and one per code: a retry after a lost response reuses it.
  const requestKey = useRef<{ phone: string; key: string } | null>(null);
  const verifyKey = useRef<{ code: string; challengeId: string; key: string } | null>(null);

  const resendIn = useCountdown(
    step.kind === 'code' ? step.challenge.resend_after_seconds : 0,
    step.kind === 'code' ? step.challenge.challenge_id : null,
  );

  const send = async (phone: string) => {
    if (requestKey.current?.phone !== phone) {
      requestKey.current = { phone, key: newIdempotencyKey() };
    }
    setBusy(true);
    setFailure(null);
    const result = await requestOtp(client, phone, requestKey.current.key, lang);
    setBusy(false);
    if (!result.ok) {
      setFailure(result.messageKey);
      return;
    }
    // A fresh challenge needs a fresh request key next time.
    requestKey.current = null;
    verifyKey.current = null;
    setCodeText('');
    setStep({ kind: 'code', phone, challenge: result.challenge });
  };

  const submitPhone = () => {
    const phone = normalizePhone(phoneText);
    if (!phone.ok) {
      setFieldError('signIn.error.phoneInvalid');
      return;
    }
    void send(phone.e164);
  };

  const submitCode = async () => {
    if (step.kind !== 'code') return;
    const code = normalizeCode(codeText);
    if (code === null) {
      setFieldError('signIn.error.codeInvalid');
      return;
    }
    const challengeId = step.challenge.challenge_id;
    if (verifyKey.current?.code !== code || verifyKey.current.challengeId !== challengeId) {
      verifyKey.current = { code, challengeId, key: newIdempotencyKey() };
    }
    setBusy(true);
    setFailure(null);
    const result = await verifyOtp(client, challengeId, code, verifyKey.current.key, lang);
    if (result.ok) {
      signIn(result.tokens);
      return;
    }
    setBusy(false);
    setFailure(result.messageKey);
  };

  const showFailure = failure ? (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        backgroundColor: color.dangerBackground,
      }}
    >
      <Text tone="danger" testID="sign-in-error">
        {t(failure)}
      </Text>
    </View>
  ) : null;

  if (step.kind === 'phone') {
    return (
      <Screen>
        <SimulationNotice />
        <Text variant="title-l">{t('signIn.title')}</Text>
        <Text tone="secondary">{t('signIn.phone.intro')}</Text>
        <TextField
          label={t('signIn.field.phone')}
          hint={t('signIn.field.phone.hint')}
          value={phoneText}
          onChangeText={(text) => {
            setPhoneText(text);
            setFieldError(null);
          }}
          onBlur={() => {
            if (phoneText !== '' && !normalizePhone(phoneText).ok) {
              setFieldError('signIn.error.phoneInvalid');
            }
          }}
          error={fieldError ? t(fieldError) : undefined}
          keyboardType="phone-pad"
          autoComplete="tel"
          testID="field-phone"
        />
        {showFailure}
        <Button
          label={t('signIn.action.sendCode')}
          onPress={submitPhone}
          loading={busy}
          testID="send-code"
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <SimulationNotice />
      <Text variant="title-l">{t('signIn.title')}</Text>
      <Text tone="secondary" testID="code-intro">
        {`${t('signIn.code.intro')} `}
        <Identifier>{step.phone}</Identifier>
        {t('signIn.code.intro.end')}
      </Text>
      <TextField
        label={t('signIn.field.code')}
        value={codeText}
        onChangeText={(text) => {
          setCodeText(text);
          setFieldError(null);
        }}
        onBlur={() => {
          if (codeText !== '' && normalizeCode(codeText) === null) {
            setFieldError('signIn.error.codeInvalid');
          }
        }}
        error={fieldError ? t(fieldError) : undefined}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        maxLength={8}
        testID="field-code"
      />
      {showFailure}
      <Button
        label={t('signIn.action.verify')}
        onPress={() => void submitCode()}
        loading={busy}
        testID="verify-code"
      />
      <Button
        label={
          resendIn > 0 ? t('signIn.resendIn', { seconds: resendIn }) : t('signIn.action.resend')
        }
        variant="secondary"
        disabled={resendIn > 0 || busy}
        onPress={() => void send(step.phone)}
        testID="resend-code"
      />
      <Button
        label={t('signIn.action.changePhone')}
        variant="quiet"
        onPress={() => {
          setStep({ kind: 'phone' });
          setFailure(null);
          setFieldError(null);
        }}
        testID="change-phone"
      />
    </Screen>
  );
}
