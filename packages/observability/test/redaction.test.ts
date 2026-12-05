import { describe, expect, it } from 'vitest';
import { REDACTED, isSensitiveKey, redactText, sanitize } from '../src/redaction.js';

describe('redaction', () => {
  it('redacts each sensitive key in a structured context', () => {
    const result = sanitize({
      phone_number: '+21620000000',
      buyer_name: 'Camille',
      document_number: '12345678',
      email: 'buyer@example.com',
      rib: '01234567890123456789',
      card_number: '4242 4242 4242 4242',
      order_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a502',
      amount_minor: 8000,
    }) as Record<string, unknown>;

    expect(result.phone_number).toBe(REDACTED);
    expect(result.buyer_name).toBe(REDACTED);
    expect(result.document_number).toBe(REDACTED);
    expect(result.email).toBe(REDACTED);
    expect(result.rib).toBe(REDACTED);
    expect(result.card_number).toBe(REDACTED);
    expect(result.order_id).toBe('018f0f47-6a1e-7c55-9f31-3f0a4f24a502');
    expect(result.amount_minor).toBe(8000);
  });

  it('normalises key names', () => {
    expect(isSensitiveKey('phoneNumber')).toBe(true);
    expect(isSensitiveKey('phone-number')).toBe(true);
    expect(isSensitiveKey('PHONE_NUMBER')).toBe(true);
    expect(isSensitiveKey('trace_id')).toBe(false);
    expect(isSensitiveKey('request_id')).toBe(false);
  });

  it('redacts identifiers embedded in free text', () => {
    const text = redactText(
      'buyer +21620000000, camille@example.com, id 12345678, card 4242 4242 4242 4242',
    );

    expect(text).not.toContain('+21620000000');
    expect(text).not.toContain('camille@example.com');
    expect(text).not.toContain('12345678');
    expect(text).not.toContain('4242 4242 4242 4242');
    expect(text).toContain(REDACTED);
  });

  it('drops stacks and nested secrets from errors', () => {
    const error = new Error('failed for +21620000000');
    const result = sanitize({ err: error }) as { err: Record<string, unknown> };

    expect(result.err.message).toBe(`failed for ${REDACTED}`);
    expect(result.err.stack).toBeUndefined();
  });

  it('stops at a depth limit instead of looping', () => {
    const deep: Record<string, unknown> = {};
    let cursor = deep;
    for (let index = 0; index < 12; index += 1) {
      cursor.next = {};
      cursor = cursor.next as Record<string, unknown>;
    }

    expect(() => sanitize(deep)).not.toThrow();
    expect(JSON.stringify(sanitize(deep))).toContain('depth-limit');
  });
});
