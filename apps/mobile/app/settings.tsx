import { useRouter } from 'expo-router';
import { AuthGate } from '../src/auth/AuthGate';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';

export default function Settings() {
  const router = useRouter();
  return (
    <AuthGate>
      <SettingsScreen
        onOpenProfile={() => router.push('/account/profile')}
        onOpenPayout={() => router.push('/payout-settings')}
        onOpenVerification={() => router.push('/verification')}
        onOpenConsents={() => router.push('/consents')}
        onOpenSecurity={() => router.push('/account/security')}
        onOpenHelp={() => router.push('/account/help')}
        onOpenAbout={() => router.push('/account/about')}
        onOpenNotifications={() => router.push('/notifications')}
      />
    </AuthGate>
  );
}
