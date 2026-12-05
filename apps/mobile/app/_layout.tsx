import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { Button, color, space } from '@wassla/ui';
import { ApiProvider } from '../src/api/ApiProvider';
import { I18nProvider, useI18n } from '../src/i18n/I18nProvider';

export default function RootLayout() {
  return (
    <ApiProvider>
      <I18nProvider>
        <StatusBar style="dark" />
        <LanguageBar />
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}
        />
      </I18nProvider>
    </ApiProvider>
  );
}

/** Temporary switcher until the Settings screen lands; lets RTL be checked by hand. */
function LanguageBar() {
  const { setLang } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'center',
        gap: space.s2,
        backgroundColor: color.canvas,
      }}
    >
      <Button label="EN" variant="quiet" onPress={() => setLang('en')} />
      <Button label="FR" variant="quiet" onPress={() => setLang('fr')} />
      <Button label="AR" variant="quiet" onPress={() => setLang('ar-TN')} />
    </View>
  );
}
