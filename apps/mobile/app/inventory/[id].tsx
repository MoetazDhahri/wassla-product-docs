import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ProductScreen } from '../../src/features/inventory/ProductScreen';

export default function Product() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <ProductScreen
        productId={id}
        onBack={() => router.replace('/inventory')}
        onOpenLink={(linkId) => router.push({ pathname: '/links/[id]', params: { id: linkId } })}
        onOpenOrder={(orderId) =>
          router.push({ pathname: '/orders/[id]', params: { id: orderId } })
        }
      />
    </AuthGate>
  );
}
