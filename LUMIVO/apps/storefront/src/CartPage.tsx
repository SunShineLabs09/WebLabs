import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { CartItem } from './App';
import './CartPage.css';
import {
  createGuestOrder,
  createCustomerOrder,
  getCustomerToken,
} from './api';

import type {
  GuestOrderAddress,
  GuestOrderResponse,
} from './api';
import { sitePath } from './paths';

type CartPageProps = {
  cart: CartItem[];
  onChangeQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
};

type CustomerDetails = {
  name: string;
  email: string;
  mobile: string;
};

const emptyAddress: GuestOrderAddress = {
  fullName: '',
  mobile: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
};

const money = (minor: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
  }).format(minor / 100);

export default function CartPage({
  cart,
  onChangeQuantity,
  onRemoveItem,
}: CartPageProps) {
  const [customer, setCustomer] = useState<CustomerDetails>({
    name: '',
    email: '',
    mobile: '',
  });

  const [billingAddress, setBillingAddress] =
    useState<GuestOrderAddress>({ ...emptyAddress });

  const [shippingAddress, setShippingAddress] =
    useState<GuestOrderAddress>({ ...emptyAddress });

  const [sameAsBilling, setSameAsBilling] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderResult, setOrderResult] =
    useState<GuestOrderResponse | null>(null);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const cartTotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + item.quote.breakdown.totalMinor * item.quantity,
        0,
      ),
    [cart],
  );

  const updateCustomer = (
    field: keyof CustomerDetails,
    value: string,
  ) => {
    setCustomer((current: CustomerDetails) => ({
      ...current,
      [field]: value,
    }));
  };

  const updateBilling = (
    field: keyof GuestOrderAddress,
    value: string,
  ) => {
    setBillingAddress((current: GuestOrderAddress) => ({
      ...current,
      [field]: value,
    }));
  };

  const updateShipping = (
    field: keyof GuestOrderAddress,
    value: string,
  ) => {
    setShippingAddress((current: GuestOrderAddress) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (cart.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    const finalShippingAddress = sameAsBilling
      ? {
          ...billingAddress,
          fullName: customer.name,
          mobile: customer.mobile,
        }
      : shippingAddress;

    try {
      setSubmitting(true);

     const orderData = {
  billingAddress: {
    ...billingAddress,
    fullName: customer.name.trim(),
    mobile: customer.mobile.trim(),
  },
  shippingAddress: {
    ...finalShippingAddress,
    fullName: finalShippingAddress.fullName.trim(),
    mobile: finalShippingAddress.mobile.trim(),
  },
  items: cart.map((item) => ({
    configuration: item.configuration,
    quantity: item.quantity,
    roomName: item.roomName,
    windowName: item.windowName,
  })),
};

const result = getCustomerToken()
  ? await createCustomerOrder(orderData)
  : await createGuestOrder({
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        mobile: customer.mobile.trim(),
      },
      ...orderData,
    });

      setOrderResult(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your order request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const addressFields = (
    address: GuestOrderAddress,
    update: (
      field: keyof GuestOrderAddress,
      value: string,
    ) => void,
  ) => (
    <>
      <label>
        Address line 1 *
        <input
          required
          value={address.addressLine1}
          onChange={(e) => update('addressLine1', e.target.value)}
          autoComplete="address-line1"
          placeholder="House number, street, area"
        />
      </label>

      <label>
        Address line 2
        <input
          value={address.addressLine2 ?? ''}
          onChange={(e) => update('addressLine2', e.target.value)}
          autoComplete="address-line2"
          placeholder="Apartment, landmark (optional)"
        />
      </label>

      <div className="checkout-form-row">
        <label>
          City *
          <input
            required
            value={address.city}
            onChange={(e) => update('city', e.target.value)}
            autoComplete="address-level2"
            placeholder="City"
          />
        </label>

        <label>
          State *
          <input
            required
            value={address.state}
            onChange={(e) => update('state', e.target.value)}
            autoComplete="address-level1"
            placeholder="State"
          />
        </label>
      </div>

      <div className="checkout-form-row">
        <label>
          PIN code *
          <input
            required
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={address.postalCode}
            onChange={(e) =>
              update('postalCode', e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            autoComplete="postal-code"
            placeholder="6-digit PIN code"
          />
        </label>

        <label>
          Country *
          <input
            required
            value={address.country}
            onChange={(e) => update('country', e.target.value)}
            autoComplete="country-name"
          />
        </label>
      </div>
    </>
  );

  return (
    <div className="site-shell cart-page-shell">
      <div className="announcement">
        Made to measure. Made for your space.
        <span> LUMIVO — Light Your Space. Define Your Style.</span>
      </div>

      <header className="site-header">
        <a className="brand" href={sitePath()}>
          LUMIVO<span>®</span>
        </a>

        <nav aria-label="Main navigation">
          <a href={sitePath()}>Continue shopping</a>
          <a href={`${sitePath()}#configure`}>Design your shade</a>
        </nav>

        <div className="header-actions">
          <span className="cart-link">Cart ({cartCount})</span>
        </div>
      </header>

      <main className="cart-page-main">
        <div className="breadcrumb">
              <a href={sitePath()}>Home</a>
          <span>/</span>
          Shopping cart
        </div>

        <section className="cart-section cart-page-section">
          {orderResult ? (
            <div className="cart-empty cart-empty-large">
              <div className="cart-empty-icon">✓</div>

              <span className="eyebrow">LUMIVO / REQUEST RECEIVED</span>

              <h1>Your order request has been submitted.</h1>

              <p>
                Thank you, {customer.name}. Your provisional order
                request has been saved.
              </p>

              <div className="summary-line">
                <span>Order reference</span>
                <strong>{orderResult.order.orderNumber}</strong>
              </div>

              <div className="summary-line">
                <span>Request status</span>
                <strong>{orderResult.order.status}</strong>
              </div>

              <div className="summary-line">
                <span>Provisional estimate</span>
                <strong>
                  {money(
                    orderResult.order.totalMinor,
                    orderResult.order.currency,
                  )}
                </strong>
              </div>

              <p className="cart-disclaimer">
                {orderResult.notice}
              </p>

              <p className="cart-disclaimer">
                No payment has been collected. This is not a final
                invoice or GST tax invoice. LUMIVO will confirm
                pricing, delivery and applicable taxes separately.
              </p>

              <a className="cart-continue-button" href={sitePath()}>
                Continue shopping →
              </a>
            </div>
          ) : (
            <>
              <div className="cart-heading">
                <div>
                  <span className="eyebrow">
                    LUMIVO / YOUR SELECTION
                  </span>
                  <h1>Your shopping cart</h1>
                  <p>
                    Review your made-to-measure window shades.
                  </p>
                </div>

                <span className="cart-count">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'}
                </span>
              </div>

              {cart.length === 0 ? (
                <div className="cart-empty cart-empty-large">
                  <div className="cart-empty-icon">♡</div>

                  <h2>Your cart is waiting for you.</h2>

                  <p>
                    You haven't added any configured shades yet.
                    Explore our collection and create something beautiful.
                  </p>

                  <a
                    className="cart-continue-button"
                    href={`${sitePath()}#configure`}
                  >
                    Design your shade →
                  </a>
                </div>
              ) : (
                <div className="cart-page-grid">
                  <div className="cart-page-items">
                    {cart.map((item, index) => {
                      const config = item.configuration;

                      return (
                        <article
                          className="cart-page-item"
                          key={item.id}
                        >
                          <div className="cart-product-visual">
                            <div
                              className={`cart-mini-blind fabric-${config.fabric}`}
                            >
                              {Array.from({ length: 6 }, (_, i) => (
                                <i key={i} />
                              ))}
                            </div>
                          </div>

                          <div className="cart-page-item-info">
                            <span className="eyebrow">
                              ITEM {String(index + 1).padStart(2, '0')}
                            </span>

                            <h3>
                              {config.fabric[0].toUpperCase() +
                                config.fabric.slice(1)}{' '}
                              Zebra Shade
                            </h3>

                            <div style={{
                              marginTop: 14,
                              border: '1px solid #e8e5df',
                              borderRadius: 10,
                              overflow: 'hidden',
                              maxWidth: 520,
                            }}>
                              <table style={{
                                width: '100%',
                                borderCollapse: 'collapse',
                                fontSize: 13,
                                textAlign: 'left',
                              }}>
                                <tbody>
                                  {([
                                    ['Room', item.roomName || 'Not specified'],
                                    ['Window', item.windowName || 'Custom window'],
                                    ['Dimensions', `${config.widthCm} × ${config.heightCm} cm`],
                                    ['Fabric', config.fabric],
                                    ['Mounting', config.mount],
                                    [
                                      'Operation',
                                      config.operation === 'manual'
                                        ? `Manual chain — ${config.chainSide ?? 'right'}`
                                        : `Motorized — ${config.motorSide ?? 'right'}`,
                                    ],
                                  ] as Array<[string, string]>).map(([label, value]) => (
                                    <tr key={label} style={{ borderBottom: '1px solid #eee' }}>
                                      <th style={{
                                        padding: '9px 12px',
                                        width: '36%',
                                        color: '#777',
                                        fontWeight: 500,
                                        textAlign: 'left',
                                      }}>
                                        {label}
                                      </th>
                                      <td style={{
                                        padding: '9px 12px',
                                        color: '#252525',
                                        fontWeight: 600,
                                      }}>
                                        {value}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            <div className="cart-page-actions">
                              <div className="cart-quantity">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeQuantity(item.id, -1)
                                  }
                                  aria-label="Decrease quantity"
                                >
                                  −
                                </button>

                                <span>{item.quantity}</span>

                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeQuantity(item.id, 1)
                                  }
                                  aria-label="Increase quantity"
                                >
                                  +
                                </button>
                              </div>

                              <button
                                type="button"
                                className="remove-cart"
                                onClick={() => onRemoveItem(item.id)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          <strong className="cart-page-item-price">
                            {money(
                              item.quote.breakdown.totalMinor *
                                item.quantity,
                              item.quote.currency,
                            )}
                          </strong>
                        </article>
                      );
                    })}

                    <a className="cart-back-link" href={sitePath()}>
                      ← Continue shopping
                    </a>
                  </div>

                  <aside className="cart-order-summary">
                    <span className="eyebrow">ORDER SUMMARY</span>
                    <h2>Summary</h2>

                    <div className="summary-line">
                      <span>Items</span>
                      <span>{cartCount}</span>
                    </div>

                    <div className="summary-line">
                      <span>Estimated subtotal</span>
                      <strong>{money(cartTotal)}</strong>
                    </div>

                    <div className="summary-line">
                      <span>Shipping</span>
                      <span>To be confirmed</span>
                    </div>

                    <div className="summary-total">
                      <span>Provisional estimate</span>
                      <strong>{money(cartTotal)}</strong>
                    </div>

                    <p className="cart-disclaimer">
                      These are illustrative estimates only.
                      Final pricing, delivery charges and taxes
                      will be confirmed before order acceptance.
                    </p>
                  </aside>
                </div>
              )}

              {cart.length > 0 && (
                <form
                  className="guest-checkout-form"
                  onSubmit={handleSubmit}
                >
                  <section className="checkout-form-section">
                    <span className="eyebrow">
                      LUMIVO / GUEST CHECKOUT
                    </span>
                    <h2>Customer details</h2>
                    <p>
                      No account is required. Enter your contact
                      information to submit an order request.
                    </p>

                    <div className="checkout-form-grid">
                      <label>
                        Full name *
                        <input
                          required
                          minLength={2}
                          value={customer.name}
                          onChange={(e) =>
                            updateCustomer('name', e.target.value)
                          }
                          autoComplete="name"
                          placeholder="Your full name"
                        />
                      </label>

                      <label>
                        Email address *
                        <input
                          required
                          type="email"
                          value={customer.email}
                          onChange={(e) =>
                            updateCustomer('email', e.target.value)
                          }
                          autoComplete="email"
                          placeholder="you@example.com"
                        />
                      </label>

                      <label>
                        Mobile number *
                        <input
                          required
                          type="tel"
                          inputMode="numeric"
                          pattern="[0-9]{10}"
                          maxLength={10}
                          value={customer.mobile}
                          onChange={(e) =>
                            updateCustomer(
                              'mobile',
                              e.target.value.replace(/\D/g, '').slice(0, 10),
                            )
                          }
                          autoComplete="tel"
                          placeholder="10-digit mobile number"
                        />
                      </label>
                    </div>
                  </section>

                  <section className="checkout-form-section">
                    <span className="eyebrow">ADDRESS DETAILS</span>
                    <h2>Billing address</h2>

                    {addressFields(billingAddress, updateBilling)}
                  </section>

                  <section className="checkout-form-section">
                    <h2>Shipping address</h2>

                    <label className="checkout-checkbox">
                      <input
                        type="checkbox"
                        checked={sameAsBilling}
                        onChange={(e) =>
                          setSameAsBilling(e.target.checked)
                        }
                      />
                      Shipping address is the same as billing address
                    </label>

                    {!sameAsBilling && (
                      <>
                        <div className="checkout-form-grid">
                          <label>
                            Recipient name *
                            <input
                              required
                              minLength={2}
                              value={shippingAddress.fullName}
                              onChange={(e) =>
                                updateShipping('fullName', e.target.value)
                              }
                              placeholder="Recipient full name"
                            />
                          </label>

                          <label>
                            Recipient mobile *
                            <input
                              required
                              type="tel"
                              inputMode="numeric"
                              pattern="[0-9]{10}"
                              maxLength={10}
                              value={shippingAddress.mobile}
                              onChange={(e) =>
                                updateShipping(
                                  'mobile',
                                  e.target.value.replace(/\D/g, '').slice(0, 10),
                                )
                              }
                              placeholder="10-digit mobile number"
                            />
                          </label>
                        </div>

                        {addressFields(
                          shippingAddress,
                          updateShipping,
                        )}
                      </>
                    )}
                  </section>

                  {error && (
                    <p className="checkout-error" role="alert">
                      {error}
                    </p>
                  )}

                  <div className="checkout-submit-area">
                    <p className="cart-disclaimer">
                      Submitting this form creates a provisional
                      order request only. It does not charge you.
                      Final pricing and any applicable GST will be
                      confirmed separately. No final invoice is
                      generated at this stage.
                    </p>

                    <button
                      type="submit"
                      className="cart-checkout-button"
                      disabled={submitting || cart.length === 0}
                    >
                      {submitting
                        ? 'Submitting request...'
                        : 'Submit order request'}
                      <span>→</span>
                    </button>

                    <small className="checkout-note">
                      Payment processing is not active. No money
                      will be collected.
                    </small>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </main>

      <footer>
        <a className="brand" href={sitePath()}>
          LUMIVO<span>®</span>
        </a>

        <span>Light Your Space. Define Your Style.</span>

        <small>© 2026 LUMIVO</small>
      </footer>
    </div>
  );
}
