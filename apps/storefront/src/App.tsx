import AccountPage from './AccountPage';
import { useEffect, useMemo, useState } from 'react';
import MyOrdersPage from './MyOrdersPage';
import {
  fetchShadeQuote,
  addCustomerCartItem,
  getCustomerToken,
  fetchCustomerCart,
  updateCustomerCartItem,
  removeCustomerCartItem,
  type ShadeConfiguration,
  type ShadeQuote,
} from './api';

import CartPage from './CartPage';
import { currentRoutePath, sitePath } from './paths';

const money = (minor: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
  }).format(minor / 100);

type PreviewView = 'room' | 'fabric' | 'light';

export type CartItem = {
  id: string;
  configuration: ShadeConfiguration;
  quote: ShadeQuote;
  quantity: number;
  roomName?: string;
  windowName?: string;
};

type RoomWindow = {
  id: string;
  name: string;
  configuration: ShadeConfiguration;
  quote: ShadeQuote;
};

type Room = {
  id: string;
  name: string;
  windows: RoomWindow[];
};

const ROOMS_STORAGE_KEY = 'lumivo-rooms-v1';
const CART_STORAGE_KEY = 'lumivo-cart-v1';

const readSavedRooms = (): Room[] => {
  try {
    const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
    return raw
      ? (JSON.parse(raw) as Room[])
      : [{ id: 'room-1', name: 'Living Room', windows: [] }];
  } catch {
    return [{ id: 'room-1', name: 'Living Room', windows: [] }];
  }
};

const readSavedCart = (): CartItem[] => {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
};

