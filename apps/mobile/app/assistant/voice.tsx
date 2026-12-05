import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { VoiceCaptureScreen } from '../../src/features/assistant/VoiceCaptureScreen';

/** No audio package yet: the default recorder is unavailable and the screen offers "Type instead". */
export default function Voice() {
  const router = useRouter();
  return (
    <AuthGate>
      <VoiceCaptureScreen
        onTypeInstead={() => router.replace('/assistant')}
        onCancel={() => router.back()}
        onDraft={(id, heard) =>
          router.replace({ pathname: '/assistant/draft/[id]', params: { id, heard } })
        }
      />
    </AuthGate>
  );
}
