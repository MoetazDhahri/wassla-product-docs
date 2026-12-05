import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { IdCaptureScreen } from '../../src/features/verification/IdCaptureScreen';

export default function VerificationId() {
  const router = useRouter();
  const { side } = useLocalSearchParams<{ side?: string }>();
  return (
    <AuthGate>
      <IdCaptureScreen
        initialSide={side === 'back' ? 'back' : 'front'}
        onDone={() => router.replace('/verification/selfie')}
        onBack={() => router.replace('/verification')}
      />
    </AuthGate>
  );
}
