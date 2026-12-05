import { createHmac } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export interface TotpOptions {
  readonly periodSeconds?: number;
  readonly digits?: number;
  readonly window?: number;
}

function decodeBase32(secret: string): Buffer {
  const normalized = secret.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const character of normalized) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index === -1) throw new Error('The TOTP secret is not valid base32.');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function codeForCounter(key: Buffer, counter: number, digits: number): string {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(buffer).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/** RFC 6238 TOTP, used as the Ops second factor (P2-016). */
export function generateTotp(secret: string, now: Date, options: TotpOptions = {}): string {
  const periodSeconds = options.periodSeconds ?? 30;
  const digits = options.digits ?? 6;
  const counter = Math.floor(now.getTime() / 1_000 / periodSeconds);
  return codeForCounter(decodeBase32(secret), counter, digits);
}

/**
 * Verifies a code with a one-step window on each side so a slightly early or
 * late entry is accepted, while expired codes are refused.
 */
export function verifyTotp(
  secret: string,
  code: string,
  now: Date,
  options: TotpOptions = {},
): boolean {
  const digits = options.digits ?? 6;
  const window = options.window ?? 1;
  const normalized = code.trim();
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) return false;

  const periodSeconds = options.periodSeconds ?? 30;
  const counter = Math.floor(now.getTime() / 1_000 / periodSeconds);
  const key = decodeBase32(secret);
  for (let offset = -window; offset <= window; offset += 1) {
    if (codeForCounter(key, counter + offset, digits) === normalized) return true;
  }
  return false;
}
