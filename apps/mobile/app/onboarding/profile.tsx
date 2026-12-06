import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ProfileBasicsScreen } from '../../src/features/profile/ProfileBasicsScreen';

export default function OnboardingProfile() {
  const router = useRouter();
  return (
    <AuthGate>
      <ProfileBasicsScreen onDone={() => router.replace('/verification')} />
    </AuthGate>
  );
}
