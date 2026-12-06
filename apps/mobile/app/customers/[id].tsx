import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CustomerScreen } from '../../src/features/customers/CustomerScreen';

export default function Customer() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <CustomerScreen
        customerId={id}
        onBack={() => router.replace('/customers')}
        onOpenBatch={(batchId) =>
          router.push({ pathname: '/collections/[id]', params: { id: batchId } })
        }
        onOpenEntry={(entryId) =>
          router.push({ pathname: '/books/entry/[id]', params: { id: entryId } })
        }
      />
    </AuthGate>
  );
}
