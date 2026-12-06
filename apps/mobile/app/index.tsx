import { Redirect, useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { useSession } from '../src/auth/SessionProvider';
import { sectionPath } from '../src/components/SectionNav';
import { HomeScreen } from '../src/features/home/HomeScreen';
import type { OrderFilter } from '../src/features/orders/look';

function HomeRoute() {
  const router = useRouter();
  const { session } = useSession();
  if (session && session.seller.display_name.trim() === '') {
    return <Redirect href="/onboarding/profile" />;
  }
  return (
    <HomeScreen
      onCreate={() => router.push('/links/new')}
      onSeeAll={() => router.push('/transactions')}
      onNavigate={(section) => router.replace(sectionPath(section))}
      onOpen={(path) => router.push(path)}
      onOpenOrders={(filter: OrderFilter) =>
        router.push({ pathname: '/orders', params: { state: filter } })
      }
    />
  );
}

export default function Index() {
  return (
    <AuthGate>
      <HomeRoute />
    </AuthGate>
  );
}
