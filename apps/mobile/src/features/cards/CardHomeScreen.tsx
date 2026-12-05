import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime, formatEuro, formatMoney } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { Alert, Fact, FailedBlock, Loading, Notice, Panel } from './bits';
import {
  fetchCardTransactions,
  openSecretSession,
  setCardFrozen,
  type Card,
  type CardSecretSession,
  type CardTransaction,
} from './card-api';
import { CardDetailsView, type SecureWidget } from './CardDetailsView';
import { cardStateLook, declineReasonKey, txStatusLook } from './card-look';
import { StepUpSheet, type BiometricSigner } from './StepUpSheet';

type Overlay =
  | { kind: 'none' }
  | { kind: 'stepUp' }
  | { kind: 'opening' }
  | { kind: 'secret'; session: CardSecretSession };

/**
 * Card home (SC-26): the masked card face, its state, freeze and unfreeze, card details behind a
 * step-up sheet with a short display, limits and recent card payments.
 */
export function CardHomeScreen({
  card,
  onCardChanged,
  onCreateNew,
  secureWidget,
  signBiometric,
}: {
  card: Card;
  onCardChanged: (card: Card) => void;
  /** Starts a new card after the old one was terminated. */
  onCreateNew?: () => void;
  secureWidget?: SecureWidget;
  signBiometric?: BiometricSigner;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [overlay, setOverlay] = useState<Overlay>({ kind: 'none' });
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [freezing, setFreezing] = useState(false);
  const freezeAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      // The display window and its session live in this component's state only.
      alive.current = false;
    };
  }, []);

  const look = cardStateLook(card.state);
  const frozen = card.state === 'FROZEN';
  const active = card.state === 'ACTIVE';
  const canToggle = active || frozen;

  const toggleFreeze = async () => {
    const wantFrozen = !frozen;
    const fingerprint = `${card.id}|${wantFrozen}`;
    if (freezeAttempt.current?.fingerprint !== fingerprint) {
      freezeAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setFreezing(true);
    setProblem(null);
    const result = await setCardFrozen(
      client,
      lang,
      card.id,
      wantFrozen,
      freezeAttempt.current.key,
    );
    if (!alive.current) return;
    setFreezing(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setProblem(result.messageKey);
      return;
    }
    freezeAttempt.current = null;
    onCardChanged(result.value);
  };

  const showDetails = async (grant: string) => {
    setOverlay({ kind: 'opening' });
    setProblem(null);
    const result = await openSecretSession(client, lang, card.id, grant, newIdempotencyKey());
    if (!alive.current) return;
    if (!result.ok) {
      setOverlay({ kind: 'none' });
      if (result.unauthenticated) signOut();
      else if (result.code === 'step_up_required') setOverlay({ kind: 'stepUp' });
      else setProblem(result.messageKey);
      return;
    }
    setOverlay({ kind: 'secret', session: result.value });
  };

  // Closing drops the session so the secure link does not stay in state after the window.
  const closeSecret = useCallback(() => setOverlay({ kind: 'none' }), []);

  return (
    <Screen>
      <Text variant="title-l">{t('cards.home.title')}</Text>

      <View
        testID="card-face"
        accessible
        accessibilityLabel={t('cards.home.faceLabel', {
          last4: card.last4,
          state: t(look.labelKey),
        })}
        style={{
          gap: space.s3,
          padding: space.s5,
          borderRadius: radius.lg,
          backgroundColor: color.actionPrimary,
          opacity: frozen || card.state === 'TERMINATED' ? 0.7 : 1,
        }}
      >
        <Text variant="label" tone="onAction">
          {t('cards.home.brand')} · {card.currency}
        </Text>
        <Text variant="title" tone="onAction" testID="card-masked">
          •••• •••• •••• {card.last4}
        </Text>
        <StatusChip
          label={t(look.labelKey)}
          tone={look.tone}
          glyph={look.glyph}
          testID="card-state"
        />
      </View>

      {frozen ? <Notice testID="card-frozen-banner" text={t('cards.home.frozenBanner')} /> : null}
      {card.pending_partner_confirmation ? (
        <Notice testID="card-pending" text={t('cards.home.pendingPartner')} />
      ) : null}
      {card.state === 'REQUESTED' ? (
        <Notice testID="card-requested" text={t('cards.home.requested')} />
      ) : null}
      {card.state === 'BLOCKED' ? (
        <Notice testID="card-blocked" text={t('cards.home.blocked')} />
      ) : null}
      {problem ? <Alert testID="card-problem" text={t(problem)} /> : null}

      {overlay.kind === 'stepUp' ? (
        <StepUpSheet
          purpose="card_secret"
          onGranted={(grant) => void showDetails(grant)}
          onCancel={closeSecret}
          {...(signBiometric ? { signBiometric } : {})}
        />
      ) : null}
      {overlay.kind === 'opening' ? (
        <Loading testID="card-details-loading" text={t('cards.details.opening')} />
      ) : null}
      {overlay.kind === 'secret' ? (
        <CardDetailsView
          session={overlay.session}
          onClose={closeSecret}
          {...(secureWidget ? { Widget: secureWidget } : {})}
        />
      ) : null}

      {card.state !== 'TERMINATED' ? (
        <View style={{ gap: space.s3 }}>
          <Button
            label={t('cards.home.action.showDetails')}
            onPress={() => setOverlay({ kind: 'stepUp' })}
            disabled={!active || overlay.kind !== 'none'}
            testID="card-show-details"
          />
          <Button
            label={t(frozen ? 'cards.home.action.unfreeze' : 'cards.home.action.freeze')}
            variant="secondary"
            onPress={() => void toggleFreeze()}
            disabled={!canToggle}
            loading={freezing}
            testID="card-freeze"
          />
        </View>
      ) : (
        <View style={{ gap: space.s3 }}>
          <Notice text={t('cards.home.terminated')} testID="card-terminated" />
          {onCreateNew ? (
            <Button
              label={t('cards.home.action.createNew')}
              onPress={onCreateNew}
              testID="card-create-new"
            />
          ) : null}
        </View>
      )}

      <LimitsPanel card={card} />
      <TransactionsPanel card={card} />
    </Screen>
  );
}

