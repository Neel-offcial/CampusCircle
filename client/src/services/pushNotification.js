import api from './api';

/**
 * Convert VAPID base64 string to Uint8Array for PushManager
 */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Check if the current browser environment supports Service Worker & Push Notifications
 */
export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Get current browser notification permission
 */
export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

/**
 * Register Service Worker for CampusCircle
 */
export async function registerServiceWorker() {
  if (!isPushSupported()) return null;

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/'
    });
    return registration;
  } catch (err) {
    console.error('[Push] ServiceWorker registration error:', err);
    return null;
  }
}

/**
 * Check if browser currently has an active push subscription
 */
export async function getCurrentPushSubscription() {
  if (!isPushSupported()) return null;

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    return subscription;
  } catch (err) {
    console.error('[Push] Get subscription error:', err);
    return null;
  }
}

/**
 * Subscribe current browser to push notifications
 */
export async function subscribeToPushNotifications() {
  if (!isPushSupported()) {
    throw new Error('Push notifications are not supported in this browser.');
  }

  // 1. Request user permission
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }

  // 2. Ready Service Worker
  const registration = await navigator.serviceWorker.ready;

  // 3. Get VAPID public key from backend
  const keyRes = await api.get('/notifications/vapid-public-key');
  const vapidPublicKey = keyRes.data.publicKey;
  const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

  // 4. Subscribe with PushManager
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey
  });

  // 5. Send subscription to CampusCircle backend
  await api.post('/notifications/subscribe', {
    subscription: subscription.toJSON()
  });

  return subscription;
}

/**
 * Unsubscribe current browser from push notifications
 */
export async function unsubscribeFromPushNotifications() {
  if (!isPushSupported()) return false;

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();
      await api.post('/notifications/unsubscribe', { endpoint });
      return true;
    }
    return false;
  } catch (err) {
    console.error('[Push] Unsubscribe error:', err);
    throw err;
  }
}

/**
 * Trigger immediate test notification to this user
 */
export async function sendTestPush() {
  const res = await api.post('/notifications/test-push');
  return res.data;
}

/**
 * Fetch current active alerts matching the 3 conditions:
 * - IA in 1 week
 * - Assignment due in 24h
 * - Event closing in 24h
 */
export async function fetchActiveAlerts() {
  const res = await api.get('/notifications/alerts');
  return res.data;
}
