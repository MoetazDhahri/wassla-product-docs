import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../../src/auth/AuthGate';
import { EntryScreen } from '../../../src/features/books/EntryScreen';

export default function BookEntry() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <EntryScreen entryId={id} onBack={() => router.replace('/books')} />
    </AuthGate>
  );
}
