/**
 * All money values in this package are INTEGERS in the currency's minor unit
 * (paise for INR, cents for USD). Floats are never used for money.
 */

export type TaxMode = 'exclusive' | 'inclusive';

export type CouponType = 'PERCENT' | 'FIXED';

export interface CartLineInput {
  sku: string;
  /** Unit price in minor units. Tax-inclusive when taxMode is "inclusive", otherwise pre-tax. */
  unitPriceMinor: number;
  quantity: number;
  /** Tax rate in basis points. 1800 = 18%. */
  taxRateBps: number;
}

export interface CouponInput {
  code: string;
  type: CouponType;
  /** PERCENT: basis points (1000 = 10%). FIXED: minor units. */
  value: number;
  /** Coupon applies only if the cart subtotal (before discount) is at least this. */
  minSubtotalMinor?: number;
}

export interface ShippingConfig {
  flatRateMinor: number;
  /** Shipping is free when the post-discount line total is at least this. Omit/null to disable. */
  freeThresholdMinor?: number | null;
}

export interface PricingInput {
  lines: CartLineInput[];
  coupon?: CouponInput | null;
  shipping: ShippingConfig;
  /** Defaults to "inclusive". */
  taxMode?: TaxMode;
}

export interface PricedLine {
  sku: string;
  quantity: number;
  unitPriceMinor: number;
  /** unitPriceMinor * quantity, before any discount. */
  lineSubtotalMinor: number;
  /** Share of the coupon discount allocated to this line. */
  discountMinor: number;
  /** lineSubtotalMinor - discountMinor. */
  netMinor: number;
  /** Tax contained in (inclusive) or added to (exclusive) this line. */
  taxMinor: number;
  /** Amount the customer pays for this line, tax included. */
  totalMinor: number;
}

export type CouponRejectionReason = 'MIN_SUBTOTAL_NOT_MET';

export interface CouponResult {
  code: string;
  applied: boolean;
  reason?: CouponRejectionReason;
}

export interface PricingResult {
  taxMode: TaxMode;
  lines: PricedLine[];
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  /** Grand total the customer pays. */
  totalMinor: number;
  coupon: CouponResult | null;
}
