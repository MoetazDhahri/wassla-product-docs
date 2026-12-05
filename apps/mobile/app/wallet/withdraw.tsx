import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { WithdrawScreen } from '../../src/features/wallet/WithdrawScreen';

export default function Withdraw() {
  const router = useRouter();
  return (
    <AuthGate>
      <WithdrawScreen
        onDone={(id) =>
          router.replace({ pathname: '/receipts/[id]', params: { id, kind: 'payout' } })
        }
        onAddBank={() => router.push('/verification/bank')}
      />
    </AuthGate>
  );
}
