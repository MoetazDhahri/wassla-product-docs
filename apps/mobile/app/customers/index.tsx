import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CustomersScreen } from '../../src/features/customers/CustomersScreen';

export default function Customers() {
  const router = useRouter();
  return (
    <AuthGate>
      <CustomersScreen
        onOpen={(id) => router.push({ pathname: '/customers/[id]', params: { id } })}
        onAdd={() => router.push({ pathname: '/customers/[id]', params: { id: 'new' } })}
        onOpenBatch={(id) => router.push({ pathname: '/collections/[id]', params: { id } })}
      />
    </AuthGate>
  );
}
