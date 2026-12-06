import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { DisputesScreen } from '../../src/features/fulfilment/DisputesScreen';

export default function Disputes() {
  const router = useRouter();
  return (
    <AuthGate>
      <DisputesScreen
        onOpen={(id) => router.push({ pathname: '/disputes/[id]', params: { id } })}
        onBack={() => router.replace('/orders')}
      />
    </AuthGate>
  );
}
