/**
 * Centralized API configuration for BriefReady.
 *
 * Production (Vercel):
 *   Reads VITE_API_BASE_URL (https://briefready-1-av7j.onrender.com).
 *   Never falls back to localhost in production builds.
 *
 * Development (Vite):
 *   Uses VITE_API_BASE_URL when provided, or relative '/api' via Vite proxy.
 */

const PRODUCTION_BACKEND_URL = 'https://briefready-1-av7j.onrender.com';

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

  return PRODUCTION_BACKEND_URL;
}

export function isApiConfigured() {
  return Boolean(RAW_ENV_BASE_URL) || Boolean(import.meta.env.DEV) || Boolean(PRODUCTION_BACKEND_URL);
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
  const { timeoutMs = 30000, signal: externalSignal, headers, ...fetchOptions } = options;

  const controller = new AbortController();
  let timedOut = false;
  let timerId = null;

  const handleExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }
  }

  if (typeof timeoutMs === 'number' && timeoutMs > 0) {
    timerId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  let response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(headers || {}),
      },
    });
  } catch (err) {
    if (timedOut) {
      throw new Error(
        'The request took too long to respond. Please verify your connection and try again.'
      );
    }
    if (err?.name === 'AbortError' || externalSignal?.aborted) {
      const abortErr = new Error('Request cancelled.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    throw new Error(
      'Unable to reach the BriefReady backend API. Please verify the backend service is running and CORS allows this domain.'
    );
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', handleExternalAbort);
    }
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

