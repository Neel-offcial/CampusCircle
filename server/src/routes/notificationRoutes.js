import express from 'express';
import {
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  getStatus,
  getAlerts,
  markNotificationRead,
  markAllNotificationsRead,
  testPush,
  triggerAlertCheck
} from '../controllers/notificationController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

// Public route to fetch VAPID public key
router.get('/vapid-public-key', getVapidPublicKey);

// Authenticated routes
router.use(authenticate);
router.get('/status', getStatus);
router.get('/alerts', getAlerts);
router.post('/read-all', markAllNotificationsRead);
router.post('/:notificationId/read', markNotificationRead);
router.post('/subscribe', subscribe);
router.post('/unsubscribe', unsubscribe);
router.post('/test-push', testPush);
router.post('/check-alerts', requireAdmin, triggerAlertCheck);

export default router;
