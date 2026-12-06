import { useCallback, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { Button, Screen, Text, color, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { ConvertSheet } from './ConvertSheet';
import { rememberEntries } from './receipt-cache';
import { useStepUp, type BiometricVerifier } from './StepUp';
import { Alert, Card, ErrorWithRetry, Loading } from './ui-bits';
import { WalletEntryRow } from './WalletEntryRow';
import {
  fetchWallet,
  fetchWalletEntries,
  type WalletBalance,
  type WalletEntry,
  type WalletNotice,
  withdrawalsFrozen,
} from './wallet-api';

const RECENT = 5;

const NOTICE_KEY: Record<WalletNotice['scope'], MessageKey> = {
  withdrawals: 'wallet.notice.withdrawals',
  card_spend: 'wallet.notice.card_spend',
  new_links: 'wallet.notice.new_links',
};

/**
 * Wallet (SC-20): Available as the main figure per currency, what is held and on its way,
 * the money actions, and the latest movements. Entry points that live on other screens
 * (`onOpenCard`, `onVerify`) are props; a missing one hides its button.
 */
export function WalletScreen({
  onWithdraw,
  onTopUp,
  onSeeAll,
  onOpenReceipt,
  onOpenCard,
  onOpenPayoutSettings,
  onVerify,
  biometric,
}: {
  onWithdraw: () => void;
  onTopUp: () => void;
  onSeeAll: () => void;
  onOpenReceipt: (id: string) => void;
  onOpenCard?: () => void;
  onOpenPayoutSettings?: () => void;
  onVerify?: () => void;
  biometric?: BiometricVerifier;
}) {
  const client = useApi();
  const { session } = useSession();
  const { t, lang } = useI18n();
  const wallet = useResource(useCallback(() => fetchWallet(client, lang), [client, lang]));
  const recent = useResource(
    useCallback(async () => {
      const page = await fetchWalletEntries(client, lang, { limit: RECENT });
      if (!page.ok) return page;
      rememberEntries(page.items);
      return { ok: true as const, value: page.items };
    }, [client, lang]),
  );
  const stepUp = useStepUp(biometric);
  const [converting, setConverting] = useState(false);

  const ready = wallet.state.kind === 'ready' ? wallet.state.value : null;
  const frozen = ready ? withdrawalsFrozen(ready.notices) : false;
  const level = session?.seller.kyc_level ?? 'L0';

  return (
    <Screen background={color.actionSubtle}>
      <Text variant="title-l">{t('wallet.title')}</Text>

      {wallet.state.kind === 'loading' ? (
        <Loading testID="wallet-loading" text={t('wallet.loading')} />
      ) : null}
      {wallet.state.kind === 'failed' ? (
        <ErrorWithRetry
          text={t(wallet.state.messageKey)}
          retryLabel={t('wallet.action.retry')}
          onRetry={() => void wallet.reload()}
          testID="wallet-error"
          retryTestID="retry-wallet"
        />
      ) : null}

      {level === 'L0' ? (
        <View style={{ gap: space.s2 }} testID="wallet-verify">
          <Alert tone="info" text={t('wallet.verify.body')} />
          {onVerify ? (
            <Button
              label={t('wallet.verify.action')}
              variant="secondary"
              onPress={onVerify}
              testID="wallet-verify-action"
            />
          ) : null}
        </View>
      ) : null}

      {ready
        ? ready.notices.map((notice) => (
            <Alert
              key={`${notice.scope}`}
              tone="info"
              testID={`wallet-notice-${notice.scope}`}
              text={t(NOTICE_KEY[notice.scope] ?? 'wallet.notice.generic')}
            />
          ))
        : null}

      {ready ? (
        <>
          {ready.balances.length === 0 ? (
            <Card testID="wallet-balances-empty">
              <Text>{t('wallet.balances.empty')}</Text>
            </Card>
          ) : (
            ready.balances.map((balance) => (
              <BalanceCard key={balance.currency} balance={balance} />
            ))
          )}
          <Text variant="caption" tone="muted" testID="wallet-updated">
            {t('wallet.updated', { time: formatDateTime(ready.updated_at, lang) })}
          </Text>

          <View style={{ gap: space.s2 }} testID="wallet-actions">
            <Button
              label={t('wallet.action.withdraw')}
              disabled={frozen}
              onPress={onWithdraw}
              testID="wallet-withdraw"
            />
            <View style={{ flexDirection: 'row', gap: space.s2, flexWrap: 'wrap' }}>
              <Button
                label={t('wallet.action.topUp')}
                variant="secondary"
                onPress={onTopUp}
                testID="wallet-topup"
              />
              <Button
                label={t('wallet.action.convert')}
                variant="secondary"
                onPress={() => setConverting(true)}
                testID="wallet-convert"
              />
              {onOpenCard ? (
                <Button
                  label={t('wallet.action.card')}
                  variant="secondary"
                  onPress={onOpenCard}
                  testID="wallet-card"
                />
              ) : null}
            </View>
            {onOpenPayoutSettings ? (
              <Button
                label={t('wallet.action.payoutSettings')}
                variant="quiet"
                onPress={onOpenPayoutSettings}
                testID="wallet-payout-settings"
              />
            ) : null}
          </View>
        </>
      ) : null}

      <RecentList
        state={recent.state}
        onRetry={() => void recent.reload()}
        onOpen={onOpenReceipt}
        onSeeAll={onSeeAll}
      />

      {converting && ready ? (
        <ConvertSheet
          wallet={ready}
          stepUp={stepUp}
          onClose={() => setConverting(false)}
          onConverted={() => {
            void wallet.reload();
            void recent.reload();
          }}
        />
      ) : null}
      {stepUp.sheet}
    </Screen>
  );
}

function BalanceCard({ balance }: { balance: WalletBalance }) {
  const { t, lang } = useI18n();
  const money = (minor: number) => formatMoney(minor, balance.currency, lang);
  return (
    <LinearGradient
      testID={`balance-${balance.currency}`}
      colors={[color.heroStart, color.heroEnd, color.heroDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        gap: space.s4,
        padding: space.s5,
        borderRadius: 30,
        overflow: 'hidden' as const,
      }}
    >
      <View
        pointerEvents="none"
        className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-white/10"
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s2 }}>
          <Ionicons name="wallet-outline" size={16} color={color.onAction} />
          <Text variant="label" tone="onAction" style={{ opacity: 0.78 }}>
            {t(`wallet.currency.${balance.currency}` as MessageKey)}
          </Text>
        </View>
        <Text variant="caption" tone="onAction" style={{ opacity: 0.7 }}>
          {t('wallet.balance.available')}
        </Text>
      </View>
      <Text
        variant="money-display"
        tone="onAction"
        testID={`balance-available-${balance.currency}`}
        style={{ letterSpacing: -1 }}
      >
        {money(balance.available_minor)}
      </Text>
      <View style={{ gap: space.s2 }}>
        <HeroRow
          label={t('wallet.balance.held')}
          value={money(balance.held_minor)}
          testID={`balance-held-${balance.currency}`}
        />
        <HeroRow
          label={t('wallet.balance.pendingOut')}
          value={money(balance.pending_out_minor)}
          testID={`balance-pending-${balance.currency}`}
        />
        {balance.reserved_minor > 0 ? (
          <HeroRow
            label={t('wallet.balance.reserved')}
            value={money(balance.reserved_minor)}
            testID={`balance-reserved-${balance.currency}`}
          />
        ) : null}
        {balance.on_card_minor > 0 ? (
          <HeroRow
            label={t('wallet.balance.onCard')}
            value={money(balance.on_card_minor)}
            testID={`balance-on-card-${balance.currency}`}
          />
        ) : null}
      </View>
    </LinearGradient>
  );
}

