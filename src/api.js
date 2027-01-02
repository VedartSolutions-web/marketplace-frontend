const TOKEN_KEY = 'mechitrakar.token';

// Empty in development (Vite proxies /api). Set VITE_API_URL when the built
// frontend is hosted on a different origin from the API.
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

// While an admin is signed in as a seller, the admin's own session waits here
// so "Back to admin" can return to it without a new login.
const ADMIN_TOKEN_KEY = 'mechitrakar.adminToken';

export function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token) {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
    else localStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export class ApiError extends Error {
  constructor(message, code = 'ERROR', status = 0, details = null) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

// Product images are stored as `/uploads/...` paths. When the API lives on a
// different origin (VITE_API_URL is set) the browser has to ask that origin for
// the file, otherwise the request hits the frontend host and 404s.
export function assetUrl(url) {
  if (!url) return '';
  if (/^(data:|blob:)/i.test(url)) return url;
  if (/^https?:/i.test(url)) {
    // Older links to our own files ("https://<site>/uploads/..."): use the
    // /api/uploads address, which reaches the API on every hosting setup.
    try {
      const u = new URL(url);
      if (u.pathname.startsWith('/uploads/')) {
        u.pathname = `/api${u.pathname}`;
        return u.toString();
      }
    } catch {
      /* not a valid URL: use it as it is */
    }
    return url;
  }
  const path = url.startsWith('/') ? url : `/${url}`;
  // Uploaded files are served by the API under /api/uploads/...
  return `${API_BASE}${path.startsWith('/uploads/') ? `/api${path}` : path}`;
}

/**
 * Address for one of our uploaded images. Uses the stored /uploads/... path
 * through the same API the panel talks to, so a preview works even when the
 * server's PUBLIC_API_URL points somewhere else.
 */
export function uploadSrc(path, url) {
  if (path && String(path).startsWith('/uploads/')) return assetUrl(path);
  return assetUrl(url || '');
}

// Set once the server says the sign-in is no longer valid. The app then opens
// the login page instead of showing "Please sign in" errors on every request.
let sessionEnded = false;
export const sessionHasEnded = () => sessionEnded;
export const SESSION_ENDED_EVENT = 'mechitrakar:session-ended';

export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Could not reach the server. Please check your connection.', 'NETWORK', 0);
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const payload = isJson ? await res.json().catch(() => ({})) : {};

  if (!res.ok) {
    if (res.status === 401 && ['BAD_TOKEN', 'NO_TOKEN', 'NO_USER'].includes(payload.code)) {
      setToken(null);
      if (!sessionEnded) {
        sessionEnded = true;
        window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT, { detail: { code: payload.code } }));
      }
    }
    throw new ApiError(
      payload.error || `Request failed (${res.status}).`,
      payload.code || 'ERROR',
      res.status,
      payload.details || null,
    );
  }
  return payload;
}

/**
 * Opens a private file (KYC document) in a new tab. These need the login
 * token, so a plain link would not work: fetch it, then show the blob. The tab
 * is opened straight from the click so pop-up blockers allow it.
 */
export async function openDocument(path) {
  const tab = window.open('', '_blank');
  try {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      throw new ApiError(payload.error || 'Could not open the document.', payload.code || 'ERROR', res.status);
    }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (err) {
    if (tab) tab.close();
    throw err;
  }
}

export const inr = (value, { decimals = 0 } = {}) => {
  const n = Number(value || 0);
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals || 2,
  })}`;
};

export const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const titleCase = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

// Order statuses follow Shopify's fulfilment states.
export const ORDER_STATUSES = [
  'pending',
  'processing',
  'on_hold',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

// What a status means, and its Shopify equivalent (shown as help text).
export const ORDER_STATUS_HELP = {
  pending: 'Unfulfilled — not started yet',
  processing: 'In progress — being prepared',
  on_hold: 'On hold — waiting on something',
  packed: 'Packed and ready to ship',
  shipped: 'Fulfilled — handed to the courier',
  delivered: 'Delivered to the customer',
  cancelled: 'Cancelled',
  returned: 'Returned by the customer',
};

export const PAYMENT_STATUSES = [
  'pending',
  'authorized',
  'partially_paid',
  'paid',
  'partially_refunded',
  'refunded',
  'voided',
];

// Statuses a seller can set on orders they fulfil themselves.
export const SELLER_STATUSES = ['processing', 'on_hold', 'packed', 'shipped', 'delivered', 'cancelled'];

// Mirrors the backend rules (backend/lib/orderStatus.js), so the UI only offers
// moves the API will accept. The API remains the authority.
const TRANSITIONS = {
  pending: ['processing', 'on_hold', 'packed', 'shipped', 'cancelled'],
  processing: ['on_hold', 'packed', 'shipped', 'cancelled'],
  on_hold: ['pending', 'processing', 'packed', 'cancelled'],
  packed: ['processing', 'on_hold', 'shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: [],
};

/** Statuses an order can move to from `current`, limited to `allowed`. */
export const nextStatuses = (current, allowed = ORDER_STATUSES) =>
  (TRANSITIONS[current] || []).filter((s) => allowed.includes(s));