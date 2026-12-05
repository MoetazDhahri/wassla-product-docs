import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { InventoryScreen } from '../../src/features/inventory/InventoryScreen';

export default function Inventory() {
  const router = useRouter();
  return (
    <AuthGate>
      <InventoryScreen
        onOpen={(id) => router.push({ pathname: '/inventory/[id]', params: { id } })}
        onAdd={() => router.push({ pathname: '/inventory/[id]', params: { id: 'new' } })}
      />
    </AuthGate>
  );
}
