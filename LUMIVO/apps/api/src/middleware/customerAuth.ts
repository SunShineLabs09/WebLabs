
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../env.js';

export type CustomerSession = {
  sub: string;
  email: string;
  exp: number;
};

export function createCustomerToken(session: CustomerSession): string {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');

  const signature = createHmac('sha256', env.CUSTOMER_SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

export const requireCustomer: RequestHandler = (req, res, next) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'CUSTOMER_UNAUTHORIZED',
      message: 'Please log in to continue.',
    });
    return;
  }

  const [payload, signature, extra] = authorization.slice(7).split('.');

  if (!payload || !signature || extra !== undefined) {
    res.status(401).json({ error: 'INVALID_CUSTOMER_SESSION' });
    return;
  }

  try {
    const expected = createHmac('sha256', env.CUSTOMER_SESSION_SECRET)
      .update(payload)
      .digest();

    const received = Buffer.from(signature, 'base64url');

    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      res.status(401).json({ error: 'INVALID_CUSTOMER_SESSION' });
      return;
    }

    const session = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as CustomerSession;

    if (
      typeof session.sub !== 'string' ||
      !session.sub ||
      typeof session.email !== 'string' ||
      !session.email ||
      !Number.isFinite(session.exp) ||
      session.exp <= Math.floor(Date.now() / 1000)
    ) {
      res.status(401).json({ error: 'CUSTOMER_SESSION_EXPIRED' });
      return;
    }

    res.locals.customer = session;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_CUSTOMER_SESSION' });
  }
};
