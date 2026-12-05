import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { VerificationHubScreen } from '../../src/features/verification/VerificationHubScreen';

export default function Verification() {
  const router = useRouter();
  return (
    <AuthGate>
      <VerificationHubScreen
        onOpenStep={(step, kind) => {
          if (step === 'id') {
            router.push({
              pathname: '/verification/id',
              params: kind === 'ID_BACK' ? { side: 'back' } : {},
            });
          } else if (step === 'selfie') router.push('/verification/selfie');
          else if (step === 'bank') router.push('/verification/bank');
          else router.push('/verification/proof');
        }}
        onBack={() => router.replace('/')}
      />
    </AuthGate>
  );
}
