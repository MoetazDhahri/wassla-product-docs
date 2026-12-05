/**
 * Domain clock contract. P1-004 owns the injectable clock used by money and
 * timers; P2-007 needs the same abstraction to translate a domain delay into a
 * real BullMQ delay. Tests inject `now` so no wall-clock sleeping is needed.
 */
export interface DomainClock {
  now(): Date;
  /** Convert a simulated delay into the real delay a queue should use. */
  toRealDelay(domainDelayMs: number): number;
}

export class RealClock implements DomainClock {
  now(): Date {
    return new Date();
  }

  toRealDelay(domainDelayMs: number): number {
    assertDelay(domainDelayMs);
    return Math.ceil(domainDelayMs);
  }
}

export interface AcceleratedClockOptions {
  /** Simulated milliseconds per real millisecond. 1440 = 1 real minute/day. */
  factor?: number;
  startAt?: Date | number;
  /** Injectable real clock in milliseconds, for tests. */
  now?: () => number;
}

/**
 * The demo clock. With the default factor, one real minute is one simulated
 * day, matching BR-DEM-02.
 */
export class AcceleratedClock implements DomainClock {
  readonly factor: number;

  private simulatedNowMs: number;
  private lastRealMs: number;
  private readonly realNow: () => number;

  constructor(options: AcceleratedClockOptions = {}) {
    this.factor = options.factor ?? 1440;
    if (!Number.isFinite(this.factor) || this.factor <= 0) {
      throw new Error('Accelerated clock factor must be a positive number');
    }

    this.realNow = options.now ?? Date.now;
    this.lastRealMs = this.realNow();
    this.simulatedNowMs =
      options.startAt instanceof Date
        ? options.startAt.getTime()
        : (options.startAt ?? this.lastRealMs);
  }

  now(): Date {
    this.syncSimulatedTime();
    return new Date(this.simulatedNowMs);
  }

  toRealDelay(domainDelayMs: number): number {
    assertDelay(domainDelayMs);
    return Math.max(0, Math.ceil(domainDelayMs / this.factor));
  }

  private syncSimulatedTime(): void {
    const realNow = this.realNow();
    if (realNow <= this.lastRealMs) return;

    this.simulatedNowMs += (realNow - this.lastRealMs) * this.factor;
    this.lastRealMs = realNow;
  }
}

function assertDelay(domainDelayMs: number): void {
  if (!Number.isFinite(domainDelayMs) || domainDelayMs < 0) {
    throw new Error('Domain delay must be a finite, non-negative number');
  }
}
