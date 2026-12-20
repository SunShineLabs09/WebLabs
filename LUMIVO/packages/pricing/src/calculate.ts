import { PricingError } from './errors.js';
import { allocateProportionally, assertMinor, mulDivRound } from './money.js';
import type {
  CartLineInput,
  CouponInput,
  CouponResult,
  PricedLine,
  PricingInput,
  PricingResult,
  TaxMode,
} from './types.js';

const BPS = 10_000;

function validateLine(line: CartLineInput, index: number): void {
  const at = `lines[${index}]`;
  if (!line.sku) throw new PricingError('INVALID_LINE', `${at}.sku is required`);
  assertMinor(line.unitPriceMinor, `${at}.unitPriceMinor`);
  if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
    throw new PricingError('INVALID_QUANTITY', `${at}.quantity must be a positive integer`);
  }
  if (!Number.isSafeInteger(line.taxRateBps) || line.taxRateBps < 0 || line.taxRateBps > BPS) {
    throw new PricingError('INVALID_TAX_RATE', `${at}.taxRateBps must be an integer between 0 and 10000`);
  }
}

function validateCoupon(coupon: CouponInput): void {
  if (coupon.type === 'PERCENT') {
    if (!Number.isSafeInteger(coupon.value) || coupon.value <= 0 || coupon.value > BPS) {
      throw new PricingError('INVALID_COUPON', 'PERCENT coupon value must be basis points between 1 and 10000');
    }
  } else if (coupon.type === 'FIXED') {
    if (!Number.isSafeInteger(coupon.value) || coupon.value <= 0) {
      throw new PricingError('INVALID_COUPON', 'FIXED coupon value must be a positive integer (minor units)');
    }
  } else {
    throw new PricingError('INVALID_COUPON', 'coupon type must be PERCENT or FIXED');
  }
  if (coupon.minSubtotalMinor !== undefined) assertMinor(coupon.minSubtotalMinor, 'coupon.minSubtotalMinor');
}

function computeDiscount(coupon: CouponInput, subtotalMinor: number): { discount: number; result: CouponResult } {
  const minimum = coupon.minSubtotalMinor ?? 0;
  if (subtotalMinor < minimum) {
    return { discount: 0, result: { code: coupon.code, applied: false, reason: 'MIN_SUBTOTAL_NOT_MET' } };
  }
  const raw = coupon.type === 'PERCENT' ? mulDivRound(subtotalMinor, coupon.value, BPS) : coupon.value;
  // A discount can never exceed what is being bought.
  const discount = Math.min(raw, subtotalMinor);
  return { discount, result: { code: coupon.code, applied: true } };
}

function taxForLine(netMinor: number, taxRateBps: number, mode: TaxMode): { taxMinor: number; totalMinor: number } {
  if (mode === 'exclusive') {
    const taxMinor = mulDivRound(netMinor, taxRateBps, BPS);
    return { taxMinor, totalMinor: netMinor + taxMinor };
  }
  // Inclusive: the net amount already contains tax. Extract it.
  const preTax = mulDivRound(netMinor, BPS, BPS + taxRateBps);
  return { taxMinor: netMinor - preTax, totalMinor: netMinor };
}

/**
 * Pure, deterministic pricing. Same input always yields the same output.
 *
 * Order of operations:
 *   1. line subtotals            (unit price x quantity)
 *   2. coupon discount           (checked against the subtotal, capped at the subtotal)
 *   3. discount allocation       (proportional per line, largest-remainder, sums exactly)
 *   4. tax per line              (exclusive: added, inclusive: extracted), round half up
 *   5. shipping                  (flat rate, waived when post-discount net reaches the threshold;
 *                                 shipping is not taxed in Phase 1)
 */
export function calculatePricing(input: PricingInput): PricingResult {
  const taxMode: TaxMode = input.taxMode ?? 'inclusive';
  if (taxMode !== 'inclusive' && taxMode !== 'exclusive') {
    throw new PricingError('INVALID_TAX_MODE', 'taxMode must be "inclusive" or "exclusive"');
  }

  assertMinor(input.shipping.flatRateMinor, 'shipping.flatRateMinor');
  if (input.shipping.freeThresholdMinor != null) {
    assertMinor(input.shipping.freeThresholdMinor, 'shipping.freeThresholdMinor');
  }
  input.lines.forEach(validateLine);

  const subtotals = input.lines.map((l) => l.unitPriceMinor * l.quantity);
  subtotals.forEach((s, i) => assertMinor(s, `lines[${i}] subtotal`));
  const subtotalMinor = subtotals.reduce((acc, s) => acc + s, 0);
  assertMinor(subtotalMinor, 'subtotal');

  let discountMinor = 0;
  let couponResult: CouponResult | null = null;
  if (input.coupon) {
    validateCoupon(input.coupon);
    const { discount, result } = computeDiscount(input.coupon, subtotalMinor);
    discountMinor = discount;
    couponResult = result;
  }

  const discounts = allocateProportionally(discountMinor, subtotals);

  const lines: PricedLine[] = input.lines.map((line, i) => {
    const lineSubtotalMinor = subtotals[i] ?? 0;
    const lineDiscount = discounts[i] ?? 0;
    const netMinor = lineSubtotalMinor - lineDiscount;
    const { taxMinor, totalMinor } = taxForLine(netMinor, line.taxRateBps, taxMode);
    return {
      sku: line.sku,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      lineSubtotalMinor,
      discountMinor: lineDiscount,
      netMinor,
      taxMinor,
      totalMinor,
    };
  });

  const netTotal = subtotalMinor - discountMinor;
  const threshold = input.shipping.freeThresholdMinor;
  const qualifiesForFree = threshold != null && netTotal >= threshold;
  const shippingMinor = lines.length === 0 || qualifiesForFree ? 0 : input.shipping.flatRateMinor;

  const taxMinor = lines.reduce((acc, l) => acc + l.taxMinor, 0);
  const linesTotal = lines.reduce((acc, l) => acc + l.totalMinor, 0);

  return {
    taxMode,
    lines,
    subtotalMinor,
    discountMinor,
    shippingMinor,
    taxMinor,
    totalMinor: linesTotal + shippingMinor,
    coupon: couponResult,
  };
}
