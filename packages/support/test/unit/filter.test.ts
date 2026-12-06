import { describe, expect, it } from 'vitest';
import { findSensitiveData } from '../../src/index.js';

describe('ticket text filter', () => {
  it('rejects card and bank numbers', () => {
    expect(findSensitiveData('My card is 4111 1111 1111 1111')).toBe('card_or_bank_number');
    expect(findSensitiveData('RIB 12345678901234567890')).toBe('card_or_bank_number');
  });

  it('accepts ordinary support text', () => {
    expect(findSensitiveData('The order number is WSL-7F2K9Q')).toBeNull();
    expect(findSensitiveData('My phone is +216 50 000 001')).toBeNull();
  });
});
