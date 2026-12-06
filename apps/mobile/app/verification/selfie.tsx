import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { SelfieCaptureScreen } from '../../src/features/verification/SelfieCaptureScreen';

export default function VerificationSelfie() {
  const router = useRouter();
  return (
    <AuthGate>
      <SelfieCaptureScreen
        onDone={() => router.replace('/verification')}
        onBack={() => router.replace('/verification')}
      />
    </AuthGate>
  );
}
