import { useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, TextField, color, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDate, formatMoney } from '../../lib/money-input';
import { parseAmount } from './amount';
import { useAttemptKey } from './attempt-key';
import { defaultCopyText, defaultShareText, type CopyText, type ShareText } from './share-text';
import { useStepUp, type BiometricVerifier } from './StepUp';
import { Alert, Card, Fact, Loading } from './ui-bits';
import { createTopup, fetchTopup, type Currency, type Topup } from './wallet-api';

const CURRENCIES: Currency[] = ['EUR', 'TND'];

const STATUS: Record<
  Topup['status'],
  { tone: 'success' | 'warning' | 'neutral'; glyph: string; key: MessageKey }
> = {
  AWAITING_TRANSFER: { tone: 'warning', glyph: '◷', key: 'wallet.topup.status.AWAITING_TRANSFER' },
  RECEIVED: { tone: 'success', glyph: '✓', key: 'wallet.topup.status.RECEIVED' },
  EXPIRED: { tone: 'neutral', glyph: '✕', key: 'wallet.topup.status.EXPIRED' },
  RETURNED: { tone: 'neutral', glyph: '↺', key: 'wallet.topup.status.RETURNED' },
};

/**
 * Top up (SC-24): add money by bank transfer. Locked below level L2 (BR-WAL-07). In the
 * sandbox, `sandbox` plus `onSimulateTransfer` show a button labelled as a simulation.
 */
