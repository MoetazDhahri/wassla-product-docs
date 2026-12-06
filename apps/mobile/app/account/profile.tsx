import { AuthGate } from '../../src/auth/AuthGate';
import { BusinessProfileScreen } from '../../src/features/profile/BusinessProfileScreen';

export default function AccountProfile() {
  return (
    <AuthGate>
      <BusinessProfileScreen />
    </AuthGate>
  );
}
