import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { OrdersScreen } from '../../src/features/orders/OrdersScreen';

export default function Orders() {
  const router = useRouter();
  return (
    <AuthGate>
      <OrdersScreen
        onOpen={(id) => router.push({ pathname: '/orders/[id]', params: { id } })}
        onShip={(orderId) => router.push({ pathname: '/ship/[orderId]', params: { orderId } })}
        onOpenDisputes={() => router.push('/disputes')}
      />
    </AuthGate>
  );
}
