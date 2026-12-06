import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { BooksScreen } from '../../src/features/books/BooksScreen';

export default function Books() {
  const router = useRouter();
  return (
    <AuthGate>
      <BooksScreen
        onOpenEntry={(id) => router.push({ pathname: '/books/entry/[id]', params: { id } })}
        onVoice={() => router.push('/assistant/voice')}
      />
    </AuthGate>
  );
}
