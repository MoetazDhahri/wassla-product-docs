/**
 * One injectable clock for every timer (P1-004, BR-DEM-02).
 *
 * REAL:         advancing 5 real minutes adds 5 minutes of domain time.
 * ACCELERATED:  advancing 5 real minutes adds 5 simulated days.
 *
 * No module calls Date.now() directly; the demo controls time through the
 * sandbox endpoint, and stored timestamps are always explicit instants.
 */
export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

export const DURATION = {
  minutes: (n: number): number => n * MINUTE_MS,
  hours: (n: number): number => n * HOUR_MS,
  days: (n: number): number => n * DAY_MS,
} as const;

export type ClockMode = 'REAL' | 'ACCELERATED';

export class Clock {
  private current: Date;
  private currentMode: ClockMode;

  constructor(
    mode: ClockMode = 'REAL',
    start: Date = new Date(),
  ) {
    this.currentMode = mode;
    this.current = new Date(start.getTime());
  }

  get mode(): ClockMode {
    return this.currentMode;
  }

  setMode(mode: ClockMode): void {
    this.currentMode = mode;
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  /** Schedule a domain duration from the current domain instant. */
  dueAt(durationMs: number): Date {
    return new Date(this.current.getTime() + durationMs);
  }

  /** Move domain time directly (tests and the sandbox panel). */
  advanceDomain(durationMs: number): Date {
    this.current = new Date(this.current.getTime() + durationMs);
    return this.now();
  }

  /**
   * The operator advances real minutes; the mode decides how much domain time
   * passes. This is the only place the acceleration factor lives.
   */
  advanceReal(minutes: number): Date {
    if (!Number.isFinite(minutes) || minutes < 0) {
      throw new Error('minutes must be a non-negative number');
    }
    const domainMs =
      this.mode === 'ACCELERATED' ? minutes * DAY_MS : minutes * MINUTE_MS;
    return this.advanceDomain(domainMs);
  }
}
