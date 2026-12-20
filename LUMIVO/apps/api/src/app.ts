import { invoicesRouter } from './routes/invoices.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { paymentSettingsRouter } from './routes/paymentSettings.js';

import { env } from './env.js';
import { errorHandler, notFound } from './middleware/errors.js';

import { healthRouter } from './routes/health.js';
import { pricingRouter } from './routes/pricing.js';
import { productsRouter } from './routes/products.js';
import { shadesRouter } from './routes/shades.js';
import { adminAuthRouter } from './routes/adminAuth.js';
import { customerAuthRouter } from './routes/customerAuth.js';
import { customerCartRouter } from './routes/customerCart.js';
import { gstSettingsRouter } from './routes/gstSettings.js';
import { ordersRouter } from './routes/orders.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/health', healthRouter);

  app.use('/api/products', productsRouter);
  app.use('/api/pricing', pricingRouter);
  app.use('/api/shades', shadesRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/invoices', invoicesRouter);
  app.use('/api/admin/payment-settings', paymentSettingsRouter);
  app.use('/api/admin/auth', adminAuthRouter);
  app.use('/api/admin/gst-settings', gstSettingsRouter);

  app.use('/api/customer/auth', customerAuthRouter);
  app.use('/api/customer/cart', customerCartRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
