import crypto from 'crypto';
import { CONFIG } from '../config/index.js';

const TOKEN_PREFIX = 'CCIDv1';

function getHmacSecret() {
  if (process.env.CONFESSION_HMAC_SECRET && process.env.CONFESSION_HMAC_SECRET.trim()) {
    return process.env.CONFESSION_HMAC_SECRET.trim();
  }
  return crypto
    .createHmac('sha256', CONFIG.JWT_SECRET)
    .update('campuscircle-confession-hmac-domain-v1')
    .digest('hex');
}

function getNormalizedPublicKeyPem() {
  let raw = String(process.env.CONFESSION_ADMIN_PUBLIC_KEY || '').trim();
  if (!raw) return '';

  // Strip optional env assignment or label prefixes if copied directly from docs/terminal
  raw = raw
    .replace(/^CONFESSION_ADMIN_PUBLIC_KEY\s*=\s*/i, '')
    .replace(/^PUBLIC(?:\s+KEY)?\s*:\s*/i, '')
    .trim();

  // Strip accidental surrounding quotes from dashboard env inputs
  while ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    raw = raw.slice(1, -1).trim();
  }

  raw = raw.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '').replace(/\r/g, '');

  // Guard against accidentally pasting a private key onto the server
  if (/-----BEGIN(?: RSA| EC)? PRIVATE KEY-----/i.test(raw)) {
    return 'INVALID_PRIVATE_KEY_ON_SERVER';
  }

  // Handle standard SPKI PEM even if newlines were flattened into spaces by web inputs
  const spkiMatch = raw.match(/-----BEGIN PUBLIC KEY-----([\s\S]*?)-----END PUBLIC KEY-----/);
  if (spkiMatch) {
    const b64 = spkiMatch[1].replace(/[^A-Za-z0-9+/=]/g, '');
    const lines = b64.match(/.{1,64}/g) || [];
    return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----`;
  }

  // Handle PKCS#1 RSA PUBLIC KEY if provided
  const rsaMatch = raw.match(/-----BEGIN RSA PUBLIC KEY-----([\s\S]*?)-----END RSA PUBLIC KEY-----/);
  if (rsaMatch) {
    const b64 = rsaMatch[1].replace(/[^A-Za-z0-9+/=]/g, '');
    const lines = b64.match(/.{1,64}/g) || [];
    return `-----BEGIN RSA PUBLIC KEY-----\n${lines.join('\n')}\n-----END RSA PUBLIC KEY-----`;
  }

  // Handle raw base64 SPKI body without PEM header/footer
  const compact = raw.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/=]+$/.test(compact) && compact.length > 100) {
    const lines = compact.match(/.{1,64}/g) || [];
    return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----`;
  }

  return raw.trim();
}

function resolveAdminPublicKeyObject() {
  const normalized = getNormalizedPublicKeyPem();
  if (!normalized) {
    throw new Error('CONFESSION_ADMIN_PUBLIC_KEY is not configured on the server.');
  }
  if (normalized === 'INVALID_PRIVATE_KEY_ON_SERVER') {
    throw new Error('Private key detected in CONFESSION_ADMIN_PUBLIC_KEY. Store ONLY the PUBLIC key on the server.');
  }
  try {
    return crypto.createPublicKey(normalized);
  } catch (pemErr) {
    // Fallback: try interpreting base64 payload directly as DER (SPKI or PKCS1)
    const strippedB64 = normalized
      .replace(/-----BEGIN [^-]+-----/g, '')
      .replace(/-----END [^-]+-----/g, '')
      .replace(/[^A-Za-z0-9+/=]/g, '');
    if (strippedB64.length > 80) {
      const derBuf = Buffer.from(strippedB64, 'base64');
      for (const type of ['spki', 'pkcs1']) {
        try {
          return crypto.createPublicKey({ key: derBuf, format: 'der', type });
        } catch {
          // continue
        }
      }
    }
    throw new Error(`Invalid CONFESSION_ADMIN_PUBLIC_KEY format (${pemErr.code || pemErr.message}).`);
  }
}

