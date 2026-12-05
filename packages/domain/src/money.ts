/**
 * Integer money primitives.
 *
 * Non-negotiable 2 of the product README: money is stored as integers in the
 * smallest unit (cents, millimes) and no floating point is used anywhere.
 * Amounts are exchanged as `number` only at the API boundary, where they must
 * be safe integers; every division inside this package runs on `bigint`.
 */

/** Raised when a value cannot be represented as an exact integer amount. */
export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

/** Rejects anything that is not an exact safe integer. */
export function assertMinor(value: number, label = "amount"): number {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} must be a safe integer in minor units, got ${value}`);
  }
  return value;
}

/** Rejects negatives and fractions. Money functions never accept either. */
export function assertNonNegativeMinor(value: number, label = "amount"): number {
  const minor = assertMinor(value, label);
  if (minor < 0) {
    throw new MoneyError(`${label} must not be negative, got ${minor}`);
  }
  return minor;
}

/**
 * Divides two integers and rounds half up, without ever going through a
 * float. `roundHalfUpDiv(18548n, 100n)` is 185; `roundHalfUpDiv(18552n, 100n)`
 * is 186.
 */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new MoneyError("denominator must be a positive integer");
  }
  const negative = numerator < 0n;
  const magnitude = negative ? -numerator : numerator;
  const rounded = (magnitude * 2n + denominator) / (denominator * 2n);
  return negative ? -rounded : rounded;
}

/** Narrows a `bigint` result back to a `number`, refusing silent precision loss. */
export function toMinor(value: bigint): number {
  const minor = Number(value);
  if (!Number.isSafeInteger(minor)) {
    throw new MoneyError(`result ${value} is outside the safe integer range`);
  }
  return minor;
}
