import { AuthGate } from '../src/auth/AuthGate';
import { CreateLinkScreen } from '../src/features/create-link/CreateLinkScreen';

export default function Index() {
  return (
    <AuthGate>
      <CreateLinkScreen />
    </AuthGate>
  );
}
