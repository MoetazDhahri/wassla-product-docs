import { useMemo } from 'react';
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import type { AudioRecorder, RecordedAudio } from './assistant-api';

/** Phone recorder behind the same port the voice screen already tests with a fake. */
export function useDeviceAudioRecorder(): AudioRecorder {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  return useMemo<AudioRecorder>(
    () => ({
      available: true,
      start: async () => {
        const permission = await AudioModule.requestRecordingPermissionsAsync();
        if (!permission.granted) return 'denied';
        try {
          await AudioModule.setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            interruptionMode: 'doNotMix',
          });
          await recorder.prepareToRecordAsync();
          recorder.record();
          return 'recording';
        } catch {
          return 'unavailable';
        }
      },
      stop: async (): Promise<RecordedAudio | null> => {
        try {
          await recorder.stop();
          const uri = recorder.uri;
          if (!uri) return null;
          const response = await fetch(uri);
          const body = await response.blob();
          return {
            body,
            contentType: 'audio/mp4',
            sizeBytes: body.size,
          };
        } catch {
          return null;
        }
      },
      cancel: () => {
        void recorder.stop().catch(() => undefined);
      },
    }),
    [recorder],
  );
}
