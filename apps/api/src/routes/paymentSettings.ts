import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../db.js';
import {
  requireAdmin,
  requireSuperAdmin,
} from '../middleware/adminAuth.js';

export const paymentSettingsRouter = Router();

// --------------------------------------------------
// PAYMENT SETTINGS VALIDATION
// --------------------------------------------------

const paymentSettingsSchema = z.object({
  upiEnabled: z.boolean(),
  upiId: z.string().trim().max(150).optional().nullable(),
  upiPayeeName: z.string().trim().max(200).optional().nullable(),
  upiQrCodeUrl: z.string().trim().url().optional().nullable().or(z.literal('')),

  bankTransferEnabled: z.boolean(),
  bankAccountName: z.string().trim().max(200).optional().nullable(),
  bankAccountNumber: z.string().trim().max(30).optional().nullable(),
  bankIfsc: z.string().trim().max(11).optional().nullable(),
  bankName: z.string().trim().max(200).optional().nullable(),
  bankBranch: z.string().trim().max(200).optional().nullable(),

  paymentInstructions: z.string().trim().max(2000).optional().nullable(),
});

// --------------------------------------------------
// GET PAYMENT SETTINGS
// GET /api/admin/payment-settings
// --------------------------------------------------

paymentSettingsRouter.get(
  '/',
  requireAdmin,
  async (_req, res) => {
    const settings = await prisma.paymentSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        upiEnabled: false,
        bankTransferEnabled: false,
      },
    });

    res.json({ settings });
  },
);

// --------------------------------------------------
// UPDATE PAYMENT SETTINGS
// PUT /api/admin/payment-settings
// SUPER ADMIN ONLY
// --------------------------------------------------

paymentSettingsRouter.put(
  '/',
  requireAdmin,
  requireSuperAdmin,
  async (req, res) => {
    const input = paymentSettingsSchema.parse(req.body);

    if (input.upiEnabled) {
      if (
        !input.upiId ||
        !input.upiPayeeName
      ) {
        res.status(400).json({
          error: 'UPI_DETAILS_REQUIRED',
          message: 'UPI ID and payee name are required to enable UPI payments.',
        });
        return;
      }

      if (!/^[\w.-]+@[\w.-]+$/.test(input.upiId)) {
        res.status(400).json({
          error: 'INVALID_UPI_ID',
          message: 'Enter a valid UPI ID.',
        });
        return;
      }
    }

    if (input.bankTransferEnabled) {
      if (
        !input.bankAccountName ||
        !input.bankAccountNumber ||
        !input.bankIfsc ||
        !input.bankName
      ) {
        res.status(400).json({
          error: 'BANK_DETAILS_REQUIRED',
          message: 'Account name, account number, IFSC and bank name are required.',
        });
        return;
      }

      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(input.bankIfsc.toUpperCase())) {
        res.status(400).json({
          error: 'INVALID_IFSC',
          message: 'Enter a valid IFSC code.',
        });
        return;
      }
    }

    const settings = await prisma.paymentSettings.upsert({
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