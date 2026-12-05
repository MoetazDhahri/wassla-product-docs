import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { sectionPath } from '../../src/components/SectionNav';
import { ORDER_FILTERS, type OrderFilter } from '../../src/features/orders/look';
import { OrdersScreen } from '../../src/features/orders/OrdersScreen';

/** The dashboard opens this route with `?state=`, so the list starts filtered. */
function asFilter(value: string | string[] | undefined): OrderFilter {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate !== undefined && (ORDER_FILTERS as readonly string[]).includes(candidate)
    ? (candidate as OrderFilter)
    : 'ALL';
}

export default function Orders() {
  const router = useRouter();
  const params = useLocalSearchParams<{ state?: string }>();
  return (
    <AuthGate>
      <OrdersScreen
        initialFilter={asFilter(params.state)}
        onOpen={(id) => router.push({ pathname: '/orders/[id]', params: { id } })}
        onNavigate={(section) => router.replace(sectionPath(section))}
      />
    </AuthGate>
  );
}
