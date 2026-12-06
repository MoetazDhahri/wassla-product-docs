import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CardsScreen } from '../../src/features/cards/CardsScreen';

export default function Cards() {
  const router = useRouter();
  return (
    <AuthGate>
      <CardsScreen onOpenVerification={() => router.push('/verification')} />
    </AuthGate>
  );
}
