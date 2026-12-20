
import { useEffect, useState } from 'react';
import {
  fetchCustomerOrders,
  fetchCustomerInvoicePdf,
  getCustomerToken,
} from './api';
import type { CustomerOrder } from './api';

import './MyOrdersPage.css';
import { sitePath } from './paths';

const money = (minor: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
  }).format(minor / 100);

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function statusClass(status: string) {
  return `order-status status-${status.toLowerCase()}`;
}

export default function MyOrdersPage() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);

  async function loadOrders() {
    try {
      setLoading(true);
      setError('');

      const response = await fetchCustomerOrders();
      setOrders(response.orders);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load your orders.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getCustomerToken()) {
      window.location.href = sitePath('/account');
      return;
    }

    void loadOrders();
  }, []);

  async function downloadInvoice(order: CustomerOrder) {
    try {
      setDownloading(order.id);

      const blob = await fetchCustomerInvoicePdf(order.id);
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `${order.orderNumber}-Proforma-Invoice.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to download invoice.',
      );
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="site-shell my-orders-page">
      <header className="site-header">
        <a className="brand" href={sitePath()}>
          LUMIVO<span>®</span>
        </a>

        <nav aria-label="Main navigation">
          <a href={sitePath()}>Continue shopping</a>
          <a href={sitePath('/cart')}>Cart</a>
          <a href={sitePath('/account')}>Account</a>
        </nav>
      </header>

      <main className="my-orders-main">
        <div className="my-orders-heading">
          <span className="eyebrow">LUMIVO / CUSTOMER PORTAL</span>
          <h1>My Orders</h1>
          <p>View your order history and download available invoices.</p>
        </div>

        {loading && <p>Loading your orders...</p>}

        {error && (
          <div className="orders-error" role="alert">
            {error}
            <button type="button" onClick={() => void loadOrders()}>
              Try again
            </button>
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="orders-empty">
            <h2>No orders yet</h2>
            <p>Your submitted orders will appear here.</p>
            <a href={`${sitePath()}#configure`}>Design your shades</a>
          </div>
        )}

        {!loading && orders.length > 0 && (
          <div className="orders-list">
            {orders.map((order) => (
              <article className="customer-order-card" key={order.id}>
                <div className="customer-order-top">
                  <div>
                    <span className="eyebrow">ORDER REFERENCE</span>
                    <h2>{order.orderNumber}</h2>
                    <span className="order-date">
                      {formatDate(order.createdAt)}
                    </span>
                  </div>

                  <span className={statusClass(order.status)}>
                    {order.status}
                  </span>
                </div>

                <div className="customer-order-details">
                  <div>
                    <span>Items</span>
                    <strong>
                      {order.items.reduce(
                        (total, item) => total + item.quantity,
                        0,
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>Order amount</span>
                    <strong>
                      {money(order.totalMinor, order.currency)}
                    </strong>
                  </div>

                  <div>
                    <span>Payment</span>
                    <strong>{order.paymentStatus}</strong>
                  </div>
                </div>

                <div className="customer-order-actions">
                  {order.invoice ? (
                    <button
                      type="button"
                      disabled={downloading === order.id}
                      onClick={() => void downloadInvoice(order)}
                    >
                      {downloading === order.id
                        ? 'Downloading...'
                        : 'Download Proforma Invoice'}
                    </button>
                  ) : (
                    <span className="invoice-pending">
                      Invoice available after approval
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
