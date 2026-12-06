import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { sectionPath } from '../src/components/SectionNav';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';

export default function Settings() {
  const router = useRouter();
  return (
    <AuthGate>
      <SettingsScreen
        onNavigate={(section) => router.replace(sectionPath(section))}
        onOpenNotifications={() => router.push('/notifications')}
        onOpenDisputes={() => router.push('/disputes')}
      />
    </AuthGate>
  );
}
