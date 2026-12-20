import { describe, expect, it } from 'vitest';
import { PricingError } from './errors.js';
import { formatMoney } from './format.js';
import { allocateProportionally, mulDivRound } from './money.js';

describe('mulDivRound', () => {
  it('rounds half up', () => {
    expect(mulDivRound(5, 1, 2)).toBe(3); // 2.5 -> 3
    expect(mulDivRound(1, 1, 3)).toBe(0); // 0.33 -> 0
    expect(mulDivRound(2, 1, 3)).toBe(1); // 0.67 -> 1
  });

  it('does not lose precision on large values', () => {
    expect(mulDivRound(9_000_000_000_000, 1800, 10_000)).toBe(1_620_000_000_000);
  });

  it('rejects a non-positive divisor', () => {
    expect(() => mulDivRound(1, 1, 0)).toThrow(PricingError);
  });
});

describe('allocateProportionally', () => {
  it('always sums to the total', () => {
    const parts = allocateProportionally(100, [333, 333, 333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('breaks ties toward the earlier index', () => {
    expect(allocateProportionally(100, [333, 333, 333])).toEqual([34, 33, 33]);
  });

  it('allocates proportionally to weights', () => {
    expect(allocateProportionally(100, [100, 300])).toEqual([25, 75]);
  });

  it('returns zeros for a zero total or zero weights', () => {
    expect(allocateProportionally(0, [10, 20])).toEqual([0, 0]);
    expect(allocateProportionally(0, [])).toEqual([]);
  });

  it('rejects allocating more than the weights sum', () => {
    expect(() => allocateProportionally(101, [50, 50])).toThrow(PricingError);
  });
});

describe('formatMoney', () => {
  it('formats INR with Indian digit grouping', () => {
    expect(formatMoney(129_900)).toBe('₹1,299.00');
    expect(formatMoney(12_345_600)).toBe('₹1,23,456.00');
  });

  it('formats other currencies', () => {
    expect(formatMoney(1999, 'USD', 'en-US')).toBe('$19.99');
  });
});
