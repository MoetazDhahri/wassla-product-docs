import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ReceiptScreen } from '../../src/features/wallet/ReceiptScreen';

export default function Receipt() {
  const router = useRouter();
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>();
  return (
    <AuthGate>
      <ReceiptScreen
        id={id}
        kind={kind === 'payout' ? 'payout' : 'entry'}
        onBack={() => router.replace('/wallet')}
        onOpenOrder={(orderId) =>
          router.push({ pathname: '/orders/[id]', params: { id: orderId } })
        }
      />
    </AuthGate>
  );
}
