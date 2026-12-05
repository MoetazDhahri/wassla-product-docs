import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ConsentsScreen } from '../../src/features/consents/ConsentsScreen';

export default function Consents() {
  const router = useRouter();
  return (
    <AuthGate>
      <ConsentsScreen
        onOpenPassport={() => router.push('/passport')}
        onNew={() => router.push('/consents/new')}
      />
    </AuthGate>
  );
}
