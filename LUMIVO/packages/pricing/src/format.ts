/**
 * Display helper only. Never feed formatted strings back into calculations.
 * Assumes a 2-decimal currency (INR, USD, EUR, GBP).
 */
export function formatMoney(minor: number, currency = 'INR', locale = 'en-IN'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100);
}
