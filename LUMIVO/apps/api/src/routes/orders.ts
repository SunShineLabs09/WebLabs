import { requireCustomer } from '../middleware/customerAuth.js';
import { createProformaInvoice } from '../services/invoice.js';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';

import { prisma } from '../db.js';
import {
  syncOrderToSheets,
  updateOrderStatusInSheets,
} from '../services/googleSheets.js';

import {
  requireAdmin,
  requireSuperAdmin,
} from '../middleware/adminAuth.js';

import {
  calculateShadeQuote,
  quoteSchema,
} from './shades.js';

export const ordersRouter = Router();

// --------------------------------------------------
// CUSTOMER ADDRESS VALIDATION
// --------------------------------------------------

const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  mobile: z.string().trim().min(10).max(16),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(4).max(12),
  country: z.string().trim().min(2).max(80).default('India'),
});

// --------------------------------------------------
// GUEST ORDER VALIDATION
// --------------------------------------------------

const guestOrderSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(150),
    mobile: z.string().trim().min(10).max(16),
  }),

  billingAddress: addressSchema,
  shippingAddress: addressSchema,

  items: z.array(
    z.object({
      configuration: quoteSchema,
      quantity: z.number().int().min(1).max(20),
      roomName: z.string().trim().max(100).optional(),
      windowName: z.string().trim().max(100).optional(),
    }),
  ).min(1).max(30),
});
// --------------------------------------------------
// AUTHENTICATED CUSTOMER ORDER VALIDATION
// --------------------------------------------------

const customerOrderSchema = z.object({
  billingAddress: addressSchema,
  shippingAddress: addressSchema,

  items: z.array(
    z.object({
      configuration: quoteSchema,
      quantity: z.number().int().min(1).max(20),
      roomName: z.string().trim().max(100).optional(),
      windowName: z.string().trim().max(100).optional(),
    }),
  ).min(1).max(30),
});
// --------------------------------------------------
// ADMIN ORDER SEARCH VALIDATION
// --------------------------------------------------

const orderListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  status: z.enum([
    'PENDING',
    'APPROVED',
    'REJECTED',
    'PAID',
    'FULFILLED',
    'CANCELLED',
    'REFUNDED',
  ]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// --------------------------------------------------
// ADMIN ORDER DECISION VALIDATION
// --------------------------------------------------

const orderDecisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    finalSubtotalMinor: z.number().int().positive().max(100000000),
    adminNote: z.string().trim().max(1000).optional().default(''),
  }),

  z.object({
    decision: z.literal('reject'),
    adminNote: z.string().trim().min(2).max(1000),
  }),
]);

// --------------------------------------------------
// HELPER: DISTRIBUTE FINAL PRICE ACROSS ORDER ITEMS
// --------------------------------------------------

function allocateFinalPrices(
  items: {
    id: string;
    quantity: number;
    lineTotalMinor: number;
  }[],
  finalSubtotalMinor: number,
) {
  const originalTotal = items.reduce(
    (total, item) => total + item.lineTotalMinor,
    0,
  );

  let allocated = 0;

  return items.map((item, index) => {
    const lineTotalMinor =
      index === items.length - 1
        ? finalSubtotalMinor - allocated
        : originalTotal > 0
          ? Math.floor(
              (item.lineTotalMinor / originalTotal) *
              finalSubtotalMinor,
            )
          : Math.floor(finalSubtotalMinor / items.length);

    allocated += lineTotalMinor;

    return {
      id: item.id,
      lineTotalMinor,
      unitPriceMinor: Math.floor(
        lineTotalMinor / item.quantity,
      ),
    };
  });
}

// --------------------------------------------------
// HELPER: GOOGLE SHEETS STATUS SYNCHRONIZATION
// --------------------------------------------------

