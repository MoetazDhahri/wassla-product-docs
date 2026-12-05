import { describe, expect, it } from 'vitest';
import {
  RIB_MATCH_THRESHOLD,
  RIB_REVIEW_THRESHOLD,
  checkRibOwnership,
  nameSimilarity,
  normalizePersonName,
} from '../../src/rib.js';

describe('person name normalization', () => {
  it('ignores accents, punctuation, word order and particles', () => {
    expect(normalizePersonName('Amélie Ben Salah')).toBe('amelie salah');
    expect(normalizePersonName('SALAH, Amel')).toBe('amel salah');
    expect(normalizePersonName('  Ben   Amel   Salah  ')).toBe('amel salah');
    expect(normalizePersonName('Ould Mohamed El Amine')).toBe('amine mohamed');
  });

  it('transliterates Arabic letters and removes diacritics', () => {
    expect(normalizePersonName('أمل بِن صالح')).toContain('aml');
    expect(normalizePersonName('أمل بِن صالح')).not.toContain('بن');
  });

  it('returns an empty string for a name with only particles', () => {
    expect(normalizePersonName('Ben El')).toBe('');
  });
});

describe('RIB ownership thresholds', () => {
  it('matches an exact normalized name', () => {
    const check = checkRibOwnership({
      verifiedName: 'Amel Ben Salah',
      ribHolderName: 'SALAH, Amel',
    });
    expect(check.score).toBe(1);
    expect(check.decision).toBe('MATCH');
    expect(check.reasonCode).toBe('rib_name_matches');
  });

  it('sends a near match to human review', () => {
    const score = nameSimilarity('Amel Ben Salah', 'Amel Ben Salhi');
    expect(score).toBeGreaterThanOrEqual(RIB_REVIEW_THRESHOLD);
    expect(score).toBeLessThan(RIB_MATCH_THRESHOLD);

    const check = checkRibOwnership({
      verifiedName: 'Amel Ben Salah',
      ribHolderName: 'Amel Ben Salhi',
    });
    expect(check.decision).toBe('REVIEW');
    expect(check.reasonCode).toBe('rib_name_review_required');
  });

  it('rejects a clearly different holder', () => {
    const check = checkRibOwnership({
      verifiedName: 'Amel Ben Salah',
      ribHolderName: 'Mohamed Trabelsi',
    });
    expect(check.decision).toBe('REJECT');
    expect(check.reasonCode).toBe('rib_name_mismatch');
  });

  it('rejects empty input instead of matching it', () => {
    expect(checkRibOwnership({ verifiedName: '', ribHolderName: 'Amel Salah' }).decision).toBe(
      'REJECT',
    );
    expect(nameSimilarity('', '')).toBe(0);
  });
});
