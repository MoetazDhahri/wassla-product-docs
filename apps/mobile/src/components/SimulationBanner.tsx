import { View } from 'react-native';
import { Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useSimulation } from '../api/EnvironmentProvider';

/**
 * The sandbox banner of `M-26` and `BR-DEM-01`.
 *
 * The design catalog fixes the English: "Simulation" and "No real money moves
 * in Simulation." It is presentational on purpose: the caller decides whether
 * this build is a simulation, so the banner never guesses.
 */
export function SimulationBanner({
  simulation,
  testID = 'simulation-banner',
}: {
  simulation: boolean;
  testID?: string;
}) {
  const { t } = useI18n();
  if (!simulation) return null;

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={{
        gap: space.s1,
        paddingVertical: space.s2,
        paddingHorizontal: space.s3,
        borderRadius: radius.md,
        backgroundColor: color.surfaceRaised,
        borderWidth: 1,
        borderColor: color.borderSubtle,
      }}
    >
      <Text variant="caption" style={{ fontWeight: '700' }}>
        {t('app.simulation.title')}
      </Text>
      <Text variant="caption" tone="secondary">
        {t('app.simulation.line')}
      </Text>
    </View>
  );
}

/**
 * The banner with the environment hook already applied, so a screen only has to
 * render `<SimulationNotice />`. A tree without `EnvironmentProvider` renders
 * nothing, which keeps the screen tests free of an extra request.
 */
export function SimulationNotice() {
  return <SimulationBanner simulation={useSimulation()} />;
}
