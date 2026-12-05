import { Share } from 'react-native';

/** Puts text on the clipboard where the platform allows it. Resolves false when it cannot. */
export type CopyText = (text: string) => Promise<boolean>;
/** Opens the system share sheet with some text. Resolves false when it cannot. */
export type ShareText = (text: string) => Promise<boolean>;

/** The web clipboard. A phone build without a clipboard package returns false and the screen says so. */
export const defaultCopyText: CopyText = async (text) => {
  const clipboard = (
    globalThis as { navigator?: { clipboard?: { writeText?: (v: string) => Promise<void> } } }
  ).navigator?.clipboard;
  if (!clipboard?.writeText) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export const defaultShareText: ShareText = async (text) => {
  try {
    await Share.share({ message: text });
    return true;
  } catch {
    return false;
  }
};
