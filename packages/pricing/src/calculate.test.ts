import { describe, expect, it } from 'vitest';
import { calculatePricing } from './calculate.js';
import { PricingError } from './errors.js';
import type { CartLineInput, ShippingConfig } from './types.js';

const SHIPPING: ShippingConfig = { flatRateMinor: 9_900, freeThresholdMinor: 150_000 };
const NO_SHIPPING: ShippingConfig = { flatRateMinor: 0 };

const line = (over: Partial<CartLineInput> = {}): CartLineInput => ({
  sku: 'DEMO-SKU',
  unitPriceMinor: 100_000,
  quantity: 1,
  taxRateBps: 1800,
  ...over,
});

describe('calculatePricing: basics', () => {
  it('returns all zeros for an empty cart (no shipping charged)', () => {
    const r = calculatePricing({ lines: [], shipping: SHIPPING });
    expect(r).toMatchObject({
      subtotalMinor: 0,
      discountMinor: 0,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 0,
      coupon: null,
    });
    expect(r.lines).toEqual([]);
  });

  it('defaults to tax-inclusive pricing', () => {
    expect(calculatePricing({ lines: [line()], shipping: NO_SHIPPING }).taxMode).toBe('inclusive');
  });

  it('is deterministic', () => {
    const input = { lines: [line({ quantity: 3 })], shipping: SHIPPING };
    expect(calculatePricing(input)).toEqual(calculatePricing(input));
  });
});

describe('calculatePricing: tax', () => {
  it('adds tax on top in exclusive mode', () => {
    const r = calculatePricing({ lines: [line({ quantity: 2 })], shipping: SHIPPING, taxMode: 'exclusive' });
    expect(r.subtotalMinor).toBe(200_000);
    expect(r.taxMinor).toBe(36_000);
    expect(r.shippingMinor).toBe(0); // 200,000 >= 150,000 threshold
    expect(r.totalMinor).toBe(236_000);
  });

  it('extracts tax from the price in inclusive mode', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 118_000 })],
      shipping: NO_SHIPPING,
      taxMode: 'inclusive',
    });
    expect(r.taxMinor).toBe(18_000);
    expect(r.totalMinor).toBe(118_000);
  });

  it('handles multiple tax rates in one cart', () => {
    const r = calculatePricing({
      lines: [
        line({ sku: 'A', unitPriceMinor: 10_000, taxRateBps: 500 }),
        line({ sku: 'B', unitPriceMinor: 20_000, taxRateBps: 1800 }),
      ],
      shipping: NO_SHIPPING,
      taxMode: 'exclusive',
    });
    expect(r.lines.map((l) => l.taxMinor)).toEqual([500, 3_600]);
    expect(r.taxMinor).toBe(4_100);
    expect(r.totalMinor).toBe(34_100);
  });

  it('supports zero-rated lines', () => {
    const r = calculatePricing({
      lines: [line({ taxRateBps: 0 })],
      shipping: NO_SHIPPING,
      taxMode: 'exclusive',
    });
    expect(r.taxMinor).toBe(0);
    expect(r.totalMinor).toBe(100_000);
  });
});

describe('calculatePricing: coupons', () => {
  it('applies a percentage coupon (basis points)', () => {
    const r = calculatePricing({
      lines: [line({ quantity: 2 })],
      coupon: { code: 'DEMO10', type: 'PERCENT', value: 1000 },
      shipping: SHIPPING,
      taxMode: 'exclusive',
    });
    expect(r.discountMinor).toBe(20_000);
    expect(r.taxMinor).toBe(32_400); // tax is computed AFTER the discount
    expect(r.totalMinor).toBe(212_400);
    expect(r.coupon).toEqual({ code: 'DEMO10', applied: true });
  });

  it('applies a fixed coupon', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 118_000 })],
      coupon: { code: 'DEMO-FIXED', type: 'FIXED', value: 11_800 },
      shipping: NO_SHIPPING,
      taxMode: 'inclusive',
    });
    expect(r.discountMinor).toBe(11_800);
    expect(r.totalMinor).toBe(106_200);
    expect(r.taxMinor).toBe(16_200);
  });

  it('caps a fixed coupon at the subtotal', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 50_000 })],
      coupon: { code: 'BIG', type: 'FIXED', value: 100_000 },
      shipping: NO_SHIPPING,
    });
    expect(r.discountMinor).toBe(50_000);
    expect(r.totalMinor).toBe(0);
  });

  it('rejects a coupon when the minimum subtotal is not met', () => {
    const r = calculatePricing({
      lines: [line({ quantity: 2 })],
      coupon: { code: 'MIN', type: 'PERCENT', value: 1000, minSubtotalMinor: 300_000 },
      shipping: NO_SHIPPING,
    });
    expect(r.discountMinor).toBe(0);
    expect(r.coupon).toEqual({ code: 'MIN', applied: false, reason: 'MIN_SUBTOTAL_NOT_MET' });
  });

  it('allocates the discount across lines so the parts sum exactly', () => {
    const r = calculatePricing({
      lines: [
        line({ sku: 'A', unitPriceMinor: 333, taxRateBps: 0 }),
        line({ sku: 'B', unitPriceMinor: 333, taxRateBps: 0 }),
        line({ sku: 'C', unitPriceMinor: 333, taxRateBps: 0 }),
      ],
      coupon: { code: 'SPLIT', type: 'FIXED', value: 100 },
      shipping: NO_SHIPPING,
    });
    expect(r.lines.map((l) => l.discountMinor)).toEqual([34, 33, 33]);
    expect(r.lines.reduce((a, l) => a + l.discountMinor, 0)).toBe(r.discountMinor);
    expect(r.totalMinor).toBe(999 - 100);
  });
});