export function App() {
  const [config, setConfig] = useState<ShadeConfiguration>({
    widthCm: 120,
    heightCm: 150,
    fabric: 'linen',
    mount: 'inside',
    operation: 'manual',
    chainSide: 'right',
  });

  const [quote, setQuote] = useState<ShadeQuote | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeView, setActiveView] = useState<PreviewView>('room');

  const [cart, setCart] = useState<CartItem[]>(readSavedCart);
  const [cartMessage, setCartMessage] = useState('');

  function applyCustomerCart(items: CartItem[]) {
    setCart(items);
    setCartMessage('');
  }

  async function syncCustomerCart() {
    if (!getCustomerToken()) return;

    try {
      const response = await fetchCustomerCart();
      applyCustomerCart(response.cart.items);
    } catch (err) {
      setCartMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load your customer cart.',
      );
    }
  }

  const [rooms, setRooms] = useState<Room[]>(readSavedRooms);
  const [activeRoomId, setActiveRoomId] = useState(
    () => readSavedRooms()[0]?.id ?? 'room-1',
  );

  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [windowNameDraft, setWindowNameDraft] = useState('Window 1');
  const [editingWindowId, setEditingWindowId] = useState<string | null>(null);
  const [roomMessage, setRoomMessage] = useState('');

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (getCustomerToken()) {
      void syncCustomerCart();
    }
    // Load the signed-in customer's server cart once when the app starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  }, [rooms]);

  const activeRoom =
    rooms.find((room) => room.id === activeRoomId) ?? rooms[0];

  const projectWindowCount = rooms.reduce(
    (sum, room) => sum + room.windows.length,
    0,
  );

  const projectTotal = rooms.reduce(
    (sum, room) =>
      sum +
      room.windows.reduce(
        (roomSum, window) =>
          roomSum + window.quote.breakdown.totalMinor,
        0,
      ),
    0,
  );

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  async function addToCart() {
    if (!quote) {
      setCartMessage(
        'Calculate your shade price before adding it to the cart.',
      );
      return;
    }

    const item = {
      configuration: { ...config },
      quantity: 1,
      roomName: activeRoom?.name ?? 'Unassigned Room',
      windowName: windowNameDraft.trim() || 'Custom Window',
    };

    if (getCustomerToken()) {
      try {
        const response = await addCustomerCartItem(item);
        applyCustomerCart(response.cart.items);
        setCartMessage('Your configured shade has been added to your account cart.');
      } catch (err) {
        setCartMessage(
          err instanceof Error ? err.message : 'Unable to add this shade to your cart.',
        );
      }
      return;
    }

    const guestItem: CartItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...item,
      quote,
    };

    setCart((current) => [...current, guestItem]);
    setCartMessage('Your configured shade has been added to the cart.');
  }

  async function changeQuantity(id: string, delta: number) {
    const item = cart.find((entry) => entry.id === id);
    if (!item) return;

    const newQuantity = Math.min(20, Math.max(1, item.quantity + delta));
    if (newQuantity === item.quantity) return;

    if (getCustomerToken()) {
      try {
        const response = await updateCustomerCartItem(id, newQuantity);
        applyCustomerCart(response.cart.items);
      } catch (err) {
        setCartMessage(
          err instanceof Error ? err.message : 'Unable to update your cart.',
        );
      }
      return;
    }

    setCart((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, quantity: newQuantity } : entry,
      ),
    );
  }

  async function removeCartItem(id: string) {
    if (getCustomerToken()) {
      try {
        const response = await removeCustomerCartItem(id);
        applyCustomerCart(response.cart.items);
        setCartMessage('Item removed from your cart.');
      } catch (err) {
        setCartMessage(
          err instanceof Error ? err.message : 'Unable to remove this item.',
        );
      }
      return;
    }

    setCart((current) => current.filter((item) => item.id !== id));
  }

  function addRoom() {
    const name = roomNameDraft.trim();
    if (!name) return;

    const room: Room = {
      id: `room-${Date.now()}`,
      name,
      windows: [],
    };

    setRooms((current) => [...current, room]);
    setActiveRoomId(room.id);
    setRoomNameDraft('');
    setRoomMessage(`${name} created.`);
  }

  function renameRoom(roomId: string, name: string) {
    setRooms((current) =>
      current.map((room) =>
        room.id === roomId ? { ...room, name } : room,
      ),
    );
  }

  function deleteRoom(roomId: string) {
    if (rooms.length <= 1) {
      setRoomMessage('Keep at least one room in your project.');
      return;
    }

    const remaining = rooms.filter((room) => room.id !== roomId);

    setRooms(remaining);

    if (activeRoomId === roomId) {
      setActiveRoomId(remaining[0].id);
    }

    setEditingWindowId(null);
    setQuote(null);
    setRoomMessage('Room removed from this project.');
  }

  function saveWindowToRoom() {
    if (!activeRoom || !quote) {
      setRoomMessage(
        'Calculate the price before saving this window.',
      );
      return;
    }

    const windowName =
      windowNameDraft.trim() ||
      `Window ${activeRoom.windows.length + 1}`;

    const savedWindow: RoomWindow = {
      id:
        editingWindowId ??
        `window-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: windowName,
      configuration: { ...config },
      quote,
    };

    setRooms((current) =>
      current.map((room) => {
        if (room.id !== activeRoom.id) return room;

        const windows = editingWindowId
          ? room.windows.map((window) =>
              window.id === editingWindowId
                ? savedWindow
                : window,
            )
          : [...room.windows, savedWindow];

        return { ...room, windows };
      }),
    );

    setEditingWindowId(null);

    setWindowNameDraft(
      `Window ${
        activeRoom.windows.length + (editingWindowId ? 1 : 2)
      }`,
    );

    setRoomMessage(`${windowName} saved in ${activeRoom.name}.`);
  }

  function loadWindow(window: RoomWindow) {
    setConfig({ ...window.configuration });
    setQuote(window.quote);
    setEditingWindowId(window.id);
    setWindowNameDraft(window.name);
    setError('');
    setCartMessage('');

    document
      .getElementById('configure')
      ?.scrollIntoView({ behavior: 'smooth' });
  }

  function removeWindow(roomId: string, windowId: string) {
    setRooms((current) =>
      current.map((room) =>
        room.id === roomId
          ? {
              ...room,
              windows: room.windows.filter(
                (window) => window.id !== windowId,
              ),
            }
          : room,
      ),
    );

    if (editingWindowId === windowId) {
      setEditingWindowId(null);
      setQuote(null);
    }

    setRoomMessage('Window removed from the room.');
  }

  async function addProjectToCart() {
    const windows = rooms.flatMap((room) =>
      room.windows.map((window) => ({ ...window, roomName: room.name })),
    );

    if (!windows.length) {
      setRoomMessage(
        'Add and price at least one window before adding the project to your cart.',
      );
      return;
    }

    if (getCustomerToken()) {
      try {
        // Add each configured window to the authenticated customer's cart.
        for (const window of windows) {
          await addCustomerCartItem({
            configuration: window.configuration,
            quantity: 1,
            roomName: window.roomName,
            windowName: window.name,
          });
        }
        await syncCustomerCart();
        setRoomMessage(`${windows.length} configured window(s) added to your account cart.`);
      } catch (err) {
        setRoomMessage(
          err instanceof Error ? err.message : 'Unable to add the project to your cart.',
        );
      }
      return;
    }

    const items: CartItem[] = windows.map((window) => ({
      id: `project-${window.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      configuration: { ...window.configuration },
      quote: window.quote,
      quantity: 1,
      roomName: window.roomName,
      windowName: window.name,
    }));

    setCart((current) => [...current, ...items]);
    setRoomMessage(`${windows.length} configured window(s) added to your cart.`);
  }

  const area = useMemo(
    () =>
      ((config.widthCm * config.heightCm) / 10000).toFixed(2),
    [config.widthCm, config.heightCm],
  );

  const update = <K extends keyof ShadeConfiguration>(
    key: K,
    value: ShadeConfiguration[K],
  ) => {
    setConfig((current) => ({
      ...current,
      [key]: value,
    }));

    setQuote(null);
    setError('');
  };

  async function calculate() {
    if (
      !Number.isFinite(config.widthCm) ||
      !Number.isFinite(config.heightCm) ||
      config.widthCm < 30 ||
      config.widthCm > 300 ||
      config.heightCm < 30 ||
      config.heightCm > 300
    ) {
      setError(
        'Please enter a width and height between 30 cm and 300 cm.',
      );
      setQuote(null);
      return;
    }

    setLoading(true);
    setError('');

    try {
      setQuote(await fetchShadeQuote(config));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to calculate price',
      );
    } finally {
      setLoading(false);
    }
  }

  const viewLabel =
    activeView === 'room'
      ? 'ROOM VIEW'
      : activeView === 'fabric'
        ? 'FABRIC DETAIL'
        : 'LIGHT CONTROL';
        // Customer My Orders route