function LimitsPanel({ card }: { card: Card }) {
  const { t, lang } = useI18n();
  const l = card.limits;
  const share =
    l.per_month_minor > 0
      ? Math.min(100, Math.round((l.month_spent_minor / l.per_month_minor) * 100))
      : 0;
  return (
    <Panel title={t('cards.limits.title')} testID="card-limits">
      <Fact
        testID="limit-per-payment"
        label={t('cards.limits.perPayment')}
        value={formatEuro(l.per_transaction_minor, lang)}
      />
      <Fact
        testID="limit-per-month"
        label={t('cards.limits.perMonth')}
        value={formatEuro(l.per_month_minor, lang)}
      />
      <View
        testID="limits-bar"
        accessibilityRole="progressbar"
        aria-valuemin={0}
        aria-valuemax={l.per_month_minor}
        aria-valuenow={l.month_spent_minor}
        style={{
          height: 8,
          borderRadius: radius.full,
          backgroundColor: color.borderSubtle,
          overflow: 'hidden',
        }}
      >
        <View style={{ width: `${share}%`, height: 8, backgroundColor: color.actionPrimary }} />
      </View>
      <Fact
        testID="limit-spent"
        label={t('cards.limits.spent')}
        value={formatEuro(l.month_spent_minor, lang)}
      />
      <Text variant="caption" tone="muted">
        {t('cards.limits.note', {
          max: formatEuro(l.max_per_transaction_minor, lang),
        })}
      </Text>
    </Panel>
  );
}

function TransactionsPanel({ card }: { card: Card }) {
  const client = useApi();
  const { t, lang } = useI18n();
  const fetchPage = useCallback(
    (cursor?: string) => fetchCardTransactions(client, lang, card.id, cursor),
    [client, lang, card.id],
  );
  const { state, reload, loadMore } = usePaged(fetchPage);

  return (
    <Panel title={t('cards.tx.title')} testID="card-transactions">
      {state.kind === 'loading' ? (
        <Loading testID="card-tx-loading" text={t('cards.tx.loading')} />
      ) : null}
      {state.kind === 'failed' ? (
        <FailedBlock
          messageKey={state.messageKey}
          onRetry={() => void reload()}
          testID="card-tx-error"
        />
      ) : null}
      {state.kind === 'ready' && state.items.length === 0 ? (
        <View testID="card-tx-empty" style={{ gap: space.s1 }}>
          <Text variant="heading">{t('cards.tx.empty.title')}</Text>
          <Text tone="secondary">{t('cards.tx.empty.body')}</Text>
        </View>
      ) : null}
      {state.kind === 'ready'
        ? state.items.map((tx) => <TransactionRow key={tx.id} tx={tx} />)
        : null}
      {state.kind === 'ready' && state.nextCursor ? (
        <Button
          label={t('cards.tx.more')}
          variant="secondary"
          onPress={() => void loadMore()}
          loading={state.loadingMore}
          testID="card-tx-more"
        />
      ) : null}
    </Panel>
  );
}

function TransactionRow({ tx }: { tx: CardTransaction }) {
  const { t, lang } = useI18n();
  const look = txStatusLook(tx.status);
  return (
    <View testID={`card-tx-${tx.id}`} style={{ gap: space.s1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
        <Text variant="heading">{tx.merchant_name}</Text>
        <Text variant="heading">{formatMoney(tx.amount_minor, tx.currency, lang)}</Text>
      </View>
      <Text variant="caption" tone="muted">
        {formatDateTime(tx.created_at, lang)}
      </Text>
      <StatusChip label={t(look.labelKey)} tone={look.tone} glyph={look.glyph} />
      {tx.status === 'DECLINED' ? (
        <Text tone="secondary" testID={`card-tx-decline-${tx.id}`}>
          {t(declineReasonKey(tx.decline_code))}
        </Text>
      ) : null}
    </View>
  );
}
