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

export async function request(endpoint, options = {}) {
  const token = localStorage.getItem('totc_token');

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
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

  return data;
}
