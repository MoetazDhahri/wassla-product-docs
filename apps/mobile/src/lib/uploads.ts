import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../i18n/messages';
import { newIdempotencyKey } from './idempotency';

export type UploadPurpose = components['schemas']['UploadPurpose'];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/** A photo the seller picked or took. `body` is what is sent to the storage URL. */
export interface PickedPhoto {
  body: Blob;
  contentType: string;
  sizeBytes: number;
  /** A local preview address, when the platform gives one. */
  previewUri?: string;
}

/**
 * Asks the seller for a photo. Returns null when they cancel. Screens take this as a prop so a
 * test can answer without a camera, and the platform build can bring its own picker.
 */
export type PhotoPicker = () => Promise<PickedPhoto | null>;

export type UploadResult = { ok: true; uploadId: string } | { ok: false; messageKey: MessageKey };

/** Sends the bytes to the signed URL. Replaceable in tests. */
export type PutFile = (
  url: string,
  headers: Record<string, string>,
  body: Blob,
) => Promise<{ ok: boolean }>;

const defaultPut: PutFile = async (url, headers, body) => {
  const response = await fetch(url, { method: 'PUT', headers, body });
  return { ok: response.ok };
};

/** True when the file can be uploaded as a photo: a known image type, at most 5 MB. */
export function checkPhoto(photo: PickedPhoto): 'ok' | 'type' | 'size' {
  if (!(IMAGE_TYPES as readonly string[]).includes(photo.contentType)) return 'type';
  if (photo.sizeBytes < 1 || photo.sizeBytes > MAX_UPLOAD_BYTES) return 'size';
  return 'ok';
}

/**
 * Uploads one photo: asks for a signed target (`POST /v1/uploads/intents`), sends the bytes to it,
 * and returns the `uploadId` to reference from the screen's own call. Pass the same `key` when the
 * seller retries the same photo, so a lost answer does not create a second target.
 */
export async function uploadPhoto(
  client: ApiClient,
  photo: PickedPhoto,
  purpose: UploadPurpose,
  options: { key?: string; put?: PutFile } = {},
): Promise<UploadResult> {
  const verdict = checkPhoto(photo);
  if (verdict === 'type') return { ok: false, messageKey: 'upload.error.type' };
  if (verdict === 'size') return { ok: false, messageKey: 'upload.error.size' };
  const put = options.put ?? defaultPut;
  try {
    const { data, error, response } = await client.POST('/v1/uploads/intents', {
      params: { header: { 'Idempotency-Key': options.key ?? newIdempotencyKey() } },
      body: { purpose, content_type: photo.contentType as ImageType, size_bytes: photo.sizeBytes },
    });
    if (!data) {
      if (isProblem(error) && error.message_key === 'error.rate_limited') {
        return { ok: false, messageKey: 'error.rate_limited' };
      }
      return {
        ok: false,
        messageKey: response.status === 422 ? 'upload.error.type' : 'upload.error.generic',
      };
    }
    const sent = await put(data.upload_url, data.headers, photo.body);
    return sent.ok
      ? { ok: true, uploadId: data.upload_id }
      : { ok: false, messageKey: 'upload.error.generic' };
  } catch {
    return { ok: false, messageKey: 'upload.error.offline' };
  }
}

/**
 * The picker used on the web: opens the browser's file chooser (the camera on a phone). On a phone
 * build there is no picker yet (no camera package is installed), so it returns null and the screen
 * keeps its "cannot add a photo here" text.
 */
export const defaultPhotoPicker: PhotoPicker = async () => {
  if (typeof document !== 'undefined') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp,image/heic';
      input.onchange = () => {
        const file = input.files?.[0];
        resolve(
          file
            ? {
                body: file,
                contentType: file.type,
                sizeBytes: file.size,
                previewUri: URL.createObjectURL(file),
              }
            : null,
        );
      };
      input.oncancel = () => resolve(null);
      input.click();
    });
  }
  try {
    const picker = await import('expo-image-picker');
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
    const result = await picker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: false,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    const response = await fetch(asset.uri);
    const body = await response.blob();
    return {
      body,
      contentType: asset.mimeType ?? 'image/jpeg',
      sizeBytes: asset.fileSize ?? body.size,
      previewUri: asset.uri,
    };
  } catch {
    return null;
  }
};

/** True when `defaultPhotoPicker` can open something on this platform. */
export const canPickPhotos = typeof document !== 'undefined';