function HeroRow({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}
    >
      <Text variant="caption" tone="onAction" style={{ opacity: 0.72 }}>
        {label}
      </Text>
      <Text variant="label" tone="onAction">
        {value}
      </Text>
    </View>
  );
}

function RecentList({
  state,
  onRetry,
  onOpen,
  onSeeAll,
}: {
  state: ReturnType<typeof useResource<WalletEntry[]>>['state'];
  onRetry: () => void;
  onOpen: (id: string) => void;
  onSeeAll: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s3 }} testID="wallet-recent">
      <Text variant="heading">{t('wallet.recent.title')}</Text>
      {state.kind === 'loading' ? (
        <Loading testID="recent-loading" text={t('wallet.history.loading')} />
      ) : null}
      {state.kind === 'failed' ? (
        <ErrorWithRetry
          text={t(state.messageKey)}
          retryLabel={t('wallet.action.retry')}
          onRetry={onRetry}
          testID="recent-error"
          retryTestID="retry-recent"
        />
      ) : null}
      {state.kind === 'ready' && state.value.length === 0 ? (
        <Card testID="recent-empty">
          <Text>{t('wallet.history.empty')}</Text>
        </Card>
      ) : null}
      {state.kind === 'ready'
        ? state.value.map((entry) => (
            <WalletEntryRow key={entry.id} entry={entry} onOpen={onOpen} />
          ))
        : null}
      <Button
        label={t('wallet.recent.seeAll')}
        variant="secondary"
        onPress={onSeeAll}
        testID="wallet-see-all"
      />
    </View>
  );
}
