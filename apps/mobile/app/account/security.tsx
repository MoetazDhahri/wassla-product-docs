import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { SecurityScreen } from '../../src/features/account/SecurityScreen';

export default function Security() {
  const router = useRouter();
  // No biometric module is installed, so app lock stays explained as unavailable.
  return (
    <AuthGate>
      <SecurityScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
      />
    </AuthGate>
  );
}
