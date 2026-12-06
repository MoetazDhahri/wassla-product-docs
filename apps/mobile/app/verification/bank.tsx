import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { BankAccountScreen } from '../../src/features/verification/BankAccountScreen';

export default function VerificationBank() {
  const router = useRouter();
  return (
    <AuthGate>
      <BankAccountScreen
        onDone={() => router.replace('/verification')}
        onBack={() => router.replace('/verification')}
      />
    </AuthGate>
  );
}
