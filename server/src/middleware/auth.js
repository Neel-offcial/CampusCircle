import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/index.js';
import { db } from '../db/db.js';

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required. No token provided.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, CONFIG.JWT_SECRET);
    const user = await db.findById('users', decoded.userId);

    if (!user) {
      return res.status(401).json({ message: 'Invalid token. User no longer exists.' });
    }

    // Attach user (without password hash)
    const { passwordHash, ...safeUser } = user;
    req.user = safeUser;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Token is invalid or expired.' });
  }
}

/**
 * Allows either a fully authenticated user OR an unexpired 15-second signed guest preview token.
 * Strictly for public read-only preview endpoints (posts, events, marketplace listings).
 */
export async function authenticateReadPreview(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, CONFIG.JWT_SECRET);
      const user = await db.findById('users', decoded.userId);
      if (!user) {
        return res.status(401).json({ message: 'Invalid token. User no longer exists.' });
      }
      const { passwordHash, ...safeUser } = user;
      req.user = safeUser;
      req.isGuest = false;
      return next();
    } catch (err) {
      return res.status(401).json({ message: 'Token is invalid or expired.' });
    }
  }

  const guestToken =
    req.headers['x-guest-token'] ||
    (req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith('campuscircle_guest='))
      ?.split('=')[1];

  if (!guestToken) {
    return res.status(401).json({
      code: 'AUTH_REQUIRED',
      message: 'Authentication required to access CampusCircle.'
    });
  }

  try {
    const decoded = jwt.verify(decodeURIComponent(guestToken), CONFIG.JWT_SECRET);
    if (decoded.type !== 'guest') {
      return res.status(401).json({ code: 'AUTH_REQUIRED', message: 'Invalid preview session.' });
    }
    if (Date.now() > Number(decoded.expiresAt || 0)) {
      return res.status(401).json({
        code: 'GUEST_PREVIEW_EXPIRED',
        message: 'Your 15-second guest preview has ended. Please sign in or register to continue.'
      });
    }
    req.isGuest = true;
    req.guest = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      code: 'GUEST_PREVIEW_EXPIRED',
      message: 'Guest preview session expired. Please sign in or register.'
    });
  }
}

export function requireVerified(req, res, next) {
  if (!req.user || !req.user.isVerified) {
    return res.status(403).json({
      message: 'Access restricted. Please verify your college email to unlock this feature.',
      requiresVerification: true
    });
  }
  next();
}

export async function requireGroupMember(req, res, next) {
  const groupId = req.params.groupId || req.body.groupId || req.query.groupId;
  if (!groupId) {
    return res.status(400).json({ message: 'Group ID is required.' });
  }

  const membership = await db.findOne('memberships', {
    groupId,
    userId: req.user._id
  });

  if (!membership) {
    return res.status(403).json({ message: 'You are not a member of this group.' });
  }

  req.membership = membership;
  next();
}

export async function requireGroupAdmin(req, res, next) {
  const groupId = req.params.groupId || req.body.groupId || req.query.groupId;
  if (!groupId) {
    return res.status(400).json({ message: 'Group ID is required.' });
  }

  const membership = await db.findOne('memberships', {
    groupId,
    userId: req.user._id
  });

  if (!membership || membership.role !== 'admin') {
    return res.status(403).json({ message: 'Group Administrator privileges required.' });
  }

  req.membership = membership;
  next();
}

const ADMIN_USERNAMES = new Set(['neel_dev', 'neel', 'neel_cse22']);

export function isSuperAdmin(user) {
  if (!user) return false;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const matchesAdminEmail = Boolean(adminEmail && user.email?.toLowerCase() === adminEmail);
  return user.role === 'admin' || ADMIN_USERNAMES.has(user.username) || matchesAdminEmail;
}

/**
 * Super Administrator Check (Neel / Platform Admin)
 */
export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  if (isSuperAdmin(req.user)) {
    req.user.role = 'admin';
    return next();
  }
  return res.status(403).json({ message: 'Super Administrator privileges required.' });
}

/**
 * Class Representative (CR) or Administrator Check
 */
export function requireCR(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  if (req.user.role === 'cr' || isSuperAdmin(req.user)) {
    return next();
  }
  return res.status(403).json({ message: 'Class Representative (CR) or Administrator access required.' });
}
