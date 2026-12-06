import { unavailableRecorder, type AudioRecorder } from './assistant-api';

/** Web and tests use the typed fallback; the native build replaces this file. */
export function useDeviceAudioRecorder(): AudioRecorder {
  return unavailableRecorder;
}
