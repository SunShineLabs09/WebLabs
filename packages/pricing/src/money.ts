import { PricingError } from './errors.js';

/** Throws unless value is a safe, non-negative integer. */
export function assertMinor(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new PricingError('INVALID_AMOUNT', `${label} must be a non-negative integer (minor units), got ${value}`);
  }
}

/** round-half-up of (a * b) / c for non-negative integers, using BigInt to avoid overflow. */
export function mulDivRound(a: number, b: number, c: number): number {
  if (c <= 0) throw new PricingError('INVALID_DIVISOR', 'divisor must be positive');
  const A = BigInt(a);
  const B = BigInt(b);
  const C = BigInt(c);
  return Number((2n * A * B + C) / (2n * C));
}

/**
 * Splits `total` across `weights` proportionally so the parts always sum to exactly `total`.
 * Uses the largest-remainder method; ties go to the earlier index, so results are deterministic.
 * Requires 0 <= total <= sum(weights).
 */
export function allocateProportionally(total: number, weights: number[]): number[] {
  assertMinor(total, 'total');
  weights.forEach((w, i) => assertMinor(w, `weights[${i}]`));

  const sum = weights.reduce((acc, w) => acc + w, 0);
  if (total === 0 || sum === 0) return weights.map(() => 0);
  if (total > sum) {
    throw new PricingError('ALLOCATION_EXCEEDS_WEIGHTS', 'cannot allocate more than the sum of weights');
  }

  const T = BigInt(total);
  const S = BigInt(sum);

  const parts = weights.map((w, index) => {
    const product = T * BigInt(w);
    return { index, floor: product / S, remainder: product % S };
  });

  const allocated = parts.reduce((acc, p) => acc + p.floor, 0n);
  let leftover = Number(T - allocated);

  const byRemainder = [...parts].sort((x, y) => {
    if (x.remainder === y.remainder) return x.index - y.index;
    return x.remainder > y.remainder ? -1 : 1;
  });

  const result = parts.map((p) => Number(p.floor));
  for (const p of byRemainder) {
    if (leftover <= 0) break;
    result[p.index] = (result[p.index] ?? 0) + 1;
    leftover -= 1;
  }
  return result;
}
