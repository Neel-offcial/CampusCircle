import { createRequire } from 'module';
import { db } from '../db/db.js';
import { CONFIG } from '../config/index.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

// Configure VAPID details for Web Push
try {
  webpush.setVapidDetails(
    CONFIG.VAPID_SUBJECT,
    CONFIG.VAPID_PUBLIC_KEY,
    CONFIG.VAPID_PRIVATE_KEY
  );
  console.log('🔔 Web Push VAPID engine configured successfully');
} catch (err) {
  console.error('⚠️ Failed to configure VAPID details for Web Push:', err.message);
}

/**
 * Register or update a user's browser push subscription
 */
export async function subscribeUser(userId, subscription, userAgent = '') {
  if (!subscription || !subscription.endpoint) {
    throw new Error('Valid push subscription object is required.');
  }

  const existing = await db.findOne('pushSubscriptions', {
    'subscription.endpoint': subscription.endpoint
  });

  if (existing) {
    await db.updateById('pushSubscriptions', existing._id, {
      userId,
      userAgent,
      updatedAt: new Date().toISOString()
    });
    return existing;
  }

  const newSub = await db.insertOne('pushSubscriptions', {
    userId,
    subscription,
    userAgent,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  return newSub;
}

/**
 * Remove a browser push subscription by endpoint (scoped to userId when provided)
 */
export async function unsubscribeUser(endpoint, userId = null) {
  const existing = await db.findOne('pushSubscriptions', {
    'subscription.endpoint': endpoint
  });

  if (!existing) return false;
  if (userId && existing.userId !== userId) {
    return false;
  }

  await db.deleteById('pushSubscriptions', existing._id);
  return true;
}

/**
 * Check if a user has at least one active push subscription
 */
export async function isUserSubscribed(userId) {
  const sub = await db.findOne('pushSubscriptions', { userId });
  return Boolean(sub);
}

/**
 * Send push notification to a specific subscription
 */
export async function sendPushToSubscription(subRecord, payload) {
  try {
    const stringPayload = typeof payload === 'string' ? payload : JSON.stringify(payload);
    await webpush.sendNotification(subRecord.subscription, stringPayload);
    return true;
  } catch (err) {
    // 404 or 410 means the subscription has expired or unsubscribed
    if (err.statusCode === 404 || err.statusCode === 410) {
      console.log(`[Push] Removing expired subscription ${subRecord._id}`);
      await db.deleteById('pushSubscriptions', subRecord._id);
    } else {
      console.error(`[Push] Failed to send push to subscription ${subRecord._id}:`, err.message);
    }
    return false;
  }
}

/**
 * Send notification to all active devices of a user
 */
export async function sendNotificationToUser(userId, payload) {
  const subs = await db.find('pushSubscriptions', { userId });
  if (!subs || subs.length === 0) return 0;

  let successCount = 0;
  for (const sub of subs) {
    const sent = await sendPushToSubscription(sub, payload);
    if (sent) successCount++;
  }
  return successCount;
}

/**
 * Gather the 3 targeted active alerts for a user:
 * 1. IA approaching within 7 days
 * 2. Assignment due in 24 hours
 * 3. Event registration closing in 24 hours
 */
export async function getActiveAlertsForUser(userId) {
  const now = new Date();
  const alerts = [];

  // 1. IA Approaching in 1 week (<= 7 days)
  const schedules = (await db.find('examSchedules')) || [];
  for (const sched of schedules) {
    const allExams = [
      ...(sched.theoryIa || []).map(e => ({ ...e, isLab: false })),
      ...(sched.labIa || []).map(e => ({ ...e, isLab: true }))
    ];

    for (const exam of allExams) {
      if (!exam.examDate) continue;
      const examDate = new Date(`${exam.examDate}T${exam.startTime || '09:30'}:00`);
      const diffMs = examDate - now;
      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      // Exam is in the future and within 7 days
      if (diffDays >= 0 && diffDays <= 7) {
        const daysLabel = diffDays < 1 ? 'Approaching Tomorrow' : `In ${Math.ceil(diffDays)} Days`;
        alerts.push({
          id: `ia-${exam.code}-${exam.examDate}`,
          type: 'ia',
          title: `🚨 IA: ${exam.name}`,
          body: `${exam.isLab ? 'Lab' : 'Theory'} IA on ${exam.examDate} (${exam.startTime || '09:30 AM'} - Room ${exam.room || 'LE52'})`,
          time: exam.examDate,
          badge: daysLabel,
          priority: diffDays <= 2 ? 'urgent' : 'important',
          url: '/my-tab'
        });
      }
    }
  }

  // 2. Assignment Due in 24 Hours
  const userMemberships = (await db.find('memberships', { userId })) || [];
  const groupIds = new Set(userMemberships.map(m => m.groupId));
  const assignments = (await db.find('assignments')) || [];
  const completions = (await db.find('personalCompletions', { userId })) || [];
  const completedAssignmentIds = new Set(completions.map(c => c.assignmentId));

  for (const assign of assignments) {
    // Only for groups the user is a member of (or general assignments)
    if (assign.groupId && !groupIds.has(assign.groupId)) continue;
    // Skip if user already marked it completed
    if (completedAssignmentIds.has(assign._id)) continue;
    if (!assign.deadline) continue;

    const deadline = new Date(assign.deadline);
    const diffMs = deadline - now;
    const diffHours = diffMs / (1000 * 60 * 60);

    // Deadline is within 24 hours (and not past)
    if (diffHours >= 0 && diffHours <= 24) {
      const hoursLabel = diffHours < 1 ? 'Due in < 1 hr' : `Due in ${Math.ceil(diffHours)} hrs`;
      alerts.push({
        id: `assign-${assign._id}`,
        type: 'assignment',
        title: `⏳ Assignment Due Soon: ${assign.title}`,
        body: `${assign.subject} submission deadline is approaching.`,
        time: assign.deadline,
        badge: hoursLabel,
        priority: 'urgent',
        url: '/assignments'
      });
    }
  }

  // 3. Event Registration Closing in 24 Hours
  const events = (await db.find('events')) || [];
  const userRsvps = (await db.find('eventRsvps', { userId, status: 'going' })) || [];
  const goingEventIds = new Set(userRsvps.map(r => r.eventId));

  for (const evt of events) {
    // Skip if user is already going
    if (goingEventIds.has(evt._id)) continue;

    let eventDate = null;
    if (evt.registrationDeadline) {
      eventDate = new Date(evt.registrationDeadline);
    } else if (evt.date && !isNaN(Date.parse(evt.date))) {
      eventDate = new Date(evt.date);
    }

    if (eventDate) {
      const diffMs = eventDate - now;
      const diffHours = diffMs / (1000 * 60 * 60);
      if (diffHours >= 0 && diffHours <= 24) {
        alerts.push({
          id: `event-${evt._id}`,
          type: 'event',
          title: `🎟️ Event Closing Soon: ${evt.title}`,
          body: `Registration closing in ${Math.ceil(diffHours)} hours (${evt.location || 'Campus'}).`,
          time: evt.date,
          badge: 'Closing in 24h',
          priority: 'normal',
          url: '/'
        });
      }
    }
  }

  return alerts;
}

/**
 * Background Check Engine: Inspects the 3 conditions and dispatches pushes to subscribers
 */
export async function checkAndDispatchAlerts() {
  const subscriptions = (await db.find('pushSubscriptions')) || [];
  if (subscriptions.length === 0) return 0;

  const userIds = [...new Set(subscriptions.map(s => s.userId))];
  const todayKey = new Date().toISOString().slice(0, 10);
  let totalDispatched = 0;

  for (const userId of userIds) {
    const alerts = await getActiveAlertsForUser(userId);
    for (const alert of alerts) {
      const alertKey = `alert-${userId}-${alert.id}-${todayKey}`;
      const alreadySent = await db.findOne('sentAlerts', { key: alertKey });

      if (!alreadySent) {
        const payload = {
          title: alert.title,
          body: alert.body,
          url: alert.url,
          tag: alert.id,
          badge: '/favicon.ico'
        };

        const count = await sendNotificationToUser(userId, payload);
        if (count > 0) {
          totalDispatched += count;
          await db.insertOne('sentAlerts', {
            key: alertKey,
            userId,
            alertId: alert.id,
            sentAt: new Date().toISOString()
          });
        }
      }
    }
  }

  return totalDispatched;
}

/**
 * Send an immediate test push notification to a user's subscribed devices
 */
export async function sendTestNotification(userId) {
  const payload = {
    title: '🔔 CampusCircle Notification Active',
    body: 'Browser push is working! You will receive alerts for IA schedules, assignments due in 24h, and events.',
    url: '/my-tab',
    tag: 'campuscircle-test'
  };

  const count = await sendNotificationToUser(userId, payload);
  if (count === 0) {
    throw new Error('No active push subscription found for your browser. Please allow notifications first.');
  }
  return count;
}
