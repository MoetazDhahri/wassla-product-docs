import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { NotificationsScreen } from '../src/features/notifications/NotificationsScreen';

export default function Notifications() {
  const router = useRouter();
  return (
    <AuthGate>
      <NotificationsScreen
        onBack={() => router.back()}
        onOpen={(path) => {
          const id = path.replace('/orders/', '');
          router.push({ pathname: '/orders/[id]', params: { id } });
        }}
      />
    </AuthGate>
  );
}
