import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { color } from '@wassla/ui';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { LanguageSync } from '../src/i18n/LanguageSync';

export default function RootLayout() {
  return (
    <SessionProvider>
      <ApiProvider>
        <I18nProvider>
          <StatusBar style="dark" />
          <LanguageSync />
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}
          />
        </I18nProvider>
      </ApiProvider>
    </SessionProvider>
  );
}
