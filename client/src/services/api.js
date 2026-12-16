import axios from 'axios';

const envApiUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
const isCloudflareHost =
  typeof window !== 'undefined' &&
  /\.(workers|pages)\.dev$/i.test(window.location.hostname);

const rawApiUrl = envApiUrl || (isCloudflareHost ? 'https://campuscircle-api-gxny.onrender.com' : '');

// Origin of the backend API (empty string in local dev so Vite proxy handles /api, /uploads, /socket.io)
export const API_ORIGIN = rawApiUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '');
export const API_BASE_URL = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

/**
 * Resolve backend-served asset URLs (/uploads/...) against API_ORIGIN when hosted split-origin
 * (e.g., Cloudflare Pages frontend + Render/Koyeb backend).
 */
export function resolveAssetUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (!API_ORIGIN) return url;
  return url.startsWith('/') ? `${API_ORIGIN}${url}` : `${API_ORIGIN}/${url}`;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 35000,
  headers: {
    'Content-Type': 'application/json'
  }
});

let prewarmed = false;
export function prewarmApi() {
  if (prewarmed || !API_ORIGIN || typeof fetch === 'undefined') return;
  prewarmed = true;
  fetch(`${API_BASE_URL}/health`, { mode: 'cors', cache: 'no-store' }).catch(() => {});
}

// Request interceptor to attach JWT token (or short-lived guest preview token)
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('campuscircle_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      const guestToken = localStorage.getItem('campuscircle_guest_token');
      if (guestToken) {
        config.headers['X-Guest-Token'] = guestToken;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for cold-start retries on idempotent GETs & session expiration
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const method = String(config?.method || 'get').toLowerCase();
    const status = error?.response?.status;
    const isTransientWakeError =
      !error?.response || status === 502 || status === 503 || status === 504;

    if (
      config &&
      (method === 'get' || method === 'head') &&
      isTransientWakeError &&
      error?.code !== 'ERR_CANCELED'
    ) {
      config.__retryCount = config.__retryCount || 0;
      if (config.__retryCount < 2) {
        config.__retryCount += 1;
        const delayMs = config.__retryCount * 1500;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return api(config);
      }
    }

    if (error.response && error.response.status === 401) {
      const code = error.response?.data?.code;
      const hadToken = Boolean(localStorage.getItem('campuscircle_token'));
      if (code === 'GUEST_PREVIEW_EXPIRED' && !hadToken) {
        window.dispatchEvent(new CustomEvent('campuscircle:guest-expired'));
      } else if (hadToken && window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        localStorage.removeItem('campuscircle_token');
        localStorage.removeItem('campuscircle_user');
      }
    }
    return Promise.reject(error);
  }
);

export default api;