async function syncUpdatedOrderToSheets(order: {
  id: string;
  status: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  approvedAt: Date | null;
  orderNumber: string;
}) {
  try {
    await updateOrderStatusInSheets({
      id: order.id,
      status: order.status,
      subtotalMinor: order.subtotalMinor,
      discountMinor: order.discountMinor,
      shippingMinor: order.shippingMinor,
      taxMinor: order.taxMinor,
      totalMinor: order.totalMinor,
      approvedAt: order.approvedAt,
    });

    console.log(
      `Order ${order.orderNumber} status ${order.status} synced to Google Sheets.`,
    );
  } catch (error) {
    console.error(
      `Google Sheets status sync failed for ${order.orderNumber}:`,
      error,
    );
  }
}

// ==================================================
// CUSTOMER: CREATE GUEST ORDER
// POST /api/orders/guest
// ==================================================

ordersRouter.post('/guest', async (req, res) => {
  const input = guestOrderSchema.parse(req.body);

  const calculatedItems = input.items.map((item) => {
    const quote = calculateShadeQuote(item.configuration);

    return {
      configuration: item.configuration,
      quote,
      quantity: item.quantity,
      roomName: item.roomName ?? '',
      windowName: item.windowName ?? '',
      lineTotalMinor:
        quote.breakdown.totalMinor * item.quantity,
    };
  });

  const subtotalMinor = calculatedItems.reduce(
    (total, item) => total + item.lineTotalMinor,
    0,
  );

  const orderNumber =
    `LUM-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;

  const order = await prisma.order.create({
    data: {
      orderNumber,
      customerName: input.customer.name,
      email: input.customer.email.toLowerCase(),
      mobile: input.customer.mobile,

      billingAddress:
        input.billingAddress as Prisma.InputJsonValue,

      shippingAddress:
        input.shippingAddress as Prisma.InputJsonValue,

      status: 'PENDING',
      currency: 'INR',
      taxMode: 'provisional',

      subtotalMinor,
      discountMinor: 0,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: subtotalMinor,

      items: {
        create: calculatedItems.map((item, index) => ({
          sku: `CUSTOM-SHADE-${index + 1}`,

          name: item.windowName
            ? `Custom Shade - ${item.windowName}`
            : 'Custom Window Shade',

          configuration: {
            ...item.configuration,
            roomName: item.roomName,
            windowName: item.windowName,
            provisionalQuote: item.quote.breakdown,
            demoPricing: true,
          } as Prisma.InputJsonValue,

          unitPriceMinor: item.quote.breakdown.totalMinor,
          quantity: item.quantity,
          taxRateBps: 0,
          lineTotalMinor: item.lineTotalMinor,
        })),
      },
    },

    include: {
      items: true,
    },
  });

  try {
    await syncOrderToSheets(order);

    console.log(
      `Order ${order.orderNumber} synced to Google Sheets.`,
    );
  } catch (error) {
    console.error(
      `Google Sheets sync failed for ${order.orderNumber}:`,
      error,
    );
  }

  res.status(201).json({
    success: true,
    message: 'Provisional order request created successfully.',

    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      customerName: order.customerName,
      currency: order.currency,
      provisional: true,
      subtotalMinor: order.subtotalMinor,
      totalMinor: order.totalMinor,
      itemCount: order.items.length,
      createdAt: order.createdAt,
    },

    notice:
      'These are illustrative prices only. Final pricing, delivery charges and applicable taxes must be confirmed by LUMIVO. No payment has been collected.',
  });
});
// ==================================================
// CUSTOMER: CREATE AUTHENTICATED ORDER
// POST /api/orders/customer
// ==================================================

ordersRouter.post(
  '/customer',
  requireCustomer,
  async (req, res) => {
    const session = res.locals.customer as {
      sub: string;
      email: string;
      exp: number;
    };

    const input = customerOrderSchema.parse(req.body);

    // Always load customer identity from the database.
    const customer = await prisma.customer.findUnique({
      where: {
        id: session.sub,
      },
    });

    if (!customer || !customer.isActive) {
      res.status(401).json({
        success: false,
        error: 'CUSTOMER_ACCOUNT_INVALID',
        message: 'Your customer account is unavailable.',
      });
      return;
    }

    const calculatedItems = input.items.map((item) => {
      const quote = calculateShadeQuote(item.configuration);

      return {
        configuration: item.configuration,
        quote,
        quantity: item.quantity,
        roomName: item.roomName ?? '',
        windowName: item.windowName ?? '',
        lineTotalMinor:
          quote.breakdown.totalMinor * item.quantity,
      };
    });

    const subtotalMinor = calculatedItems.reduce(
      (total, item) => total + item.lineTotalMinor,
      0,
    );

    const orderNumber =
      `LUM-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const order = await prisma.order.create({
      data: {
        orderNumber,

        // Identity comes from the authenticated account.
        customerId: customer.id,
        customerName: customer.name,
        email: customer.email.toLowerCase(),
        mobile: customer.mobile ?? input.billingAddress.mobile,

        billingAddress:
          input.billingAddress as Prisma.InputJsonValue,

        shippingAddress:
          input.shippingAddress as Prisma.InputJsonValue,

        status: 'PENDING',
        currency: 'INR',
        taxMode: 'provisional',

        subtotalMinor,
        discountMinor: 0,
        shippingMinor: 0,
        taxMinor: 0,
        totalMinor: subtotalMinor,

        items: {
          create: calculatedItems.map((item, index) => ({
            sku: `CUSTOM-SHADE-${index + 1}`,

            name: item.windowName
              ? `Custom Shade - ${item.windowName}`
              : 'Custom Window Shade',

            configuration: {
              ...item.configuration,
              roomName: item.roomName,
              windowName: item.windowName,
              provisionalQuote: item.quote.breakdown,
              demoPricing: true,
            } as Prisma.InputJsonValue,

            unitPriceMinor: item.quote.breakdown.totalMinor,
            quantity: item.quantity,
            taxRateBps: 0,
            lineTotalMinor: item.lineTotalMinor,
          })),
        },
      },

      include: {
        items: true,
      },
    });

    try {
      await syncOrderToSheets(order);
      console.log(
        `Customer order ${order.orderNumber} synced to Google Sheets.`,
      );
    } catch (error) {
      console.error('Google Sheets sync failed:', error);
    }

    res.status(201).json({
      success: true,
      message: 'Your order request has been created successfully.',
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        customerName: order.customerName,
        currency: order.currency,
        provisional: true,
        subtotalMinor: order.subtotalMinor,
        totalMinor: order.totalMinor,
        itemCount: order.items.length,
        createdAt: order.createdAt,
      },
      notice:
        'These are provisional prices. Final pricing, delivery charges and applicable taxes must be confirmed by LUMIVO. No payment has been collected.',
    });
  },
);

