import { useCallback, useRef, useState } from 'react';
import type { ApiClient } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import {
  canPickPhotos,
  defaultPhotoPicker,
  uploadPhoto,
  type PhotoPicker,
  type PickedPhoto,
  type UploadPurpose,
} from '../../lib/uploads';

export interface UploadItem {
  id: string;
  photo: PickedPhoto;
  /** Reused when the seller retries the same photo, so a lost answer makes no second target. */
  key: string;
  status: 'uploading' | 'done' | 'failed';
  uploadId?: string;
  messageKey?: MessageKey;
}

export interface PhotoUploads {
  items: UploadItem[];
  max: number;
  /** False when this device has no way to pick a photo yet. */
  canPick: boolean;
  add: () => Promise<void>;
  retry: (id: string) => Promise<void>;
  remove: (id: string) => void;
  uploading: boolean;
  failed: boolean;
  /** Upload identifiers of the photos that arrived, in the order they were added. */
  uploadIds: string[];
}

/**
 * The photos of one slot or gallery. A picked photo is kept on the device and uploaded at once;
 * when the upload fails it stays, with its reason, and can be sent again. With `max` of 1, adding
 * replaces the photo.
 */
export function usePhotoUploads(
  client: ApiClient,
  purpose: UploadPurpose,
  pickPhoto: PhotoPicker | undefined,
  max: number,
): PhotoUploads {
  const picker = pickPhoto ?? (canPickPhotos ? defaultPhotoPicker : undefined);
  const [items, setItems] = useState<UploadItem[]>([]);
  const counter = useRef(0);
  const current = useRef<UploadItem[]>([]);
  current.current = items;

  const patch = useCallback((id: string, change: Partial<UploadItem>) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }, []);

  const send = useCallback(
    async (item: UploadItem) => {
      patch(item.id, { status: 'uploading' });
      const result = await uploadPhoto(client, item.photo, purpose, { key: item.key });
      if (result.ok) patch(item.id, { status: 'done', uploadId: result.uploadId });
      else patch(item.id, { status: 'failed', messageKey: result.messageKey });
    },
    [client, purpose, patch],
  );

  const add = useCallback(async () => {
    if (!picker) return;
    if (max > 1 && current.current.length >= max) return;
    const photo = await picker();
    if (!photo) return;
    counter.current += 1;
    const item: UploadItem = {
      id: `photo-${counter.current}`,
      photo,
      key: newIdempotencyKey(),
      status: 'uploading',
    };
    setItems((list) => (max === 1 ? [item] : [...list, item]));
    await send(item);
  }, [picker, max, send]);

  const retry = useCallback(
    async (id: string) => {
      const item = current.current.find((entry) => entry.id === id);
      if (item) await send(item);
    },
    [send],
  );

  const remove = useCallback((id: string) => {
    setItems((list) => list.filter((item) => item.id !== id));
  }, []);

  return {
    items,
    max,
    canPick: picker !== undefined,
    add,
    retry,
    remove,
    uploading: items.some((item) => item.status === 'uploading'),
    failed: items.some((item) => item.status === 'failed'),
    uploadIds: items.flatMap((item) => (item.uploadId ? [item.uploadId] : [])),
  };
}
