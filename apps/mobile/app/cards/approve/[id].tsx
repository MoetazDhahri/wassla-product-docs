import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../../src/auth/AuthGate';
import { CardApprovalScreen } from '../../../src/features/cards/CardApprovalScreen';

/** Opened from the card payment push; `id` is the challenge id. */
export default function CardApproval() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <CardApprovalScreen challengeId={id} onDone={() => router.replace('/cards')} />
    </AuthGate>
  );
}
