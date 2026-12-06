import { createHmac, timingSafeEqual } from 'node:crypto';
import { StorageError, assertLinkTtl, type DocumentContentType } from './types.js';

export interface SignedReadUrl {
  readonly url: string;
  readonly expiresAt: Date;
  readonly expiresInSeconds: number;
}

export interface ObjectStore {
  putObject(input: {
    key: string;
    body: Uint8Array;
    contentType: DocumentContentType;
  }): Promise<void>;
  createSignedReadUrl(input: {
    key: string;
    expiresInSeconds: number;
    now?: Date;
  }): Promise<SignedReadUrl>;
  deleteObject(key: string): Promise<void>;
}

export interface StoredObject {
  readonly body: Uint8Array;
  readonly contentType: DocumentContentType;
}

function sign(key: string, expires: number, secret: string): string {
  return createHmac('sha256', secret).update(`${key}\n${expires}`).digest('base64url');
}

function sameSignature(expected: string, actual: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Test/local adapter that behaves like private storage: objects are only
 * readable through a signed, expiring URL. There is intentionally no public
 * read method, mirroring the private bucket in production (BR-SEC-04).
 */
export class InMemoryObjectStore implements ObjectStore {
  private readonly objects = new Map<string, StoredObject>();

  constructor(
    private readonly signingSecret: string,
    private readonly clock: () => Date = () => new Date(),
  ) {
    if (signingSecret.length < 16) {
      throw new Error('The in-memory signing secret must be at least 16 characters.');
    }
  }

  async putObject(input: {
    key: string;
    body: Uint8Array;
    contentType: DocumentContentType;
  }): Promise<void> {
    if (!input.key) throw new StorageError('validation_failed', 'A storage key is required.', 400);
    if (input.body.byteLength === 0) {
      throw new StorageError('empty_file', 'The file is empty.', 422);
    }
    this.objects.set(input.key, {
      body: new Uint8Array(input.body),
      contentType: input.contentType,
    });
  }

  async createSignedReadUrl(input: {
    key: string;
    expiresInSeconds: number;
    now?: Date;
  }): Promise<SignedReadUrl> {
    assertLinkTtl(input.expiresInSeconds);
    if (!this.objects.has(input.key)) {
      throw new StorageError('not_found', 'The document was not found.', 404);
    }

    const now = input.now ?? this.clock();
    const expires = Math.floor(now.getTime() / 1_000) + input.expiresInSeconds;
    const signature = sign(input.key, expires, this.signingSecret);
    const url = `memory://documents/${encodeURIComponent(input.key)}?expires=${expires}&signature=${signature}`;

    return {
      url,
      expiresAt: new Date(expires * 1_000),
      expiresInSeconds: input.expiresInSeconds,
    };
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }

  /** Test helper: follows a signed link and applies the expiry check. */
  async readSignedUrl(url: string, now: Date = this.clock()): Promise<StoredObject> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new StorageError('invalid_link', 'The signed link is malformed.', 403);
    }
    if (parsed.protocol !== 'memory:' || parsed.hostname !== 'documents') {
      throw new StorageError('invalid_link', 'The signed link is malformed.', 403);
    }

    const key = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
    const expires = Number(parsed.searchParams.get('expires'));
    const signature = parsed.searchParams.get('signature') ?? '';
    if (!Number.isInteger(expires) || !signature) {
      throw new StorageError('invalid_link', 'The signed link is malformed.', 403);
    }
    if (!sameSignature(sign(key, expires, this.signingSecret), signature)) {
      throw new StorageError('invalid_link', 'The signed link signature is invalid.', 403);
    }
    if (now.getTime() >= expires * 1_000) {
      throw new StorageError('invalid_link', 'The signed link has expired.', 403);
    }

    const object = this.objects.get(key);
    if (!object) {
      throw new StorageError('not_found', 'The document was not found.', 404);
    }
    return object;
  }

  /** Test helper only; production storage has no enumeration endpoint. */
  hasKey(key: string): boolean {
    return this.objects.has(key);
  }
}
