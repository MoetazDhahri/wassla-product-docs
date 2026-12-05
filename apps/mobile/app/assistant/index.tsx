import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { AssistantScreen } from '../../src/features/assistant/AssistantScreen';

export default function Assistant() {
  const router = useRouter();
  return (
    <AuthGate>
      <AssistantScreen
        onOpenDraft={(id) => router.push({ pathname: '/assistant/draft/[id]', params: { id } })}
        onOpenVoice={() => router.push('/assistant/voice')}
        onOpenBooks={() => router.push('/books')}
        onOpenOrder={(id) => router.push({ pathname: '/orders/[id]', params: { id } })}
      />
    </AuthGate>
  );
}
