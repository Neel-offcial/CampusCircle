import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from '../db/db.js';
import { CONFIG } from '../config/index.js';

let analyticsWriteQueue = Promise.resolve();

function getIstDateKey(date = new Date()) {
  const istMs = date.getTime() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function normalizeTrackedPath(rawPath = '/') {
  const clean = String(rawPath || '/').split('?')[0].split('#')[0].trim().slice(0, 80);
  if (!clean || !clean.startsWith('/')) return '/';
  if (/^\/groups\/[^/]+/.test(clean)) return '/groups/:id';
  return clean;
}

function hashVisitorToken(rawVisitorId, req) {
  const seed = String(rawVisitorId || '').trim().slice(0, 128) || `${req.ip || 'unknown'}:${req.headers['user-agent'] || ''}`;
  return crypto
    .createHmac('sha256', CONFIG.JWT_SECRET)
    .update(`cc-visit-v1:${seed}`)
    .digest('hex')
    .slice(0, 24);
}

function extractVerifiedUserId(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(auth.slice(7).trim(), CONFIG.JWT_SECRET);
    return decoded?.id ? String(decoded.id) : null;
  } catch {
    return null;
  }
}

/**
 * Public non-blocking analytics endpoint to record page visits for guests and signed-in users.
 * Stores one compact summary row per IST calendar day in site_analytics (zero raw IPs persisted).
 */
export async function trackVisit(req, res) {
  const ua = String(req.headers['user-agent'] || '');
  if (/bot|crawler|spider|uptime|healthcheck|curl/i.test(ua)) {
    return res.status(204).end();
  }

  const dateKey = getIstDateKey();
  const pathKey = normalizeTrackedPath(req.body?.path);
  const visitorHash = hashVisitorToken(req.body?.visitorId, req);
  const userId = extractVerifiedUserId(req);

  res.status(202).json({ tracked: true });

  analyticsWriteQueue = analyticsWriteQueue
    .then(async () => {
      let dayDoc = await db.findOne('siteAnalytics', { dateKey });
      if (!dayDoc) {
        dayDoc = await db.insertOne('siteAnalytics', {
          dateKey,
          pageViews: 0,
          guestViews: 0,
          authViews: 0,
          visitorHashes: [],
          guestHashes: [],
          userIds: [],
          paths: {},
          createdAt: new Date().toISOString()
        });
      }

      const visitors = new Set(Array.isArray(dayDoc.visitorHashes) ? dayDoc.visitorHashes : []);
      const guests = new Set(Array.isArray(dayDoc.guestHashes) ? dayDoc.guestHashes : []);
      const users = new Set(Array.isArray(dayDoc.userIds) ? dayDoc.userIds : []);
      const paths = { ...(dayDoc.paths || {}) };

      visitors.add(visitorHash);
      if (userId) {
        users.add(userId);
      } else {
        guests.add(visitorHash);
      }
      paths[pathKey] = (Number(paths[pathKey]) || 0) + 1;

      await db.updateById('siteAnalytics', dayDoc._id, {
        pageViews: (Number(dayDoc.pageViews) || 0) + 1,
        guestViews: (Number(dayDoc.guestViews) || 0) + (userId ? 0 : 1),
        authViews: (Number(dayDoc.authViews) || 0) + (userId ? 1 : 0),
        visitorHashes: [...visitors].slice(-10000),
        guestHashes: [...guests].slice(-10000),
        userIds: [...users].slice(-5000),
        paths,
        updatedAt: new Date().toISOString()
      });
    })
    .catch((err) => {
      console.warn('[Analytics] Track error:', err.message);
    });
}

/**
 * Super Admin Only: aggregate daily/weekly/all-time traffic & user adoption stats
 */
export async function getAdminAnalytics(req, res) {
  try {
    const [dailyDocs, users, attendance, gpaProfiles, confessions, events, rsvps, pushSubs] =
      await Promise.all([
        db.find('siteAnalytics', {}),
        db.find('users', {}),
        db.find('attendanceRecords', {}),
        db.find('gpaProfiles', {}),
        db.countDocuments('confessions'),
        db.countDocuments('events'),
        db.countDocuments('eventRsvps'),
        db.countDocuments('pushSubscriptions')
      ]);

    const todayKey = getIstDateKey();
    const sortedDays = [...dailyDocs].sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey)));
    const todayDoc = sortedDays.find((d) => d.dateKey === todayKey) || null;

    const last7Keys = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      last7Keys.push(getIstDateKey(d));
    }
    const dayByKey = new Map(sortedDays.map((d) => [d.dateKey, d]));

    const weekVisitors = new Set();
    const weekUsers = new Set();
    let weekViews = 0;

    const dailySeries = last7Keys.map((k) => {
      const doc = dayByKey.get(k);
      const visitors = Array.isArray(doc?.visitorHashes) ? doc.visitorHashes : [];
      const uIds = Array.isArray(doc?.userIds) ? doc.userIds : [];
      const guests = Array.isArray(doc?.guestHashes) ? doc.guestHashes : [];
      visitors.forEach((h) => weekVisitors.add(h));
      uIds.forEach((u) => weekUsers.add(u));
      const pv = Number(doc?.pageViews) || 0;
      weekViews += pv;
      return {
        dateKey: k,
        uniqueVisitors: visitors.length,
        signedInUsers: uIds.length,
        guestVisitors: guests.length,
        pageViews: pv
      };
    });

    const allVisitors = new Set();
    const allPathCounts = {};
    let totalViews = 0;
    for (const doc of sortedDays) {
      totalViews += Number(doc.pageViews) || 0;
      for (const h of doc.visitorHashes || []) allVisitors.add(h);
      for (const [p, cnt] of Object.entries(doc.paths || {})) {
        allPathCounts[p] = (allPathCounts[p] || 0) + (Number(cnt) || 0);
      }
    }

    const topPaths = Object.entries(allPathCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([path, views]) => ({ path, views }));

    const recentUsers = [...users]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 20)
      .map((u) => ({
        _id: u._id,
        fullName: u.fullName || '',
        username: u.username,
        role: u.role || 'student',
        department: u.department || '',
        semester: u.semester || '',
        section: u.section || '',
        isVerified: Boolean(u.isVerified),
        createdAt: u.createdAt || null
      }));

    res.json({
      today: {
        dateKey: todayKey,
        uniqueVisitors: Array.isArray(todayDoc?.visitorHashes) ? todayDoc.visitorHashes.length : 0,
        signedInUsers: Array.isArray(todayDoc?.userIds) ? todayDoc.userIds.length : 0,
        guestVisitors: Array.isArray(todayDoc?.guestHashes) ? todayDoc.guestHashes.length : 0,
        pageViews: Number(todayDoc?.pageViews) || 0
      },
      last7Days: {
        uniqueVisitors: weekVisitors.size,
        signedInUsers: weekUsers.size,
        pageViews: weekViews,
        daily: dailySeries
      },
      allTime: {
        uniqueVisitors: allVisitors.size,
        pageViews: totalViews,
        trackingSince: sortedDays[0]?.dateKey || todayKey
      },
      topPaths,
      platform: {
        totalUsers: users.length,
        verifiedUsers: users.filter((u) => u.isVerified).length,
        portalSyncs: attendance.length,
        gpaProfiles: gpaProfiles.length,
        confessions,
        events,
        eventRsvps: rsvps,
        pushSubscribers: pushSubs
      },
      recentUsers
    });
  } catch (err) {
    console.error('[Analytics] Admin summary error:', err);
    res.status(500).json({ message: 'Failed to load site analytics.' });
  }
}
