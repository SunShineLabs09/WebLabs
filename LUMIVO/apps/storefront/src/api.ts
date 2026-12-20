 
export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
  taxRateBps: number;
  stock: number;
  isDemo: boolean;
  category: {
    slug: string;
    name: string;
  };
}

export interface ShadeConfiguration {
  widthCm: number;
  heightCm: number;
  fabric: 'linen' | 'textured' | 'blackout';
  mount: 'inside' | 'outside';
  operation: 'manual' | 'motorized';
  chainSide?: 'left' | 'right';
  motorSide?: 'left' | 'right';
}

export interface ShadeQuote {
  demoPricing: boolean;
  currency: string;
  areaSqm: number;
  breakdown: {
    baseMinor: number;
    mountMinor: number;
    operationMinor: number;
    subtotalMinor: number;
    taxMinor: number;
    totalMinor: number;
  };
  note: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  isActive?: boolean;
  createdAt?: string;
}

export interface CustomerAuthResponse {
  success: boolean;
  message: string;
  token: string;
  expiresIn: number;
  customer: Customer;
}

export interface CustomerCartItem {
  id: string;
  configuration: ShadeConfiguration;
  quote: ShadeQuote;
  quantity: number;
  roomName: string;
  windowName: string;
  lineTotalMinor: number;
}

export interface CustomerCart {
  id: string;
  items: CustomerCartItem[];
  itemCount: number;
  subtotalMinor: number;
  totalMinor: number;
  currency: string;
}

// GUEST ORDER TYPES

export interface GuestOrderAddress {
  fullName: string;
  mobile: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface GuestOrderRequest {
  customer: {
    name: string;
    email: string;
    mobile: string;
  };
  billingAddress: GuestOrderAddress;
  shippingAddress: GuestOrderAddress;
  items: {
    configuration: ShadeConfiguration;
    quantity: number;
    roomName?: string;
    windowName?: string;
  }[];
}

export type CustomerOrderRequest = Omit<GuestOrderRequest, 'customer'>;
export interface GuestOrderResponse {
  success: boolean;
  notice: string;
  order: {
    orderNumber: string;
    status: string;
    totalMinor: number;
    currency: string;
  };
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  currency: string;
  subtotalMinor: number;
  totalMinor: number;
  createdAt: string;
  items: {
    id: string;
    quantity: number;
  }[];
  invoice: {
    invoiceNumber: string;
  } | null;
}

export interface CustomerOrdersResponse {
  success: boolean;
  orders: CustomerOrder[];
}
// API RESPONSE TYPES

export interface CustomerCartResponse {
  success: boolean;
  cart: CustomerCart;
}

export interface CurrentCustomerResponse {
  success: boolean;
  customer: Customer;
}

// CUSTOMER TOKEN

const CUSTOMER_TOKEN_KEY = 'lumivo-customer-token';

export function getCustomerToken(): string | null {
  return localStorage.getItem(CUSTOMER_TOKEN_KEY);
}

export function saveCustomerToken(token: string): void {
  localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
}

export function clearCustomerToken(): void {
  localStorage.removeItem(CUSTOMER_TOKEN_KEY);
}

// COMMON API REQUEST

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (authenticated) {
    const token = getCustomerToken();

    if (!token) {
      throw new Error('Please log in to continue.');
    }

    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const payload: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (authenticated && response.status === 401) {
      clearCustomerToken();
    }

    const errorPayload = payload as {
      message?: string;
      error?: string;
    };

    throw new Error(
      errorPayload.message ||
      errorPayload.error ||
      `Request failed with status ${response.status}`,
    );
  }

  return payload as T;
}

// PRODUCTS

export async function fetchProducts(): Promise<Product[]> {
  const response = await requestJson<{ products: Product[] }>(
    '/api/products',
  );

  return response.products;
}

export function fetchHealth(): Promise<{
  status: string;
  database: string;
}> {
  return requestJson('/health');
}

// SHADE QUOTATION

export function fetchShadeQuote(
  configuration: ShadeConfiguration,
): Promise<ShadeQuote> {
  return requestJson<ShadeQuote>(
    '/api/shades/quote',
    {
      method: 'POST',
      body: JSON.stringify(configuration),
    },
  );
}

// CUSTOMER REGISTRATION

export function registerCustomer(input: {
  name: string;
  email: string;
  mobile?: string;
  password: string;
}): Promise<CustomerAuthResponse> {
  return requestJson<CustomerAuthResponse>(
    '/api/customer/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

// CUSTOMER LOGIN

export function loginCustomer(input: {
  email: string;
  password: string;
}): Promise<CustomerAuthResponse> {
  return requestJson<CustomerAuthResponse>(
    '/api/customer/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

// CURRENT CUSTOMER PROFILE

export function fetchCurrentCustomer(): Promise<CurrentCustomerResponse> {
  return requestJson<CurrentCustomerResponse>(
    '/api/customer/auth/me',
    {},
    true,
  );
}

// CUSTOMER CART

export function fetchCustomerCart(): Promise<CustomerCartResponse> {
  return requestJson<CustomerCartResponse>(
    '/api/customer/cart',
    {},
    true,
  );
}

export function addCustomerCartItem(input: {
  configuration: ShadeConfiguration;
  quantity: number;
  roomName?: string;
  windowName?: string;
}): Promise<CustomerCartResponse> {
  return requestJson<CustomerCartResponse>(
    '/api/customer/cart/items',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    true,
  );
}

export function updateCustomerCartItem(
  itemId: string,
  quantity: number,
): Promise<CustomerCartResponse> {
  return requestJson<CustomerCartResponse>(
    `/api/customer/cart/items/${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    },
    true,
  );
}

export function removeCustomerCartItem(
  itemId: string,
): Promise<CustomerCartResponse> {
  return requestJson<CustomerCartResponse>(
    `/api/customer/cart/items/${encodeURIComponent(itemId)}`,
    {
      method: 'DELETE',
    },
    true,
  );
}

export function clearCustomerCart(): Promise<CustomerCartResponse> {
  return requestJson<CustomerCartResponse>(
    '/api/customer/cart',
    {
      method: 'DELETE',
    },
    true,
  );
}

// GUEST ORDER SUBMISSION


export function createGuestOrder(
  data: GuestOrderRequest,
): Promise<GuestOrderResponse> {
  return requestJson<GuestOrderResponse>(
    '/api/orders/guest',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
}

export function createCustomerOrder(
  data: CustomerOrderRequest,
): Promise<GuestOrderResponse> {
  return requestJson<GuestOrderResponse>(
    '/api/orders/customer',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
    true,
  );
}
export function fetchCustomerOrders(): Promise<CustomerOrdersResponse> {
  return requestJson<CustomerOrdersResponse>(
    '/api/orders/customer',
    { method: 'GET' },
    true,
  );
}

export async function fetchCustomerInvoicePdf(
  orderId: string,
): Promise<Blob> {
  const token = getCustomerToken();

  if (!token) {
    throw new Error('Please log in to continue.');
  }

  const response = await fetch(
    `/api/invoices/customer/${encodeURIComponent(orderId)}/pdf`,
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
      body.message || body.error || 'Unable to download invoice.',
    );
  }

  return response.blob();
}