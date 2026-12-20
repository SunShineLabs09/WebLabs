
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Always load the environment file belonging to the API workspace.
const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);

dotenv.config({
  path: path.resolve(currentDirectory, '../.env'),
});

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  ADMIN_SESSION_SECRET: z.string().min(
    32,
    'ADMIN_SESSION_SECRET must contain at least 32 characters',
  ),

  CUSTOMER_SESSION_SECRET: z.string().min(
    32,
    'CUSTOMER_SESSION_SECRET must contain at least 32 characters',
  ),

  GOOGLE_APPS_SCRIPT_URL: z.string().url(
    'GOOGLE_APPS_SCRIPT_URL must be a valid URL',
  ),

  GOOGLE_APPS_SCRIPT_SECRET: z.string().min(
    32,
    'GOOGLE_APPS_SCRIPT_SECRET must contain at least 32 characters',
  ),

  CORS_ORIGINS: z.string().default(
    'http://localhost:5173,http://localhost:5174',
  ),

  CURRENCY: z.string().length(3).default('INR'),
  TAX_MODE: z.enum(['inclusive', 'exclusive']).default('inclusive'),

  SHIPPING_FLAT_MINOR: z.coerce.number().int().nonnegative().default(9900),
  SHIPPING_FREE_THRESHOLD_MINOR: z.coerce.number().int().nonnegative().default(150000),

  SHADE_MIN_WIDTH_CM: z.coerce.number().positive().default(30),
  SHADE_MAX_WIDTH_CM: z.coerce.number().positive().default(300),
  SHADE_MIN_HEIGHT_CM: z.coerce.number().positive().default(30),
  SHADE_MAX_HEIGHT_CM: z.coerce.number().positive().default(300),

  SHADE_PRICE_PER_SQM_MINOR: z.coerce.number().int().positive().default(180000),
  SHADE_OUTSIDE_MOUNT_MINOR: z.coerce.number().int().nonnegative().default(15000),
  SHADE_MOTORIZED_ADDON_MINOR: z.coerce.number().int().nonnegative().default(450000),
  SHADE_TAX_RATE_BPS: z.coerce.number().int().min(0).max(10000).default(1200),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');

  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }

  console.error('Please check apps/api/.env.');
  process.exit(1);
}

export const env = {
  ...parsed.data,

  corsOrigins: parsed.data.CORS_ORIGINS
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
