
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';

import type { Prisma as PrismaTypes } from '@prisma/client';

// --------------------------------------------------
// INVOICE NUMBER GENERATOR
// --------------------------------------------------

function generateInvoiceNumber(): string {
  const date = new Date()
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, '');

  const random = randomBytes(3)
    .toString('hex')
    .toUpperCase();

  return `LUM-PRO-${date}-${random}`;
}

// --------------------------------------------------
// CREATE PROFORMA INVOICE
// --------------------------------------------------

export async function createProformaInvoice(
  tx: PrismaTypes.TransactionClient,
  order: PrismaTypes.OrderGetPayload<{
    include: {
      items: true;
    };
  }>,
) {
  // Prevent duplicate invoices for the same order.
  const existingInvoice = await tx.invoice.findUnique({
    where: {
      orderId: order.id,
    },
  });

  if (existingInvoice) {
    return existingInvoice;
  }

  // Read the current seller settings.
  const taxSettings = await tx.taxSettings.findUnique({
    where: {
      id: 'default',
    },
  });

  // Seller details are stored as a snapshot.
  const sellerSnapshot = {
    legalName: taxSettings?.sellerLegalName ?? 'LUMIVO',
    tradeName: taxSettings?.sellerTradeName ?? 'LUMIVO',
    gstin: null,
    stateCode: null,
    stateName: null,
    address: taxSettings?.sellerAddress ?? '',
    email: taxSettings?.sellerEmail ?? '',
    phone: taxSettings?.sellerPhone ?? '',
    logoUrl: taxSettings?.logoUrl ?? '',
    signatureName: taxSettings?.signatureName ?? '',
    signatureImageUrl: '',
  };

  // Customer details are stored as a snapshot.
  const customerSnapshot = {
    name: order.customerName ?? '',
    email: order.email,
    mobile: order.mobile ?? '',
    billingAddress: order.billingAddress ?? {},
    shippingAddress: order.shippingAddress ?? {},
  };

  // Store item details and configuration at invoice creation time.
  const itemsSnapshot = order.items.map((item) => ({
    id: item.id,
    sku: item.sku,
    name: item.name,
    configuration: item.configuration ?? {},
    quantity: item.quantity,
    unitPriceMinor: item.unitPriceMinor,
    lineTotalMinor: item.lineTotalMinor,
  }));

  const invoice = await tx.invoice.create({
    data: {
      invoiceNumber: generateInvoiceNumber(),
      orderId: order.id,

      issueDate: new Date(),

      // Provisional orders must not be represented as GST invoices.
      isTaxInvoice: false,

      sellerSnapshot:
        sellerSnapshot as Prisma.InputJsonValue,

      customerSnapshot:
        customerSnapshot as Prisma.InputJsonValue,

      itemsSnapshot:
        itemsSnapshot as Prisma.InputJsonValue,

      subtotalMinor: order.subtotalMinor,
      discountMinor: order.discountMinor,
      shippingMinor: order.shippingMinor,

      // GST is not calculated for provisional invoices.
      cgstMinor: 0,
      sgstMinor: 0,
      igstMinor: 0,
      totalTaxMinor: 0,

      totalMinor: order.totalMinor,
      currency: order.currency,
    },
  });

  console.log(
    `Proforma invoice ${invoice.invoiceNumber} created for order ${order.orderNumber}.`,
  );

  return invoice;
}
