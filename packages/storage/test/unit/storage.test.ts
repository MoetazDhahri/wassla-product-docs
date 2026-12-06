import { describe, expect, it } from 'vitest';
import {
  InMemoryObjectStore,
  S3ObjectStore,
  SignatureVirusScanner,
  StorageError,
  assertLinkTtl,
  detectContentType,
  presignS3Url,
  validateDocumentUpload,
} from '../../src/index.js';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');

describe('document upload validation', () => {
  it('accepts a JPEG selfie and records its checksum', () => {
    const validated = validateDocumentUpload({
      kind: 'SELFIE',
      contentType: 'image/jpeg',
      bytes: JPEG,
    });

    expect(validated.contentType).toBe('image/jpeg');
    expect(validated.byteSize).toBe(JPEG.byteLength);
    expect(validated.extension).toBe('jpg');
    expect(validated.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('accepts a PDF RIB but not a PDF selfie', () => {
    expect(
      validateDocumentUpload({ kind: 'RIB', contentType: 'application/pdf', bytes: PDF }).extension,
    ).toBe('pdf');

    expect(() =>
      validateDocumentUpload({ kind: 'SELFIE', contentType: 'application/pdf', bytes: PDF }),
    ).toThrowError(StorageError);
  });

  it('rejects a file above the per-kind size limit', () => {
    const tooLarge = new Uint8Array(5 * 1024 * 1024 + 1);
    tooLarge.set(JPEG);

    expect(() =>
      validateDocumentUpload({ kind: 'ID_FRONT', contentType: 'image/jpeg', bytes: tooLarge }),
    ).toThrowError(/larger than the limit/);
  });

  it('rejects a declared image whose bytes are something else', () => {
    expect(() =>
      validateDocumentUpload({ kind: 'ID_BACK', contentType: 'image/png', bytes: JPEG }),
    ).toThrowError(/does not match/);
  });

  it('rejects empty files and unknown content', () => {
    expect(() =>
      validateDocumentUpload({
        kind: 'SELFIE',
        contentType: 'image/jpeg',
        bytes: new Uint8Array(),
      }),
    ).toThrowError(/empty/);

    expect(detectContentType(new TextEncoder().encode('<html>'))).toBeNull();
    expect(detectContentType(PNG)).toBe('image/png');
  });
});

describe('signed links', () => {
  const now = new Date('2026-12-05T10:00:00.000Z');

  it('serve a private object for 10 minutes and then fail', async () => {
    const store = new InMemoryObjectStore('test-storage-signing-secret');
    await store.putObject({ key: 'kyc/case/selfie.jpg', body: JPEG, contentType: 'image/jpeg' });

    const signed = await store.createSignedReadUrl({
      key: 'kyc/case/selfie.jpg',
      expiresInSeconds: 600,
      now,
    });

    expect(signed.expiresAt.toISOString()).toBe('2026-12-05T10:10:00.000Z');
    await expect(
      store.readSignedUrl(signed.url, new Date('2026-12-05T10:09:59.000Z')),
    ).resolves.toMatchObject({ contentType: 'image/jpeg' });
    await expect(
      store.readSignedUrl(signed.url, new Date('2026-12-05T10:10:00.000Z')),
    ).rejects.toThrowError(/expired/);
  });

  it('rejects a tampered signature and any link longer than 10 minutes', async () => {
    const store = new InMemoryObjectStore('test-storage-signing-secret');
    await store.putObject({ key: 'kyc/case/selfie.jpg', body: JPEG, contentType: 'image/jpeg' });
    const signed = await store.createSignedReadUrl({
      key: 'kyc/case/selfie.jpg',
      expiresInSeconds: 600,
      now,
    });

    const tampered = signed.url.replace(/signature=[^&]+$/, 'signature=forged');
    await expect(store.readSignedUrl(tampered, now)).rejects.toThrowError(/signature/);
    expect(() => assertLinkTtl(601)).toThrowError(/between 1 and 600/);
    expect(() => assertLinkTtl(0)).toThrowError(/between 1 and 600/);
  });

  it('has no public read path and does not expose the raw key', async () => {
    const store = new InMemoryObjectStore('test-storage-signing-secret');
    await store.putObject({ key: 'kyc/case/id.pdf', body: PDF, contentType: 'application/pdf' });

    expect('getObject' in store).toBe(false);
    expect('publicUrl' in store).toBe(false);
    expect(store.hasKey('kyc/case/id.pdf')).toBe(true);
  });
});

describe('S3 presigning', () => {
  const config = {
    endpoint: 'https://account.r2.cloudflarestorage.com',
    bucket: 'wassla-documents',
    region: 'auto',
    accessKeyId: 'test-access-key',
    secretAccessKey: 'test-secret-key',
  };

  it('produces a short-lived, path-style SigV4 URL', () => {
    const signed = presignS3Url(config, {
      method: 'GET',
      key: 'kyc/case/id front.jpg',
      expiresInSeconds: 600,
      now: new Date('2026-12-05T10:00:00.000Z'),
    });

    const url = new URL(signed.url);
    expect(url.origin).toBe('https://account.r2.cloudflarestorage.com');
    expect(url.pathname).toBe('/wassla-documents/kyc/case/id%20front.jpg');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(url.searchParams.get('X-Amz-Credential')).toContain('/auto/s3/aws4_request');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
    expect(signed.expiresAt.toISOString()).toBe('2026-12-05T10:10:00.000Z');
  });

  it('supports virtual-hosted buckets', () => {
    const signed = presignS3Url(
      { ...config, forcePathStyle: false },
      { method: 'GET', key: 'kyc/case/id.jpg', expiresInSeconds: 60 },
    );
    expect(new URL(signed.url).host).toBe('wassla-documents.account.r2.cloudflarestorage.com');
    expect(new URL(signed.url).pathname).toBe('/kyc/case/id.jpg');
  });

  it('uploads through a presigned PUT and refuses a failed write', async () => {
    const calls: Array<{ url: string; method: string; contentType?: string }> = [];
    const store = new S3ObjectStore(config, {
      fetcher: async (url, init) => {
        calls.push({
          url,
          method: init.method,
          ...(init.headers?.['content-type'] ? { contentType: init.headers['content-type'] } : {}),
        });
        return { ok: true, status: 200 };
      },
    });

    await store.putObject({ key: 'kyc/case/id.jpg', body: JPEG, contentType: 'image/jpeg' });
    expect(calls[0]?.method).toBe('PUT');
    expect(calls[0]?.contentType).toBe('image/jpeg');
    expect(new URL(calls[0]?.url ?? '').searchParams.get('X-Amz-Expires')).toBe('60');

    const failing = new S3ObjectStore(config, {
      fetcher: async () => ({ ok: false, status: 500 }),
    });
    await expect(
      failing.putObject({ key: 'kyc/case/id.jpg', body: JPEG, contentType: 'image/jpeg' }),
    ).rejects.toThrowError(/status 500/);
  });
});

describe('virus scanning', () => {
  it('flags the EICAR test file and clears normal bytes', async () => {
    const scanner = new SignatureVirusScanner();
    await expect(scanner.scan({ bytes: JPEG, contentType: 'image/jpeg' })).resolves.toBe('CLEAN');
    await expect(
      scanner.scan({
        bytes: new TextEncoder().encode('X5O!P%@AP EICAR-STANDARD-ANTIVIRUS-TEST-FILE!'),
        contentType: 'image/jpeg',
      }),
    ).resolves.toBe('INFECTED');
  });
});
