import { useCallback } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { useResource } from '../../lib/useResource';
import { fetchEnvironment, type EnvironmentInfo } from './account-api';
import { BackButton, Card, Failed, Loading } from './ui';

const CLOCK_KEY: Record<string, MessageKey> = {
  REAL: 'account.about.clock.REAL',
  ACCELERATED: 'account.about.clock.ACCELERATED',
  MANUAL: 'account.about.clock.MANUAL',
};

/**
 * SC-49 About, terms and environment. Terms and privacy open through `onOpenUrl`; when
 * a URL is not set the buttons are off and the screen says they are not published yet.
 */
export function AboutScreen({
  version,
  termsUrl,
  privacyUrl,
  onOpenUrl,
  onBack,
}: {
  version: string;
  termsUrl?: string | undefined;
  privacyUrl?: string | undefined;
  onOpenUrl?: ((url: string) => void) | undefined;
  onBack?: () => void;
}) {
  const client = useApi();
  const { t } = useI18n();
  const env = useResource(useCallback(() => fetchEnvironment(client), [client]));
  const canOpen = (url: string | undefined) => Boolean(url && onOpenUrl);

  return (
    <Screen>
      <BackButton onBack={onBack} />
      <Text variant="title-l" accessibilityRole="header">
        {t('account.about.title')}
      </Text>

      <Card testID="version-card">
        <Fact label={t('account.about.version')} value={version} testID="app-version" />
      </Card>

      <Card title={t('account.about.env.title')} testID="environment-card">
        {env.state.kind === 'loading' ? (
          <Loading testID="environment-loading" text={t('account.about.env.loading')} />
        ) : null}
        {env.state.kind === 'failed' ? (
          <Failed
            testID="environment-error"
            retryTestID="retry-environment"
            text={t(env.state.messageKey)}
            onRetry={() => void env.reload()}
          />
        ) : null}
        {env.state.kind === 'ready' ? <EnvironmentBody info={env.state.value} /> : null}
      </Card>

      <Card title={t('account.about.what.title')} testID="what-card">
        <Text variant="label">{t('account.about.what.simulatedTitle')}</Text>
        <Bullets
          keys={[
            'account.about.what.simulated1',
            'account.about.what.simulated2',
            'account.about.what.simulated3',
            'account.about.what.simulated4',
          ]}
        />
        <Text variant="label">{t('account.about.what.realTitle')}</Text>
        <Bullets
          keys={[
            'account.about.what.real1',
            'account.about.what.real2',
            'account.about.what.real3',
          ]}
        />
      </Card>

      <Card title={t('account.about.legal.title')} testID="legal-card">
        <Button
          label={t('account.about.legal.terms')}
          variant="secondary"
          disabled={!canOpen(termsUrl)}
          onPress={() => termsUrl && onOpenUrl?.(termsUrl)}
          testID="open-terms"
        />
        <Button
          label={t('account.about.legal.privacy')}
          variant="secondary"
          disabled={!canOpen(privacyUrl)}
          onPress={() => privacyUrl && onOpenUrl?.(privacyUrl)}
          testID="open-privacy"
        />
        {!canOpen(termsUrl) || !canOpen(privacyUrl) ? (
          <Text variant="caption" tone="secondary" testID="legal-unavailable">
            {t('account.about.legal.unavailable')}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('account.about.legal.dataLocation')}
        </Text>
      </Card>
    </Screen>
  );
}

function EnvironmentBody({ info }: { info: EnvironmentInfo }) {
  const { t } = useI18n();
  return (
    <>
      <StatusChip
        label={t(info.simulation ? 'account.about.env.simulation' : 'account.about.env.live')}
        tone={info.simulation ? 'warning' : 'neutral'}
        glyph={info.simulation ? '◆' : '●'}
        testID="environment-chip"
      />
      <Text testID="environment-line">
        {t(info.simulation ? 'account.about.env.simulationLine' : 'account.about.env.liveLine')}
      </Text>
      <Fact label={t('account.about.env.name')} value={info.environment} />
      <Fact
        label={t('account.about.env.clock')}
        value={t(CLOCK_KEY[info.clock_mode] ?? 'account.about.clock.other')}
      />
      <Fact label={t('account.about.env.apiVersion')} value={info.api_version} />
      {info.simulation ? (
        <Text variant="caption" tone="secondary">
          {t('account.about.env.productionOff')}
        </Text>
      ) : null}
    </>
  );
}

function Bullets({ keys }: { keys: MessageKey[] }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s1 }}>
      {keys.map((key) => (
        <View key={key} style={{ flexDirection: 'row', gap: space.s2 }}>
          <Text aria-hidden>•</Text>
          <Text tone="secondary" style={{ flex: 1 }}>
            {t(key)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text testID={testID}>{value}</Text>
    </View>
  );
}
