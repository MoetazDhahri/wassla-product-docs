import { useCallback } from 'react';
import { View } from 'react-native';
import { Button, Screen, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { MissingList } from '../passport/MissingList';
import { fetchPassportStatus, type PassportStatus } from '../passport/passport-api';
import { Card, Failed, Loading } from '../passport/ui';
import { usableValue } from './level';
import { ScoreGauge } from './ScoreGauge';
import { fetchScores, type Score, type ScoreId } from './scores-api';

/** Weeks of activity before the Financing Readiness indicator appears (BR-SCR-02). */
const FRS_WEEKS = 12;

/**
 * SC-39 Scores: Business Health and Financing Readiness, separate and never merged.
 * Each shows its number AND its level word. Not enough data is never shown as 0.
 */
export function ScoresScreen({ onOpenScore }: { onOpenScore: (id: ScoreId) => void }) {
  const client = useApi();
  const { t, lang } = useI18n();
  const scores = useResource(useCallback(() => fetchScores(client, lang), [client, lang]));
  // The Passport readiness tells how much data is still missing; the scores stay usable without it.
  const readiness = useResource(
    useCallback(() => fetchPassportStatus(client, lang), [client, lang]),
  );
  const passport = readiness.state.kind === 'ready' ? readiness.state.value : null;

  return (
    <Screen>
      <Text variant="title-l">{t('passport.scores.title')}</Text>
      <Text tone="secondary">{t('passport.scores.intro')}</Text>

      {scores.state.kind === 'loading' ? (
        <Loading testID="scores-loading" text={t('passport.common.loading')} />
      ) : null}
      {scores.state.kind === 'failed' ? (
        <Failed
          testID="scores"
          messageKey={scores.state.messageKey}
          onRetry={() => {
            void scores.reload();
            void readiness.reload();
          }}
        />
      ) : null}

      {scores.state.kind === 'ready' ? (
        <>
          <ScoreCard
            id="business_health"
            score={scores.state.value.business_health}
            passport={passport}
            onOpen={onOpenScore}
          />
          <ScoreCard
            id="financing_readiness"
            score={scores.state.value.financing_readiness}
            passport={passport}
            onOpen={onOpenScore}
          />
          <Text variant="caption" tone="muted" testID="scores-updated">
            {t('passport.scores.updated', {
              date: formatDate(scores.state.value.updated_at, lang),
            })}
          </Text>
        </>
      ) : null}
    </Screen>
  );
}

function ScoreCard({
  id,
  score,
  passport,
  onOpen,
}: {
  id: ScoreId;
  score: Score | undefined;
  passport: PassportStatus | null;
  onOpen: (id: ScoreId) => void;
}) {
  const { t } = useI18n();
  const name = t(`passport.scores.${id}`);
  const value = usableValue(score?.value);

  // BR-SCR-01: the Business Health score needs 8 weeks and 30 transactions.
  const bhsMissing =
    passport && !passport.ready
      ? {
          weeks: Math.max(0, passport.weeks_required - passport.weeks_active),
          transactions: Math.max(0, passport.transactions_required - passport.transactions),
        }
      : null;
  // BR-SCR-02: Financing Readiness needs 12 weeks and a Business Health score.
  const frsWeeks = passport ? Math.max(0, FRS_WEEKS - passport.weeks_active) : 0;
  const missing =
    id === 'business_health'
      ? bhsMissing
      : bhsMissing || frsWeeks > 0
        ? { weeks: frsWeeks, transactions: 0 }
        : null;
  const noData = missing !== null || value === null;

  return (
    <Card title={name} testID={`score-${id}`}>
      {noData ? (
        <View style={{ gap: space.s2 }} testID={`score-${id}-nodata`}>
          <Text variant="heading">{t('passport.scores.noData')}</Text>
          {missing && id === 'business_health' ? (
            <MissingList
              testID={`score-${id}-missing`}
              weeks={missing.weeks}
              transactions={missing.transactions}
            />
          ) : null}
          {missing && id === 'financing_readiness' ? (
            <>
              {missing.weeks > 0 ? (
                <MissingList
                  testID={`score-${id}-missing`}
                  weeks={missing.weeks}
                  transactions={0}
                />
              ) : null}
              {bhsMissing ? <Text>• {t('passport.scores.needBusinessHealth')}</Text> : null}
            </>
          ) : null}
        </View>
      ) : (
        <>
          <ScoreGauge name={name} value={value} testID={`gauge-${id}`} />
          <Button
            label={t('passport.scores.action.explain')}
            variant="secondary"
            onPress={() => onOpen(id)}
            testID={`explain-${id}`}
          />
        </>
      )}
      {id === 'financing_readiness' ? (
        <Text tone="secondary" testID="frs-disclaimer">
          {t('passport.disclaimer')}
        </Text>
      ) : null}
    </Card>
  );
}
