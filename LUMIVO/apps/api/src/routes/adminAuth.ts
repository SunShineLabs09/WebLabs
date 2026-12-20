
import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import {
  createAdminToken,
  requireAdmin,
} from '../middleware/adminAuth.js';

export const adminAuthRouter = Router();

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(256),
});

adminAuthRouter.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  const email = input.email.trim().toLowerCase();

  const admin = await prisma.adminUser.findUnique({
    where: { email },
  });

  if (
    !admin ||
    !(await bcrypt.compare(input.password, admin.passwordHash))
  ) {
    res.status(401).json({
      error: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    });
    return;
  }

  const token = createAdminToken({
    sub: admin.id,
    email: admin.email,
    role: admin.role,
    exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60,
  });

  res.json({
    token,
    expiresIn: 28800,
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
    },
  });
});

adminAuthRouter.get('/me', requireAdmin, async (_req, res) => {
  const session = res.locals.admin as { sub: string };

  const admin = await prisma.adminUser.findUnique({
    where: { id: session.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  if (!admin) {
    res.status(401).json({ error: 'ADMIN_NOT_FOUND' });
    return;
  }

  res.json({ admin });
});
