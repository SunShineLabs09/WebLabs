
import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import type { Invoice, Prisma } from '@prisma/client';

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> {
  if (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value)
  ) {
    return value as Record<string, unknown>;
  }

  return {};
}

function safeText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }

  return '';
}

function money(amountMinor: number, currency: string): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(amountMinor / 100);
}

function addressText(value: unknown): string {
  const address = asRecord(value);

  return [
    address.fullName,
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .map(safeText)
    .filter(Boolean)
    .join(', ');
}

// --------------------------------------------------
// GENERATE AND STREAM INVOICE PDF
// --------------------------------------------------

export function streamInvoicePdf(
  invoice: Invoice,
  response: Response,
): void {
  const seller = asRecord(invoice.sellerSnapshot);
  const customer = asRecord(invoice.customerSnapshot);

  const billingAddress = addressText(customer.billingAddress);

  const items = Array.isArray(invoice.itemsSnapshot)
    ? invoice.itemsSnapshot.map(asRecord)
    : [];

  const currency = invoice.currency || 'INR';

  const document = new PDFDocument({
    size: 'A4',
    margins: {
      top: 45,
      bottom: 50,
      left: 45,
      right: 45,
    },
    bufferPages: true,
    info: {
      Title: `Invoice ${invoice.invoiceNumber}`,
      Author: safeText(seller.tradeName) || 'LUMIVO',
      Subject: `Order ${invoice.orderId}`,
    },
  });

  const filename = `${invoice.invoiceNumber}.pdf`;

  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader(
    'Content-Disposition',
    `attachment; filename="${filename}"`,
  );

  response.setHeader('Cache-Control', 'private, no-store');

  document.on('error', (error) => {
    response.destroy(error);
  });

  document.pipe(response);

  // ------------------------------------------------
  // HEADER
  // ------------------------------------------------

  document
    .fontSize(25)
    .fillColor('#243B53')
    .font('Helvetica-Bold')
    .text(
      safeText(seller.tradeName) || 'LUMIVO',
      45,
      45,
    );

  document
    .fontSize(10)
    .fillColor('#64748B')
    .font('Helvetica')
    .text(
      invoice.isTaxInvoice ? 'TAX INVOICE' : 'PROFORMA INVOICE',
      45,
      78,
    );

  document
    .fontSize(10)
    .fillColor('#334155')
    .text(`Invoice No: ${invoice.invoiceNumber}`, 350, 48, {
      width: 200,
      align: 'right',
    });

  document.text(
    `Date: ${invoice.issueDate.toLocaleDateString('en-IN')}`,
    350,
    65,
    {
      width: 200,
      align: 'right',
    },
  );

  document
    .moveTo(45, 105)
    .lineTo(550, 105)
    .strokeColor('#CBD5E1')
    .stroke();

  // ------------------------------------------------
  // SELLER DETAILS
  // ------------------------------------------------

  let y = 125;

  document
    .fontSize(11)
    .fillColor('#243B53')
    .font('Helvetica-Bold')
    .text('FROM', 45, y);

  y += 20;

  document
    .fontSize(10)
    .fillColor('#334155')
    .font('Helvetica-Bold')
    .text(
      safeText(seller.legalName) ||
      safeText(seller.tradeName) ||
      'LUMIVO',
      45,
      y,
      { width: 235 },
    );

  y += 16;

  document
    .font('Helvetica')
    .text(safeText(seller.address), 45, y, {
      width: 235,
    });

  y += 35;

  if (seller.email) {
    document.text(`Email: ${safeText(seller.email)}`, 45, y);
    y += 15;
  }

  if (seller.phone) {
    document.text(`Phone: ${safeText(seller.phone)}`, 45, y);
    y += 15;
  }

  if (invoice.isTaxInvoice && seller.gstin) {
    document.text(`GSTIN: ${safeText(seller.gstin)}`, 45, y);
  }

  // ------------------------------------------------
  // CUSTOMER DETAILS
  // ------------------------------------------------

  let customerY = 125;

  document
    .fontSize(11)
    .fillColor('#243B53')
    .font('Helvetica-Bold')
    .text('BILL TO', 315, customerY);

  customerY += 20;

  document
    .fontSize(10)
    .fillColor('#334155')
    .font('Helvetica-Bold')
    .text(
      safeText(customer.name) || 'Customer',
      315,
      customerY,
      { width: 235 },
    );

  customerY += 16;

  document
    .font('Helvetica')
    .text(safeText(customer.email), 315, customerY);

  customerY += 15;

  document.text(
    safeText(customer.mobile),
    315,
    customerY,
  );

  customerY += 18;

  document.text(
    billingAddress || 'Address not provided',
    315,
    customerY,
    { width: 235 },
  );

  // ------------------------------------------------
  // ITEMS TABLE
  // ------------------------------------------------

  let tableY = Math.max(y, customerY + 65, 260);

  document
    .moveTo(45, tableY)
    .lineTo(550, tableY)
    .strokeColor('#CBD5E1')
    .stroke();

  tableY += 12;

  document
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#243B53');

  document.text('ITEM', 45, tableY);
  document.text('QTY', 325, tableY, { width: 40, align: 'center' });
  document.text('UNIT PRICE', 375, tableY, { width: 75, align: 'right' });
  document.text('TOTAL', 465, tableY, { width: 85, align: 'right' });

  tableY += 22;

  document
    .moveTo(45, tableY)
    .lineTo(550, tableY)
    .strokeColor('#CBD5E1')
    .stroke();

  tableY += 12;

  for (const item of items) {
    const itemName = safeText(item.name) || 'Custom Product';
    const quantity = Number(item.quantity) || 0;
    const unitPriceMinor = Number(item.unitPriceMinor) || 0;
    const lineTotalMinor = Number(item.lineTotalMinor) || 0;

    document.font('Helvetica').fontSize(9);

const descriptionHeight = document.heightOfString(
  itemName,
  { width: 260 },
);

    if (tableY + descriptionHeight + 25 > 730) {
      document.addPage();
      tableY = 55;
    }

    document
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155');

    document.text(itemName, 45, tableY, {
      width: 260,
    });

    document.text(
      String(quantity),
      325,
      tableY,
      { width: 40, align: 'center' },
    );

    document.text(
      money(unitPriceMinor, currency),
      375,
      tableY,
      { width: 75, align: 'right' },
    );

    document.text(
      money(lineTotalMinor, currency),
      465,
      tableY,
      { width: 85, align: 'right' },
    );

    tableY += Math.max(descriptionHeight, 15) + 12;

    document
      .moveTo(45, tableY)
      .lineTo(550, tableY)
      .strokeColor('#E2E8F0')
      .stroke();

    tableY += 10;
  }

  // ------------------------------------------------
  // TOTALS
  // ------------------------------------------------

  if (tableY > 650) {
    document.addPage();
    tableY = 60;
  }

  tableY += 10;

  const totals = [
    ['Subtotal', invoice.subtotalMinor],
    ['Discount', -invoice.discountMinor],
    ['Shipping', invoice.shippingMinor],
  ] as const;

  for (const [label, amount] of totals) {
    document
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#334155')
      .text(label, 350, tableY, { width: 100 });

    document.text(
      money(amount, currency),
      450,
      tableY,
      { width: 100, align: 'right' },
    );

    tableY += 18;
  }

  if (invoice.isTaxInvoice) {
    const taxes = [
      ['CGST', invoice.cgstMinor],
      ['SGST', invoice.sgstMinor],
      ['IGST', invoice.igstMinor],
    ] as const;

    for (const [label, amount] of taxes) {
      document
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#334155')
        .text(label, 350, tableY, { width: 100 });

      document.text(
        money(amount, currency),
        450,
        tableY,
        { width: 100, align: 'right' },
      );

      tableY += 18;
    }
  }

  tableY += 5;

  document
    .moveTo(350, tableY)
    .lineTo(550, tableY)
    .strokeColor('#243B53')
    .stroke();

  tableY += 12;

  document
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#243B53')
    .text('TOTAL', 350, tableY);

  document.text(
    money(invoice.totalMinor, currency),
    450,
    tableY,
    { width: 100, align: 'right' },
  );

  // ------------------------------------------------
  // PROFORMA NOTICE
  // ------------------------------------------------

  if (!invoice.isTaxInvoice) {
    tableY += 45;

    if (tableY > 740) {
      document.addPage();
      tableY = 60;
    }

    document
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#B45309')
      .text('IMPORTANT NOTICE', 45, tableY);

    tableY += 15;

    document
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475569')
      .text(
        'This is a Proforma Invoice for approved order pricing. ' +
        'It is not a GST Tax Invoice and does not represent proof of payment. ' +
        'Applicable taxes and final tax documentation will be provided ' +
        'when confirmed.',
        45,
        tableY,
        { width: 500 },
      );
  }

  // ------------------------------------------------
  // FOOTER
  // ------------------------------------------------

  const pages = document.bufferedPageRange();

  for (let index = 0; index < pages.count; index++) {
    document.switchToPage(pages.start + index);

    document
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#94A3B8')
      .text(
        `LUMIVO | ${invoice.invoiceNumber} | Page ${index + 1} of ${pages.count}`,
        45,
        785,
        {
          width: 505,
          align: 'center',
          lineBreak: false,
        },
      );
  }

  document.end();
}
