import { CONFIG } from '../config/index.js';
import {
  subscribeUser,
  unsubscribeUser,
  isUserSubscribed,
  getActiveAlertsForUser,
  sendTestNotification,
  checkAndDispatchAlerts
} from '../services/pushNotificationService.js';

export function getVapidPublicKey(req, res) {
  res.json({
    publicKey: CONFIG.VAPID_PUBLIC_KEY
  });
}

export async function subscribe(req, res) {
  try {
    const { subscription } = req.body;
    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ message: 'Valid push subscription object is required.' });
    }

    const userAgent = req.headers['user-agent'] || '';
    const record = await subscribeUser(req.user._id, subscription, userAgent);

    res.status(201).json({
      message: 'Browser push notifications successfully enabled on this device.',
      subscription: record
    });
  } catch (err) {
    console.error('[NotificationController] subscribe error:', err);
    res.status(500).json({ message: err.message || 'Failed to subscribe to push notifications.' });
  }
}

export async function unsubscribe(req, res) {
  try {
    const { endpoint } = req.body;
    if (!endpoint) {
      return res.status(400).json({ message: 'Endpoint is required to unsubscribe.' });
    }

    const removed = await unsubscribeUser(endpoint, req.user._id);
    if (!removed) {
      return res.status(404).json({ message: 'No matching push subscription found for your account.' });
    }
    res.json({ message: 'Push notifications disabled for this device.' });
  } catch (err) {
    console.error('[NotificationController] unsubscribe error:', err);
    res.status(500).json({ message: 'Failed to unsubscribe.' });
  }
}

export async function getStatus(req, res) {
  try {
    const subscribed = await isUserSubscribed(req.user._id);
    res.json({ isSubscribed: subscribed });
  } catch (err) {
    console.error('[NotificationController] getStatus error:', err);
    res.status(500).json({ message: 'Failed to check subscription status.' });
  }
}

export async function getAlerts(req, res) {
  try {
    const alerts = await getActiveAlertsForUser(req.user._id);
    res.json({ alerts, count: alerts.length });
  } catch (err) {
    console.error('[NotificationController] getAlerts error:', err);
    res.status(500).json({ message: 'Failed to load active alerts.' });
  }
}

export async function testPush(req, res) {
  try {
    const sentCount = await sendTestNotification(req.user._id);
    res.json({
      message: `Test notification sent successfully to ${sentCount} device(s)! Check your screen.`,
      devicesReached: sentCount
    });
  } catch (err) {
    console.error('[NotificationController] testPush error:', err);
    res.status(400).json({ message: err.message || 'Failed to send test push notification.' });
  }
}

export async function triggerAlertCheck(req, res) {
  try {
    const totalDispatched = await checkAndDispatchAlerts();
    res.json({
      message: `Alert scan complete. ${totalDispatched} push notification(s) dispatched.`,
      dispatched: totalDispatched
    });
  } catch (err) {
    console.error('[NotificationController] triggerAlertCheck error:', err);
    res.status(500).json({ message: 'Failed to run alert check.' });
  }
}
