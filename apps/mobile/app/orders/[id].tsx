import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { OrderDetailScreen } from '../../src/features/orders/OrderDetailScreen';

export default function OrderDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <OrderDetailScreen
        orderId={id}
        onBack={() => router.replace('/orders')}
        onShip={(orderId) => router.push({ pathname: '/ship/[orderId]', params: { orderId } })}
        onOpenDispute={(disputeId) =>
          router.push({ pathname: '/disputes/[id]', params: { id: disputeId } })
        }
      />
    </AuthGate>
  );
}
