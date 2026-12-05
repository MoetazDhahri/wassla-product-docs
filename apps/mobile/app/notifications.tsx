import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { NotificationsScreen } from '../src/features/notifications/NotificationsScreen';

export default function Notifications() {
  const router = useRouter();
  return (
    <AuthGate>
      <NotificationsScreen
        onOpenPath={(path) => router.push(path as never)}
        onCreateLink={() => router.push('/links/new')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </AuthGate>
  );
}
