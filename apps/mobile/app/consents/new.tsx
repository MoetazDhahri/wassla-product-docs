import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ShareScreen } from '../../src/features/consents/ShareScreen';

export default function ShareFile() {
  const router = useRouter();
  return (
    <AuthGate>
      <ShareScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/passport'))}
        onOpenPassport={() => router.push('/passport')}
        onOpenConsents={() => router.replace('/consents')}
      />
    </AuthGate>
  );
}
