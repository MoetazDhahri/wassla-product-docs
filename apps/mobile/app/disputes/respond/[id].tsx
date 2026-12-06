import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../../src/auth/AuthGate';
import { RespondScreen } from '../../../src/features/fulfilment/RespondScreen';

export default function RespondToDispute() {
  const router = useRouter();
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const open = (disputeId: string) =>
    router.replace({ pathname: '/disputes/[id]', params: { id: disputeId } });
  return (
    <AuthGate>
      <RespondScreen
        disputeId={id}
        mode={mode === 'appeal' ? 'appeal' : 'respond'}
        onBack={open}
        onDone={open}
      />
    </AuthGate>
  );
}
