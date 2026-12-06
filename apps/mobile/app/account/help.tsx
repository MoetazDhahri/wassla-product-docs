import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { HelpScreen } from '../../src/features/account/HelpScreen';

export default function Help() {
  const router = useRouter();
  return (
    <AuthGate>
      <HelpScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
      />
    </AuthGate>
  );
}
