import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { UpgradeProofScreen } from '../../src/features/verification/UpgradeProofScreen';

export default function VerificationProof() {
  const router = useRouter();
  return (
    <AuthGate>
      <UpgradeProofScreen
        onDone={() => router.replace('/verification')}
        onBack={() => router.replace('/verification')}
      />
    </AuthGate>
  );
}
