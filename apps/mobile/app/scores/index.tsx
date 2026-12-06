import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { ScoresScreen } from '../../src/features/scores/ScoresScreen';

export default function Scores() {
  const router = useRouter();
  return (
    <AuthGate>
      <ScoresScreen
        onOpenScore={(id) =>
          router.push({ pathname: '/scores/[indicator]', params: { indicator: id } })
        }
      />
    </AuthGate>
  );
}
