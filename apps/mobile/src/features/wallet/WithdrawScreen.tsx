import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDate, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { minimumPayoutMinor, parseAmount } from './amount';
import { useAttemptKey } from './attempt-key';
import { Sheet } from './Sheet';
import { useStepUp, type BiometricVerifier } from './StepUp';
import { Alert, Card, ErrorWithRetry, Loading, Row } from './ui-bits';
import {
  createPayout,
  fetchPayoutAccounts,
  fetchWallet,
  type Currency,
  type PayoutAccount,
  withdrawalsFrozen,
} from './wallet-api';

/** The RIB a payout can go to right now, or why none can. */
export function chooseDestination(
  accounts: readonly PayoutAccount[],
  now: number,
):
  | { kind: 'ready'; account: PayoutAccount }
  | { kind: 'waiting'; account: PayoutAccount; usableFrom: string }
  | { kind: 'pending' }
  | { kind: 'none' } {
  const verified = accounts.filter((a) => a.status === 'VERIFIED');
  const usable = verified.find((a) => a.usable_from === null || Date.parse(a.usable_from) <= now);
  if (usable) return { kind: 'ready', account: usable };
  const waiting = verified[0];
  if (waiting?.usable_from)
    return { kind: 'waiting', account: waiting, usableFrom: waiting.usable_from };
  if (accounts.some((a) => a.status === 'PENDING')) return { kind: 'pending' };
  return { kind: 'none' };
}

/**
 * Withdraw (SC-23): move Available money to the seller's own verified bank account. The
 * seller reviews the amount and destination in a sheet, proves presence (step-up) and
 * confirms. `onDone` receives the payout id so the app can open its receipt;
 * `onAddBank` goes to the bank account screen (SC-08) when there is no verified RIB.
 */
