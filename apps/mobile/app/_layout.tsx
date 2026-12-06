import '../global.css';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
} from '@expo-google-fonts/manrope';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_600SemiBold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { TextSizeProvider, color } from '@wassla/ui';
import { ApiProvider } from '../src/api/ApiProvider';
import { EnvironmentFromApi } from '../src/api/EnvironmentProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { LanguageSync } from '../src/i18n/LanguageSync';
import { SellerChrome } from '../src/components/SellerChrome';
import { SplashScreenView } from '../src/components/SplashScreenView';
import { BuyerApiProvider } from '../src/features/buyer/BuyerApiProvider';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_600SemiBold,
  });
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) {
    return <SplashScreenView />;
  }

  return (
    <SessionProvider>
      <ApiProvider>
        <EnvironmentFromApi>
          <BuyerApiProvider>
            <TextSizeProvider>
              <I18nProvider>
                <StatusBar style="dark" />
                <LanguageSync />
                <SellerChrome>
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: color.canvas },
                    }}
                  />
                </SellerChrome>
              </I18nProvider>
            </TextSizeProvider>
          </BuyerApiProvider>
        </EnvironmentFromApi>
      </ApiProvider>
    </SessionProvider>
  );
}
