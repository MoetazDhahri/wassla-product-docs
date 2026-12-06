import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, Text, TextField, Toggle, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { minimumPayoutMinor, minorToInput, parseAmount } from './amount';
import { useAttemptKey } from './attempt-key';
import { useStepUp, type BiometricVerifier } from './StepUp';
import { Alert, Card, ErrorWithRetry, Loading, Row } from './ui-bits';
import { chooseDestination } from './WithdrawScreen';
import {
  fetchPayoutAccounts,
  fetchSellerProfile,
  fetchWallet,
  putAutoPayout,
  saveReceiveCurrency,
  type Currency,
} from './wallet-api';

const CURRENCIES: Currency[] = ['EUR', 'TND'];

/**
 * Payout and currency (SC-46): the verified bank account (masked), the currency the seller
 * receives in, the automatic daily payout with its threshold, and the minimum withdrawal.
 * `onChangeBank` goes to the bank account screen (SC-08); changing the RIB restarts
 * verification there.
 */
export function PayoutSettingsScreen({
  onChangeBank,
  biometric,
}: {
  onChangeBank: () => void;
  biometric?: BiometricVerifier;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const profile = useResource(useCallback(() => fetchSellerProfile(client), [client]));
  const wallet = useResource(useCallback(() => fetchWallet(client, lang), [client, lang]));
  const accounts = useResource(
    useCallback(() => fetchPayoutAccounts(client, lang), [client, lang]),
  );
  const stepUp = useStepUp(biometric);
  const currencyKey = useAttemptKey();
  const autoKey = useAttemptKey();

  const [currency, setCurrency] = useState<Currency | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [thresholdText, setThresholdText] = useState<string | null>(null);
  const [thresholdError, setThresholdError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);

  const failed = [profile.state, wallet.state, accounts.state].find((s) => s.kind === 'failed');
  const loading = [profile.state, wallet.state, accounts.state].some((s) => s.kind === 'loading');
  const ready =
    profile.state.kind === 'ready' &&
    wallet.state.kind === 'ready' &&
    accounts.state.kind === 'ready'
      ? { profile: profile.state.value, wallet: wallet.state.value, accounts: accounts.state.value }
      : null;

  const reloadAll = () => {
    void profile.reload();
    void wallet.reload();
    void accounts.reload();
  };

  const view = ready
    ? (() => {
        const auto = ready.wallet.auto_payout;
        const chosenCurrency = currency ?? ready.profile.currency;
        return {
          auto,
          currency: chosenCurrency,
          enabled: enabled ?? auto.enabled,
          thresholdText: thresholdText ?? minorToInput(auto.threshold_minor, auto.currency),
          destination: chooseDestination(ready.accounts, Date.now()),
        };
      })()
    : null;

  const validateThreshold = (text: string, cur: Currency): number | null => {
    const parsed = parseAmount(text, cur);
    if (!parsed.ok) {
      setThresholdError(
        parsed.reason === 'empty' ? 'wallet.error.amountRequired' : 'wallet.error.amountFormat',
      );
      return null;
    }
    setThresholdError(null);
    return parsed.minor;
  };

  const save = async () => {
    if (!ready || !view) return;
    setError(null);
    setSaved(false);
    const threshold = view.enabled ? validateThreshold(view.thresholdText, view.currency) : null;
    if (view.enabled && threshold === null) return;

    const currencyChanged = view.currency !== ready.profile.currency;
    const auto = ready.wallet.auto_payout;
    const accountId = view.destination.kind === 'ready' ? view.destination.account.id : null;
    const autoChanged =
      view.enabled !== auto.enabled ||
      (view.enabled && (threshold !== auto.threshold_minor || view.currency !== auto.currency));

    if (view.enabled && accountId === null) {
      setError('wallet.payoutSettings.error.needsRib');
      return;
    }
    if (!currencyChanged && !autoChanged) {
      setSaved(true);
      return;
    }

    setBusy(true);
    if (currencyChanged) {
      const result = await saveReceiveCurrency(
        client,
        view.currency,
        currencyKey.keyFor(view.currency),
      );
      if (!result.ok) {
        setBusy(false);
        if (result.unauthenticated) signOut();
        else setError(result.messageKey);
        return;
      }
      currencyKey.clear();
    }
    if (autoChanged && accountId) {
      const grant = await stepUp.ask('wallet_auto_payout');
      if (!grant) {
        setBusy(false);
        return;
      }
      const body = {
        enabled: view.enabled,
        currency: view.currency,
        threshold_minor: threshold ?? auto.threshold_minor,
        payout_account_id: accountId,
      };
      const result = await putAutoPayout(client, lang, body, grant, autoKey.keyFor(body));
      if (!result.ok) {
        setBusy(false);
        if (result.unauthenticated) signOut();
        else {
          if (result.stepUpRequired) stepUp.forget('wallet_auto_payout');
          setError(result.messageKey);
        }
        return;
      }
      autoKey.clear();
    }
    setBusy(false);
    setCurrency(null);
    setEnabled(null);
    setThresholdText(null);
    reloadAll();
    setSaved(true);
  };

  return (
    <Screen>
      <Text variant="title-l">{t('wallet.payoutSettings.title')}</Text>

      {loading && !failed ? (
        <Loading testID="payout-settings-loading" text={t('wallet.loading')} />
      ) : null}
      {failed && failed.kind === 'failed' ? (
        <ErrorWithRetry
          text={t(failed.messageKey)}
          retryLabel={t('wallet.action.retry')}
          onRetry={reloadAll}
          testID="payout-settings-error"
          retryTestID="retry-payout-settings"
        />
      ) : null}

      {ready && view ? (
        <>
          {error ? <Alert text={t(error)} testID="payout-settings-save-error" /> : null}
          {saved ? (
            <View accessibilityRole="alert">
              <Text tone="secondary" testID="payout-settings-saved">
                {t('wallet.payoutSettings.saved')}
              </Text>
            </View>
          ) : null}

          <Card title={t('wallet.payoutSettings.bank')} testID="payout-bank">
            {view.destination.kind === 'ready' || view.destination.kind === 'waiting' ? (
              <View style={{ gap: space.s1 }}>
                <Text testID="payout-rib">{view.destination.account.iban_masked}</Text>
                <Text variant="caption" tone="secondary">
                  {view.destination.account.bank_name}
                </Text>
              </View>
            ) : (
              <Text testID="payout-no-rib">
                {t(
                  view.destination.kind === 'pending'
                    ? 'wallet.withdraw.ribPending'
                    : 'wallet.withdraw.noRib',
                )}
              </Text>
            )}
            <Text variant="caption" tone="muted">
              {t('wallet.payoutSettings.changeBank.note')}
            </Text>
            <Button
              label={t('wallet.payoutSettings.changeBank')}
              variant="secondary"
              onPress={onChangeBank}
              testID="payout-change-bank"
            />
          </Card>

          <Card title={t('wallet.payoutSettings.currency')} testID="payout-currency-card">
            <Text tone="secondary">{t('wallet.payoutSettings.currency.explain')}</Text>
            <ChipTabs
              testID="payout-currency"
              accessibilityLabel={t('wallet.payoutSettings.currency')}
              active={view.currency}
              onSelect={(key) => {
                setCurrency(key as Currency);
                setSaved(false);
                if (thresholdError) setThresholdError(null);
              }}
              items={CURRENCIES.map((c) => ({
                key: c,
                label: t(`wallet.currency.${c}` as MessageKey),
              }))}
            />
            <Row
              label={t('wallet.payoutSettings.minimum')}
              value={formatMoney(minimumPayoutMinor(view.currency), view.currency, lang)}
              testID="payout-minimum"
            />
          </Card>

          <Card title={t('wallet.payoutSettings.auto')} testID="payout-auto-card">
            <Toggle
              label={t('wallet.payoutSettings.auto.toggle')}
              value={view.enabled}
              disabled={view.destination.kind !== 'ready' && !view.enabled}
              onChange={(next) => {
                setEnabled(next);
                setSaved(false);
              }}
              testID="payout-auto-toggle"
            />
            <Text variant="caption" tone="muted">
              {t('wallet.payoutSettings.auto.explain')}
            </Text>
            {view.destination.kind !== 'ready' ? (
              <Text variant="caption" tone="secondary" testID="payout-auto-needs-rib">
                {t('wallet.payoutSettings.error.needsRib')}
              </Text>
            ) : null}
            {view.enabled ? (
              <TextField
                label={t('wallet.payoutSettings.threshold', { currency: view.currency })}
                hint={t('wallet.payoutSettings.threshold.hint')}
                value={view.thresholdText}
                onChangeText={(text) => {
                  setThresholdText(text);
                  setSaved(false);
                  if (thresholdError && parseAmount(text, view.currency).ok)
                    setThresholdError(null);
                }}
                onBlur={() => validateThreshold(view.thresholdText, view.currency)}
                error={thresholdError ? t(thresholdError) : undefined}
                keyboardType="decimal-pad"
                suffix={view.currency}
                testID="payout-threshold"
              />
            ) : null}
          </Card>

          <Button
            label={t('wallet.payoutSettings.save')}
            loading={busy}
            disabled={stepUp.active}
            onPress={() => void save()}
            testID="payout-save"
          />
        </>
      ) : null}
      {stepUp.sheet}
    </Screen>
  );
}
