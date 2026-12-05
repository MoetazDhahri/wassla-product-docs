import { AuthGate } from '../src/auth/AuthGate';
import { PayoutSettingsScreen } from '../src/features/wallet/PayoutSettingsScreen';

export default function PayoutSettings() {
  // "Change bank account" opens the bank account screen (SC-08); the orchestrator wires `onChangeBank`.
  return (
    <AuthGate>
      <PayoutSettingsScreen onChangeBank={() => undefined} />
    </AuthGate>
  );
}
