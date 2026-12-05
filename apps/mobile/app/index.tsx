import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { sectionPath } from '../src/components/SectionNav';
import { HomeScreen } from '../src/features/home/HomeScreen';
import type { OrderFilter } from '../src/features/orders/look';

export default function Index() {
  const router = useRouter();
  return (
    <AuthGate>
      <HomeScreen
        onCreate={() => router.push('/links/new')}
        onSeeAll={() => router.push('/transactions')}
        onNavigate={(section) => router.replace(sectionPath(section))}
        onOpenOrders={(filter: OrderFilter) =>
          router.push({ pathname: '/orders', params: { state: filter } })
        }
      />
    </AuthGate>
  );
}
