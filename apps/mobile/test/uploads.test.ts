import { describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { MAX_UPLOAD_BYTES, checkPhoto, uploadPhoto, type PickedPhoto } from '../src/lib/uploads';

const INTENT = {
  upload_id: '018f1a00-0000-7000-8000-000000000002',
  upload_url: 'https://uploads.wassla.example/u/018f1a00?sig=demo',
  method: 'PUT',
  headers: { 'Content-Type': 'image/jpeg' },
  expires_at: '2026-12-05T19:45:00Z',
};

const photo = (extra: Partial<PickedPhoto> = {}): PickedPhoto => ({
  body: new Blob(['x']),
  contentType: 'image/jpeg',
  sizeBytes: 1000,
  ...extra,
});

function clientWith(handler: (request: Request) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (request: Request) => handler(request));
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: 't',
    fetch: fetchMock as unknown as typeof fetch,
  });
  return { client, fetchMock };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('checkPhoto', () => {
  it('accepts a small photo and refuses other types and sizes', () => {
    expect(checkPhoto(photo())).toBe('ok');
    expect(checkPhoto(photo({ contentType: 'application/pdf' }))).toBe('type');
    expect(checkPhoto(photo({ sizeBytes: MAX_UPLOAD_BYTES + 1 }))).toBe('size');
    expect(checkPhoto(photo({ sizeBytes: 0 }))).toBe('size');
  });
});

describe('uploadPhoto', () => {
  it('asks for a target with the purpose, sends the bytes, and returns the upload id', async () => {
    const { client, fetchMock } = clientWith(() => json(INTENT, 201));
    const put = vi.fn(async () => ({ ok: true }));
    const result = await uploadPhoto(client, photo(), 'shipping_proof', { put });
    expect(result).toEqual({ ok: true, uploadId: INTENT.upload_id });
    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(new URL(request.url).pathname).toBe('/v1/uploads/intents');
    expect(request.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(JSON.parse(await request.clone().text())).toEqual({
      purpose: 'shipping_proof',
      content_type: 'image/jpeg',
      size_bytes: 1000,
    });
    expect(put).toHaveBeenCalledWith(INTENT.upload_url, INTENT.headers, expect.any(Blob));
  });

  it('does not call the server for a file it already knows is unusable', async () => {
    const { client, fetchMock } = clientWith(() => json(INTENT, 201));
    const result = await uploadPhoto(client, photo({ contentType: 'text/plain' }), 'kyc_document');
    expect(result).toEqual({ ok: false, messageKey: 'upload.error.type' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says the photo was not uploaded when the storage call fails or the network is down', async () => {
    const { client } = clientWith(() => json(INTENT, 201));
    const failed = await uploadPhoto(client, photo(), 'kyc_document', {
      put: async () => ({ ok: false }),
    });
    expect(failed).toEqual({ ok: false, messageKey: 'upload.error.generic' });

    const offline = createWasslaClient({
      baseUrl: 'http://api.test',
      fetch: (async () => {
        throw new TypeError('fetch failed');
      }) as unknown as typeof fetch,
    });
    expect(await uploadPhoto(offline, photo(), 'kyc_document')).toEqual({
      ok: false,
      messageKey: 'upload.error.offline',
    });
  });

  it('reuses the key it is given', async () => {
    const { client, fetchMock } = clientWith(() => json(INTENT, 201));
    await uploadPhoto(client, photo(), 'books_evidence', {
      key: 'same-key-12345',
      put: async () => ({ ok: true }),
    });
    expect((fetchMock.mock.calls[0]?.[0] as Request).headers.get('Idempotency-Key')).toBe(
      'same-key-12345',
    );
  });
});
