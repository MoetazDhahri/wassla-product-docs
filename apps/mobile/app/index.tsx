import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { LinksScreen } from '../src/features/links/LinksScreen';

export default function Index() {
  const router = useRouter();
  return (
    <AuthGate>
      <LinksScreen onCreate={() => router.push('/links/new')} />
    </AuthGate>
  );
}
