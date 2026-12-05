import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ChipTabs, Screen, Text, color, radius, space, type Lang } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useBuyerClient } from './BuyerApiProvider';
import { browserLanguages, pickLanguage } from './buyer-session';

/** Each language in its own script, so a buyer can find theirs (08-buyer-checkout, A4). */
const LANGUAGES = [
  { key: 'ar-TN', label: 'العربية' },
  { key: 'fr', label: 'Français' },
  { key: 'en', label: 'English' },
] as const;

/** The language is picked from the browser once per visit; a manual choice is never overridden. */
let languageSettled = false;

export function resetBuyerLanguageForTests(): void {
  languageSettled = false;
}

/** Shows the Simulation banner when the environment says so. Quiet on any failure: it must never block a purchase. */
function SimulationBanner() {
  const client = useBuyerClient();
  const { t } = useI18n();
  const [simulation, setSimulation] = useState(false);

  useEffect(() => {
    let alive = true;
    client
      .GET('/v1/meta/environment')
      .then(({ data }) => {
        if (alive && data?.simulation) setSimulation(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [client]);

  if (!simulation) return null;
  return (
    <View
      testID="simulation-banner"
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.borderSubtle,
      }}
    >
      <Text variant="caption">{t('buyer.sim.banner')}</Text>
    </View>
  );
}

/**
 * The frame of every buyer screen: Simulation banner, brand and language
 * switcher on top, and the "your payment is held" footer. No account, no menu.
 */
export function BuyerShell({
  autoLanguage = false,
  children,
}: {
  /** Pick the language from the browser on the first buyer screen of a visit. */
  autoLanguage?: boolean;
  children: ReactNode;
}) {
  const { t, lang, setLang } = useI18n();

  useEffect(() => {
    if (autoLanguage && !languageSettled) {
      languageSettled = true;
      setLang(pickLanguage(browserLanguages()));
    }
  }, [autoLanguage, setLang]);

  return (
    <Screen>
      <SimulationBanner />
      <View style={{ gap: space.s2 }}>
        <Text variant="heading">Wassla</Text>
        <ChipTabs
          testID="language"
          accessibilityLabel={t('buyer.lang.label')}
          items={LANGUAGES}
          active={lang}
          onSelect={(key) => {
            languageSettled = true;
            setLang(key as Lang);
          }}
        />
      </View>
      {children}
      <Text variant="caption" tone="muted" testID="buyer-footer">
        {t('buyer.footer.protected')}
      </Text>
    </Screen>
  );
}