export function TopUpScreen({
  onVerify,
  sandbox = false,
  onSimulateTransfer,
  copyText = defaultCopyText,
  shareText = defaultShareText,
  biometric,
}: {
  onVerify?: () => void;
  sandbox?: boolean;
  onSimulateTransfer?: (topup: Topup) => Promise<void>;
  copyText?: CopyText;
  shareText?: ShareText;
  biometric?: BiometricVerifier;
}) {
  const client = useApi();
  const { session, signOut } = useSession();
  const { t, lang } = useI18n();
  const stepUp = useStepUp(biometric);
  const topupKey = useAttemptKey();
  const level = session?.seller.kyc_level ?? 'L0';
  const locked = level === 'L0' || level === 'L1';

  const [currency, setCurrency] = useState<Currency>('EUR');
  const [text, setText] = useState('');
  const [amountError, setAmountError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [topup, setTopup] = useState<Topup | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<MessageKey | null>(null);

  const expected = (): number | null | 'invalid' => {
    if (text.trim() === '') return null;
    const parsed = parseAmount(text, currency);
    return parsed.ok && parsed.minor > 0 ? parsed.minor : 'invalid';
  };

  const submit = async () => {
    setError(null);
    const amount = expected();
    if (amount === 'invalid') {
      setAmountError('wallet.error.amountFormat');
      return;
    }
    setAmountError(null);
    const grant = await stepUp.ask('wallet_topup');
    if (!grant) return;
    const body = { currency, ...(amount !== null ? { expected_amount_minor: amount } : {}) };
    setBusy(true);
    const result = await createTopup(client, lang, body, grant, topupKey.keyFor(body));
    setBusy(false);
    if (result.ok) {
      topupKey.clear();
      setTopup(result.value);
      return;
    }
    if (result.unauthenticated) {
      signOut();
      return;
    }
    if (result.stepUpRequired) stepUp.forget('wallet_topup');
    setError(result.messageKey);
  };

  const refresh = async (current: Topup) => {
    setChecking(true);
    setNote(null);
    const result = await fetchTopup(client, lang, current.id);
    setChecking(false);
    if (result.ok) setTopup(result.value);
    else if (result.unauthenticated) signOut();
    else setNote(result.messageKey);
  };

  const copy = async (value: string, field: string) => {
    const ok = await copyText(value);
    setNote(ok ? (`wallet.topup.copied.${field}` as MessageKey) : 'wallet.topup.copyFailed');
  };

  const instructionsText = (current: Topup): string =>
    t('wallet.topup.shareText', {
      name: current.instructions.beneficiary_name,
      bank: current.instructions.bank_name,
      iban: current.instructions.iban,
      bic: current.instructions.bic,
      reference: current.instructions.reference,
    });

  return (
    <Screen>
      <Text variant="title-l">{t('wallet.topup.title')}</Text>

      {locked ? (
        <Card testID="topup-locked">
          <Text variant="heading">{t('wallet.topup.locked.title')}</Text>
          <Text tone="secondary">{t('wallet.topup.locked.body')}</Text>
          {onVerify ? (
            <Button label={t('wallet.verify.action')} onPress={onVerify} testID="topup-verify" />
          ) : null}
        </Card>
      ) : null}

      {!locked && !topup ? (
        <View style={{ gap: space.s3 }}>
          <Text tone="secondary">{t('wallet.topup.intro')}</Text>
          {error ? <Alert text={t(error)} testID="topup-error" /> : null}
          <ChipTabs
            testID="topup-currency"
            accessibilityLabel={t('wallet.topup.currency')}
            active={currency}
            onSelect={(key) => {
              setCurrency(key as Currency);
              setAmountError(null);
            }}
            items={CURRENCIES.map((c) => ({ key: c, label: c }))}
          />
          <TextField
            label={t('wallet.topup.expected', { currency })}
            hint={t('wallet.topup.expected.hint')}
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (amountError && (value.trim() === '' || parseAmount(value, currency).ok)) {
                setAmountError(null);
              }
            }}
            onBlur={() => {
              if (expected() === 'invalid') setAmountError('wallet.error.amountFormat');
            }}
            error={amountError ? t(amountError) : undefined}
            keyboardType="decimal-pad"
            suffix={currency}
            testID="topup-amount"
          />
          <Button
            label={t('wallet.topup.getDetails')}
            loading={busy}
            disabled={stepUp.active}
            onPress={() => void submit()}
            testID="topup-submit"
          />
        </View>
      ) : null}

      {topup ? (
        <View style={{ gap: space.s3 }} testID="topup-instructions">
          <StatusChip
            label={t(STATUS[topup.status]?.key ?? 'wallet.topup.status.AWAITING_TRANSFER')}
            tone={STATUS[topup.status]?.tone ?? 'neutral'}
            glyph={STATUS[topup.status]?.glyph ?? '○'}
            testID="topup-status"
          />
          <Alert tone="info" text={t('wallet.topup.ownName')} testID="topup-own-name" />
          <Card title={t('wallet.topup.details')}>
            <Fact
              label={t('wallet.topup.beneficiary')}
              value={topup.instructions.beneficiary_name}
            />
            <Fact label={t('wallet.topup.bank')} value={topup.instructions.bank_name} />
            <Fact
              label={t('wallet.topup.iban')}
              value={topup.instructions.iban}
              testID="topup-iban"
            />
            <Button
              label={t('wallet.topup.copyAccount')}
              variant="secondary"
              onPress={() => void copy(topup.instructions.iban, 'account')}
              testID="topup-copy-account"
            />
            <Fact label={t('wallet.topup.bic')} value={topup.instructions.bic} />
            <Fact
              label={t('wallet.topup.reference')}
              value={topup.instructions.reference}
              testID="topup-reference"
            />
            <Text variant="caption" tone="muted">
              {t('wallet.topup.referenceHint')}
            </Text>
            <Button
              label={t('wallet.topup.copyReference')}
              variant="secondary"
              onPress={() => void copy(topup.instructions.reference, 'reference')}
              testID="topup-copy-reference"
            />
          </Card>
          {topup.expected_amount_minor !== null ? (
            <Fact
              label={t('wallet.topup.expectedAmount')}
              value={formatMoney(topup.expected_amount_minor, topup.currency, lang)}
            />
          ) : null}
          {topup.received_amount_minor !== null ? (
            <Fact
              label={t('wallet.topup.receivedAmount')}
              value={formatMoney(topup.received_amount_minor, topup.currency, lang)}
              testID="topup-received"
            />
          ) : null}
          <Text variant="caption" tone="muted">
            {t('wallet.topup.expires', { date: formatDate(topup.expires_at, lang) })}
          </Text>
          {note ? (
            <View accessibilityRole="alert">
              <Text
                tone={
                  note === 'wallet.topup.copyFailed' || note.includes('error')
                    ? 'danger'
                    : 'secondary'
                }
                testID="topup-note"
              >
                {t(note)}
              </Text>
            </View>
          ) : null}
          {checking ? <Loading text={t('wallet.topup.checking')} testID="topup-checking" /> : null}
          <View style={{ gap: space.s2 }}>
            <Button
              label={t('wallet.topup.share')}
              variant="secondary"
              onPress={() =>
                void shareText(instructionsText(topup)).then((ok) =>
                  setNote(ok ? null : 'wallet.topup.shareFailed'),
                )
              }
              testID="topup-share"
            />
            <Button
              label={t('wallet.topup.checkStatus')}
              variant="secondary"
              loading={checking}
              onPress={() => void refresh(topup)}
              testID="topup-check"
            />
            {sandbox && onSimulateTransfer ? (
              <View style={{ gap: space.s1 }}>
                <Text variant="caption" style={{ color: color.simulation }}>
                  {t('wallet.topup.simulation')}
                </Text>
                <Button
                  label={t('wallet.topup.simulate')}
                  variant="secondary"
                  onPress={() => void onSimulateTransfer(topup).then(() => refresh(topup))}
                  testID="topup-simulate"
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {stepUp.sheet}
    </Screen>
  );
}
