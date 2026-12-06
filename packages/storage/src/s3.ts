import { createHash, createHmac } from 'node:crypto';
import type { SignedReadUrl, ObjectStore } from './object-store.js';
import { assertLinkTtl, type DocumentContentType } from './types.js';

export interface S3StorageConfig {
  readonly endpoint: string;
  readonly bucket: string;
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  /** MinIO and R2 use path-style by default; virtual-hosted is also supported. */
  readonly forcePathStyle?: boolean;
  readonly sessionToken?: string;
}

export interface S3PresignInput {
  readonly method: 'GET' | 'PUT' | 'DELETE';
  readonly key: string;
  readonly expiresInSeconds: number;
  readonly now?: Date;
}

/** RFC 3986 encoding, as required by SigV4. */
function awsUriEncode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeKey(key: string): string {
  return key.split('/').map(awsUriEncode).join('/');
}

function amzDate(date: Date): string {
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[:-]/g, '');
}

function hmac(key: string | Buffer, value: string): Buffer {
  return createHmac('sha256', key).update(value).digest();
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Produces an AWS SigV4 query-signed URL without an SDK. Works with S3, MinIO
 * and Cloudflare R2. The bucket stays private: the URL carries the only
 * credential and it expires after `X-Amz-Expires` seconds.
 */
export function presignS3Url(config: S3StorageConfig, input: S3PresignInput): SignedReadUrl {
  assertLinkTtl(input.expiresInSeconds);

  const endpoint = new URL(config.endpoint);
  const forcePathStyle = config.forcePathStyle ?? true;
  const host = forcePathStyle ? endpoint.host : `${config.bucket}.${endpoint.host}`;
  const basePath = endpoint.pathname.replace(/\/$/, '');
  const canonicalUri = forcePathStyle
    ? `${basePath}/${awsUriEncode(config.bucket)}/${encodeKey(input.key)}`
    : `${basePath}/${encodeKey(input.key)}`;

  const now = input.now ?? new Date();
  const dateStamp = amzDate(now).slice(0, 8);
  const timestamp = amzDate(now);
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const params: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${scope}`,
    'X-Amz-Date': timestamp,
    'X-Amz-Expires': String(input.expiresInSeconds),
    'X-Amz-SignedHeaders': 'host',
  };
  if (config.sessionToken) {
    params['X-Amz-Security-Token'] = config.sessionToken;
  }

  const canonicalQuery = Object.keys(params)
    .sort()
    .map((name) => `${awsUriEncode(name)}=${awsUriEncode(params[name] ?? '')}`)
    .join('&');
  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    input.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = ['AWS4-HMAC-SHA256', timestamp, scope, sha256Hex(canonicalRequest)].join(
    '\n',
  );

  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), config.region), 's3'),
    'aws4_request',
  );
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const url = `${endpoint.protocol}//${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  return {
    url,
    expiresAt: new Date(now.getTime() + input.expiresInSeconds * 1_000),
    expiresInSeconds: input.expiresInSeconds,
  };
}

export interface StorageFetcher {
  (
    url: string,
    init: { method: string; headers?: Record<string, string>; body?: Uint8Array },
  ): Promise<{ ok: boolean; status: number }>;
}

const defaultFetcher: StorageFetcher = async (url, init) =>
  fetch(url, init) as unknown as Promise<{ ok: boolean; status: number }>;

/** S3-compatible private object store (MinIO locally, R2/S3 in the cloud). */
export class S3ObjectStore implements ObjectStore {
  private readonly config: S3StorageConfig;
  private readonly fetcher: StorageFetcher;
  private readonly clock: () => Date;

  constructor(
    config: S3StorageConfig,
    options: { fetcher?: StorageFetcher; clock?: () => Date } = {},
  ) {
    this.config = config;
    this.fetcher = options.fetcher ?? defaultFetcher;
    this.clock = options.clock ?? (() => new Date());
  }

  async putObject(input: {
    key: string;
    body: Uint8Array;
    contentType: DocumentContentType;
  }): Promise<void> {
    const signed = presignS3Url(this.config, {
      method: 'PUT',
      key: input.key,
      expiresInSeconds: 60,
      now: this.clock(),
    });
    const response = await this.fetcher(signed.url, {
      method: 'PUT',
      headers: { 'content-type': input.contentType },
      body: input.body,
    });
    if (!response.ok) {
      throw new Error(`Private storage upload failed with status ${response.status}.`);
    }
  }

  async createSignedReadUrl(input: {
    key: string;
    expiresInSeconds: number;
    now?: Date;
  }): Promise<SignedReadUrl> {
    return presignS3Url(this.config, {
      method: 'GET',
      key: input.key,
      expiresInSeconds: input.expiresInSeconds,
      now: input.now ?? this.clock(),
    });
  }

  async deleteObject(key: string): Promise<void> {
    const signed = presignS3Url(this.config, {
      method: 'DELETE',
      key,
      expiresInSeconds: 60,
      now: this.clock(),
    });
    const response = await this.fetcher(signed.url, { method: 'DELETE' });
    if (!response.ok && response.status !== 404) {
      throw new Error(`Private storage delete failed with status ${response.status}.`);
    }
  }
}
