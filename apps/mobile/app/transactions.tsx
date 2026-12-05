import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { sectionPath } from '../src/components/SectionNav';
import { TransactionsScreen } from '../src/features/transactions/TransactionsScreen';

export default function Transactions() {
  const router = useRouter();
  return (
    <AuthGate>
      <TransactionsScreen onNavigate={(section) => router.replace(sectionPath(section))} />
    </AuthGate>
  );
}
