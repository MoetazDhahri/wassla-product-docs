import { useCallback, useRef, useState } from 'react';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import {
  canPickPhotos,
  checkPhoto,
  defaultPhotoPicker,
  uploadPhoto,
  type PhotoPicker,
  type PickedPhoto,
  type PutFile,
} from '../../lib/uploads';
import { registerDocument, type KycChecklistItem, type KycDocumentKind } from './kyc-api';

export type DocumentPhase = 'idle' | 'picked' | 'sending' | 'sent';

export interface KycDocument {
  kind: KycDocumentKind;
  photo: PickedPhoto | null;
  phase: DocumentPhase;
  /** Why the last step did not work, or null. */
  problem: MessageKey | null;
  /** False when this device cannot pick a photo at all. */
  available: boolean;
  item: KycChecklistItem | null;
  pick: () => Promise<void>;
  /** Uploads the photo and attaches it to the verification file. */
  send: () => Promise<boolean>;
  /** Forgets the photo so a new one can be chosen. */
  retake: () => void;
}

/**
 * One document of the verification file: pick a photo, upload it (`kyc_document`), register it
 * with `POST /v1/kyc/documents`. Retrying the same photo reuses the same idempotency keys and the
 * upload that already worked; a new photo gets new keys.
 */
export function useKycDocument(
  kind: KycDocumentKind,
  pickPhoto: PhotoPicker = defaultPhotoPicker,
  putFile?: PutFile,
): KycDocument {
  const client = useApi();
  const { signOut } = useSession();
  const { lang } = useI18n();
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [phase, setPhase] = useState<DocumentPhase>('idle');
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [item, setItem] = useState<KycChecklistItem | null>(null);
  const attempt = useRef<{ upload: string; register: string; uploadId: string | null }>({
    upload: newIdempotencyKey(),
    register: newIdempotencyKey(),
    uploadId: null,
  });

  const available = pickPhoto !== defaultPhotoPicker || canPickPhotos;

  const pick = useCallback(async () => {
    setProblem(null);
    const picked = await pickPhoto();
    if (!picked) return;
    const verdict = checkPhoto(picked);
    if (verdict !== 'ok') {
      setProblem(verdict === 'type' ? 'upload.error.type' : 'upload.error.size');
      return;
    }
    attempt.current = {
      upload: newIdempotencyKey(),
      register: newIdempotencyKey(),
      uploadId: null,
    };
    setPhoto(picked);
    setItem(null);
    setPhase('picked');
  }, [pickPhoto]);

  const send = useCallback(async () => {
    if (!photo) return false;
    setPhase('sending');
    setProblem(null);
    const fail = (key: MessageKey) => {
      setProblem(key === 'upload.error.offline' ? 'verification.capture.offlineKept' : key);
      setPhase('picked');
      return false;
    };
    if (!attempt.current.uploadId) {
      const uploaded = await uploadPhoto(client, photo, 'kyc_document', {
        key: attempt.current.upload,
        ...(putFile ? { put: putFile } : {}),
      });
      if (!uploaded.ok) return fail(uploaded.messageKey);
      attempt.current.uploadId = uploaded.uploadId;
    }
    const registered = await registerDocument(
      client,
      kind,
      attempt.current.uploadId,
      attempt.current.register,
      lang,
    );
    if (!registered.ok) {
      if (registered.unauthenticated) signOut();
      return fail(registered.messageKey);
    }
    setItem(registered.value);
    setPhase('sent');
    return true;
  }, [client, kind, lang, photo, putFile, signOut]);

  const retake = useCallback(() => {
    setPhoto(null);
    setItem(null);
    setProblem(null);
    setPhase('idle');
  }, []);

  return { kind, photo, phase, problem, available, item, pick, send, retake };
}