if (currentRoutePath() === '/my-orders') {
  return <MyOrdersPage />;
}
  // Customer account route
  if (currentRoutePath() === '/account') {
    return <AccountPage onAuthenticated={() => { void syncCustomerCart(); }} />;
  }
  // Separate cart route
  if (currentRoutePath() === '/cart') {
    return (
      <CartPage
        cart={cart}
        onChangeQuantity={changeQuantity}
        onRemoveItem={removeCartItem}
      />
    );
  }

  return (
    <div className="site-shell" id="top">
     
<div className="announcement lumivo-promo-bar">
  <span>✦</span>
  LUMIVO EXCLUSIVE COLLECTIONS
  <span>Discover beautiful designs for every window</span>
</div>

<header className="site-header lumivo-header">
  <a className="brand lumivo-brand" href={sitePath()} aria-label="LUMIVO home">
    LUMIVO<span>®</span>
  </a>

  <nav className="lumivo-main-nav demo-main-nav" aria-label="Main navigation">
    <a href="#room-planner">Room planner</a>
    <a href="#configure">Configure a shade</a>
    <a href="#how-it-works">How it works</a>
    <a href="#footer">Support</a>
  </nav>

  <nav className="lumivo-main-nav nav-legacy" aria-hidden="true">
    <a href="#shades">New Arrivals</a>

    <div className="nav-dropdown">
      <a href="#shades" className="nav-trigger">
        Blinds &amp; Shades <span>⌄</span>
      </a>
      <div className="mega-menu">
        <div className="mega-column">
          <h4>SHOP BY TYPE</h4>
          <a href="#shades">Zebra Blinds</a>
          <a href="#shades">Roller Blinds</a>
          <a href="#shades">Vertical Blinds</a>
          <a href="#shades">Venetian Blinds</a>
          <a href="#shades">Solar Blinds</a>
          <a href="#shades">All Blinds &amp; Shades</a>
        </div>
        <div className="mega-column">
          <h4>SHOP BY FUNCTION</h4>
          <a href="#shades">Blackout Blinds</a>
          <a href="#shades">Light Filtering</a>
          <a href="#shades">Privacy Blinds</a>
          <a href="#configure">Custom Blinds</a>
          <a href="#shades">Ready-made Blinds</a>
        </div>
        <div className="mega-feature">
          <span>THE LUMIVO COLLECTION</span>
          <h3>Light, layered beautifully.</h3>
          <p>Discover window designs made for your space.</p>
          <a href="#configure">DESIGN YOUR SHADE →</a>
        </div>
      </div>
    </div>

    <div className="nav-dropdown">
      <a href="#shades" className="nav-trigger">
        Motorized <span>⌄</span>
      </a>
      <div className="mega-menu">
        <div className="mega-column">
          <h4>MOTORIZED BLINDS</h4>
          <a href="#shades">Motorized Zebra Blinds</a>
          <a href="#shades">Motorized Roller Blinds</a>
          <a href="#shades">Motorized Vertical Blinds</a>
          <a href="#shades">Motorized Venetian Blinds</a>
        </div>
        <div className="mega-column">
          <h4>SMART HOME</h4>
          <a href="#shades">Remote Control</a>
          <a href="#shades">Smart Home Integration</a>
          <a href="#shades">Motor Options</a>
          <a href="#shades">Automation Guide</a>
        </div>
        <div className="mega-feature">
          <span>SMART COMFORT</span>
          <h3>Control your light effortlessly.</h3>
          <p>Explore motorized window solutions.</p>
          <a href="#configure">EXPLORE →</a>
        </div>
      </div>
    </div>

    <div className="nav-dropdown">
      <a href="#shades" className="nav-trigger">
        Doors <span>⌄</span>
      </a>
      <div className="mega-menu">
        <div className="mega-column">
          <h4>DOOR COLLECTION</h4>
          <a href="#shades">Custom Doors</a>
          <a href="#shades">Ready-made Doors</a>
          <a href="#shades">Interior Doors</a>
          <a href="#shades">Modern Door Designs</a>
        </div>
        <div className="mega-feature">
          <span>MADE FOR YOUR SPACE</span>
          <h3>Define every entrance.</h3>
          <p>Explore elegant door designs.</p>
          <a href="#shades">EXPLORE DOORS →</a>
        </div>
      </div>
    </div>

    <div className="nav-dropdown">
      <a href="#shades" className="nav-trigger">
        Curtains <span>⌄</span>
      </a>
      <div className="mega-menu">
        <div className="mega-column">
          <h4>CURTAIN COLLECTION</h4>
          <a href="#shades">Custom Curtains</a>
          <a href="#shades">Ready-made Curtains</a>
          <a href="#shades">Blackout Curtains</a>
          <a href="#shades">Sheer Curtains</a>
        </div>
        <div className="mega-feature">
          <span>SOFTEN YOUR SPACE</span>
          <h3>Finish your room beautifully.</h3>
          <p>Find the perfect finishing touch.</p>
          <a href="#shades">EXPLORE CURTAINS →</a>
        </div>
      </div>
    </div>

    <a href="#shades">Best Sellers</a>
    <a href="#configure">Free Samples</a>
    <a href="#configure">Hardware</a>

    <div className="nav-dropdown">
      <a href="#footer" className="nav-trigger">
        Support <span>⌄</span>
      </a>
      <div className="mega-menu support-menu">
        <div className="mega-column">
          <h4>CUSTOMER SUPPORT</h4>
          <a href="#footer">Contact Us</a>
          <a href="#footer">Frequently Asked Questions</a>
          <a href="#details">Measurement Guide</a>
          <a href="#details">Installation Guide</a>
          <a href="#footer">Order Support</a>
        </div>
      </div>
    </div>
  </nav>

  
<div className="lumivo-header-actions">
  <a href="#configure" aria-label="Configure a shade" className="header-icon-link">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 5 5" />
    </svg>
  </a>

  <a href={sitePath('/account')} aria-label="Customer account" className="header-icon-link">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4" />
      <path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" />
    </svg>
  </a>

  <a href={sitePath('/my-orders')} aria-label="My Orders" title="My Orders" className="header-icon-link">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3h12v18H6z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </svg>
  </a>

  <a
    href={sitePath('/cart')}
    aria-label={`Shopping cart, ${cartCount} items`}
    className="header-icon-link"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8h14l1 13H4L5 8Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </svg>
    <span className="header-cart-count">{cartCount}</span>
  </a>
</div>

</header>


      <main>
        <div className="breadcrumb">
          Home <span>/</span> Window shades <span>/</span> Custom zebra shades
        </div>

        <section
          className="room-planner"
          id="room-planner"
          aria-labelledby="room-planner-title"
        >
          <div className="room-planner-heading">
            <div>
              <span className="eyebrow">
                LUMIVO / YOUR HOME PROJECT
              </span>

              <h2 id="room-planner-title">
                Plan every room, one window at a time.
              </h2>

              <p>
                Create rooms and save a separate made-to-measure
                configuration for each window.
              </p>
              <p className="planner-sequence">
                <b>Start here:</b> add a room, configure a window, then save it
                before adding one or more windows to your cart.
              </p>
            </div>

            <div className="project-stat">
              <strong>{projectWindowCount}</strong>
              <span>configured windows</span>
            </div>
          </div>

          <div className="room-create-row">
            <label className="room-name-input">
              New room name
              <input
                value={roomNameDraft}
                onChange={(event) =>
                  setRoomNameDraft(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') addRoom();
                }}
                placeholder="e.g. Master Bedroom"
              />
            </label>

            <button
              type="button"
              className="room-add-button"
              onClick={addRoom}
              disabled={!roomNameDraft.trim()}
            >
              ＋ Add room
            </button>
          </div>

          <div
            className="room-tabs"
            role="tablist"
            aria-label="Project rooms"
          >
            {rooms.map((room) => (
              <button
                type="button"
                role="tab"
                aria-selected={activeRoom?.id === room.id}
                className={
                  activeRoom?.id === room.id
                    ? 'room-tab active'
                    : 'room-tab'
                }
                key={room.id}
                onClick={() => {
                  setActiveRoomId(room.id);
                  setEditingWindowId(null);
                  setQuote(null);
                  setRoomMessage('');
                }}
              >
                {room.name}
                <span>{room.windows.length}</span>
              </button>
            ))}
          </div>

          {activeRoom && (
            <div className="room-detail">
              <div className="room-detail-heading">
                <div>
                  <span className="eyebrow">ACTIVE ROOM</span>

                  <input
                    className="room-title-input"
                    aria-label="Room name"
                    value={activeRoom.name}
                    onChange={(event) =>
                      renameRoom(activeRoom.id, event.target.value)
                    }
                  />
                </div>

                <button
                  type="button"
                  className="text-action"
                  onClick={() => deleteRoom(activeRoom.id)}
                >
                  Remove room
                </button>
              </div>

              {activeRoom.windows.length === 0 ? (
                <p className="room-empty">
                  No windows saved here yet. Configure a shade below,
                  calculate its price, then save it to this room.
                </p>
              ) : (
                <div className="room-window-list">
                  {activeRoom.windows.map((window, index) => (
                    <article
                      className="room-window-card"
                      key={window.id}
                    >
                      <div>
                        <span className="window-index">
                          WINDOW {String(index + 1).padStart(2, '0')}
                        </span>

                        <strong>{window.name}</strong>

                        <small>
                          {window.configuration.widthCm} ×{' '}
                          {window.configuration.heightCm} cm ·{' '}
                          {window.configuration.fabric} ·{' '}
                          {window.configuration.mount} mount
                        </small>
                      </div>

                      <b>
                        {money(
                          window.quote.breakdown.totalMinor,
                          window.quote.currency,
                        )}
                      </b>

                      <div className="room-window-actions">
                        <button
                          type="button"
                          onClick={() => loadWindow(window)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            removeWindow(activeRoom.id, window.id)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <div className="room-total-row">
                <span>
                  {activeRoom.windows.length} window(s) in{' '}
                  {activeRoom.name}
                </span>

                <strong>
                  {money(
                    activeRoom.windows.reduce(
                      (sum, window) =>
                        sum + window.quote.breakdown.totalMinor,
                      0,
                    ),
                  )}
                </strong>
              </div>
            </div>
          )}

          <div className="project-footer">
            <div>
              <span>PROJECT ESTIMATE</span>
              <strong>{money(projectTotal)}</strong>
              <small>
                Based on saved window estimates · illustrative pricing
              </small>
            </div>

            <button
              type="button"
              className="project-cart-button"
              onClick={addProjectToCart}
              disabled={projectWindowCount === 0}
            >
              Add all project windows to cart <span>→</span>
            </button>
          </div>

          {roomMessage && (
            <p className="room-message" role="status">
              {roomMessage}
            </p>
          )}
        </section>

        <section className="how-it-works" id="how-it-works" aria-labelledby="how-it-works-title">
          <div className="how-it-works-intro">
            <span className="eyebrow">A SIMPLE LUMIVO REQUEST</span>
            <h2 id="how-it-works-title">From first measurement to a considered quote.</h2>
            <p>
              Create a clear window plan at your own pace. Your request is
              reviewed by the LUMIVO team before any final price or payment is
              confirmed.
            </p>
          </div>

          <div className="how-it-works-steps">
            <article>
              <span>01</span>
              <h3>Configure</h3>
              <p>Choose the fabric, dimensions, mounting and operation for each window.</p>
            </article>
            <article>
              <span>02</span>
              <h3>Save your room</h3>
              <p>Name the window and keep your project together as you plan one room or many.</p>
            </article>
            <article>
              <span>03</span>
              <h3>Request a review</h3>
              <p>Add your saved windows to cart and submit a provisional request for final confirmation.</p>
            </article>
          </div>
        </section>

        <section className="product-layout" id="shades">
          <div className="visual-column">
            <div className={`hero-visual view-${activeView}`}>
              <div className="visual-copy">
                <span>THE LUMIVO EDIT</span>
                <strong>Light, layered beautifully.</strong>
                <small>Custom zebra roller shades</small>
              </div>

              <div
                className="window-scene"
                aria-label={`${viewLabel.toLowerCase()} preview of zebra roller shades in a modern room`}
              >
                <div className="wall-art" />

                <div className={`window-frame mount-${config.mount}`}>
                  <div className="shade-top" />

                  <div
                    className={`zebra-blind fabric-${config.fabric} operation-${config.operation}`}
                  >
                    {Array.from({ length: 9 }, (_, i) => (
                      <i key={i} />
                    ))}
                  </div>

                  <div className="shade-bottom" />

                  {config.operation === 'manual' && (
                    <div
                      className={`chain chain-${config.chainSide}`}
                      aria-hidden="true"
                    />
                  )}

                  {config.operation === 'motorized' && (
                    <div
                      className={`motor motor-${config.motorSide ?? 'right'}`}
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="plant">
                  <b />
                  <b />
                  <b />
                  <b />
                  <b />
                  <em />
                </div>

                <div className="console" />
              </div>

              <div className="visual-caption">
                <span>
                  {activeView === 'room'
                    ? '01 / 03'
                    : activeView === 'fabric'
                      ? '02 / 03'
                      : '03 / 03'}
                </span>
                <span>{viewLabel}</span>
              </div>
            </div>

            <div
              className="thumb-row"
              role="group"
              aria-label="Product preview views"
            >
              <button
                type="button"
                className={
                  activeView === 'room' ? 'thumb active' : 'thumb'
                }
                aria-pressed={activeView === 'room'}
                onClick={() => setActiveView('room')}
              >
                <span className="mini-blind" aria-hidden="true" />
                <small>Room view</small>
              </button>

              <button
                type="button"
                className={
                  activeView === 'fabric' ? 'thumb active' : 'thumb'
                }
                aria-pressed={activeView === 'fabric'}
                onClick={() => setActiveView('fabric')}
              >
                <span className="mini-fabric" aria-hidden="true" />
                <small>Fabric detail</small>
              </button>

              <button
                type="button"
                className={
                  activeView === 'light' ? 'thumb active' : 'thumb'
                }
                aria-pressed={activeView === 'light'}
                onClick={() => setActiveView('light')}
              >
                <span className="mini-light" aria-hidden="true" />
                <small>Light control</small>
              </button>
            </div>

            <div className="benefit-row">
              <div>
                <b>01</b>
                <span>Made to measure</span>
              </div>
              <div>
                <b>02</b>
                <span>Effortless light control</span>
              </div>
              <div>
                <b>03</b>
                <span>Designed to last</span>
              </div>
            </div>
          </div>

          <section className="config-column" id="configure">
            <div className="eyebrow">
              LUMIVO / ZEBRA COLLECTION
            </div>

            <h1>
              Custom Zebra
              <br />
              Roller Shades
            </h1>

            <p className="intro">
              A softer way to shape your light. Alternate sheer and
              opaque bands give you beautiful control, from filtered
              daylight to private comfort.
            </p>

            <div className="rating-line">
              <span aria-label="Five stars">★★★★★</span>
              <small>Thoughtfully made for your windows</small>
            </div>

            <div className="price-line">
              <strong>
                {quote
                  ? money(
                      quote.breakdown.totalMinor,
                      quote.currency,
                    )
                  : 'Configure for price'}
              </strong>

              <span>
                {quote
                  ? 'incl. illustrative tax'
                  : 'Personalised to your dimensions'}
              </span>
            </div>

            <div className="demo-note">
              DEMO CONFIGURATOR · Prices are illustrative until
              LUMIVO pricing is approved.
            </div>

            <div className="config-section">
              <div className="section-heading">
                <span>01</span>
                <div>
                  <b>Choose your fabric</b>
                  <small>
                    Everyday light to deeper room darkening
                  </small>
                </div>
              </div>

              <div className="fabric-options">
                <button
                  type="button"
                  aria-pressed={config.fabric === 'linen'}
                  className={
                    config.fabric === 'linen'
                      ? 'fabric selected'
                      : 'fabric'
                  }
                  onClick={() => update('fabric', 'linen')}
                >
                  <i className="swatch linen" />
                  <b>Linen</b>
                  <small>Soft filtered light</small>
                </button>

                <button
                  type="button"
                  aria-pressed={config.fabric === 'textured'}
                  className={
                    config.fabric === 'textured'
                      ? 'fabric selected'
                      : 'fabric'
                  }
                  onClick={() => update('fabric', 'textured')}
                >
                  <i className="swatch textured" />
                  <b>Textured</b>
                  <small>Rich woven finish</small>
                </button>

                <button
                  type="button"
                  aria-pressed={config.fabric === 'blackout'}
                  className={
                    config.fabric === 'blackout'
                      ? 'fabric selected'
                      : 'fabric'
                  }
                  onClick={() => update('fabric', 'blackout')}
                >
                  <i className="swatch blackout" />
                  <b>Blackout</b>
                  <small>Enhanced privacy</small>
                </button>
              </div>
            </div>

            <div className="config-section" id="details">
              <div className="section-heading">
                <span>02</span>
                <div>
                  <b>Enter your measurements</b>
                  <small>
                    Measure the width and height in centimetres
                  </small>
                </div>
              </div>

              <div className="measure-grid">
                <label>
                  Width (cm)
                  <input
                    type="number"
                    min="30"
                    max="300"
                    step="1"
                    value={config.widthCm}
                    onChange={(event) =>
                      update(
                        'widthCm',
                        event.target.value === ''
                          ? 0
                          : Number(event.target.value),
                      )
                    }
                  />
                </label>

                <label>
                  Height (cm)
                  <input
                    type="number"
                    min="30"
                    max="300"
                    step="1"
                    value={config.heightCm}
                    onChange={(event) =>
                      update(
                        'heightCm',
                        event.target.value === ''
                          ? 0
                          : Number(event.target.value),
                      )
                    }
                  />
                </label>
              </div>

              <div className="measure-hint">
                Estimated area: <b>{area} m²</b>
                <span> · Allowed range: 30–300 cm per dimension</span>
              </div>
            </div>

            <div className="config-section">
              <div className="section-heading">
                <span>03</span>
                <div>
                  <b>Mounting position</b>
                  <small>
                    How will the shade sit on your window?
                  </small>
                </div>
              </div>

              <div className="choice-row">
                <button
                  type="button"
                  aria-pressed={config.mount === 'inside'}
                  className={
                    config.mount === 'inside'
                      ? 'choice active'
                      : 'choice'
                  }
                  onClick={() => update('mount', 'inside')}
                >
                  <b>Inside mount</b>
                  <small>Within the window frame</small>
                </button>

                <button
                  type="button"
                  aria-pressed={config.mount === 'outside'}
                  className={
                    config.mount === 'outside'
                      ? 'choice active'
                      : 'choice'
                  }
                  onClick={() => update('mount', 'outside')}
                >
                  <b>Outside mount</b>
                  <small>Above or outside the frame</small>
                </button>
              </div>
            </div>

            <div className="config-section">
              <div className="section-heading">
                <span>04</span>
                <div>
                  <b>Choose operation</b>
                  <small>
                    Simple control or motorised convenience
                  </small>
                </div>
              </div>

              <div className="choice-row">
                <button
                  type="button"
                  aria-pressed={config.operation === 'manual'}
                  className={
                    config.operation === 'manual'
                      ? 'choice active'
                      : 'choice'
                  }
                  onClick={() => update('operation', 'manual')}
                >
                  <b>Manual chain</b>
                  <small>Classic, easy operation</small>
                </button>

                <button
                  type="button"
                  aria-pressed={config.operation === 'motorized'}
                  className={
                    config.operation === 'motorized'
                      ? 'choice active'
                      : 'choice'
                  }
                  onClick={() => update('operation', 'motorized')}
                >
                  <b>Motorized</b>
                  <small>Effortless powered control</small>
                </button>
              </div>

              {config.operation === 'manual' ? (
                <label className="select-label">
                  Chain position
                  <select
                    value={config.chainSide}
                    onChange={(event) =>
                      update(
                        'chainSide',
                        event.target.value as 'left' | 'right',
                      )
                    }
                  >
                    <option value="right">Right side</option>
                    <option value="left">Left side</option>
                  </select>
                </label>
              ) : (
                <label className="select-label">
                  Motor position
                  <select
                    value={config.motorSide ?? 'right'}
                    onChange={(event) =>
                      update(
                        'motorSide',
                        event.target.value as 'left' | 'right',
                      )
                    }
                  >
                    <option value="right">Right side</option>
                    <option value="left">Left side</option>
                  </select>
                </label>
              )}
            </div>

            <button
              type="button"
              className="quote-button"
              onClick={calculate}
              disabled={loading}
            >
              {loading
                ? 'Calculating…'
                : 'Calculate my shade price'}
              <span>→</span>
            </button>

            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}

            {quote && (
              <div className="quote-card" aria-live="polite">
                <div className="quote-title">
                  <b>Your shade estimate</b>
                  <span>DEMO</span>
                </div>

                <div>
                  <span>Fabric and size ({quote.areaSqm} m²)</span>
                  <b>
                    {money(
                      quote.breakdown.baseMinor,
                      quote.currency,
                    )}
                  </b>
                </div>

                <div>
                  <span>Mounting</span>
                  <b>
                    {money(
                      quote.breakdown.mountMinor,
                      quote.currency,
                    )}
                  </b>
                </div>

                <div>
                  <span>Operation</span>
                  <b>
                    {money(
                      quote.breakdown.operationMinor,
                      quote.currency,
                    )}
                  </b>
                </div>

                <div>
                  <span>Illustrative tax</span>
                  <b>
                    {money(
                      quote.breakdown.taxMinor,
                      quote.currency,
                    )}
                  </b>
                </div>

                <div className="quote-total">
                  <span>Estimated total</span>
                  <b>
                    {money(
                      quote.breakdown.totalMinor,
                      quote.currency,
                    )}
                  </b>
                </div>

                <small>{quote.note}</small>
                <div className="estimate-next-step">
                  <b>Next step</b>
                  <span>Name this window below, save it to your room, then add it to cart when your project is ready.</span>
                </div>
              </div>
            )}

            <div className="save-window-row">
              <label>
                Window name
                <input
                  value={windowNameDraft}
                  onChange={(event) =>
                    setWindowNameDraft(event.target.value)
                  }
                  placeholder="e.g. Main window"
                />
              </label>

              <button
                type="button"
                className="save-window-button"
                onClick={saveWindowToRoom}
                disabled={!quote || loading}
              >
                {editingWindowId
                  ? 'Update saved window'
                  : `Save window to ${activeRoom?.name ?? 'room'}`}
              </button>
            </div>

            {editingWindowId && (
              <button
                type="button"
                className="cancel-edit-button"
                onClick={() => {
                  setEditingWindowId(null);
                  setQuote(null);
                  setWindowNameDraft(
                    `Window ${(activeRoom?.windows.length ?? 0) + 1}`,
                  );
                }}
              >
                Cancel editing saved window
              </button>
            )}

            <button
              type="button"
              className="add-cart-button"
              onClick={addToCart}
              disabled={!quote || loading}
            >
              Add configured shade to cart <span>＋</span>
            </button>

            {cartMessage && (
              <p className="cart-message" role="status">
                {cartMessage}
              </p>
            )}

            <div className="flow-callout">
              <span className="flow-callout-label">YOUR NEXT ACTION</span>
              <p>
                {quote
                  ? 'Save this priced window to your room, or add it directly to cart to begin your request.'
                  : 'Calculate a price first. You can then save this window to your room or add it directly to cart.'}
              </p>
            </div>

            <p className="secure-note">
              ♡ Made-to-measure quality · Friendly support ·
              Payment selection preview
            </p>
          </section>
        </section>

        <section className="story-strip">
          <div>
            <span>THE ART OF LIGHT</span>
            <h2>
              Your window.
              <br />
              Your rhythm.
            </h2>
          </div>

          <p>
            Layered bands let you shift between soft daylight and
            added privacy. Choose a fabric, enter your measurements
            and shape a shade that feels like it belongs in your home.
          </p>

          <a href="#how-it-works">SEE HOW IT WORKS ↗</a>
        </section>
      </main>

      <footer id="footer">
        <a className="brand" href={sitePath()}>
          LUMIVO<span>®</span>
        </a>
        <span>Light Your Space. Define Your Style.</span>
        <small>© 2026 LUMIVO · Cart preview</small>
      </footer>
    </div>
  );
}
