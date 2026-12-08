import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { CONFIG } from '../config/index.js';

/**
 * Creates a one-way irreversible SHA-256 hash of an email address.
 * Normalizes email (lowercase, trimmed) before hashing.
 * Allows detecting duplicate accounts without ever storing the raw email.
 */
export function hashEmail(email) {
  if (!email || typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Hash a user password with bcrypt
 */
export async function hashPassword(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

/**
 * Compare plain password against bcrypt hash
 */
export async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

/**
 * Generate a cryptographically secure 6-digit verification code (CSPRNG)
 */
export function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Map a user's semester/batch string to a readable academic year label.
 */
export function getAcademicYearLabel(semester) {
  const s = String(semester || '').trim().toUpperCase();
  if (['I', 'II', '1', '2', '1ST', 'FIRST'].includes(s)) return '1st Yr';
  if (['III', 'IV', '3', '4', '2ND', 'SECOND'].includes(s)) return '2nd Yr';
  if (['V', 'VI', '5', '6', '3RD', 'THIRD'].includes(s)) return '3rd Yr';
  if (['VII', 'VIII', '7', '8', '4TH', 'FOURTH'].includes(s)) return '4th Yr';
  return '3rd Yr';
}

/**
 * Generate a ciphered anonymous handle for confessions that reveals only the user's year
 * using a keyed HMAC-SHA256 digest of user._id, e.g. "Anon #A9F2 · 3rd Yr".
 */
export function generateAnonymousTag(user = null) {
  const yearLabel = getAcademicYearLabel(user?.semester);
  const cipherHex = user?._id
    ? crypto
        .createHmac('sha256', CONFIG.JWT_SECRET)
        .update(String(user._id))
        .digest('hex')
        .slice(0, 4)
        .toUpperCase()
    : crypto.randomBytes(2).toString('hex').toUpperCase();
  return `Anon #${cipherHex} · ${yearLabel}`;
}

/**
 * One-way keyed HMAC hash of (userId, confessionId) so confessions enforce
 * 1 reaction per user without storing any reversible user ID.
 */
export function hashConfessionActor(userId, confessionId) {
  return crypto
    .createHmac('sha256', CONFIG.JWT_SECRET)
    .update(`${String(userId)}:${String(confessionId)}`)
    .digest('hex')
    .slice(0, 24);
}
