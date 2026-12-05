import { AuthGate } from '../../src/auth/AuthGate';
import { TopUpScreen } from '../../src/features/wallet/TopUpScreen';

export default function TopUp() {
  return (
    <AuthGate>
      <TopUpScreen />
    </AuthGate>
  );
}
