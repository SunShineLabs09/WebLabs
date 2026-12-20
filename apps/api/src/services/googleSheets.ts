import { env } from '../env.js';

const scriptUrl = env.GOOGLE_APPS_SCRIPT_URL;
const scriptSecret = env.GOOGLE_APPS_SCRIPT_SECRET;

if (!scriptUrl) {
  throw new Error('GOOGLE_APPS_SCRIPT_URL is missing.');
}

if (!scriptSecret) {
  throw new Error('GOOGLE_APPS_SCRIPT_SECRET is missing.');
}

async function callAppsScript<T>(
  action: string,
  data?: unknown,
): Promise<T> {
  const response = await fetch(scriptUrl!, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      secret: scriptSecret,
      action,
      data,
    }),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(
      `Apps Script request failed: HTTP ${response.status}`,
    );
  }

  const result = await response.json() as {
    success: boolean;
    data?: T;
    message?: string;
  };

  if (!result.success) {
    throw new Error(
      result.message || 'Google Apps Script operation failed.',
    );
  }

  return result.data as T;
}

export async function initializeLumivoSheets(): Promise<void> {
  const result = await callAppsScript('health');

  console.log('LUMIVO Apps Script connection successful:', result);
}

export async function syncOrderToSheets(order: {
  id: string;
  orderNumber: string;
  customerName: string | null;
  email: string;
  mobile: string | null;
  status: string;
  paymentStatus: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  createdAt: Date;
  approvedAt: Date | null;
  items: {
    name: string;
    sku: string;
    configuration: unknown;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }[];
}): Promise<void> {
  await callAppsScript('syncOrder', {
    ...order,
    createdAt: order.createdAt.toISOString(),
    approvedAt: order.approvedAt?.toISOString() ?? '',
  });
}

export async function updateOrderStatusInSheets(order: {
  id: string;
  status: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  approvedAt: Date | null;
}): Promise<void> {
  await callAppsScript('updateOrderStatus', {
    ...order,
    approvedAt: order.approvedAt?.toISOString() ?? '',
  });
}
