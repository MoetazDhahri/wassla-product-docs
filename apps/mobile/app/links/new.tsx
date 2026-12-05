import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CreateLinkScreen } from '../../src/features/create-link/CreateLinkScreen';

export default function NewLink() {
  const router = useRouter();
  return (
    <AuthGate>
      <CreateLinkScreen onViewLinks={() => router.replace('/links')} />
    </AuthGate>
  );
}
