import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { DisputeDetailScreen } from '../../src/features/fulfilment/DisputeDetailScreen';

export default function DisputeDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <DisputeDetailScreen
        disputeId={id}
        onBack={() => router.replace('/disputes')}
        onReply={(disputeId) =>
          router.push({ pathname: '/disputes/respond/[id]', params: { id: disputeId } })
        }
        onAppeal={(disputeId) =>
          router.push({
            pathname: '/disputes/respond/[id]',
            params: { id: disputeId, mode: 'appeal' },
          })
        }
        onOpenOrder={(orderId) =>
          router.push({ pathname: '/orders/[id]', params: { id: orderId } })
        }
      />
    </AuthGate>
  );
}
