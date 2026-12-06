import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

export type FieldCipherErrorCode =
  'invalid_key' | 'invalid_token' | 'unknown_key' | 'decrypt_failed';

export class FieldCipherError extends Error {
  constructor(
    readonly code: FieldCipherErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'FieldCipherError';
  }
}

export interface FieldKeyRing {
  readonly activeKeyId: string;
  readonly keys: ReadonlyMap<string, Buffer>;
}

export interface KeyRingInput {
  activeKeyId: string;
  activeKeyBase64: string;
  /** Read-only keys kept for decrypting old rows during rotation. */
  previousKeysBase64?: Readonly<Record<string, string>>;
}

export interface FieldCipherOptions {
  ivFactory?: () => Buffer;
}

/**
 * P2-026: AES-256-GCM for ID numbers and RIBs. The token embeds the key id so
 * rotation keeps old rows readable while every new write uses the active key.
 * The context (for example `kyc.payout_accounts.rib`) is authenticated, so a
 * ciphertext moved to another column fails to decrypt.
 */
export class AesGcmFieldCipher {
  private readonly ivFactory: () => Buffer;

  constructor(
    private readonly ring: FieldKeyRing,
    options: FieldCipherOptions = {},
  ) {
    validateRing(ring);
    this.ivFactory = options.ivFactory ?? (() => randomBytes(IV_BYTES));
  }

  encrypt(plaintext: string, context: string): string {
    if (plaintext.length === 0) {
      throw new FieldCipherError('invalid_token', 'Plaintext must not be empty.');
    }
    if (context.length === 0) {
      throw new FieldCipherError('invalid_token', 'A context is required.');
    }
    const key = this.ring.keys.get(this.ring.activeKeyId);
    if (!key) throw new FieldCipherError('unknown_key', 'The active key is missing.');

    const iv = this.ivFactory();
    if (iv.length !== IV_BYTES) {
      throw new FieldCipherError('invalid_token', 'The IV must be 12 bytes.');
    }
    const cipher = createCipheriv(ALGORITHM, key, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();

    return [
      VERSION,
      this.ring.activeKeyId,
      iv.toString('base64url'),
      ciphertext.toString('base64url'),
      tag.toString('base64url'),
    ].join('.');
  }

  decrypt(token: string, context: string): string {
    if (context.length === 0) {
      throw new FieldCipherError('invalid_token', 'A context is required.');
    }
    const parts = token.split('.');
    if (parts.length !== 5 || parts[0] !== VERSION) {
      throw new FieldCipherError('invalid_token', 'The encrypted field is malformed.');
    }
    const [, keyId = '', ivPart = '', ciphertextPart = '', tagPart = ''] = parts;
    if (!KEY_ID_PATTERN.test(keyId)) {
      throw new FieldCipherError('invalid_token', 'The encrypted field has a bad key id.');
    }
    const key = this.ring.keys.get(keyId);
    if (!key) {
      throw new FieldCipherError('unknown_key', 'The encryption key is not available.');
    }

    const iv = Buffer.from(ivPart, 'base64url');
    const ciphertext = Buffer.from(ciphertextPart, 'base64url');
    const tag = Buffer.from(tagPart, 'base64url');
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
      throw new FieldCipherError('invalid_token', 'The encrypted field is malformed.');
    }

    try {
      const decipher = createDecipheriv(ALGORITHM, key, iv);
      decipher.setAAD(Buffer.from(context, 'utf8'));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    } catch {
      throw new FieldCipherError('decrypt_failed', 'The encrypted field could not be opened.');
    }
  }
}

export function keyRingFromBase64(input: KeyRingInput): FieldKeyRing {
  if (!KEY_ID_PATTERN.test(input.activeKeyId)) {
    throw new FieldCipherError('invalid_key', 'The active key id is invalid.');
  }
  const keys = new Map<string, Buffer>();
  keys.set(input.activeKeyId, fieldKeyFromBase64(input.activeKeyBase64));
  for (const [keyId, value] of Object.entries(input.previousKeysBase64 ?? {})) {
    if (!KEY_ID_PATTERN.test(keyId)) {
      throw new FieldCipherError('invalid_key', `The key id ${keyId} is invalid.`);
    }
    keys.set(keyId, fieldKeyFromBase64(value));
  }
  return { activeKeyId: input.activeKeyId, keys };
}

export function fieldKeyFromBase64(value: string): Buffer {
  const key = Buffer.from(value, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new FieldCipherError('invalid_key', 'A field key must be 32 bytes.');
  }
  return key;
}

export function rotateFieldKey(
  ring: FieldKeyRing,
  newKeyId: string,
  newKeyBase64: string,
): FieldKeyRing {
  if (!KEY_ID_PATTERN.test(newKeyId)) {
    throw new FieldCipherError('invalid_key', 'The new key id is invalid.');
  }
  const keys = new Map(ring.keys);
  keys.set(newKeyId, fieldKeyFromBase64(newKeyBase64));
  return { activeKeyId: newKeyId, keys };
}

function validateRing(ring: FieldKeyRing): void {
  if (!KEY_ID_PATTERN.test(ring.activeKeyId)) {
    throw new FieldCipherError('invalid_key', 'The active key id is invalid.');
  }
  if (!ring.keys.has(ring.activeKeyId)) {
    throw new FieldCipherError('invalid_key', 'The active key is missing.');
  }
  for (const [keyId, key] of ring.keys) {
    if (!KEY_ID_PATTERN.test(keyId) || key.length !== KEY_BYTES) {
      throw new FieldCipherError('invalid_key', `The key ${keyId} is invalid.`);
    }
  }
}
