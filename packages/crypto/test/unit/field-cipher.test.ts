import { describe, expect, it } from 'vitest';
import {
  AesGcmFieldCipher,
  FieldCipherError,
  fieldKeyFromBase64,
  keyRingFromBase64,
  rotateFieldKey,
} from '../../src/index.js';

const keyA = Buffer.alloc(32, 1).toString('base64');
const keyB = Buffer.alloc(32, 2).toString('base64');
const context = 'kyc.payout_accounts.rib';

function cipher(): AesGcmFieldCipher {
  return new AesGcmFieldCipher(keyRingFromBase64({ activeKeyId: 'k1', activeKeyBase64: keyA }), {
    ivFactory: () => Buffer.alloc(12, 9),
  });
}

describe('AesGcmFieldCipher', () => {
  it('round-trips a RIB without storing the plaintext', () => {
    const encrypted = cipher().encrypt('TN5910006035183598478831', context);

    expect(encrypted).toMatch(/^v1\.k1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(encrypted).not.toContain('TN5910006035183598478831');
    expect(cipher().decrypt(encrypted, context)).toBe('TN5910006035183598478831');
  });

  it('binds the ciphertext to its field context', () => {
    const encrypted = cipher().encrypt('TN5910006035183598478831', context);

    expect(() => cipher().decrypt(encrypted, 'kyc.users.id_number')).toThrow(
      expect.objectContaining({ code: 'decrypt_failed' }),
    );
  });

  it('refuses a tampered token', () => {
    const encrypted = cipher().encrypt('TN5910006035183598478831', context);
    const parts = encrypted.split('.');
    const tag = parts[4] ?? '';
    parts[4] = `${tag.slice(0, -1)}${tag.endsWith('A') ? 'B' : 'A'}`;

    expect(() => cipher().decrypt(parts.join('.'), context)).toThrow(FieldCipherError);
  });

  it('keeps old rows readable after a key rotation', () => {
    const before = cipher();
    const encrypted = before.encrypt('TN5910006035183598478831', context);
    const rotated = rotateFieldKey(
      keyRingFromBase64({ activeKeyId: 'k1', activeKeyBase64: keyA }),
      'k2',
      keyB,
    );
    const after = new AesGcmFieldCipher(rotated);

    expect(after.decrypt(encrypted, context)).toBe('TN5910006035183598478831');
    const next = after.encrypt('TN5910006035183598478831', context);
    expect(next.startsWith('v1.k2.')).toBe(true);
  });

  it('fails closed when the key is missing', () => {
    const encrypted = cipher().encrypt('TN5910006035183598478831', context);
    const other = new AesGcmFieldCipher(
      keyRingFromBase64({ activeKeyId: 'k2', activeKeyBase64: keyB }),
    );

    expect(() => other.decrypt(encrypted, context)).toThrow(
      expect.objectContaining({ code: 'unknown_key' }),
    );
  });

  it('rejects malformed keys and empty fields', () => {
    expect(() => fieldKeyFromBase64(Buffer.alloc(16).toString('base64'))).toThrow(
      expect.objectContaining({ code: 'invalid_key' }),
    );
    expect(() => cipher().encrypt('', context)).toThrow(
      expect.objectContaining({ code: 'invalid_token' }),
    );
    expect(() => cipher().encrypt('abc', '')).toThrow(
      expect.objectContaining({ code: 'invalid_token' }),
    );
    expect(() => cipher().decrypt('not-a-token', context)).toThrow(
      expect.objectContaining({ code: 'invalid_token' }),
    );
  });
});
