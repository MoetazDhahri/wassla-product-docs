import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { TopUpScreen } from '../../src/features/wallet/TopUpScreen';

export default function TopUp() {
  const router = useRouter();
  return (
    <AuthGate>
      <TopUpScreen onVerify={() => router.push('/verification')} />
    </AuthGate>
  );
}
