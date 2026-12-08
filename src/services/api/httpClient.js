/**
 * Generic HTTP client with automatic JWT Authorization header injection.
 */
export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export const API_ORIGIN = /^https?:\/\//i.test(API_BASE)
  ? new URL(API_BASE).origin
  : '';

/**
 * Resolves a backend path (/uploads/... or /api/...) against API_ORIGIN when configured,
 * preserving relative paths when proxied through Vite or Nginx.
 */
export function resolveBackendUrl(path) {
  if (!path) return '';
  const trimmed = String(path).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_ORIGIN}${normalized}`;
}

/**
 * Resolves a backend media URL and appends JWT ?token= for protected /api/media/secure/
 * streams so native <video>, <img>, and new-tab links authenticate properly.
 */
export function resolveAuthorizedMediaUrl(path) {
  const resolved = resolveBackendUrl(path);
  if (!resolved) return '';
  if (resolved.includes('/api/media/secure') || resolved.includes('/media/secure')) {
    const token = localStorage.getItem('totc_token');
    if (token && !/[?&]token=/.test(resolved)) {
      const separator = resolved.includes('?') ? '&' : '?';
      return `${resolved}${separator}token=${encodeURIComponent(token)}`;
    }
  }
  return resolved;
}

export function getCertificateDownloadUrl(certificateNumber) {
  return `${API_BASE}/certificates/${encodeURIComponent(certificateNumber)}/download`;
}

export function getSwaggerUrl() {
  return `${API_ORIGIN}/swagger`;
}

const DEVICE_ID_KEY = 'totc_device_id';

export function getOrCreateDeviceId() {
  if (typeof window === 'undefined') return '';
  try {
    let existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!existing) {
      existing = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem(DEVICE_ID_KEY, existing);
    }
    return existing;
  } catch {
    return '';
  }
}

export async function request(endpoint, options = {}) {
  const token = localStorage.getItem('totc_token');
  const deviceId = getOrCreateDeviceId();

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(deviceId ? { 'X-Device-Id': deviceId } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (
      response.status === 401 &&
      token &&
      !endpoint.startsWith('/auth/login') &&
      !endpoint.startsWith('/auth/register')
    ) {
      localStorage.removeItem('totc_token');
      localStorage.removeItem('totc_user');
      window.dispatchEvent(new Event('totc-auth-changed'));
    }
    const errorMsg = data.message || data.detail || data.error || `HTTP ${response.status}: Request failed.`;
    throw new Error(errorMsg);
  }

  if (response.status === 204 || response.status === 205) {
    return null;
  }

  const rawText = await response.text().catch(() => '');
  if (!rawText || !rawText.trim()) {
    return null;
  }

  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}
