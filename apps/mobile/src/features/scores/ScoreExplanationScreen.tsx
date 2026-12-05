import { useCallback } from 'react';
import { View } from 'react-native';
import { Button, Screen, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Card, Failed, Fact, Loading } from '../passport/ui';
import {
  buildPlan,
  indicatorActionKeys,
  indicatorNameKey,
  indicatorReasonKey,
  type IndicatorView,
} from './indicators';
import { formatPoints, usableValue } from './level';
import { ScoreGauge } from './ScoreGauge';
import { fetchScores, isScoreId, type ScoreId } from './scores-api';

/**
 * SC-40 Score explanation and plan: what makes up the score, and the two largest
 * improvable gaps (BR-SCR-05). Indicators that improve only with time are explained,
 * never offered as actions.
 */
export function ScoreExplanationScreen({
  scoreId,
  onBack,
}: {
  scoreId: string;
  onBack: () => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const scores = useResource(useCallback(() => fetchScores(client, lang), [client, lang]));
  const id: ScoreId | null = isScoreId(scoreId) ? scoreId : null;
  const score = id && scores.state.kind === 'ready' ? scores.state.value[id] : undefined;
  const value = usableValue(score?.value);
  const name = id ? t(`passport.scores.${id}`) : '';
  const plan = score ? buildPlan(score.indicators) : null;

  return (
    <Screen>
      <Button
        label={t('passport.explain.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-scores"
      />

      {id === null ? (
        <Text testID="explain-not-found">{t('passport.explain.notFound')}</Text>
      ) : (
        <Text variant="title-l">{t('passport.explain.title', { name })}</Text>
      )}

      {id !== null && scores.state.kind === 'loading' ? (
        <Loading testID="explain-loading" text={t('passport.common.loading')} />
      ) : null}
      {id !== null && scores.state.kind === 'failed' ? (
        <Failed
          testID="explain"
          messageKey={scores.state.messageKey}
          onRetry={() => void scores.reload()}
        />
      ) : null}

      {id !== null && scores.state.kind === 'ready' && !score ? (
        <Text testID="explain-not-found">{t('passport.explain.notFound')}</Text>
      ) : null}

      {id !== null && score && plan ? (
        <>
          {value !== null ? <ScoreGauge name={name} value={value} testID="explain-gauge" /> : null}
          {scores.state.kind === 'ready' ? (
            <Text variant="caption" tone="muted">
              {t('passport.scores.updated', {
                date: formatDate(scores.state.value.updated_at, lang),
              })}
            </Text>
          ) : null}
          {id === 'financing_readiness' ? (
            <Text tone="secondary" testID="explain-disclaimer">
              {t('passport.disclaimer')}
            </Text>
          ) : null}

          <Card title={t('passport.explain.plan.title')} testID="explain-plan">
            <Text tone="secondary">{t('passport.explain.plan.body')}</Text>
            {plan.steps.length === 0 ? (
              <Text testID="explain-plan-none">{t('passport.explain.plan.none')}</Text>
            ) : (
              plan.steps.map((step) => <Step key={step.indicator.code} view={step} />)
            )}
          </Card>

          {plan.timeOnly.length > 0 ? (
            <Card title={t('passport.explain.time.title')} testID="explain-time">
              <Text tone="secondary">{t('passport.explain.time.body')}</Text>
              {plan.timeOnly.map((view) => (
                <Text key={view.indicator.code} testID={`time-${view.indicator.code}`}>
                  {t(indicatorNameKey(view.indicator.code))}
                </Text>
              ))}
            </Card>
          ) : null}

          <Text variant="heading">{t('passport.explain.indicators')}</Text>
          {plan.all.map((view) => (
            <IndicatorCard key={view.indicator.code} view={view} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

function Step({ view }: { view: IndicatorView }) {
  const { t, lang } = useI18n();
  const code = view.indicator.code;
  const actions = indicatorActionKeys(code);
  return (
    <View testID={`step-${code}`} style={{ gap: space.s2 }}>
      <Text variant="body-l">{t(indicatorNameKey(code))}</Text>
      <Text tone="secondary">
        {t('passport.explain.plan.gain', { points: formatPoints(view.gap, lang) })}
      </Text>
      {actions.map((key) => (
        <Text key={key}>• {t(key)}</Text>
      ))}
    </View>
  );
}

function IndicatorCard({ view }: { view: IndicatorView }) {
  const { t, lang } = useI18n();
  const code = view.indicator.code;
  return (
    <Card title={t(indicatorNameKey(code))} testID={`indicator-${code}`}>
      <Text tone="secondary">{t(indicatorReasonKey(code))}</Text>
      <Fact
        label={t('passport.explain.weight')}
        value={t('passport.explain.weightPct', {
          weight: formatPoints(view.indicator.weight_pct, lang),
        })}
      />
      <Fact
        label={t('passport.explain.value')}
        value={t('passport.explain.valueOf', { value: formatPoints(view.value, lang) })}
      />
      <Fact label={t('passport.explain.points')} value={formatPoints(view.points, lang)} />
    </Card>
  );
}
