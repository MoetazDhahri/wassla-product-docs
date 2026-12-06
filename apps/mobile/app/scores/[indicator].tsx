import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ScoreExplanationScreen } from '../../src/features/scores/ScoreExplanationScreen';

export default function ScoreExplanation() {
  const router = useRouter();
  const { indicator } = useLocalSearchParams<{ indicator: string }>();
  return (
    <AuthGate>
      <ScoreExplanationScreen scoreId={indicator} onBack={() => router.replace('/scores')} />
    </AuthGate>
  );
}
