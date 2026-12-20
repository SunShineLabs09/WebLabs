
import { Router } from 'express';

import { prisma } from '../db.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { requireCustomer } from '../middleware/customerAuth.js';
import { streamInvoicePdf } from '../services/invoicePdf.js';

export const invoicesRouter = Router();

// --------------------------------------------------
// ADMIN: DOWNLOAD INVOICE PDF
// GET /api/invoices/admin/:orderId/pdf
// --------------------------------------------------

invoicesRouter.get(
  '/admin/:orderId/pdf',
  requireAdmin,
  async (req, res) => {
    const invoice = await prisma.invoice.findUnique({
      where: {
        orderId: req.params.orderId,
      },
    });

    if (!invoice) {
      res.status(404).json({
        success: false,
        error: 'INVOICE_NOT_FOUND',
        message: 'Invoice has not been generated for this order.',
      });
      return;
    }

    streamInvoicePdf(invoice, res);
  },
);

// --------------------------------------------------
// CUSTOMER: DOWNLOAD OWN INVOICE PDF
// GET /api/invoices/customer/:orderId/pdf
// --------------------------------------------------

invoicesRouter.get(
  '/customer/:orderId/pdf',
  requireCustomer,
  async (req, res) => {
    const customer = res.locals.customer as {
      sub: string;
    };

    const invoice = await prisma.invoice.findUnique({
      where: {
        orderId: req.params.orderId,
      },
      include: {
        order: {
          select: {
            customerId: true,
          },
        },
      },
    });

    if (!invoice || invoice.order.customerId !== customer.sub) {
      res.status(404).json({
        success: false,
        error: 'INVOICE_NOT_FOUND',
        message: 'Invoice not found.',
      });
      return;
    }

    streamInvoicePdf(invoice, res);
  },
);

