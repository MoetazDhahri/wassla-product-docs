import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatMoney } from '../../lib/money-input';
import { currencyOfDirection, formatRate, parseAmount } from './amount';
import { useAttemptKey } from './attempt-key';
import { rememberConversion } from './receipt-cache';
import { Sheet } from './Sheet';
import type { useStepUp } from './StepUp';
import { Alert, Row } from './ui-bits';
import {
  createConversion,
  createFxQuote,
  type Conversion,
  type FxDirection,
  type FxQuote,
  type Wallet,
} from './wallet-api';

type Phase =
  | { kind: 'form' }
  | { kind: 'quoted'; quote: FxQuote; receivedAt: number; durationMs: number }
  | { kind: 'done'; conversion: Conversion };

const DIRECTIONS: FxDirection[] = ['EUR_TO_TND', 'TND_TO_EUR'];

/**
 * Convert between EUR and TND (BR-WAL-08). The seller sees a quote that is good for 30
 * seconds, with the rate, its source, the fee and what they receive, then confirms with
 * step-up. An expired quote is replaced, never executed.
 */
export function ConvertSheet({
  wallet,
  stepUp,
  onClose,
  onConverted,
}: {
  wallet: Wallet;
  stepUp: ReturnType<typeof useStepUp>;
  onClose: () => void;
  onConverted: (conversion: Conversion) => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [direction, setDirection] = useState<FxDirection>('EUR_TO_TND');
  const [text, setText] = useState('');
  const [amountError, setAmountError] = useState<MessageKey | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const quoteKey = useAttemptKey();
  const convertKey = useAttemptKey();

  const { source, target } = currencyOfDirection(direction);
  const available = wallet.balances.find((b) => b.currency === source)?.available_minor ?? 0;

  // One tick a second while a quote is on screen drives the countdown.
  useEffect(() => {
    if (phase.kind !== 'quoted') return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phase.kind]);

  const validate = (): number | null => {
    const parsed = parseAmount(text, source);
    if (!parsed.ok || parsed.minor <= 0) {
      setAmountError(
        parsed.ok || parsed.reason === 'empty'
          ? 'wallet.error.amountRequired'
          : 'wallet.error.amountFormat',
      );
      return null;
    }
    if (parsed.minor > available) {
      setAmountError('wallet.error.amountAboveAvailable');
      return null;
    }
    setAmountError(null);
    return parsed.minor;
  };

  const getQuote = async () => {
    const minor = validate();
    if (minor === null) return;
    const body = { direction, source_minor: minor };
    setBusy(true);
    setError(null);
    const result = await createFxQuote(client, lang, body, quoteKey.keyFor(body));
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    // A new quote is a new request: the next one gets its own key.
    quoteKey.clear();
    const received = Date.now();
    setNow(received);
    setPhase({
      kind: 'quoted',
      quote: result.value,
      receivedAt: received,
      durationMs: Math.max(
        0,
        new Date(result.value.expires_at).getTime() - new Date(result.value.issued_at).getTime(),
      ),
    });
  };

  const secondsLeft =
    phase.kind === 'quoted'
      ? Math.max(0, Math.ceil((phase.durationMs - (now - phase.receivedAt)) / 1000))
      : 0;
  const expired = phase.kind === 'quoted' && secondsLeft === 0;

  const confirm = async (quote: FxQuote) => {
    setError(null);
    const grant = await stepUp.ask('wallet_conversion');
    if (!grant) return;
    // The step-up took time: do not execute a quote that ran out meanwhile.
    if (phase.kind === 'quoted' && Date.now() - phase.receivedAt >= phase.durationMs) {
      setPhase({
        kind: 'quoted',
        quote,
        receivedAt: phase.receivedAt,
        durationMs: phase.durationMs,
      });
      setNow(Date.now());
      return;
    }
    setBusy(true);
    const result = await createConversion(
      client,
      lang,
      quote.id,
      grant,
      convertKey.keyFor(quote.id),
    );
    setBusy(false);
    if (result.ok) {
      convertKey.clear();
      rememberConversion(result.value);
      setPhase({ kind: 'done', conversion: result.value });
      onConverted(result.value);
      return;
    }
    if (result.unauthenticated) {
      signOut();
      return;
    }
    if (result.stepUpRequired) stepUp.forget('wallet_conversion');
    if (result.code === 'quote_expired') {
      // Back to a new quote: the old one can never be executed.
      convertKey.clear();
      setPhase({ kind: 'form' });
    }
    setError(result.messageKey);
  };

  const closeLabel = t(phase.kind === 'done' ? 'wallet.action.done' : 'wallet.action.close');

  return (
    <Sheet
      title={t('wallet.convert.title')}
      closeLabel={closeLabel}
      onClose={onClose}
      testID="convert-sheet"
    >
      {error ? <Alert text={t(error)} testID="convert-error" /> : null}

      {phase.kind === 'form' ? (
        <View style={{ gap: space.s3 }}>
          <Text tone="secondary">{t('wallet.convert.intro')}</Text>
          <ChipTabs
            testID="convert-direction"
            accessibilityLabel={t('wallet.convert.direction')}
            active={direction}
            onSelect={(key) => {
              setDirection(key as FxDirection);
              setAmountError(null);
            }}
            items={DIRECTIONS.map((d) => ({
              key: d,
              label: t(`wallet.convert.direction.${d}` as MessageKey),
            }))}
          />
          <Text tone="secondary" testID="convert-available">
            {t('wallet.convert.available', { amount: formatMoney(available, source, lang) })}
          </Text>
          <TextField
            label={t('wallet.convert.amount', { currency: source })}
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (amountError) {
                const parsed = parseAmount(value, source);
                if (parsed.ok && parsed.minor > 0 && parsed.minor <= available)
                  setAmountError(null);
              }
            }}
            onBlur={() => {
              if (text !== '') validate();
            }}
            error={amountError ? t(amountError) : undefined}
            keyboardType="decimal-pad"
            suffix={source}
            testID="convert-amount"
          />
          <Button
            label={t('wallet.convert.getQuote')}
            loading={busy}
            onPress={() => void getQuote()}
            testID="convert-get-quote"
          />
        </View>
      ) : null}

      {phase.kind === 'quoted' ? (
        <View style={{ gap: space.s3 }} testID="convert-quote">
          <Row
            label={t('wallet.convert.youConvert')}
            value={formatMoney(phase.quote.source_minor, source, lang)}
          />
          <Row
            label={t('wallet.convert.rate')}
            value={t('wallet.convert.rateValue', {
              source,
              rate: formatRate(phase.quote.rate_micro),
              target,
            })}
            testID="convert-rate"
          />
          <Row
            label={t('wallet.convert.rateSource')}
            value={t(
              phase.quote.rate_source === 'partner'
                ? 'wallet.convert.source.partner'
                : 'wallet.convert.source.planning',
            )}
          />
          <Row
            label={t('wallet.convert.fee')}
            value={formatMoney(phase.quote.fee_minor, target, lang)}
            testID="convert-fee"
          />
          <Row
            label={t('wallet.convert.youReceive')}
            value={formatMoney(phase.quote.target_minor, target, lang)}
            testID="convert-receive"
          />
          {phase.quote.is_estimate ? (
            <Text variant="caption" tone="muted" testID="convert-estimate">
              {t('wallet.convert.estimate')}
            </Text>
          ) : null}
          {expired ? (
            <View style={{ gap: space.s2 }}>
              <Alert text={t('wallet.convert.expired')} testID="convert-expired" tone="info" />
              <Button
                label={t('wallet.convert.newQuote')}
                loading={busy}
                onPress={() => void getQuote()}
                testID="convert-new-quote"
              />
            </View>
          ) : (
            <View style={{ gap: space.s2 }}>
              <Text tone="secondary" testID="convert-timer" accessibilityLiveRegion="polite">
                {t('wallet.convert.timer', { seconds: secondsLeft })}
              </Text>
              <Button
                label={t('wallet.convert.confirm')}
                loading={busy}
                disabled={stepUp.active}
                onPress={() => void confirm(phase.quote)}
                testID="convert-confirm"
              />
            </View>
          )}
        </View>
      ) : null}

      {phase.kind === 'done' ? (
        <View style={{ gap: space.s3 }} testID="convert-done">
          <Text variant="heading">{t('wallet.convert.done.title')}</Text>
          <Text>
            {t('wallet.convert.done.body', {
              source: formatMoney(phase.conversion.source_minor, source, lang),
              target: formatMoney(phase.conversion.target_minor, target, lang),
            })}
          </Text>
        </View>
      ) : null}
    </Sheet>
  );
}