export function getPublicKeyStatus() {
  const raw = String(process.env.CONFESSION_ADMIN_PUBLIC_KEY || '').trim();
  if (!raw) {
    return { configured: false, valid: false, keyId: null, reason: 'missing' };
  }
  try {
    const publicKeyObj = resolveAdminPublicKeyObject();
    const keyId = crypto
      .createHash('sha256')
      .update(publicKeyObj.export({ type: 'spki', format: 'der' }))
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
    return { configured: true, valid: true, keyId, reason: 'ok' };
  } catch (err) {
    return { configured: true, valid: false, keyId: null, reason: err.message };
  }
}

export function isOfflineIdentityEncryptionConfigured() {
  return getPublicKeyStatus().valid;
}

/**
 * Generates one deterministic, persistent anonymous ID per verified account,
 * e.g. "Anon #9D0C", with zero academic year, section, or department leakage.
 */
export function getPersistentAnonId(userId) {
  if (!userId) return 'Anon #0000';
  const digest = crypto
    .createHmac('sha256', getHmacSecret())
    .update(`anon-id-v1:${String(userId)}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `Anon #${digest}`;
}

/**
 * Keyed one-way actor hash used internally for tracking author's own pending posts,
 * rate-limiting, and suspensions without storing userId on confession records.
 */
export function getConfessionActorHash(userId) {
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(`actor-hash-v1:${String(userId)}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * Keyed one-way target-scoped hash for deduplicating reactions, votes, and reports.
 */
export function hashConfessionTargetActor(userId, targetKey) {
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(`target:${String(targetKey)}:actor:${String(userId)}`)
    .digest('hex')
    .slice(0, 28);
}

/**
 * Strips any legacy " · Xth Yr" suffix if older posts stored academic year inside tag.
 */
export function sanitizePublicAnonLabel(label = '') {
  const clean = String(label || '').trim();
  if (!clean) return 'Anon #0000';
  return clean.split('·')[0].trim();
}

/**
 * Encrypts the verified student's identity payload using hybrid authenticated encryption:
 * - Payload encrypted with random 256-bit DEK via AES-256-GCM
 * - DEK wrapped with the Administrator's RSA public key (RSA-OAEP-SHA256)
 * The private key is NEVER stored on the server, database, or frontend.
 */
export function encryptIdentityToken(user, anonId) {
  const publicKeyObj = resolveAdminPublicKeyObject();

  const payload = {
    v: 1,
    anonId,
    verifiedUserRef: String(user._id),
    fullName: user.fullName || '',
    username: user.username || '',
    year: user.semester || '',
    section: user.section || '',
    department: user.department || '',
    issuedAt: new Date().toISOString()
  };

  const dek = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const keyId = crypto
    .createHash('sha256')
    .update(publicKeyObj.export({ type: 'spki', format: 'der' }))
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  const wrappedKey = crypto.publicEncrypt(
    {
      key: publicKeyObj,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256'
    },
    dek
  );

  const envelope = {
    v: 1,
    alg: 'RSA-OAEP-256+A256GCM',
    keyId,
    k: wrappedKey.toString('base64url'),
    iv: iv.toString('base64url'),
    t: authTag.toString('base64url'),
    c: encrypted.toString('base64url')
  };

  const encoded = Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
  return `${TOKEN_PREFIX}.${encoded}`;
}

/**
 * Generates short-lived HMAC URL token for gated image rendering (<img src>)
 * without ever exposing public S3 object URLs.
 */
export function createMediaAccessToken({ confessionId, actorHash = 'public', scope = 'public', ttlMs = 15 * 60 * 1000 }) {
  const exp = Date.now() + ttlMs;
  const body = `${confessionId}:${actorHash}:${scope}:${exp}`;
  const sig = crypto
    .createHmac('sha256', getHmacSecret())
    .update(`media-v1:${body}`)
    .digest('base64url')
    .slice(0, 24);
  return Buffer.from(JSON.stringify({ cid: confessionId, ah: actorHash, sc: scope, exp, sig }), 'utf8').toString('base64url');
}

export function verifyMediaAccessToken(token, expectedConfessionId) {
  if (!token || typeof token !== 'string') return null;
  try {
    const data = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (!data || data.cid !== expectedConfessionId || Date.now() > Number(data.exp || 0)) {
      return null;
    }
    const body = `${data.cid}:${data.ah}:${data.sc}:${data.exp}`;
    const expectedSig = crypto
      .createHmac('sha256', getHmacSecret())
      .update(`media-v1:${body}`)
      .digest('base64url')
      .slice(0, 24);
    const sigBuf = Buffer.from(String(data.sig || ''), 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}
