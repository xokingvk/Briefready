/**
 * Centralized API configuration for BriefReady.
 *
 * Production (Vercel):
 *   Requires VITE_API_BASE_URL (e.g. https://your-backend.onrender.com).
 *   Never falls back to localhost in production builds.
 *
 * Development (Vite):
 *   Uses VITE_API_BASE_URL when provided, or relative '/api' via Vite proxy.
 */

const RAW_ENV_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

export function getApiBaseUrl() {
  if (RAW_ENV_BASE_URL) {
    return RAW_ENV_BASE_URL;
  }

  if (import.meta.env.DEV) {
    return '';
  }

  throw new Error(
    'Backend API URL is not configured. Set VITE_API_BASE_URL in your Vercel project environment variables and redeploy.'
  );
}

export function isApiConfigured() {
  return Boolean(RAW_ENV_BASE_URL) || Boolean(import.meta.env.DEV);
}

export function buildApiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}

export function resolveApiAssetUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/api/')) {
    return buildApiUrl(path);
  }
  return path;
}

export async function apiFetchJson(path, options = {}) {
  const url = buildApiUrl(path);
  let response;

  try {
    response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new Error(
      'Unable to reach the BriefReady backend API. Please verify the backend service is running and CORS allows this domain.'
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.detail ||
      data?.message ||
      `Backend request failed (${response.status}).`;
    throw new Error(message);
  }

  return data;
}

