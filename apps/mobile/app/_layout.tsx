import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { Button, color, space } from '@wassla/ui';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { useSignOut } from '../src/features/sign-in/useSignOut';
import { I18nProvider, useI18n } from '../src/i18n/I18nProvider';

export default function RootLayout() {
  return (
    <SessionProvider>
      <ApiProvider>
        <I18nProvider>
          <StatusBar style="dark" />
          <TopBar />
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}
          />
        </I18nProvider>
      </ApiProvider>
    </SessionProvider>
  );
}

/** Temporary bar until the Settings screen lands: language switcher (to check RTL by hand) and sign out. */
function TopBar() {
  const { setLang, t } = useI18n();
  const { session } = useSession();
  const signOut = useSignOut();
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
      {session ? (
        <Button
          label={t('signIn.action.signOut')}
          variant="quiet"
          onPress={() => void signOut()}
          testID="sign-out"
        />
      ) : null}
    </View>
  );
}
