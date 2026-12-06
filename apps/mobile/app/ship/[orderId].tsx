import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ShipScreen } from '../../src/features/fulfilment/ShipScreen';

export default function Ship() {
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  return (
    <AuthGate>
      <ShipScreen
        orderId={orderId}
        onBack={() => router.back()}
        onDone={(id) => router.replace({ pathname: '/orders/[id]', params: { id } })}
      />
    </AuthGate>
  );
}
