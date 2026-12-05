import { describe, expect, it } from 'vitest';
import { AcceleratedClock, RealClock } from '../../src/platform/clock.js';

describe('AcceleratedClock', () => {
  it('maps one simulated day to one real minute', () => {
    const clock = new AcceleratedClock({ factor: 1440, startAt: 0, now: () => 0 });

    expect(clock.toRealDelay(86_400_000)).toBe(60_000);
    expect(clock.toRealDelay(3_600_000)).toBe(2_500);
  });

  it('advances simulated time by the factor', () => {
    let nowMs = 0;
    const clock = new AcceleratedClock({
      factor: 1440,
      startAt: 0,
      now: () => nowMs,
    });

    nowMs = 1_000;
    expect(clock.now().getTime()).toBe(1_440_000);

    nowMs = 2_000;
    expect(clock.now().getTime()).toBe(2_880_000);
  });

  it('never returns a negative real delay', () => {
    const clock = new AcceleratedClock({ factor: 1440, now: () => 0 });
    expect(clock.toRealDelay(0)).toBe(0);
  });

  it('rejects an invalid factor or delay', () => {
    expect(() => new AcceleratedClock({ factor: 0 })).toThrow(/positive/);
    const clock = new AcceleratedClock({ factor: 1000, now: () => 0 });
    expect(() => clock.toRealDelay(-1)).toThrow(/non-negative/);
    expect(() => clock.toRealDelay(Number.NaN)).toThrow(/finite/);
  });
});

describe('RealClock', () => {
  it('keeps the real delay unchanged', () => {
    const clock = new RealClock();
    expect(clock.toRealDelay(1_000)).toBe(1_000);
    expect(clock.now()).toBeInstanceOf(Date);
  });
});
