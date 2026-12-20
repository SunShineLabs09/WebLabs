
export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  priceMinor: number;
  currency: string;
  taxRateBps: number;
  stock: number;
  isActive: boolean;
  isDemo: boolean;
  category: {
    slug: string;
    name: string;
  };
}

export interface Health {
  status: string;
  database: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'STAFF';
}

export interface GstSettings {
  enabled: boolean;
  sellerLegalName: string;
  sellerTradeName: string;
  sellerGstin: string | null;
  sellerStateCode: string | null;
  sellerStateName: string | null;
  sellerAddress: string | null;
  sellerEmail: string | null;
  sellerPhone: string | null;
  logoUrl: string | null;
  signatureName: string | null;
  signatureImageUrl: string | null;
  cgstRateBps: number;
  sgstRateBps: number;
  igstRateBps: number;
}

export interface PaymentSettings {
  upiEnabled: boolean;
  upiId: string | null;
  upiPayeeName: string | null;
  upiQrCodeUrl: string | null;

  bankTransferEnabled: boolean;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  bankName: string | null;
  bankBranch: string | null;

  paymentInstructions: string | null;
}

// --------------------------------------------------
// ORDER MANAGEMENT TYPES
// --------------------------------------------------

export type OrderStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'PAID'
  | 'FULFILLED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface OrderAddress {
  fullName: string;
  mobile: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string | null;
  sku: string;
  name: string;
  configuration: Record<string, unknown> | null;
  unitPriceMinor: number;
  quantity: number;
  taxRateBps: number;
  lineTotalMinor: number;
}

export interface OrderInvoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  isTaxInvoice: boolean;
  totalMinor: number;
  currency: string;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  customerName: string | null;
  email: string;
  mobile: string | null;
  billingAddress: OrderAddress | null;
  shippingAddress: OrderAddress | null;
  status: OrderStatus;
  currency: string;
  taxMode: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  couponCode: string | null;
  adminNote: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  invoice: OrderInvoice | null;
}

export interface OrderPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderListResponse {
  success: boolean;
  orders: AdminOrder[];
  pagination: OrderPagination;
}

export interface OrderDetailsResponse {
  success: boolean;
  order: AdminOrder;
}

export interface OrderDecisionResponse {
  success: boolean;
  message: string;
  order: AdminOrder;
  notice?: string;
}

export interface OrderListParams {
  search?: string;
  status?: OrderStatus | '';
  page?: number;
  limit?: number;
}

// --------------------------------------------------
// ADMIN AUTHENTICATION
// --------------------------------------------------

const TOKEN_KEY = 'lumivo_admin_token';

export function getAdminToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function saveAdminToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAdminToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

// --------------------------------------------------
// COMMON API REQUEST
// --------------------------------------------------

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers = new Headers(options.headers);

  headers.set('Content-Type', 'application/json');

  if (authenticated) {
    const token = getAdminToken();

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      body.message || body.error || `Request failed: ${response.status}`,
    );
  }

  return body as T;
}

// --------------------------------------------------
// HEALTH
// --------------------------------------------------

export const fetchHealth = () =>
  requestJson<Health>('/health');

// --------------------------------------------------
// PRODUCTS
// --------------------------------------------------

export const fetchProducts = () =>
  requestJson<{ products: Product[] }>('/api/products').then(
    (result) => result.products,
  );

// --------------------------------------------------
// ADMIN LOGIN
// --------------------------------------------------

export async function adminLogin(
  email: string,
  password: string,
): Promise<AdminUser> {
  const result = await requestJson<{
    token: string;
    admin: AdminUser;
  }>('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  saveAdminToken(result.token);

  return result.admin;
}

export const fetchCurrentAdmin = () =>
  requestJson<{ admin: AdminUser }>(
    '/api/admin/auth/me',
    {},
    true,
  ).then((result) => result.admin);

// --------------------------------------------------
// GST SETTINGS
// --------------------------------------------------

export const fetchGstSettings = () =>
  requestJson<{ settings: GstSettings }>(
    '/api/admin/gst-settings',
    {},
    true,
  ).then((result) => result.settings);

export const updateGstSettings = (settings: GstSettings) =>
  requestJson<{ settings: GstSettings }>(
    '/api/admin/gst-settings',
    {
      method: 'PUT',
      body: JSON.stringify(settings),
    },
    true,
  ).then((result) => result.settings);

 // --------------------------------------------------
 // PAYMENT SETTINGS
 // --------------------------------------------------

export const fetchPaymentSettings = () =>
  requestJson<{ settings: PaymentSettings }>(
    '/api/admin/payment-settings',
    {},
    true,
  ).then((result) => result.settings);

export const updatePaymentSettings = (
  settings: PaymentSettings,
) =>
  requestJson<{ settings: PaymentSettings }>(
    '/api/admin/payment-settings',
    {
      method: 'PUT',
      body: JSON.stringify(settings),
    },
    true,
  ).then((result) => result.settings);

// ==================================================
// ORDER MANAGEMENT API
// ==================================================

// GET ALL ORDERS
export const fetchOrders = (
  params: OrderListParams = {},
) => {
  const query = new URLSearchParams();

  if (params.search) {
    query.set('search', params.search);
  }

  if (params.status) {
    query.set('status', params.status);
  }

  query.set('page', String(params.page ?? 1));
  query.set('limit', String(params.limit ?? 20));

  return requestJson<OrderListResponse>(
    `/api/orders/admin?${query.toString()}`,
    {},
    true,
  );
};

// GET SINGLE ORDER DETAILS
export const fetchOrderDetails = (id: string) =>
  requestJson<OrderDetailsResponse>(
    `/api/orders/admin/${encodeURIComponent(id)}`,
    {},
    true,
  ).then((result) => result.order);

// APPROVE ORDER WITH FINAL PRICE
export const approveOrder = (
  id: string,
  finalSubtotalMinor: number,
  adminNote = '',
) =>
  requestJson<OrderDecisionResponse>(
    `/api/orders/admin/${encodeURIComponent(id)}/decision`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        decision: 'approve',
        finalSubtotalMinor,
        adminNote,
      }),
    },
    true,
  );

// REJECT ORDER
export const rejectOrder = (
  id: string,
  adminNote: string,
) =>
  requestJson<OrderDecisionResponse>(
    `/api/orders/admin/${encodeURIComponent(id)}/decision`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        decision: 'reject',
        adminNote,
      }),
    },
    true,
  );
// --------------------------------------------------
// PROFORMA INVOICE PDF DOWNLOAD
// --------------------------------------------------

export async function fetchInvoicePdf(orderId: string): Promise<Blob> {
  const token = getAdminToken();

  if (!token) {
    throw new Error('Admin session expired. Please log in again.');
  }

  const response = await fetch(
    `/api/invoices/admin/${encodeURIComponent(orderId)}/pdf`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));

    throw new Error(
      body.message || body.error || 'Unable to download invoice PDF.',
    );
  }

  return response.blob();
}