
import { useEffect, useState } from 'react';
import {
  addCustomerCartItem,
  clearCustomerToken,
  fetchCurrentCustomer,
  fetchCustomerCart,
  loginCustomer,
  registerCustomer,
  saveCustomerToken,
  type Customer,
} from './api';
import './AccountPage.css';
import { sitePath } from './paths';

type AccountPageProps = {
  onAuthenticated?: () => void;
};

type GuestCartItem = {
  id: string;
  configuration: {
    widthCm: number;
    heightCm: number;
    fabric: 'linen' | 'textured' | 'blackout';
    mount: 'inside' | 'outside';
    operation: 'manual' | 'motorized';
    chainSide?: 'left' | 'right';
    motorSide?: 'left' | 'right';
  };
  quantity: number;
  roomName?: string;
  windowName?: string;
};

const GUEST_CART_KEY = 'lumivo-cart-v1';

async function mergeGuestCart(): Promise<void> {
  const raw = localStorage.getItem(GUEST_CART_KEY);

  if (!raw) return;

  let guestItems: GuestCartItem[];

  try {
    guestItems = JSON.parse(raw);

    if (!Array.isArray(guestItems)) {
      throw new Error('Invalid guest cart format.');
    }
  } catch {
    throw new Error('Your guest cart could not be read.');
  }

  for (const item of guestItems) {
    await addCustomerCartItem({
      configuration: item.configuration,
      quantity: item.quantity,
      roomName: item.roomName || '',
      windowName: item.windowName || '',
    });

    // Remove this item only after the API confirms success.
    const currentRaw = localStorage.getItem(GUEST_CART_KEY);

    let currentItems: GuestCartItem[];

    try {
      currentItems = currentRaw ? JSON.parse(currentRaw) : [];
    } catch {
      throw new Error('Unable to update your guest cart.');
    }

    localStorage.setItem(
      GUEST_CART_KEY,
      JSON.stringify(
        currentItems.filter(
          (saved) => saved.id !== item.id,
        ),
      ),
    );
  }

  // Confirm the authenticated cart can be fetched.
  await fetchCustomerCart();
}

export default function AccountPage({
  onAuthenticated,
}: AccountPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [customer, setCustomer] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      if (!localStorage.getItem('lumivo-customer-token')) return;

      try {
        const response = await fetchCurrentCustomer();

        if (active) {
          setCustomer(response.customer);
        }
      } catch {
        clearCustomerToken();
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setLoading(true);
    setError('');
    setMessage('');

    try {
      const response =
        mode === 'register'
          ? await registerCustomer({
              name,
              email,
              mobile: mobile || undefined,
              password,
            })
          : await loginCustomer({
              email,
              password,
            });

      saveCustomerToken(response.token);
      setCustomer(response.customer);
      setPassword('');

      try {
        await mergeGuestCart();

        setMessage(
          'Welcome to LUMIVO! Your shopping cart has been synchronized.',
        );
      } catch (mergeError) {
        setMessage(
          mergeError instanceof Error
            ? `Signed in successfully. Cart synchronization needs attention: ${mergeError.message}`
            : 'Signed in successfully, but cart synchronization is incomplete.',
        );
      }

      onAuthenticated?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    clearCustomerToken();
    setCustomer(null);
    setMessage('You have been logged out.');
    setError('');
  }

  return (
    <main className="lumivo-account-page">
      <a className="account-back-link" href={sitePath()}>
        ← Back to shopping
      </a>

      <section className="account-card">
        <a className="account-brand" href={sitePath()}>
          LUMIVO<span>®</span>
        </a>

        {customer ? (
          <div className="account-profile">
            <div className="account-avatar">
              {customer.name.charAt(0).toUpperCase()}
            </div>

            <span className="account-eyebrow">MY ACCOUNT</span>
            <h1>Welcome, {customer.name}</h1>
            <p>Your LUMIVO customer account is active.</p>

            <div className="account-profile-details">
              <div>
                <span>Full name</span>
                <strong>{customer.name}</strong>
              </div>

              <div>
                <span>Email address</span>
                <strong>{customer.email}</strong>
              </div>

              <div>
                <span>Mobile number</span>
                <strong>{customer.mobile || 'Not provided'}</strong>
              </div>
            </div>

            {message && (
              <p className="account-success" role="status">
                {message}
              </p>
            )}

            <a className="account-primary-button" href={sitePath('/cart')}>
              View my shopping cart
            </a>

            <button
              type="button"
              className="account-logout-button"
              onClick={handleLogout}
            >
              Log out
            </button>
          </div>
        ) : (
          <>
            <span className="account-eyebrow">
              YOUR PERSONAL SPACE
            </span>

            <h1>
              {mode === 'login'
                ? 'Welcome back.'
                : 'Create your account.'}
            </h1>

            <p className="account-description">
              {mode === 'login'
                ? 'Sign in to continue your LUMIVO experience.'
                : 'Join LUMIVO and keep your custom designs together.'}
            </p>

            <div className="account-tabs">
              <button
                type="button"
                className={mode === 'login' ? 'active' : ''}
                onClick={() => {
                  setMode('login');
                  setError('');
                  setMessage('');
                }}
              >
                Sign in
              </button>

              <button
                type="button"
                className={mode === 'register' ? 'active' : ''}
                onClick={() => {
                  setMode('register');
                  setError('');
                  setMessage('');
                }}
              >
                Create account
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {mode === 'register' && (
                <>
                  <label htmlFor="customer-name">Full name</label>
                  <input
                    id="customer-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Enter your full name"
                    minLength={2}
                    maxLength={100}
                    required
                  />

                  <label htmlFor="customer-mobile">
                    Mobile number
                  </label>
                  <input
                    id="customer-mobile"
                    type="tel"
                    autoComplete="tel"
                    value={mobile}
                    onChange={(event) => setMobile(event.target.value)}
                    placeholder="Enter your mobile number"
                    minLength={10}
                    maxLength={16}
                  />
                </>
              )}

              <label htmlFor="customer-email">Email address</label>
              <input
                id="customer-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                maxLength={254}
                required
              />

              <label htmlFor="customer-password">Password</label>

              <div className="account-password-field">
                <input
                  id="customer-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'login'
                      ? 'current-password'
                      : 'new-password'
                  }
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  minLength={mode === 'register' ? 8 : 1}
                  maxLength={72}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>

              {mode === 'register' && (
                <small className="account-password-hint">
                  Use at least 8 characters.
                </small>
              )}

              {error && (
                <p className="account-error" role="alert">
                  {error}
                </p>
              )}

              {message && (
                <p className="account-success" role="status">
                  {message}
                </p>
              )}

              <button
                type="submit"
                className="account-primary-button"
                disabled={loading}
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign in securely'
                    : 'Create my account'}
              </button>
            </form>

            <p className="account-switch">
              {mode === 'login'
                ? "Don't have an account?"
                : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(
                    mode === 'login' ? 'register' : 'login',
                  );
                  setError('');
                  setMessage('');
                }}
              >
                {mode === 'login' ? 'Create account' : 'Sign in'}
              </button>
            </p>
          </>
        )}

        <div className="account-footer">
          LUMIVO · Light Your Space. Define Your Style.
        </div>
      </section>
    </main>
  );
}
