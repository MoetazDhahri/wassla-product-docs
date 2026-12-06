import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../../src/auth/AuthGate';
import { DraftReviewScreen } from '../../../src/features/assistant/DraftReviewScreen';

export default function DraftReview() {
  const router = useRouter();
  const { id, heard } = useLocalSearchParams<{ id: string; heard?: string }>();
  return (
    <AuthGate>
      <DraftReviewScreen
        proposalId={id}
        {...(heard ? { heard } : {})}
        onClose={() => router.replace('/assistant')}
        onOpenResult={(result) =>
          router.push(
            result.resource_type === 'link'
              ? { pathname: '/links/[id]', params: { id: result.resource_id } }
              : '/books',
          )
        }
      />
    </AuthGate>
  );
}
