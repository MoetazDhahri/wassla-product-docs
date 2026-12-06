import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { TransactionsScreen } from '../src/features/transactions/TransactionsScreen';

export default function Transactions() {
  const router = useRouter();
  return (
    <AuthGate>
      <TransactionsScreen
        onOpenReceipt={(id) => router.push({ pathname: '/receipts/[id]', params: { id } })}
      />
    </AuthGate>
  );
}
