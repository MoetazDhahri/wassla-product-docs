import { describe, expect, it } from 'vitest';
import {
  DECISION_WORKING_DAYS,
  addWorkingDays,
  decisionDeadline,
  isDecisionOverdue,
} from '../../src/index.js';

describe('dispute decision deadline', () => {
  it('adds five working days and skips the weekend', () => {
    const friday = new Date('2026-12-04T10:00:00.000Z');
    expect(DECISION_WORKING_DAYS).toBe(5);
    expect(addWorkingDays(friday, 5).toISOString()).toBe('2026-12-11T10:00:00.000Z');
    expect(decisionDeadline(friday).toISOString()).toBe('2026-12-11T10:00:00.000Z');
  });

  it('marks a case overdue only after the deadline', () => {
    const opened = new Date('2026-12-02T10:00:00.000Z');
    expect(isDecisionOverdue(opened, new Date('2026-12-09T09:59:59.000Z'))).toBe(false);
    expect(isDecisionOverdue(opened, new Date('2026-12-09T10:00:01.000Z'))).toBe(true);
  });

  it('rejects a negative day count', () => {
    expect(() => addWorkingDays(new Date(), -1)).toThrowError(RangeError);
  });
});
