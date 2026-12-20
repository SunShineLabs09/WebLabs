
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import {
  requireAdmin,
  requireSuperAdmin,
} from '../middleware/adminAuth.js';

export const gstSettingsRouter = Router();

const gstSettingsSchema = z.object({
  enabled: z.boolean(),
  sellerLegalName: z.string().trim().min(1).max(200),
  sellerTradeName: z.string().trim().min(1).max(200),
  sellerGstin: z.string().trim().regex(
    /^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/,
    'Enter a valid 15-character GSTIN or leave it empty.',
  ).optional().nullable(),
  sellerStateCode: z.string().trim().max(2).optional().nullable(),
  sellerStateName: z.string().trim().max(100).optional().nullable(),
  sellerAddress: z.string().trim().max(1000).optional().nullable(),
  sellerEmail: z.string().email().optional().nullable().or(z.literal('')),
  sellerPhone: z.string().trim().max(20).optional().nullable(),
  logoUrl: z.string().url().optional().nullable().or(z.literal('')),
  signatureName: z.string().trim().max(200).optional().nullable(),
  signatureImageUrl: z.string().url().optional().nullable().or(z.literal('')),
  cgstRateBps: z.number().int().min(0).max(10000),
  sgstRateBps: z.number().int().min(0).max(10000),
  igstRateBps: z.number().int().min(0).max(10000),
});

gstSettingsRouter.get('/', requireAdmin, async (_req, res) => {
  const settings = await prisma.taxSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default', enabled: false },
  });

  res.json({
    settings: {
      ...settings,
      sellerGstin: settings.enabled ? settings.sellerGstin : null,
    },
  });
});

gstSettingsRouter.put(
  '/',
  requireAdmin,
  requireSuperAdmin,
  async (req, res) => {
    const input = gstSettingsSchema.parse(req.body);

    if (input.enabled) {
      if (
        !input.sellerGstin ||
        !input.sellerStateCode ||
        !input.sellerStateName ||
        !input.sellerAddress
      ) {
        res.status(400).json({
          error: 'GST_DETAILS_REQUIRED',
          message: 'GSTIN, state and registered address are required to enable GST.',
        });
        return;
      }

      if (
        !/^[0-9]{2}$/.test(input.sellerStateCode) ||
        input.sellerStateCode !== input.sellerGstin.slice(0, 2)
      ) {
        res.status(400).json({
          error: 'INVALID_GST_STATE',
          message: 'GST state code must match the first two digits of the GSTIN.',
        });
        return;
      }
    }

    const settings = await prisma.taxSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        ...input,
      },
      update: input,
    });

    res.json({ settings });
  },
);
