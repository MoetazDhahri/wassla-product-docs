import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { sectionPath } from '../../src/components/SectionNav';
import { OrdersScreen } from '../../src/features/orders/OrdersScreen';

export default function Orders() {
  const router = useRouter();
  return (
    <AuthGate>
      <OrdersScreen
        onOpen={(id) => router.push({ pathname: '/orders/[id]', params: { id } })}
        onNavigate={(section) => router.replace(sectionPath(section))}
      />
    </AuthGate>
  );
}
