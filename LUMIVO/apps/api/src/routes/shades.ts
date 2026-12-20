
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../env.js';

export const shadesRouter = Router();

export const quoteSchema = z.object({
  widthCm: z.number().finite().min(env.SHADE_MIN_WIDTH_CM).max(env.SHADE_MAX_WIDTH_CM),
  heightCm: z.number().finite().min(env.SHADE_MIN_HEIGHT_CM).max(env.SHADE_MAX_HEIGHT_CM),
  fabric: z.enum(['linen', 'textured', 'blackout']),
  mount: z.enum(['inside', 'outside']),
  operation: z.enum(['manual', 'motorized']),
  chainSide: z.enum(['left', 'right']).optional(),
  motorSide: z.enum(['left', 'right']).optional(),
});

export type ShadeConfiguration = z.infer<typeof quoteSchema>;

const fabricMultipliers = {
  linen: 1,
  textured: 1.15,
  blackout: 1.3,
} as const;

const fabricLabels = {
  linen: 'Linen',
  textured: 'Textured',
  blackout: 'Blackout',
} as const;

export function calculateShadeQuote(input: ShadeConfiguration) {
  const areaSqm = (input.widthCm * input.heightCm) / 10_000;

  const baseMinor = Math.ceil(
    areaSqm *
    env.SHADE_PRICE_PER_SQM_MINOR *
    fabricMultipliers[input.fabric],
  );

  const mountMinor =
    input.mount === 'outside' ? env.SHADE_OUTSIDE_MOUNT_MINOR : 0;

  const operationMinor =
    input.operation === 'motorized'
      ? env.SHADE_MOTORIZED_ADDON_MINOR
      : 0;

  const subtotalMinor = baseMinor + mountMinor + operationMinor;

  const taxMinor = Math.round(
    (subtotalMinor * env.SHADE_TAX_RATE_BPS) / 10_000,
  );

  return {
    demoPricing: true,
    currency: env.CURRENCY,
    configuration: {
      ...input,
      fabricLabel: fabricLabels[input.fabric],
    },
    areaSqm: Number(areaSqm.toFixed(3)),
    breakdown: {
      baseMinor,
      mountMinor,
      operationMinor,
      subtotalMinor,
      taxMinor,
      totalMinor: subtotalMinor + taxMinor,
    },
    note: 'Illustrative demo quote only. Final production pricing must be configured by LUMIVO.',
  };
}

shadesRouter.post('/quote', (req, res) => {
  const input = quoteSchema.parse(req.body);
  res.json(calculateShadeQuote(input));
});
