import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { LinkDetailScreen } from '../../src/features/links/LinkDetailScreen';

export default function LinkDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <LinkDetailScreen linkId={id} onBack={() => router.replace('/links')} />
    </AuthGate>
  );
}
