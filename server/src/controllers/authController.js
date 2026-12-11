import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/db.js';
import { CONFIG } from '../config/index.js';
import { hashEmail, hashPassword, comparePassword, generateOtp } from '../utils/crypto.js';
import { sendRegistrationOtp, sendPasswordResetOtp } from '../services/emailService.js';

// Temporary store for registrations awaiting OTP
// Key: email -> { username, password, fullName, email, department, semester, section, batch, otp, expiresAt }
const pendingRegistrations = new Map();

// Temporary store for existing users doing one-time OTP
const pendingOtps = new Map();

// Temporary store for Forgot Password OTP resets
// Key: userId -> { userId, email, otp, attempts, expiresAt }
const pendingPasswordResets = new Map();

async function findUserByIdentifier(identifier) {
  const clean = String(identifier || '').trim().toLowerCase();
  if (!clean) return null;
  if (clean.includes('@')) {
    return (await db.findOne('users', { email: clean })) || (await db.findOne('users', { username: clean }));
  }
  return (await db.findOne('users', { username: clean })) || (await db.findOne('users', { email: clean }));
}

/**
 * Step 1 of Registration: Validate details & send OTP to @atria.edu
 */
export async function initiateRegistration(req, res) {
  try {
    const { username, password, fullName, email, department, semester, section, batch } = req.body;

    if (!username || !password || !fullName || !email) {
      return res.status(400).json({ message: 'Full name, username, password, and @atria.edu email are required.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    // Institutional / Email Validation
    const isAtriaEmail = cleanEmail.endsWith('@atria.edu') || cleanEmail.endsWith('@atriadigitalcampus.com');
    const allowAny = process.env.ALLOW_ANY_EMAIL === 'true' || process.env.NODE_ENV !== 'production';

    if (!isAtriaEmail && !allowAny) {
      return res.status(400).json({
        message: 'Registration is restricted strictly to official Atria Institute of Technology student emails ending with @atria.edu'
      });
    }

    // Check if username taken
    const existingUser = await db.findOne('users', { username: cleanUsername });
    if (existingUser) {
      return res.status(400).json({ message: 'Username is already taken. Please choose another.' });
    }

    // Check if email already registered
    const existingEmail = await db.findOne('users', { email: cleanEmail });
    if (existingEmail) {
      return res.status(400).json({ message: 'An account is already registered with this email. Please log in.' });
    }

    const otp = generateOtp();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    pendingRegistrations.set(cleanEmail, {
      username: cleanUsername,
      password,
      fullName: fullName.trim(),
      email: cleanEmail,
      department: department || 'Computer Science and Engineering',
      semester: semester || 'V',
      section: section || 'C',
      batch: batch || 'B1',
      otp,
      expiresAt
    });

    // Send email via configured provider (HTTPS API or SMTP)
    const emailRes = await sendRegistrationOtp(cleanEmail, otp, fullName);
    if (!emailRes.delivered) {
      pendingRegistrations.delete(cleanEmail);
      return res.status(503).json({
        message: 'Unable to send OTP email right now (server email delivery failed). Please try again shortly or notify the administrator.',
        deliveryMode: emailRes.mode || 'failed',
        reason: emailRes.error || undefined
      });
    }

    res.json({
      message: `Verification code delivered to ${cleanEmail}. Please check your inbox (and spam folder).`,
      previewUrl: emailRes.mode === 'ethereal' ? (emailRes.previewUrl || null) : null,
      deliveryMode: emailRes.mode || 'smtp',
      email: cleanEmail
    });
  } catch (err) {
    console.error('[Auth] Initiate Registration error:', err);
    res.status(500).json({ message: 'Failed to initiate registration.' });
  }
}

/**
 * Step 2 of Registration: Verify OTP & create verified account
 */
export async function completeRegistration(req, res) {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and 6-digit OTP code are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const pending = pendingRegistrations.get(cleanEmail);

    if (!pending) {
      return res.status(400).json({ message: 'No pending registration found for this email. Please sign up again.' });
    }

    if (Date.now() > pending.expiresAt) {
      pendingRegistrations.delete(cleanEmail);
      return res.status(400).json({ message: 'Verification code expired. Please request a new code.' });
    }

    if (pending.otp !== otp.trim()) {
      return res.status(400).json({ message: 'Incorrect verification code. Please check your email and try again.' });
    }

    // Hash password and create verified user
    const passwordHash = await hashPassword(pending.password);
    const emailHash = hashEmail(cleanEmail);

    const user = await db.insertOne('users', {
      username: pending.username,
      passwordHash,
      fullName: pending.fullName,
      email: cleanEmail, // Kept strictly for assignment deadline alerts
      emailHash,
      department: pending.department,
      semester: pending.semester,
      section: pending.section,
      batch: pending.batch,
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(pending.fullName)}&backgroundColor=4f46e5`,
      isVerified: true,
      emailAlerts: true,
      role: 'student',
      crApplicationStatus: 'none',
      bio: `5th Sem ${pending.department.split(' ')[0]} Student @ Atria`
    });

    // Remove from pending registrations
    pendingRegistrations.delete(cleanEmail);

    const token = jwt.sign({ userId: user._id }, CONFIG.JWT_SECRET, { expiresIn: CONFIG.JWT_EXPIRES_IN });
    const { passwordHash: _, ...safeUser } = user;

    res.status(201).json({
      message: 'Registration verified and account created successfully!',
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('[Auth] Complete Registration error:', err);
    res.status(500).json({ message: 'Failed to complete registration.' });
  }
}

/**
 * Standard login (accepts username or verified email)
 */
export async function login(req, res) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Username/email and password are required.' });
    }

    const user = await findUserByIdentifier(username);
    if (!user) {
      return res.status(400).json({ message: 'Invalid username or password.' });
    }

    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid username or password.' });
    }

    const token = jwt.sign({ userId: user._id }, CONFIG.JWT_SECRET, { expiresIn: CONFIG.JWT_EXPIRES_IN });
    const { passwordHash: _, ...safeUser } = user;

    res.json({
      message: 'Login successful!',
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    res.status(500).json({ message: 'Server error during login.' });
  }
}

/**
 * Forgot Password Step 1: Send 6-digit OTP to registered user email
 */
export async function initiateForgotPassword(req, res) {
  try {
    const rawIdentifier = req.body.identifier || req.body.email || req.body.username || '';
    const cleanIdentifier = String(rawIdentifier).trim().toLowerCase();

    if (!cleanIdentifier) {
      return res.status(400).json({ message: 'Please enter your username or registered email address.' });
    }

    const user = await findUserByIdentifier(cleanIdentifier);
    let previewUrl = null;
    let deliveryMode = 'console';

    if (user?.email) {
      const recipientEmail = user.email.trim().toLowerCase();
      const otp = generateOtp();
      pendingPasswordResets.set(user._id, {
        userId: user._id,
        email: recipientEmail,
        otp,
        attempts: 0,
        expiresAt: Date.now() + 10 * 60 * 1000
      });

      const emailRes = await sendPasswordResetOtp(recipientEmail, otp, user.fullName || user.username);
      previewUrl = emailRes.mode === 'ethereal' ? (emailRes.previewUrl || null) : null;
      deliveryMode = emailRes.mode || 'console';
    }

    res.json({
      message: 'If an account with a registered email matches, a 6-digit password reset code has been sent.',
      ...(previewUrl ? { previewUrl } : {}),
      deliveryMode
    });
  } catch (err) {
    console.error('[Auth] Initiate Forgot Password error:', err);
    res.status(500).json({ message: 'Failed to process password reset request.' });
  }
}

/**
 * Forgot Password Step 2: Verify 6-digit OTP and set a new password
 */
export async function resetPasswordWithOtp(req, res) {
  try {
    const rawIdentifier = req.body.identifier || req.body.email || req.body.username || '';
    const otp = String(req.body.otp || '').trim();
    const newPassword = String(req.body.newPassword || '');

    if (!rawIdentifier.trim() || !otp || !newPassword) {
      return res.status(400).json({ message: 'Username/email, 6-digit OTP code, and new password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long.' });
    }

    const user = await findUserByIdentifier(rawIdentifier);
    const pending = user ? pendingPasswordResets.get(user._id) : null;

    if (!user || !pending) {
      return res.status(400).json({ message: 'No active password reset request found. Please request a new code.' });
    }

    if (Date.now() > pending.expiresAt) {
      pendingPasswordResets.delete(user._id);
      return res.status(400).json({ message: 'Reset code expired. Please request a new code.' });
    }

    if (pending.otp !== otp) {
      pending.attempts += 1;
      if (pending.attempts >= 5) {
        pendingPasswordResets.delete(user._id);
        return res.status(429).json({ message: 'Too many invalid reset attempts. Please request a new code.' });
      }
      return res.status(400).json({ message: 'Incorrect reset code. Please check your email and try again.' });
    }

    const passwordHash = await hashPassword(newPassword);
    await db.updateById('users', user._id, { passwordHash });
    pendingPasswordResets.delete(user._id);

    res.json({
      message: 'Password reset successful! You can now sign in with your new password.'
    });
  } catch (err) {
    console.error('[Auth] Reset Password error:', err);
    res.status(500).json({ message: 'Failed to reset password.' });
  }
}

/**
 * Authenticated Change Password for signed-in users
 */
export async function changePassword(req, res) {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long.' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'New password must be different from your current password.' });
    }

    const user = await db.findById('users', req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    const isMatch = await comparePassword(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    const passwordHash = await hashPassword(newPassword);
    await db.updateById('users', req.user._id, { passwordHash });

    res.json({
      message: 'Password changed successfully!'
    });
  } catch (err) {
    console.error('[Auth] Change Password error:', err);
    res.status(500).json({ message: 'Failed to change password.' });
  }
}

/**
 * Existing user email verification OTP
 */
export async function sendEduOtp(req, res) {
  try {
    const { email } = req.body;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ message: 'Please provide a valid college email address.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const isAtriaEmail = cleanEmail.endsWith('@atria.edu') || cleanEmail.endsWith('@atriadigitalcampus.com');
    const allowAny = process.env.ALLOW_ANY_EMAIL === 'true' || process.env.NODE_ENV !== 'production';

    if (!isAtriaEmail && !allowAny) {
      return res.status(400).json({
        message: 'Only official student emails ending with @atria.edu are permitted.'
      });
    }

    const otp = generateOtp();
    const expiresAt = Date.now() + 10 * 60 * 1000;

    pendingOtps.set(req.user._id, {
      otp,
      email: cleanEmail,
      emailHash: hashEmail(cleanEmail),
      expiresAt
    });

    const emailRes = await sendRegistrationOtp(cleanEmail, otp, req.user.fullName);
    if (!emailRes.delivered) {
      pendingOtps.delete(req.user._id);
      return res.status(503).json({
        message: 'Unable to send verification code right now (server email delivery failed). Please try again shortly.',
        deliveryMode: emailRes.mode || 'failed',
        reason: emailRes.error || undefined
      });
    }

    res.json({
      message: `Verification code sent to ${cleanEmail}. Please check your inbox.`,
      previewUrl: emailRes.mode === 'ethereal' ? (emailRes.previewUrl || null) : null,
      deliveryMode: emailRes.mode || 'smtp',
      expiresInMinutes: 10
    });
  } catch (err) {
    console.error('[Auth] Send OTP error:', err);
    res.status(500).json({ message: 'Failed to generate verification code.' });
  }
}

export async function verifyEduOtp(req, res) {
  try {
    const { otp } = req.body;
    if (!otp) return res.status(400).json({ message: 'OTP is required.' });

    const pending = pendingOtps.get(req.user._id);
    if (!pending) return res.status(400).json({ message: 'No pending verification found.' });

    if (Date.now() > pending.expiresAt) {
      pendingOtps.delete(req.user._id);
      return res.status(400).json({ message: 'Code expired. Request a new one.' });
    }

    if (pending.otp !== otp.trim()) {
      return res.status(400).json({ message: 'Incorrect verification code.' });
    }

    const updated = await db.updateById('users', req.user._id, {
      isVerified: true,
      email: pending.email,
      emailHash: pending.emailHash
    });

    pendingOtps.delete(req.user._id);
    const { passwordHash: _, ...safeUser } = updated;

    res.json({
      message: 'College student status verified successfully!',
      user: safeUser
    });
  } catch (err) {
    console.error('[Auth] Verify OTP error:', err);
    res.status(500).json({ message: 'Verification failed.' });
  }
}

export async function getMe(req, res) {
  const user = await db.findById('users', req.user._id);
  if (!user) return res.status(404).json({ message: 'User not found.' });
  const { passwordHash: _, ...safeUser } = user;
  res.json({ user: safeUser });
}

export async function updateProfile(req, res) {
  try {
    const { username, fullName, bio, department, semester, section, batch, emailAlerts, avatarUrl } = req.body;
    const update = {};

    if (username !== undefined) {
      const cleanUsername = String(username).trim().toLowerCase().replace(/^@+/, '');
      if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) {
        return res.status(400).json({
          message: 'Username must be 3-24 characters using only letters, numbers, underscores (_) or dots (.).'
        });
      }
      const existingUser = await db.findOne('users', { username: cleanUsername });
      if (existingUser && existingUser._id !== req.user._id) {
        return res.status(400).json({ message: 'That username is already taken. Please choose another.' });
      }
      update.username = cleanUsername;
    }

    if (fullName) update.fullName = fullName.trim();
    if (bio !== undefined) update.bio = bio.trim();
    if (department) update.department = department.trim();
    if (semester) update.semester = semester.trim();
    if (section) update.section = section.trim();
    if (batch) update.batch = batch.trim();
    if (emailAlerts !== undefined) update.emailAlerts = Boolean(emailAlerts);
    if (avatarUrl) update.avatarUrl = avatarUrl.trim();

    const updated = await db.updateById('users', req.user._id, update);

    // Keep user's posts and stories in sync with their updated username
    if (update.username) {
      const userPosts = await db.find('feedPosts', { creatorId: req.user._id });
      for (const p of userPosts) {
        await db.updateById('feedPosts', p._id, {
          creatorAlias: update.username,
          creatorUsername: update.username,
          ...(update.avatarUrl ? { creatorAvatar: update.avatarUrl } : {})
        });
      }
      const userPulses = await db.find('pulses', { creatorId: req.user._id });
      for (const s of userPulses) {
        await db.updateById('pulses', s._id, {
          creatorAlias: update.username,
          creatorUsername: update.username
        });
      }
    }

    const { passwordHash: _, ...safeUser } = updated;

    res.json({
      message: 'Profile updated successfully!',
      user: safeUser
    });
  } catch (err) {
    console.error('[Auth] Update profile error:', err);
    res.status(500).json({ message: 'Failed to update profile.' });
  }
}

export async function updateOnboarding(req, res) {
  try {
    const user = await db.findById('users', req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const current = user.onboarding || {};
    const {
      welcomeSeen,
      tourCompleted,
      tourSkipped,
      dismissedHintId,
      dismissedHints
    } = req.body || {};

    const nextHints = {
      ...(current.dismissedHints || {}),
      ...(dismissedHints && typeof dismissedHints === 'object' ? dismissedHints : {}),
      ...(dismissedHintId ? { [String(dismissedHintId)]: true } : {})
    };

    const nextOnboarding = {
      ...current,
      ...(welcomeSeen !== undefined ? { welcomeSeen: Boolean(welcomeSeen) } : {}),
      ...(tourCompleted !== undefined ? { tourCompleted: Boolean(tourCompleted) } : {}),
      ...(tourSkipped !== undefined ? { tourSkipped: Boolean(tourSkipped) } : {}),
      dismissedHints: nextHints,
      updatedAt: new Date().toISOString()
    };

    const updated = await db.updateById('users', req.user._id, { onboarding: nextOnboarding });
    const { passwordHash: _, ...safeUser } = updated;

    res.json({
      onboarding: nextOnboarding,
      user: safeUser
    });
  } catch (err) {
    console.error('[Auth] Update onboarding error:', err);
    res.status(500).json({ message: 'Failed to update onboarding state.' });
  }
}

const GUEST_PREVIEW_DURATION_MS = 15 * 1000;

/**
 * Issues or resumes a server-signed 15-second guest preview token.
 * Refreshing or changing routes sends back the existing token and preserves expiresAt
 * without resetting the 15-second window.
 */
export function issueOrResumeGuestSession(req, res) {
  const incomingToken =
    req.headers['x-guest-token'] ||
    req.body?.guestToken ||
    (req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith('campuscircle_guest='))
      ?.split('=')[1];

  if (incomingToken) {
    try {
      const decoded = jwt.verify(decodeURIComponent(incomingToken), CONFIG.JWT_SECRET);
      if (decoded.type === 'guest' && decoded.startedAt && decoded.expiresAt) {
        const remainingMs = Math.max(0, Number(decoded.expiresAt) - Date.now());
        return res.json({
          guestToken: incomingToken,
          startedAt: decoded.startedAt,
          expiresAt: decoded.expiresAt,
          remainingMs,
          expired: remainingMs === 0
        });
      }
    } catch {
      // Invalid or stale token signature -> issue a fresh session below
    }
  }

  const startedAt = Date.now();
  const expiresAt = startedAt + GUEST_PREVIEW_DURATION_MS;
  const guestToken = jwt.sign(
    {
      type: 'guest',
      guestId: uuidv4(),
      startedAt,
      expiresAt
    },
    CONFIG.JWT_SECRET,
    { expiresIn: '24h' }
  );

  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('campuscircle_guest', guestToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 24 * 60 * 60 * 1000
  });

  res.json({
    guestToken,
    startedAt,
    expiresAt,
    remainingMs: GUEST_PREVIEW_DURATION_MS,
    expired: false
  });
}
