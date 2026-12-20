
import { formatMoney } from '@lumivo/pricing';
import { useCallback, useEffect, useState } from 'react';

import {
  adminLogin,
  clearAdminToken,
  fetchCurrentAdmin,
  fetchGstSettings,
  fetchHealth,
  fetchProducts,
  fetchOrders,
  fetchOrderDetails,
  fetchInvoicePdf,
  approveOrder,
  rejectOrder,
  getAdminToken,
  updateGstSettings,
  fetchPaymentSettings,
  updatePaymentSettings,
  type PaymentSettings,
  type AdminUser,
  type GstSettings,
  type Health,
  type Product,
  type AdminOrder,
  type OrderStatus,
} from './api';

type Page = 'products' | 'gst' | 'orders' | 'payments';

const emptyGstSettings: GstSettings = {
  enabled: false,
  sellerLegalName: 'LUMIVO',
  sellerTradeName: 'LUMIVO',
  sellerGstin: '',
  sellerStateCode: '',
  sellerStateName: '',
  sellerAddress: '',
  sellerEmail: '',
  sellerPhone: '',
  logoUrl: '',
  signatureName: '',
  signatureImageUrl: '',
  cgstRateBps: 0,
  sgstRateBps: 0,
  igstRateBps: 0,
};

const emptyPaymentSettings: PaymentSettings = {
  upiEnabled: false,
  upiId: '',
  upiPayeeName: '',
  upiQrCodeUrl: '',
  bankTransferEnabled: false,
  bankAccountName: '',
  bankAccountNumber: '',
  bankIfsc: '',
  bankName: '',
  bankBranch: '',
  paymentInstructions: '',
};

const statuses: OrderStatus[] = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PAID',
  'FULFILLED',
  'CANCELLED',
  'REFUNDED',
];

function money(amount: number, currency = 'INR') {
  return formatMoney(amount, currency);
}