describe('calculatePricing: shipping', () => {
  it('charges flat shipping below the free threshold', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 50_000 })],
      shipping: SHIPPING,
      taxMode: 'exclusive',
    });
    expect(r.shippingMinor).toBe(9_900);
    expect(r.totalMinor).toBe(50_000 + 9_000 + 9_900);
  });

  it('is free exactly at the threshold and charged one minor unit below it', () => {
    const at = calculatePricing({ lines: [line({ unitPriceMinor: 150_000 })], shipping: SHIPPING });
    const below = calculatePricing({ lines: [line({ unitPriceMinor: 149_999 })], shipping: SHIPPING });
    expect(at.shippingMinor).toBe(0);
    expect(below.shippingMinor).toBe(9_900);
  });

  it('measures the free-shipping threshold after the discount', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 160_000 })],
      coupon: { code: 'DEMO10', type: 'PERCENT', value: 1000 }, // net 144,000 < 150,000
      shipping: SHIPPING,
    });
    expect(r.shippingMinor).toBe(9_900);
  });

  it('never waives shipping when no threshold is configured', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 10_000_000 })],
      shipping: { flatRateMinor: 5_000 },
    });
    expect(r.shippingMinor).toBe(5_000);
  });
});

describe('calculatePricing: invariants', () => {
  it('exclusive: total = subtotal - discount + tax + shipping', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 12_345, quantity: 3, taxRateBps: 1200 }), line({ sku: 'B', unitPriceMinor: 999 })],
      coupon: { code: 'DEMO10', type: 'PERCENT', value: 1000 },
      shipping: SHIPPING,
      taxMode: 'exclusive',
    });
    expect(r.totalMinor).toBe(r.subtotalMinor - r.discountMinor + r.taxMinor + r.shippingMinor);
  });

  it('inclusive: total = subtotal - discount + shipping (tax already inside)', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 12_345, quantity: 3, taxRateBps: 1200 }), line({ sku: 'B', unitPriceMinor: 999 })],
      coupon: { code: 'DEMO10', type: 'PERCENT', value: 1000 },
      shipping: SHIPPING,
      taxMode: 'inclusive',
    });
    expect(r.totalMinor).toBe(r.subtotalMinor - r.discountMinor + r.shippingMinor);
  });

  it('returns integers everywhere', () => {
    const r = calculatePricing({
      lines: [line({ unitPriceMinor: 3_333, quantity: 7, taxRateBps: 1234 })],
      coupon: { code: 'DEMO10', type: 'PERCENT', value: 777 },
      shipping: SHIPPING,
      taxMode: 'exclusive',
    });
    const values = [r.subtotalMinor, r.discountMinor, r.shippingMinor, r.taxMinor, r.totalMinor];
    r.lines.forEach((l) => values.push(l.netMinor, l.taxMinor, l.totalMinor, l.discountMinor));
    values.forEach((v) => expect(Number.isInteger(v)).toBe(true));
  });
});

describe('calculatePricing: validation', () => {
  it('rejects non-integer prices (floats are never allowed)', () => {
    expect(() => calculatePricing({ lines: [line({ unitPriceMinor: 99.5 })], shipping: NO_SHIPPING })).toThrow(PricingError);
  });

  it('rejects negative prices', () => {
    expect(() => calculatePricing({ lines: [line({ unitPriceMinor: -1 })], shipping: NO_SHIPPING })).toThrow(PricingError);
  });

  it('rejects zero or fractional quantities', () => {
    expect(() => calculatePricing({ lines: [line({ quantity: 0 })], shipping: NO_SHIPPING })).toThrow(PricingError);
    expect(() => calculatePricing({ lines: [line({ quantity: 1.5 })], shipping: NO_SHIPPING })).toThrow(PricingError);
  });

  it('rejects out-of-range tax rates', () => {
    expect(() => calculatePricing({ lines: [line({ taxRateBps: -1 })], shipping: NO_SHIPPING })).toThrow(PricingError);
    expect(() => calculatePricing({ lines: [line({ taxRateBps: 10_001 })], shipping: NO_SHIPPING })).toThrow(PricingError);
  });

  it('rejects invalid coupons', () => {
    const bad = (coupon: Parameters<typeof calculatePricing>[0]['coupon']) =>
      calculatePricing({ lines: [line()], coupon, shipping: NO_SHIPPING });
    expect(() => bad({ code: 'X', type: 'PERCENT', value: 0 })).toThrow(PricingError);
    expect(() => bad({ code: 'X', type: 'PERCENT', value: 10_001 })).toThrow(PricingError);
    expect(() => bad({ code: 'X', type: 'FIXED', value: -5 })).toThrow(PricingError);
  });

  it('rejects an invalid shipping config', () => {
    expect(() => calculatePricing({ lines: [line()], shipping: { flatRateMinor: -1 } })).toThrow(PricingError);
  });
});
