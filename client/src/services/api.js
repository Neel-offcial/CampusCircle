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
  headers: {
    'Content-Type': 'application/json'
  }
});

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

// Response interceptor for session expiration
api.interceptors.response.use(
  (response) => response,
  (error) => {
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
