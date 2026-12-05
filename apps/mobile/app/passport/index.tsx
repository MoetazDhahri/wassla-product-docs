import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { PassportScreen } from '../../src/features/passport/PassportScreen';

export default function Passport() {
  const router = useRouter();
  return (
    <AuthGate>
      <PassportScreen
        onShare={() => router.push('/consents/new')}
        onOpenConsents={() => router.push('/consents')}
      />
    </AuthGate>
  );
}
