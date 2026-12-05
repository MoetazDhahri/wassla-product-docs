import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { PayoutSettingsScreen } from '../src/features/wallet/PayoutSettingsScreen';

export default function PayoutSettings() {
  const router = useRouter();
  return (
    <AuthGate>
      <PayoutSettingsScreen onChangeBank={() => router.push('/verification/bank')} />
    </AuthGate>
  );
}
