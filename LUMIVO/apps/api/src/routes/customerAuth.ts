
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

import { prisma } from '../db.js';
import {
  createCustomerToken,
  requireCustomer,
} from '../middleware/customerAuth.js';

export const customerAuthRouter = Router();

const SESSION_DURATION = 7 * 24 * 60 * 60;

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  mobile: z.string().trim().min(10).max(16).optional(),
  password: z.string().min(8).max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

// CUSTOMER REGISTRATION
customerAuthRouter.post('/register', async (req, res) => {
  const input = registerSchema.parse(req.body);
  const email = input.email.toLowerCase();

  const existingCustomer = await prisma.customer.findUnique({
    where: { email },
  });

  if (existingCustomer) {
    res.status(409).json({
      success: false,
      error: 'EMAIL_ALREADY_REGISTERED',
      message: 'This email is already registered.',
    });
    return;
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const customer = await prisma.customer.create({
    data: {
      name: input.name,
      email,
      mobile: input.mobile || null,
      passwordHash,
      cart: {
        create: {},
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      isActive: true,
      createdAt: true,
    },
  });

  const token = createCustomerToken({
    sub: customer.id,
    email: customer.email,
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION,
  });

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    token,
    expiresIn: SESSION_DURATION,
    customer,
  });
});

// CUSTOMER LOGIN
customerAuthRouter.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  const email = input.email.toLowerCase();

  const customer = await prisma.customer.findUnique({
    where: { email },
  });

  if (
    !customer ||
    !(await bcrypt.compare(input.password, customer.passwordHash))
  ) {
    res.status(401).json({
      success: false,
      error: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    });
    return;
  }

  if (!customer.isActive) {
    res.status(403).json({
      success: false,
      error: 'ACCOUNT_DISABLED',
      message: 'Your account is disabled.',
    });
    return;
  }

  await prisma.customer.update({
    where: { id: customer.id },
    data: { lastLoginAt: new Date() },
  });

  const token = createCustomerToken({
    sub: customer.id,
    email: customer.email,
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION,
  });

  res.json({
    success: true,
    message: 'Login successful.',
    token,
    expiresIn: SESSION_DURATION,
    customer: {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      mobile: customer.mobile,
    },
  });
});

// CURRENT CUSTOMER PROFILE
customerAuthRouter.get('/me', requireCustomer, async (_req, res) => {
  const session = res.locals.customer as { sub: string };

  const customer = await prisma.customer.findUnique({
    where: { id: session.sub },
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!customer || !customer.isActive) {
    res.status(401).json({
      success: false,
      error: 'CUSTOMER_NOT_FOUND',
      message: 'Customer account is unavailable.',
    });
    return;
  }

  res.json({
    success: true,
    customer,
  });
});