export function WithdrawScreen({
  onDone,
  onAddBank,
  biometric,
}: {
  onDone: (payoutId: string) => void;
  onAddBank: () => void;
  biometric?: BiometricVerifier;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const wallet = useResource(useCallback(() => fetchWallet(client, lang), [client, lang]));
  const accounts = useResource(
    useCallback(() => fetchPayoutAccounts(client, lang), [client, lang]),
  );
  const stepUp = useStepUp(biometric);
  const payoutKey = useAttemptKey();

  const [picked, setPicked] = useState<Currency | null>(null);
  const [text, setText] = useState('');
  const [amountError, setAmountError] = useState<MessageKey | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const retryBoth = () => {
    void wallet.reload();
    void accounts.reload();
  };

  const loading = wallet.state.kind === 'loading' || accounts.state.kind === 'loading';
  const failed =
    wallet.state.kind === 'failed'
      ? wallet.state.messageKey
      : accounts.state.kind === 'failed'
        ? accounts.state.messageKey
        : null;
  const readyWallet = wallet.state.kind === 'ready' ? wallet.state.value : null;
  const readyAccounts = accounts.state.kind === 'ready' ? accounts.state.value : null;

  const currencies = readyWallet?.balances.map((b) => b.currency) ?? [];
  const currency: Currency =
    picked && currencies.includes(picked) ? picked : (currencies[0] ?? 'EUR');
  const available =
    readyWallet?.balances.find((b) => b.currency === currency)?.available_minor ?? 0;
  const minimum = minimumPayoutMinor(currency);
  const frozen = readyWallet ? withdrawalsFrozen(readyWallet.notices) : false;
  const destination = readyAccounts ? chooseDestination(readyAccounts, Date.now()) : null;

  const validate = (): number | null => {
    const parsed = parseAmount(text, currency);
    if (!parsed.ok) {
      setAmountError(
        parsed.reason === 'empty' ? 'wallet.error.amountRequired' : 'wallet.error.amountFormat',
      );
      return null;
    }
    if (parsed.minor < minimum) {
      setAmountError('wallet.error.amountBelowMinimum');
      return null;
    }
    if (parsed.minor > available) {
      setAmountError('wallet.error.amountAboveAvailable');
      return null;
    }
    setAmountError(null);
    return parsed.minor;
  };

  const review = () => {
    setError(null);
    const minor = validate();
    if (minor !== null) setReviewing(minor);
  };

  const confirm = async (account: PayoutAccount, amountMinor: number) => {
    setError(null);
    const grant = await stepUp.ask('wallet_payout');
    if (!grant) return;
    const body = { payout_account_id: account.id, amount_minor: amountMinor, currency };
    setBusy(true);
    const result = await createPayout(client, lang, body, grant, payoutKey.keyFor(body));
    setBusy(false);
    if (result.ok) {
      payoutKey.clear();
      setReviewing(null);
      onDone(result.value.id);
      return;
    }
    if (result.unauthenticated) {
      signOut();
      return;
    }
    if (result.stepUpRequired) stepUp.forget('wallet_payout');
    setError(result.messageKey);
  };

  const canWithdraw = destination?.kind === 'ready' && !frozen;

  return (
    <Screen>
      <Text variant="title-l">{t('wallet.withdraw.title')}</Text>

      {loading && !failed ? <Loading testID="withdraw-loading" text={t('wallet.loading')} /> : null}
      {failed ? (
        <ErrorWithRetry
          text={t(failed)}
          retryLabel={t('wallet.action.retry')}
          onRetry={retryBoth}
          testID="withdraw-error"
          retryTestID="retry-withdraw"
        />
      ) : null}

      {readyWallet && readyAccounts && destination ? (
        <>
          {frozen ? (
            <Alert tone="info" testID="withdraw-frozen" text={t('wallet.notice.withdrawals')} />
          ) : null}

          {currencies.length > 1 ? (
            <ChipTabs
              testID="withdraw-currency"
              accessibilityLabel={t('wallet.withdraw.currency')}
              active={currency}
              onSelect={(key) => {
                setPicked(key as Currency);
                setAmountError(null);
              }}
              items={currencies.map((c) => ({ key: c, label: c }))}
            />
          ) : null}

          <Card testID="withdraw-balance">
            <Row
              label={t('wallet.balance.available')}
              value={formatMoney(available, currency, lang)}
              testID="withdraw-available"
            />
          </Card>

          <Card title={t('wallet.withdraw.destination')} testID="withdraw-destination">
            {destination.kind === 'ready' ? (
              <View style={{ gap: space.s1 }}>
                <Text testID="withdraw-rib">{destination.account.iban_masked}</Text>
                <Text variant="caption" tone="secondary">
                  {destination.account.bank_name}
                </Text>
              </View>
            ) : null}
            {destination.kind === 'waiting' ? (
              <Alert
                tone="info"
                testID="withdraw-waiting"
                text={t('wallet.withdraw.waiting', {
                  date: formatDate(destination.usableFrom, lang),
                })}
              />
            ) : null}
            {destination.kind === 'pending' ? (
              <Alert
                tone="info"
                testID="withdraw-rib-pending"
                text={t('wallet.withdraw.ribPending')}
              />
            ) : null}
            {destination.kind === 'none' ? (
              <View style={{ gap: space.s2 }}>
                <Text testID="withdraw-no-rib">{t('wallet.withdraw.noRib')}</Text>
                <Button
                  label={t('wallet.withdraw.addBank')}
                  variant="secondary"
                  onPress={onAddBank}
                  testID="withdraw-add-bank"
                />
              </View>
            ) : null}
          </Card>

          <TextField
            label={t('wallet.withdraw.amount', { currency })}
            hint={t('wallet.withdraw.minimum', { amount: formatMoney(minimum, currency, lang) })}
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (amountError) {
                const parsed = parseAmount(value, currency);
                if (parsed.ok && parsed.minor >= minimum && parsed.minor <= available)
                  setAmountError(null);
              }
            }}
            onBlur={() => {
              if (text !== '') validate();
            }}
            error={
              amountError
                ? t(amountError, { min: formatMoney(minimum, currency, lang) })
                : undefined
            }
            keyboardType="decimal-pad"
            suffix={currency}
            testID="withdraw-amount"
          />
          <Text variant="caption" tone="muted">
            {t('wallet.withdraw.expected')}
          </Text>
          <Button
            label={t('wallet.action.withdraw')}
            disabled={!canWithdraw}
            onPress={review}
            testID="withdraw-review"
          />
        </>
      ) : null}

      {reviewing !== null && destination?.kind === 'ready' && !stepUp.active ? (
        <Sheet
          title={t('wallet.withdraw.confirm.title')}
          closeLabel={t('wallet.action.cancel')}
          onClose={() => {
            setReviewing(null);
            setError(null);
          }}
          testID="withdraw-sheet"
        >
          {error ? <Alert text={t(error)} testID="withdraw-sheet-error" /> : null}
          <Row
            label={t('wallet.withdraw.confirm.amount')}
            value={formatMoney(reviewing, currency, lang)}
            testID="withdraw-confirm-amount"
          />
          <Row
            label={t('wallet.withdraw.destination')}
            value={destination.account.iban_masked}
            testID="withdraw-confirm-rib"
          />
          <Text variant="caption" tone="muted">
            {t('wallet.withdraw.expected')}
          </Text>
          <Button
            label={t('wallet.withdraw.confirm.action')}
            loading={busy}
            onPress={() => void confirm(destination.account, reviewing)}
            testID="withdraw-confirm"
          />
        </Sheet>
      ) : null}
      {stepUp.sheet}
    </Screen>
  );
}
