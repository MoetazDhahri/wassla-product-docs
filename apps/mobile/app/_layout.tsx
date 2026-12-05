import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { color } from '@wassla/ui';
import { ApiProvider } from '../src/api/ApiProvider';
import { EnvironmentFromApi } from '../src/api/EnvironmentProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { LanguageSync } from '../src/i18n/LanguageSync';
import { BuyerApiProvider } from '../src/features/buyer/BuyerApiProvider';

export default function RootLayout() {
  return (
    <SessionProvider>
      <ApiProvider>
        <EnvironmentFromApi>
          <BuyerApiProvider>
            <I18nProvider>
              <StatusBar style="dark" />
              <LanguageSync />
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: color.canvas },
                }}
              />
            </I18nProvider>
          </BuyerApiProvider>
        </EnvironmentFromApi>
      </ApiProvider>
    </SessionProvider>
  );
}