// ==================================================
// CUSTOMER: VIEW OWN ORDERS
// GET /api/orders/customer
// ==================================================

ordersRouter.get(
  '/customer',
  requireCustomer,
  async (_req, res) => {
    const session = res.locals.customer as {
      sub: string;
      email: string;
      exp: number;
    };

    const orders = await prisma.order.findMany({
      where: {
        customerId: session.sub,
      },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        items: true,
        invoice: true,
      },
    });

    res.json({
      success: true,
      orders,
    });
  },
);
// ==================================================
// ADMIN: LIST ORDERS
// GET /api/orders/admin
// ==================================================

ordersRouter.get(
  '/admin',
  requireAdmin,
  async (req, res) => {
    const query = orderListQuerySchema.parse(req.query);

    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),

      ...(query.search
        ? {
            OR: [
              {
                orderNumber: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                customerName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                email: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                mobile: {
                  contains: query.search,
                },
              },
            ],
          }
        : {}),
    };

    const [orders, total] = await prisma.$transaction([
      prisma.order.findMany({
        where,
        orderBy: {
          createdAt: 'desc',
        },
        skip: (query.page - 1) * query.limit,
        take: query.limit,

        include: {
          items: true,
          invoice: true,
        },
      }),

      prisma.order.count({ where }),
    ]);

    res.json({
      success: true,
      orders,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    });
  },
);

