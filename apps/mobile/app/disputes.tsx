import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { DisputesScreen } from '../src/features/disputes/DisputesScreen';

export default function Disputes() {
  const router = useRouter();
  return (
    <AuthGate>
      <DisputesScreen onBack={() => router.back()} />
    </AuthGate>
  );
}
