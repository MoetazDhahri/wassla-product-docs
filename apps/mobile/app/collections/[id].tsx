import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CollectionsScreen } from '../../src/features/collections/CollectionsScreen';

export default function Collections() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <CollectionsScreen
        batchId={id}
        onBack={() => router.replace('/customers')}
        onOpenCustomer={(customerId) =>
          router.push({ pathname: '/customers/[id]', params: { id: customerId } })
        }
      />
    </AuthGate>
  );
}
