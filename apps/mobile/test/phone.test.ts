import { describe, expect, it } from 'vitest';
import { normalizeCode, normalizePhone } from '../src/features/sign-in/phone';

describe('normalizePhone', () => {
  it('adds +216 to a bare 8-digit Tunisian number, ignoring spaces', () => {
    expect(normalizePhone('20 000 000')).toEqual({ ok: true, e164: '+21620000000' });
    expect(normalizePhone('20000000')).toEqual({ ok: true, e164: '+21620000000' });
  });

  it('keeps an international number as typed', () => {
    expect(normalizePhone('+33 6 12 34 56 78')).toEqual({ ok: true, e164: '+33612345678' });
    expect(normalizePhone('0033612345678')).toEqual({ ok: true, e164: '+33612345678' });
  });

  it('accepts Arabic-Indic digits', () => {
    expect(normalizePhone('٢٠ ٠٠٠ ٠٠٠')).toEqual({ ok: true, e164: '+21620000000' });
  });

  it('rejects numbers the contract pattern would refuse', () => {
    for (const bad of ['', 'abc', '2000', '+0123456789', '+1234567', '12345678901']) {
      expect(normalizePhone(bad)).toEqual({ ok: false });
    }
  });
});

describe('normalizeCode', () => {
  it('needs exactly six digits', () => {
    expect(normalizeCode('123456')).toBe('123456');
    expect(normalizeCode('123 456')).toBe('123456');
    expect(normalizeCode('12345')).toBeNull();
    expect(normalizeCode('1234567')).toBeNull();
    expect(normalizeCode('12345a')).toBeNull();
  });
});