// ==================================================
// ADMIN: VIEW ONE ORDER
// GET /api/orders/admin/:id
// ==================================================

ordersRouter.get(
  '/admin/:id',
  requireAdmin,
  async (req, res) => {
    const order = await prisma.order.findUnique({
      where: {
        id: req.params.id,
      },

      include: {
        items: true,
        invoice: true,
      },
    });

    if (!order) {
      res.status(404).json({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Order not found.',
      });

      return;
    }

    res.json({
      success: true,
      order,
    });
  },
);

// ==================================================
// ADMIN: APPROVE OR REJECT ORDER
// PATCH /api/orders/admin/:id/decision
// ==================================================

ordersRouter.patch(
  '/admin/:id/decision',
  requireAdmin,
  requireSuperAdmin,
  async (req, res) => {
    const input = orderDecisionSchema.parse(req.body);

    const existingOrder = await prisma.order.findUnique({
      where: {
        id: req.params.id,
      },

      include: {
        items: true,
      },
    });

    if (!existingOrder) {
      res.status(404).json({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Order not found.',
      });

      return;
    }

    if (existingOrder.status !== 'PENDING') {
      res.status(409).json({
        success: false,
        error: 'ORDER_ALREADY_PROCESSED',
        message: 'Only pending orders can be approved or rejected.',
      });

      return;
    }

    // --------------------------------------------------
    // REJECT ORDER
    // --------------------------------------------------

    if (input.decision === 'reject') {
      const updatedOrder = await prisma.order.update({
        where: {
          id: existingOrder.id,
        },

        data: {
          status: 'REJECTED',
          adminNote: input.adminNote,
          rejectedAt: new Date(),
        },
      });

      await syncUpdatedOrderToSheets(updatedOrder);

      res.json({
        success: true,
        message: 'Order rejected successfully.',
        order: updatedOrder,
      });

      return;
    }

    // --------------------------------------------------
    // APPROVE ORDER
    // --------------------------------------------------

    const finalSubtotalMinor = input.finalSubtotalMinor;

    const finalTotalMinor =
      finalSubtotalMinor +
      existingOrder.shippingMinor -
      existingOrder.discountMinor +
      existingOrder.taxMinor;

    if (finalTotalMinor <= 0) {
      res.status(400).json({
        success: false,
        error: 'INVALID_FINAL_PRICE',
        message: 'The final order total must be greater than zero.',
      });

      return;
    }

    const allocations = allocateFinalPrices(
      existingOrder.items,
      finalSubtotalMinor,
    );

    const updatedOrder = await prisma.$transaction(async (tx) => {
  for (const allocation of allocations) {
    await tx.orderItem.update({
      where: {
        id: allocation.id,
      },
      data: {
        lineTotalMinor: allocation.lineTotalMinor,
        unitPriceMinor: allocation.unitPriceMinor,
      },
    });
  }

  const approvedOrder = await tx.order.update({
    where: {
      id: existingOrder.id,
    },
    data: {
      status: 'APPROVED',
      adminNote: input.adminNote,
      approvedAt: new Date(),
      subtotalMinor: finalSubtotalMinor,
      totalMinor: finalTotalMinor,
      taxMode: 'provisional',
    },
    include: {
      items: true,
    },
  });

  // Create invoice inside the same database transaction.
  await createProformaInvoice(tx, approvedOrder);

  return approvedOrder;
});

    // Synchronize approved order with Google Sheets.
    await syncUpdatedOrderToSheets(updatedOrder);

    res.json({
      success: true,
      message:'The order is approved but not paid. A Proforma Invoice has been generated.',
      order: updatedOrder,
      notice:
        'The order is approved but not paid. No invoice has been generated.',
    });
  },
);
