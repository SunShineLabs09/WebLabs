import { calculatePricing, type CouponInput } from '@lumivo/pricing';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { env } from '../env.js';

export const pricingRouter = Router();

const quoteSchema = z.object({
  items: z
    .array(z.object({ sku: z.string().min(1), quantity: z.number().int().positive().max(1000) }))
    .max(100),
  couponCode: z.string().trim().min(1).optional(),
});

/**
 * POST /api/pricing/quote
 * Server-side price quote. Prices always come from the database, never from the client.
 */
pricingRouter.post('/quote', async (req, res) => {
  const { items, couponCode } = quoteSchema.parse(req.body);

  const skus = [...new Set(items.map((i) => i.sku))];
  const products = await prisma.product.findMany({ where: { sku: { in: skus }, isActive: true } });
  const bySku = new Map(products.map((p) => [p.sku, p]));

  const unknown = skus.filter((sku) => !bySku.has(sku));
  if (unknown.length > 0) {
    res.status(400).json({ error: 'UNKNOWN_SKU', message: 'Some items are unavailable.', skus: unknown });
    return;
  }

  let coupon: CouponInput | null = null;
  if (couponCode) {
    const found = await prisma.coupon.findUnique({ where: { code: couponCode.toUpperCase() } });
    const now = new Date();
    const usable =
      found && found.isActive && (!found.startsAt || found.startsAt <= now) && (!found.endsAt || found.endsAt >= now);
    if (!usable) {
      res.status(400).json({ error: 'INVALID_COUPON', message: 'Coupon is not valid.' });
      return;
    }
    coupon = {
      code: found.code,
      type: found.type,
      value: found.value,
      minSubtotalMinor: found.minSubtotalMinor,
    };
  }

  const quote = calculatePricing({
    lines: items.map((item) => {
      const product = bySku.get(item.sku)!;
      return {
        sku: product.sku,
        unitPriceMinor: product.priceMinor,
        quantity: item.quantity,
        taxRateBps: product.taxRateBps,
      };
    }),
    coupon,
    shipping: { flatRateMinor: env.SHIPPING_FLAT_MINOR, freeThresholdMinor: env.SHIPPING_FREE_THRESHOLD_MINOR },
    taxMode: env.TAX_MODE,
  });

  res.json({ currency: env.CURRENCY, quote });
});
