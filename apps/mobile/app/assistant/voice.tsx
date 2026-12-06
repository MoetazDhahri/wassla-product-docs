import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { VoiceCaptureScreen } from '../../src/features/assistant/VoiceCaptureScreen';
import { useDeviceAudioRecorder } from '../../src/features/assistant/useDeviceRecorder';

/** The phone recorder is behind the native hook; web and tests keep the typed fallback. */
export default function Voice() {
  const router = useRouter();
  const recordAudio = useDeviceAudioRecorder();
  return (
    <AuthGate>
      <VoiceCaptureScreen
        recordAudio={recordAudio}
        onTypeInstead={() => router.replace('/assistant')}
        onCancel={() => router.back()}
        onDraft={(id, heard) =>
          router.replace({ pathname: '/assistant/draft/[id]', params: { id, heard } })
        }
      />
    </AuthGate>
  );
}
