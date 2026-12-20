
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../env.js';

export type AdminSession = {
  sub: string;
  email: string;
  role: 'ADMIN' | 'STAFF';
  exp: number;
};

export function createAdminToken(session: AdminSession): string {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');

  const signature = createHmac('sha256', env.ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

export const requireAdmin: RequestHandler = (_req, res, next) => {
  const authorization = res.req.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }

  const [payload, signature, extra] = authorization.slice(7).split('.');

  if (!payload || !signature || extra !== undefined) {
    res.status(401).json({ error: 'INVALID_SESSION' });
    return;
  }

  try {
    const expected = createHmac('sha256', env.ADMIN_SESSION_SECRET)
      .update(payload)
      .digest();

    const received = Buffer.from(signature, 'base64url');

    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      res.status(401).json({ error: 'INVALID_SESSION' });
      return;
    }

    const session = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as AdminSession;

    if (
      !session.sub ||
      !session.email ||
      !['ADMIN', 'STAFF'].includes(session.role) ||
      !Number.isFinite(session.exp) ||
      session.exp <= Math.floor(Date.now() / 1000)
    ) {
      res.status(401).json({ error: 'SESSION_EXPIRED' });
      return;
    }

    res.locals.admin = session;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_SESSION' });
  }
};

export const requireSuperAdmin: RequestHandler = (_req, res, next) => {
  const admin = res.locals.admin as AdminSession | undefined;

  if (!admin || admin.role !== 'ADMIN') {
    res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED' });
    return;
  }

  next();
};