function statusClass(status: OrderStatus) {
  return `product-status ${
    status === 'PENDING'
      ? 'inactive-status'
      : status === 'REJECTED' || status === 'CANCELLED'
        ? 'inactive-status'
        : 'active-status'
  }`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function displayAddress(
  address: AdminOrder['shippingAddress'],
) {
  if (!address) return 'Address not available';

  return [
    address.fullName,
    address.mobile,
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ].filter(Boolean).join(', ');
}

export function App() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [health, setHealth] = useState<Health | 'unreachable' | null>(null);
  const [gstSettings, setGstSettings] =
    useState<GstSettings>(emptyGstSettings);
  const [paymentSettings, setPaymentSettings] =
    useState<PaymentSettings>(emptyPaymentSettings);

  const [page, setPage] = useState<Page>('products');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ORDER DASHBOARD STATE
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus | ''>('');
  const [orderPage, setOrderPage] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedOrder, setSelectedOrder] =
    useState<AdminOrder | null>(null);

  const [finalPrice, setFinalPrice] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [invoiceDownloading, setInvoiceDownloading] = useState(false);
  const apiOk =
    typeof health === 'object' && health?.status === 'ok';

  const loadDashboard = useCallback(async () => {
    try {
      const currentAdmin = await fetchCurrentAdmin();
      setAdmin(currentAdmin);

      const [productList, gst, payments, apiHealth] = await Promise.all([
        fetchProducts(),
        fetchGstSettings(),
        fetchPaymentSettings(),
        fetchHealth(),
      ]);

      setProducts(productList);
      setGstSettings({ ...emptyGstSettings, ...gst });
      setPaymentSettings({ ...emptyPaymentSettings, ...payments });
      setHealth(apiHealth);
    } catch (err) {
      clearAdminToken();
      setAdmin(null);
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getAdminToken()) {
      void loadDashboard();
    } else {
      setLoading(false);
    }
  }, [loadDashboard]);

  async function loadOrders() {
    setOrdersLoading(true);
    setError('');

    try {
      const result = await fetchOrders({
        search: orderSearch.trim(),
        status: orderStatus,
        page: orderPage,
        limit: 20,
      });

      setOrders(result.orders);
      setTotalOrders(result.pagination.total);
      setTotalPages(Math.max(1, result.pagination.totalPages));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load orders.',
      );
    } finally {
      setOrdersLoading(false);
    }
  }

  useEffect(() => {
    if (admin && page === 'orders') {
      void loadOrders();
    }
    // The order search is intentionally triggered by the Search button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, page, orderPage, orderStatus]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoginLoading(true);

    try {
      await adminLogin(email.trim(), password);
      setPassword('');
      setLoading(true);
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Login failed.',
      );
    } finally {
      setLoginLoading(false);
    }
  }

  function handleLogout() {
    clearAdminToken();
    setAdmin(null);
    setProducts(null);
    setGstSettings(emptyGstSettings);
    setPaymentSettings(emptyPaymentSettings);
    setOrders([]);
    setSelectedOrder(null);
    setPage('products');
    setError('');
    setSuccess('');
  }

  function updateField<K extends keyof GstSettings>(
    field: K,
    value: GstSettings[K],
  ) {
    setGstSettings((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updatePaymentField<K extends keyof PaymentSettings>(
    field: K,
    value: PaymentSettings[K],
  ) {
    setPaymentSettings((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSaveGst(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      const saved = await updateGstSettings(gstSettings);
      setGstSettings({ ...emptyGstSettings, ...saved });
      setSuccess('GST settings saved successfully.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save GST settings.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePayment(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      const saved = await updatePaymentSettings(paymentSettings);
      setPaymentSettings({ ...emptyPaymentSettings, ...saved });
      setSuccess('Payment settings saved successfully.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save payment settings.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSearchOrders(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setOrderPage(1);

    setOrdersLoading(true);
    setError('');

    try {
      const result = await fetchOrders({
        search: orderSearch.trim(),
        status: orderStatus,
        page: 1,
        limit: 20,
      });

      setOrders(result.orders);
      setTotalOrders(result.pagination.total);
      setTotalPages(Math.max(1, result.pagination.totalPages));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to search orders.',
      );
    } finally {
      setOrdersLoading(false);
    }
  }

  async function openOrder(order: AdminOrder) {
    setError('');
    setSuccess('');

    try {
      const details = await fetchOrderDetails(order.id);

      setSelectedOrder(details);
      setFinalPrice(
        (details.subtotalMinor / 100).toFixed(2),
      );
      setAdminNote('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to open order.',
      );
    }
  }

  async function handleApprove() {
    if (!selectedOrder || admin?.role !== 'ADMIN') return;

    const amount = Number(finalPrice);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid final subtotal.');
      return;
    }

    const finalSubtotalMinor = Math.round(amount * 100);

    if (!window.confirm(
      `Approve ${selectedOrder.orderNumber} with final subtotal ${money(finalSubtotalMinor, selectedOrder.currency)}?`,
    )) {
      return;
    }

    setDecisionLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await approveOrder(
        selectedOrder.id,
        finalSubtotalMinor,
        adminNote,
      );

      setSelectedOrder(result.order);
      setSuccess(result.message);

      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not approve order.',
      );
    } finally {
      setDecisionLoading(false);
    }
  }

  async function handleReject() {
    if (!selectedOrder || admin?.role !== 'ADMIN') return;

    if (adminNote.trim().length < 2) {
      setError('Please enter a rejection reason.');
      return;
    }

    if (!window.confirm(
      `Reject order ${selectedOrder.orderNumber}?`,
    )) {
      return;
    }

    setDecisionLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await rejectOrder(
        selectedOrder.id,
        adminNote.trim(),
      );

      setSelectedOrder(result.order);
      setSuccess(result.message);

      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not reject order.',
      );
    } finally {
      setDecisionLoading(false);
    }
  }
async function handleDownloadInvoice() {
  if (!selectedOrder?.invoice) return;

  setInvoiceDownloading(true);
  setError('');

  try {
    const blob = await fetchInvoicePdf(selectedOrder.id);
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedOrder.invoice.invoiceNumber}.pdf`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : 'Unable to download invoice PDF.',
    );
  } finally {
    setInvoiceDownloading(false);
  }
}
  if (loading) {
    return (
      <div className="center-screen">
        <div className="loader" />
        <p>Loading LUMIVO Admin...</p>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={handleLogin}>
          <h1 className="login-logo">LUMIVO</h1>
          <p className="login-subtitle">Administration Portal</p>

          <div className="field">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@example.com"
              autoComplete="username"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </div>

          {error && <p className="error">{error}</p>}

          <button className="primary-button full-button" disabled={loginLoading}>
            {loginLoading ? 'Signing in...' : 'Sign in'}
          </button>

          <p className="login-footer">Secure administrator access</p>
        </form>
      </div>
    );
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <h1 className="logo">LUMIVO</h1>
        <p className="sub">Admin Dashboard</p>

        <nav className="navigation">
          <button
            className={`nav ${page === 'products' ? 'active' : ''}`}
            onClick={() => {
              setPage('products');
              setError('');
              setSuccess('');
              setSelectedOrder(null);
            }}
          >
            <span>▦</span> Products
          </button>

          <button
            className={`nav ${page === 'orders' ? 'active' : ''}`}
            onClick={() => {
              setPage('orders');
              setError('');
              setSuccess('');
              setSelectedOrder(null);
            }}
          >
            <span>▤</span> Orders
          </button>

          <button
            className={`nav ${page === 'gst' ? 'active' : ''}`}
            onClick={() => {
              setPage('gst');
              setError('');
              setSuccess('');
              setSelectedOrder(null);
            }}
          >
            <span>₹</span> GST Settings
          </button>

          <button
            className={`nav ${page === 'payments' ? 'active' : ''}`}
            onClick={() => {
              setPage('payments');
              setError('');
              setSuccess('');
              setSelectedOrder(null);
            }}
          >
            <span>₹</span> Payment Settings
          </button>
        </nav>

        <div className="sidebar-bottom">
          <p className="admin-name">{admin.name}</p>
          <p className="admin-role">{admin.role}</p>
          <button className="logout-button" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <h2>
              {page === 'products'
                ? 'Products'
                : page === 'orders'
                  ? 'Orders'
                  : page === 'gst'
                    ? 'GST Settings'
                    : 'Payment Settings'}
            </h2>

            <p className="page-description">
              {page === 'products'
                ? 'Manage and review your product catalogue.'
                : page === 'orders'
                  ? 'Review customer orders and manage approvals.'
                  : page === 'gst'
                    ? 'Configure seller GST registration details for invoices.'
                    : 'Configure UPI and bank transfer payment methods.'}
            </p>
          </div>

          <span className={`status ${apiOk ? 'ok' : 'bad'}`}>
            API: {health === null ? 'checking...' : apiOk ? 'connected' : 'unreachable'}
          </span>
        </header>

        {error && <div className="message error-message">{error}</div>}
        {success && <div className="message success-message">{success}</div>}

        {/* PRODUCTS PAGE */}

        {page === 'products' && (
          <section className="panel">
            <div className="section-heading">
              <div>
                <h3>Product catalogue</h3>
                <p className="note">Products currently available in LUMIVO.</p>
              </div>

              <span className="count-label">
                {products?.length ?? 0} products
              </span>
            </div>

            {products === null ? (
              <p className="note">Could not load products.</p>
            ) : products.length === 0 ? (
              <p className="note">No products found.</p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Category</th>
                      <th className="num">Price</th>
                      <th className="num">Stock</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {products.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <strong>{product.name}</strong>
                          {product.isDemo && <span className="badge">DEMO</span>}
                        </td>
                        <td className="mono">{product.sku}</td>
                        <td>{product.category.name}</td>
                        <td className="num">
                          {money(product.priceMinor, product.currency)}
                        </td>
                        <td className="num">{product.stock}</td>
                        <td>
                          <span
                            className={`product-status ${
                              product.isActive ? 'active-status' : 'inactive-status'
                            }`}
                          >
                            {product.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ORDERS PAGE */}

        {page === 'orders' && (
          <>
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h3>Order management</h3>
                  <p className="note">
                    Search and review customer orders.
                  </p>
                </div>

                <span className="count-label">
                  {totalOrders} orders
                </span>
              </div>

              <form
                onSubmit={handleSearchOrders}
                style={{
                  display: 'flex',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginBottom: 20,
                }}
              >
                <input
                  value={orderSearch}
                  onChange={(event) => setOrderSearch(event.target.value)}
                  placeholder="Search order, customer, email or mobile"
                  style={{
                    flex: '1 1 260px',
                    padding: 12,
                    border: '1px solid #ddd',
                    borderRadius: 8,
                  }}
                />

                <select
                  value={orderStatus}
                  onChange={(event) => {
                    setOrderStatus(event.target.value as OrderStatus | '');
                    setOrderPage(1);
                  }}
                  style={{
                    padding: 12,
                    border: '1px solid #ddd',
                    borderRadius: 8,
                  }}
                >
                  <option value="">All statuses</option>
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>

                <button className="primary-button" type="submit">
                  Search
                </button>

                <button
                  type="button"
                  className="logout-button"
                  onClick={() => {
                    setOrderSearch('');
                    setOrderStatus('');
                    setOrderPage(1);
                  }}
                >
                  Clear
                </button>
              </form>

              {ordersLoading ? (
                <p className="note">Loading orders...</p>
              ) : orders.length === 0 ? (
                <p className="note">No orders found.</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Order number</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th className="num">Amount</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>

                    <tbody>
                      {orders.map((order) => (
                        <tr key={order.id}>
                          <td className="mono">
                            <strong>{order.orderNumber}</strong>
                          </td>

                          <td>
                            <strong>{order.customerName || 'Customer'}</strong>
                            <div className="note">{order.email}</div>
                          </td>

                          <td>{formatDate(order.createdAt)}</td>

                          <td className="num">
                            {money(order.totalMinor, order.currency)}
                          </td>

                          <td>
                            <span className={statusClass(order.status)}>
                              {order.status}
                            </span>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="primary-button"
                              onClick={() => void openOrder(order)}
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginTop: 20,
                }}
              >
                <span className="note">
                  Page {orderPage} of {totalPages}
                </span>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="logout-button"
                    disabled={orderPage <= 1 || ordersLoading}
                    onClick={() => setOrderPage((current) => current - 1)}
                  >
                    Previous
                  </button>

                  <button
                    type="button"
                    className="logout-button"
                    disabled={orderPage >= totalPages || ordersLoading}
                    onClick={() => setOrderPage((current) => current + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </section>

            {/* SELECTED ORDER DETAILS */}

            {selectedOrder && (
              <section className="panel" style={{ marginTop: 20 }}>
                <div className="section-heading">
                  <div>
                    <h3>Order details</h3>
                    <p className="note">
                      {selectedOrder.orderNumber}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="logout-button"
                    onClick={() => setSelectedOrder(null)}
                  >
                    Close details
                  </button>
                </div>

                <div className="form-section">
                  <h4>Customer information</h4>

                  <div className="form-grid">
                    <div className="field">
                      <label>Customer name</label>
                      <p>{selectedOrder.customerName || 'Not provided'}</p>
                    </div>

                    <div className="field">
                      <label>Email</label>
                      <p>{selectedOrder.email}</p>
                    </div>

                    <div className="field">
                      <label>Mobile</label>
                      <p>{selectedOrder.mobile || 'Not provided'}</p>
                    </div>

                    <div className="field">
                      <label>Order date</label>
                      <p>{formatDate(selectedOrder.createdAt)}</p>
                    </div>
                  </div>
                </div>

                <div className="form-section">
                  <h4>Billing address</h4>
                  <p>{displayAddress(selectedOrder.billingAddress)}</p>
                </div>

                <div className="form-section">
                  <h4>Shipping address</h4>
                  <p>{displayAddress(selectedOrder.shippingAddress)}</p>
                </div>

                <div className="form-section">
                  <h4>Shade configurations</h4>
                  <p className="note">
                    Product specifications and pricing for each configured shade.
                  </p>

                  <div style={{ overflowX: 'auto', marginTop: 14 }}>
                    <table style={{
                      width: '100%',
                      minWidth: 760,
                      borderCollapse: 'collapse',
                      textAlign: 'left',
                    }}>
                      <thead>
                        <tr style={{ background: '#f3f4f6' }}>
                          {['Product', 'Room / Window', 'Dimensions', 'Fabric', 'Mount', 'Operation', 'Qty', 'Line total'].map((heading) => (
                            <th key={heading} style={{ padding: '13px 11px', fontSize: 12, color: '#555', whiteSpace: 'nowrap' }}>
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selectedOrder.items.map((item) => {
                          const config =
                            item.configuration &&
                            typeof item.configuration === 'object' &&
                            !Array.isArray(item.configuration)
                              ? item.configuration as Record<string, unknown>
                              : {};

                          const value = (key: string, fallback = '—') => {
                            const raw = config[key];
                            return raw === undefined || raw === null || raw === ''
                              ? fallback
                              : String(raw);
                          };

                          const fabric = value('fabric', 'Custom');
                          const operation = value('operation', 'Manual');

                          return (
                            <tr key={item.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                              <td style={{ padding: 12, verticalAlign: 'top' }}>
                                <div style={{
                                  width: 68,
                                  height: 68,
                                  borderRadius: 9,
                                  background: '#eee9df',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  marginBottom: 8,
                                }}>
                                  <div style={{
                                    width: 42,
                                    height: 52,
                                    padding: '4px 3px',
                                    boxSizing: 'border-box',
                                    background: fabric.toLowerCase() === 'blackout'
                                      ? '#55545a'
                                      : fabric.toLowerCase() === 'linen'
                                        ? '#c9b99e'
                                        : '#999184',
                                    border: '3px solid #82796d',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-evenly',
                                  }}>
                                    {Array.from({ length: 5 }, (_, index) => (
                                      <span key={index} style={{ height: 3, background: 'rgba(255,255,255,.55)' }} />
                                    ))}
                                  </div>
                                </div>
                                <strong>{item.name}</strong>
                                <div className="note">SKU: {item.sku}</div>
                                <div className="note">Unit: {money(item.unitPriceMinor, selectedOrder.currency)}</div>
                              </td>
                              <td style={{ padding: 12, verticalAlign: 'top' }}>
                                <strong>{value('roomName', 'Room not specified')}</strong>
                                <div className="note" style={{ marginTop: 5 }}>{value('windowName', 'Custom window')}</div>
                              </td>
                              <td style={{ padding: 12, whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                                <strong>{value('widthCm')} × {value('heightCm')} cm</strong>
                              </td>
                              <td style={{ padding: 12, verticalAlign: 'top' }}>{fabric}</td>
                              <td style={{ padding: 12, verticalAlign: 'top' }}>{value('mount')}</td>
                              <td style={{ padding: 12, verticalAlign: 'top' }}>
                                {operation}
                                <div className="note" style={{ marginTop: 5 }}>
                                  {operation.toLowerCase() === 'motorized'
                                    ? `Motor: ${value('motorSide', 'right')}`
                                    : `Chain: ${value('chainSide', 'right')}`}
                                </div>
                              </td>
                              <td style={{ padding: 12, textAlign: 'center', verticalAlign: 'top' }}>{item.quantity}</td>
                              <td style={{ padding: 12, whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                                <strong>{money(item.lineTotalMinor, selectedOrder.currency)}</strong>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    marginTop: 16,
                    padding: 15,
                    background: '#f8f7f4',
                    borderRadius: 10,
                  }}>
                    <div style={{ textAlign: 'right' }}>
                      <span className="note">Items total</span>
                      <h3 style={{ margin: '5px 0 0' }}>
                        {money(
                          selectedOrder.items.reduce((sum, item) => sum + item.lineTotalMinor, 0),
                          selectedOrder.currency,
                        )}
                      </h3>
                    </div>
                  </div>
                </div>

                <div className="form-section">
                  <h4>Order pricing</h4>

                  <div className="form-grid">
                    <div className="field">
                      <label>Subtotal</label>
                      <p>
                        {money(selectedOrder.subtotalMinor, selectedOrder.currency)}
                      </p>
                    </div>

                    <div className="field">
                      <label>Shipping</label>
                      <p>
                        {money(selectedOrder.shippingMinor, selectedOrder.currency)}
                      </p>
                    </div>

                    <div className="field">
                      <label>Discount</label>
                      <p>
                        {money(selectedOrder.discountMinor, selectedOrder.currency)}
                      </p>
                    </div>

                    <div className="field">
                      <label>Tax</label>
                      <p>
                        {money(selectedOrder.taxMinor, selectedOrder.currency)}
                      </p>
                    </div>

                    <div className="field">
                      <label>Total</label>
                      <strong>
                        {money(selectedOrder.totalMinor, selectedOrder.currency)}
                      </strong>
                    </div>
                  </div>

                  <p className="note">
                    Current pricing mode: {selectedOrder.taxMode}.
                    Verify final pricing before approval.
                  </p>
                </div>

                <div className="form-section">
                  <h4>Admin decision</h4>

                  <p>
                    <strong>Current status:</strong>{' '}
                    <span className={statusClass(selectedOrder.status)}>
                      {selectedOrder.status}
                    </span>
                  </p>

                  {selectedOrder.adminNote && (
                    <p className="note">
                      Previous admin note: {selectedOrder.adminNote}
                    </p>
                  )}

                  {selectedOrder.status === 'PENDING' &&
                    admin.role === 'ADMIN' && (
                      <>
                        <div className="field">
                          <label htmlFor="final-price">
                            Confirmed final subtotal (₹)
                          </label>

                          <input
                            id="final-price"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={finalPrice}
                            onChange={(event) =>
                              setFinalPrice(event.target.value)
                            }
                          />

                          <p className="note">
                            Enter the final subtotal before shipping and applicable taxes.
                          </p>
                        </div>

                        <div className="field">
                          <label htmlFor="admin-note">
                            Admin note
                          </label>

                          <textarea
                            id="admin-note"
                            rows={3}
                            value={adminNote}
                            onChange={(event) =>
                              setAdminNote(event.target.value)
                            }
                            placeholder="Add pricing details or a decision note..."
                          />
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            gap: 12,
                            flexWrap: 'wrap',
                            marginTop: 16,
                          }}
                        >
                          <button
                            type="button"
                            className="primary-button"
                            disabled={decisionLoading}
                            onClick={() => void handleApprove()}
                          >
                            {decisionLoading
                              ? 'Processing...'
                              : 'Approve order'}
                          </button>

                          <button
                            type="button"
                            className="logout-button"
                            disabled={decisionLoading}
                            onClick={() => void handleReject()}
                          >
                            Reject order
                          </button>
                        </div>
                      </>
                    )}

                  {selectedOrder.status !== 'PENDING' && (
                    <p className="note">
                      This order has already been processed. Its decision cannot
                      be changed through this screen.
                    </p>
                  )}

                  {admin.role !== 'ADMIN' && (
                    <p className="note">
                      Staff members can view orders. Only administrators can
                      approve or reject them.
                    </p>
                  )}
                </div>

                <div className="form-section">
                  <h4>Invoice</h4>

                  {selectedOrder.invoice ? (
                    <div>
                      <p>
                        <strong>Invoice number:</strong>{' '}
                        {selectedOrder.invoice.invoiceNumber}
                      </p>

                      <p className="note">Type: Proforma Invoice</p>

                      <p className="note">
                        Issue date: {formatDate(selectedOrder.invoice.issueDate)}
                      </p>

                      <p>
                        <strong>Total:</strong>{' '}
                        {money(
                          selectedOrder.invoice.totalMinor,
                          selectedOrder.invoice.currency,
                        )}
                      </p>

                      <button
                        type="button"
                        className="primary-button"
                        disabled={invoiceDownloading}
                        onClick={() => void handleDownloadInvoice()}
                      >
                        {invoiceDownloading
                          ? 'Preparing PDF...'
                          : '↓ Download Proforma Invoice (PDF)'}
                      </button>
                    </div>
                  ) : (
                    <p className="note">
                      No invoice has been generated for this order.
                    </p>
                  )}
                </div>
              </section>
            )}
          </>
        )}

        {/* GST SETTINGS PAGE */}

        {page === 'gst' && (
          <section className="panel gst-panel">
            <div className="section-heading">
              <div>
                <h3>GST registration</h3>
                <p className="note">
                  Control whether seller GST details appear on invoices.
                </p>
              </div>

              <span
                className={`setting-state ${
                  gstSettings.enabled ? 'enabled' : 'disabled-state'
                }`}
              >
                {gstSettings.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>

            <form onSubmit={handleSaveGst}>
              <div className="gst-toggle">
                <div>
                  <strong>Display GST details on invoices</strong>
                  <p className="note">
                    Keep this OFF until the business GST registration details
                    have been verified.
                  </p>
                </div>

                <label className="switch">
                  <input
                    type="checkbox"
                    checked={gstSettings.enabled}
                    disabled={admin.role !== 'ADMIN'}
                    onChange={(event) =>
                      updateField('enabled', event.target.checked)
                    }
                  />
                  <span className="slider" />
                </label>
              </div>

              <div className="form-section">
                <h4>Business details</h4>

                <div className="form-grid">
                  <div className="field">
                    <label>Legal business name</label>
                    <input
                      value={gstSettings.sellerLegalName}
                      onChange={(event) =>
                        updateField('sellerLegalName', event.target.value)
                      }
                      required
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>Trade name</label>
                    <input
                      value={gstSettings.sellerTradeName}
                      onChange={(event) =>
                        updateField('sellerTradeName', event.target.value)
                      }
                      required
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>GSTIN</label>
                    <input
                      value={gstSettings.sellerGstin ?? ''}
                      onChange={(event) =>
                        updateField(
                          'sellerGstin',
                          event.target.value.toUpperCase(),
                        )
                      }
                      placeholder="15-character GSTIN"
                      maxLength={15}
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>State code</label>
                    <input
                      value={gstSettings.sellerStateCode ?? ''}
                      onChange={(event) =>
                        updateField('sellerStateCode', event.target.value)
                      }
                      placeholder="Example: 33"
                      maxLength={2}
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>State name</label>
                    <input
                      value={gstSettings.sellerStateName ?? ''}
                      onChange={(event) =>
                        updateField('sellerStateName', event.target.value)
                      }
                      placeholder="Example: Tamil Nadu"
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>Business email</label>
                    <input
                      type="email"
                      value={gstSettings.sellerEmail ?? ''}
                      onChange={(event) =>
                        updateField('sellerEmail', event.target.value)
                      }
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>Business phone</label>
                    <input
                      value={gstSettings.sellerPhone ?? ''}
                      onChange={(event) =>
                        updateField('sellerPhone', event.target.value)
                      }
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field full-width">
                    <label>Registered business address</label>
                    <textarea
                      rows={3}
                      value={gstSettings.sellerAddress ?? ''}
                      onChange={(event) =>
                        updateField('sellerAddress', event.target.value)
                      }
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                </div>
              </div>

              <div className="form-section">
                <h4>Tax rates</h4>

                <p className="note">
                  Rates are stored as basis points. These fields do not activate
                  tax calculations or tax invoices by themselves.
                </p>

                <div className="form-grid">
                  <div className="field">
                    <label>CGST rate (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={gstSettings.cgstRateBps / 100}
                      onChange={(event) =>
                        updateField(
                          'cgstRateBps',
                          Math.round(Number(event.target.value) * 100),
                        )
                      }
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>SGST rate (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={gstSettings.sgstRateBps / 100}
                      onChange={(event) =>
                        updateField(
                          'sgstRateBps',
                          Math.round(Number(event.target.value) * 100),
                        )
                      }
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>

                  <div className="field">
                    <label>IGST rate (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={gstSettings.igstRateBps / 100}
                      onChange={(event) =>
                        updateField(
                          'igstRateBps',
                          Math.round(Number(event.target.value) * 100),
                        )
                      }
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                </div>
              </div>

              {admin.role === 'ADMIN' ? (
                <div className="form-actions">
                  <button className="primary-button" disabled={saving}>
                    {saving ? 'Saving...' : 'Save GST settings'}
                  </button>
                </div>
              ) : (
                <p className="note">
                  Only an administrator can change GST settings.
                </p>
              )}
            </form>
          </section>
        )}

        {/* PAYMENT SETTINGS PAGE */}

        {page === 'payments' && (
          <section className="panel gst-panel">
            <div className="section-heading">
              <div>
                <h3>Payment configuration</h3>
                <p className="note">
                  Configure payment methods available to LUMIVO customers.
                </p>
              </div>
              <span className="setting-state enabled">Payment settings</span>
            </div>

            <form onSubmit={handleSavePayment}>
              <div className="form-section">
                <h4>UPI payments</h4>
                <div className="gst-toggle">
                  <div>
                    <strong>Enable UPI payments</strong>
                    <p className="note">Allow customers to pay using UPI applications.</p>
                  </div>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={paymentSettings.upiEnabled}
                      disabled={admin.role !== 'ADMIN'}
                      onChange={(event) => updatePaymentField('upiEnabled', event.target.checked)}
                    />
                    <span className="slider" />
                  </label>
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="payment-upi-id">UPI ID</label>
                    <input
                      id="payment-upi-id"
                      value={paymentSettings.upiId ?? ''}
                      onChange={(event) => updatePaymentField('upiId', event.target.value)}
                      placeholder="business@upi"
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="payment-upi-payee">UPI payee name</label>
                    <input
                      id="payment-upi-payee"
                      value={paymentSettings.upiPayeeName ?? ''}
                      onChange={(event) => updatePaymentField('upiPayeeName', event.target.value)}
                      placeholder="LUMIVO"
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                  <div className="field full-width">
                    <label htmlFor="payment-upi-qr">UPI QR code image URL</label>
                    <input
                      id="payment-upi-qr"
                      type="url"
                      value={paymentSettings.upiQrCodeUrl ?? ''}
                      onChange={(event) => updatePaymentField('upiQrCodeUrl', event.target.value)}
                      placeholder="https://example.com/upi-qr.png"
                      disabled={admin.role !== 'ADMIN'}
                    />
                    {paymentSettings.upiQrCodeUrl && (
                      <img
                        src={paymentSettings.upiQrCodeUrl}
                        alt="UPI QR code preview"
                        style={{
                          width: 180,
                          height: 180,
                          objectFit: 'contain',
                          marginTop: 12,
                          border: '1px solid #ddd',
                          borderRadius: 10,
                          padding: 8,
                        }}
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="form-section">
                <h4>Bank transfer</h4>
                <div className="gst-toggle">
                  <div>
                    <strong>Enable bank transfers</strong>
                    <p className="note">Allow customers to transfer payments directly to the bank.</p>
                  </div>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={paymentSettings.bankTransferEnabled}
                      disabled={admin.role !== 'ADMIN'}
                      onChange={(event) => updatePaymentField('bankTransferEnabled', event.target.checked)}
                    />
                    <span className="slider" />
                  </label>
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="payment-bank-account-name">Account holder name</label>
                    <input
                      id="payment-bank-account-name"
                      value={paymentSettings.bankAccountName ?? ''}
                      onChange={(event) => updatePaymentField('bankAccountName', event.target.value)}
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="payment-bank-account-number">Account number</label>
                    <input
                      id="payment-bank-account-number"
                      value={paymentSettings.bankAccountNumber ?? ''}
                      onChange={(event) => updatePaymentField('bankAccountNumber', event.target.value)}
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="payment-bank-ifsc">IFSC code</label>
                    <input
                      id="payment-bank-ifsc"
                      value={paymentSettings.bankIfsc ?? ''}
                      onChange={(event) => updatePaymentField('bankIfsc', event.target.value.toUpperCase())}
                      maxLength={11}
                      placeholder="ABCD0123456"
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="payment-bank-name">Bank name</label>
                    <input
                      id="payment-bank-name"
                      value={paymentSettings.bankName ?? ''}
                      onChange={(event) => updatePaymentField('bankName', event.target.value)}
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="payment-bank-branch">Branch</label>
                    <input
                      id="payment-bank-branch"
                      value={paymentSettings.bankBranch ?? ''}
                      onChange={(event) => updatePaymentField('bankBranch', event.target.value)}
                      disabled={admin.role !== 'ADMIN'}
                    />
                  </div>
                </div>
              </div>

              <div className="form-section">
                <h4>Customer payment instructions</h4>
                <div className="field">
                  <label htmlFor="payment-instructions">Instructions</label>
                  <textarea
                    id="payment-instructions"
                    rows={5}
                    value={paymentSettings.paymentInstructions ?? ''}
                    onChange={(event) => updatePaymentField('paymentInstructions', event.target.value)}
                    placeholder="Enter payment instructions for customers..."
                    disabled={admin.role !== 'ADMIN'}
                  />
                </div>
              </div>

              {admin.role === 'ADMIN' ? (
                <div className="form-actions">
                  <button type="submit" className="primary-button" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Payment Settings'}
                  </button>
                </div>
              ) : (
                <p className="note">Only an administrator can modify payment settings.</p>
              )}
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
