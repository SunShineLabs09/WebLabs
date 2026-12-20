
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';

import { prisma } from '../db.js';
import { requireCustomer } from '../middleware/customerAuth.js';
import {
  calculateShadeQuote,
  quoteSchema,
} from './shades.js';

export const customerCartRouter = Router();

customerCartRouter.use(requireCustomer);

const addItemSchema = z.object({
  configuration: quoteSchema,
  quantity: z.number().int().min(1).max(20).default(1),
  roomName: z.string().trim().max(100).optional().default(''),
  windowName: z.string().trim().max(100).optional().default(''),
});

const updateQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(20),
});

function getCustomerId(res: Parameters<typeof requireCustomer>[1]): string {
  const customer = res.locals.customer as { sub: string };
  return customer.sub;
}

async function getOrCreateCart(customerId: string) {
  return prisma.customerCart.upsert({
    where: { customerId },
    create: { customerId },
    update: {},
    include: {
      items: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });
}

function formatCart(cart: Awaited<ReturnType<typeof getOrCreateCart>>) {
  const items = cart.items.map((item) => {
    const configuration = quoteSchema.parse(item.configuration);
    const quote = calculateShadeQuote(configuration);

    return {
      id: item.id,
      configuration,
      quote,
      quantity: item.quantity,
      roomName: item.roomName ?? '',
      windowName: item.windowName ?? '',
      lineTotalMinor: quote.breakdown.totalMinor * item.quantity,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  });

  const subtotalMinor = items.reduce(
    (total, item) => total + item.lineTotalMinor,
    0,
  );

  return {
    id: cart.id,
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalMinor,
    totalMinor: subtotalMinor,
    currency: 'INR',
  };
}

// --------------------------------------------------
// GET CUSTOMER CART
// GET /api/customer/cart
// --------------------------------------------------

customerCartRouter.get('/', async (_req, res) => {
  const customerId = getCustomerId(res);
  const cart = await getOrCreateCart(customerId);

  res.json({
    success: true,
    cart: formatCart(cart),
  });
});

// --------------------------------------------------
// ADD ITEM TO CUSTOMER CART
// POST /api/customer/cart/items
// --------------------------------------------------

customerCartRouter.post('/items', async (req, res) => {
  const customerId = getCustomerId(res);
  const input = addItemSchema.parse(req.body);

  const cart = await getOrCreateCart(customerId);

  const item = await prisma.customerCartItem.create({
    data: {
      cartId: cart.id,
      configuration: input.configuration as Prisma.InputJsonValue,
      quantity: input.quantity,
      roomName: input.roomName,
      windowName: input.windowName,
    },
  });

  const updatedCart = await getOrCreateCart(customerId);

  res.status(201).json({
    success: true,
    message: 'Item added to your cart.',
    item: {
      id: item.id,
      configuration: input.configuration,
      quote: calculateShadeQuote(input.configuration),
      quantity: item.quantity,
      roomName: item.roomName,
      windowName: item.windowName,
    },
    cart: formatCart(updatedCart),
  });
});

// --------------------------------------------------
// UPDATE CART ITEM QUANTITY
// PATCH /api/customer/cart/items/:itemId
// --------------------------------------------------

customerCartRouter.patch('/items/:itemId', async (req, res) => {
  const customerId = getCustomerId(res);
  const { quantity } = updateQuantitySchema.parse(req.body);

  const item = await prisma.customerCartItem.findFirst({
    where: {
      id: req.params.itemId,
      cart: {
        customerId,
      },
    },
  });

  if (!item) {
    res.status(404).json({
      success: false,
      error: 'CART_ITEM_NOT_FOUND',
      message: 'Cart item not found.',
    });
    return;
  }

  await prisma.customerCartItem.update({
    where: { id: item.id },
    data: { quantity },
  });

  const cart = await getOrCreateCart(customerId);

  res.json({
    success: true,
    message: 'Cart quantity updated.',
    cart: formatCart(cart),
  });
});

// --------------------------------------------------
// REMOVE ONE CART ITEM
// DELETE /api/customer/cart/items/:itemId
// --------------------------------------------------

customerCartRouter.delete('/items/:itemId', async (req, res) => {
  const customerId = getCustomerId(res);

  const item = await prisma.customerCartItem.findFirst({
    where: {
      id: req.params.itemId,
      cart: {
        customerId,
      },
    },
    select: { id: true },
  });

  if (!item) {
    res.status(404).json({
      success: false,
      error: 'CART_ITEM_NOT_FOUND',
      message: 'Cart item not found.',
    });
    return;
  }

  await prisma.customerCartItem.delete({
    where: { id: item.id },
  });

  const cart = await getOrCreateCart(customerId);

  res.json({
    success: true,
    message: 'Item removed from your cart.',
    cart: formatCart(cart),
  });
});

// --------------------------------------------------
// CLEAR CUSTOMER CART
// DELETE /api/customer/cart
// --------------------------------------------------

customerCartRouter.delete('/', async (_req, res) => {
  const customerId = getCustomerId(res);
  const cart = await getOrCreateCart(customerId);

  await prisma.customerCartItem.deleteMany({
    where: { cartId: cart.id },
  });

  res.json({
    success: true,
    message: 'Your cart has been cleared.',
    cart: formatCart(await getOrCreateCart(customerId)),
  });
});
