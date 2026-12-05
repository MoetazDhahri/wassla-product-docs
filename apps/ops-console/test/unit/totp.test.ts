import { describe, expect, it } from 'vitest';
import { generateTotp, verifyTotp } from '../../src/index.js';

const SECRET = 'JBSWY3DPEHPK3PXP';
const NOW = new Date('2026-12-05T10:00:00.000Z');

describe('TOTP second factor', () => {
  it('generates and verifies the current code', () => {
    const code = generateTotp(SECRET, NOW);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotp(SECRET, code, NOW)).toBe(true);
  });

  it('accepts one step of clock drift and refuses older codes', () => {
    const code = generateTotp(SECRET, NOW);
    expect(verifyTotp(SECRET, code, new Date(NOW.getTime() + 30_000))).toBe(true);
    expect(verifyTotp(SECRET, code, new Date(NOW.getTime() + 90_000))).toBe(false);
  });

  it('rejects a wrong or malformed code', () => {
    expect(verifyTotp(SECRET, '000000', NOW)).toBe(false);
    expect(verifyTotp(SECRET, '12ab', NOW)).toBe(false);
    expect(verifyTotp(SECRET, '', NOW)).toBe(false);
  });

  it('rejects an invalid base32 secret', () => {
    expect(() => generateTotp('not-base32!', NOW)).toThrowError(/base32/);
  });
});
