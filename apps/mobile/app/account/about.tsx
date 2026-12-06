import Constants from 'expo-constants';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { AboutScreen } from '../../src/features/account/AboutScreen';

/** Terms and privacy addresses come from the build; until they are published the buttons stay off. */
const TERMS_URL = process.env['EXPO_PUBLIC_TERMS_URL'];
const PRIVACY_URL = process.env['EXPO_PUBLIC_PRIVACY_URL'];

export default function About() {
  const router = useRouter();
  return (
    <AuthGate>
      <AboutScreen
        version={Constants.expoConfig?.version ?? '0.0.0'}
        termsUrl={TERMS_URL}
        privacyUrl={PRIVACY_URL}
        onOpenUrl={(url) => void Linking.openURL(url)}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
      />
    </AuthGate>
  );
}
