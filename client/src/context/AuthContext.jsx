import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

const GUEST_TOKEN_KEY = 'campuscircle_guest_token';

function readStoredGuestExpiresAt(token) {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload?.expiresAt === 'number' ? payload.expiresAt : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('campuscircle_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('campuscircle_token'));
  const [loading, setLoading] = useState(() => !(localStorage.getItem('campuscircle_token') && localStorage.getItem('campuscircle_user')));
  const [tourRunOpen, setTourRunOpen] = useState(false);

  const initialGuestExp = !localStorage.getItem('campuscircle_token')
    ? readStoredGuestExpiresAt(localStorage.getItem(GUEST_TOKEN_KEY))
    : null;

  // Server-backed 15-second guest preview state
  const [guestExpiresAt, setGuestExpiresAt] = useState(initialGuestExp);
  const [guestRemainingSeconds, setGuestRemainingSeconds] = useState(() =>
    initialGuestExp ? Math.max(0, Math.ceil((initialGuestExp - Date.now()) / 1000)) : 15
  );
  const [guestExpired, setGuestExpired] = useState(() =>
    Boolean(initialGuestExp && Date.now() >= initialGuestExp)
  );
  const [guestSessionReady, setGuestSessionReady] = useState(() =>
    Boolean(localStorage.getItem('campuscircle_token') || initialGuestExp)
  );
  const [authGateOpen, setAuthGateOpen] = useState(() =>
    Boolean(!localStorage.getItem('campuscircle_token') && initialGuestExp && Date.now() >= initialGuestExp)
  );
  const [authGateReason, setAuthGateReason] = useState('');

  useEffect(() => {
    let active = true;
    async function verifyUserOrGuest() {
      if (token) {
        try {
          const res = await api.get('/auth/me');
          if (!active) return;
          setUser(res.data.user);
          localStorage.setItem('campuscircle_user', JSON.stringify(res.data.user));
          setGuestExpired(false);
          setAuthGateOpen(false);
          setGuestSessionReady(true);
        } catch (err) {
          console.error('Session expired or invalid:', err);
          logout();
        }
        if (active) setLoading(false);
        return;
      }

      // Start or resume server-signed 15s guest preview (never resets on refresh)
      try {
        const storedGuest = localStorage.getItem(GUEST_TOKEN_KEY);
        const res = await api.post(
          '/auth/guest-session',
          {},
          { headers: storedGuest ? { 'X-Guest-Token': storedGuest } : {} }
        );
        if (!active) return;
        const { guestToken, expiresAt, remainingMs, expired } = res.data;
        if (guestToken) {
          localStorage.setItem(GUEST_TOKEN_KEY, guestToken);
        }
        setGuestExpiresAt(expiresAt);
        setGuestRemainingSeconds(Math.ceil((remainingMs || 0) / 1000));
        if (expired || remainingMs <= 0) {
          setGuestExpired(true);
          setAuthGateOpen(true);
        } else {
          setGuestExpired(false);
        }
      } catch {
        if (!active) return;
        const fallbackExp = Date.now() + 15000;
        setGuestExpiresAt(fallbackExp);
        setGuestRemainingSeconds(15);
      } finally {
        if (active) {
          setGuestSessionReady(true);
          setLoading(false);
        }
      }
    }
    verifyUserOrGuest();
    return () => {
      active = false;
    };
  }, [token]);

  // Live 15s countdown synchronized to server-signed expiresAt
  useEffect(() => {
    if (token || !guestExpiresAt) return;
    const tick = () => {
      const remMs = Math.max(0, guestExpiresAt - Date.now());
      setGuestRemainingSeconds(Math.ceil(remMs / 1000));
      if (remMs <= 0) {
        setGuestExpired(true);
        setAuthGateOpen(true);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [token, guestExpiresAt]);

  // Lock immediately if backend reports GUEST_PREVIEW_EXPIRED
  useEffect(() => {
    const onGuestExpired = () => {
      if (!localStorage.getItem('campuscircle_token')) {
        setGuestRemainingSeconds(0);
        setGuestExpired(true);
        setAuthGateOpen(true);
      }
    };
    window.addEventListener('campuscircle:guest-expired', onGuestExpired);
    return () => window.removeEventListener('campuscircle:guest-expired', onGuestExpired);
  }, []);

  const clearGuestStateOnAuth = () => {
    localStorage.removeItem(GUEST_TOKEN_KEY);
    setGuestExpiresAt(null);
    setGuestExpired(false);
    setAuthGateOpen(false);
    setAuthGateReason('');
    setGuestSessionReady(true);
  };

  const login = async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    const { token: newToken, user: newUser } = res.data;
    localStorage.setItem('campuscircle_token', newToken);
    localStorage.setItem('campuscircle_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    clearGuestStateOnAuth();
    return newUser;
  };

  const register = async (userData) => {
    const res = await api.post('/auth/register/complete', userData);
    const { token: newToken, user: newUser } = res.data;
    localStorage.setItem('campuscircle_token', newToken);
    localStorage.setItem('campuscircle_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    clearGuestStateOnAuth();
    return newUser;
  };

  const initiateRegister = async (userData) => {
    const res = await api.post('/auth/register/initiate', userData);
    return res.data;
  };

  const completeRegister = async (otpData) => {
    const res = await api.post('/auth/register/complete', otpData);
    const { token: newToken, user: newUser } = res.data;
    localStorage.setItem('campuscircle_token', newToken);
    localStorage.setItem('campuscircle_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    clearGuestStateOnAuth();
    return newUser;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('campuscircle_token');
    localStorage.removeItem('campuscircle_user');
    try {
      sessionStorage.removeItem('campuscircle_cache_feed_v1');
      sessionStorage.removeItem('campuscircle_cache_dashboard_v1');
    } catch {
      // ignore storage errors
    }
  };

  const requireAuthForAction = (reason = 'Sign in or register to interact with CampusCircle.') => {
    if (Boolean(token && user)) return true;
    setAuthGateReason(reason);
    setAuthGateOpen(true);
    return false;
  };

  const closeAuthGate = () => {
    if (guestExpired) return; // Non-dismissible after 15s preview expires
    setAuthGateOpen(false);
    setAuthGateReason('');
  };

  const updateProfile = async (updatedFields) => {
    const res = await api.put('/auth/profile', updatedFields);
    setUser(res.data.user);
    localStorage.setItem('campuscircle_user', JSON.stringify(res.data.user));
    return res.data.user;
  };

  const sendEduOtp = async (email) => {
    const res = await api.post('/auth/edu/send-otp', { email });
    return res.data;
  };

  const verifyEduOtp = async (otp) => {
    const res = await api.post('/auth/edu/verify-otp', { otp });
    setUser(res.data.user);
    localStorage.setItem('campuscircle_user', JSON.stringify(res.data.user));
    return res.data;
  };

  const updateOnboarding = async (payload) => {
    const res = await api.put('/auth/onboarding', payload);
    if (res.data?.user) {
      setUser(res.data.user);
      localStorage.setItem('campuscircle_user', JSON.stringify(res.data.user));
    }
    return res.data;
  };

  const replayTour = () => {
    setTourRunOpen(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        isVerified: Boolean(user?.isVerified),
        guestRemainingSeconds,
        guestExpired,
        guestSessionReady,
        authGateOpen,
        authGateReason,
        requireAuthForAction,
        openAuthModal: (reason = '') => {
          setAuthGateReason(reason);
          setAuthGateOpen(true);
        },
        closeAuthGate,
        login,
        register,
        initiateRegister,
        completeRegister,
        logout,
        updateProfile,
        updateOnboarding,
        tourRunOpen,
        setTourRunOpen,
        replayTour,
        sendEduOtp,
        verifyEduOtp
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
