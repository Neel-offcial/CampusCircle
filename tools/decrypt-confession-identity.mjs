#!/usr/bin/env node
/**
 * CampusCircle Offline Administrator Identity Utility
 *
 * Runs strictly OFFLINE on the administrator's local machine.
 * - Never sends private keys or decrypted student data over the network.
 * - Supports RSA-4096 keypair generation & CCIDv1 hybrid token decryption.
 *
 * Usage:
 *   node tools/decrypt-confession-identity.mjs --init-keys --out ~/.campuscircle-admin-keys
 *   node tools/decrypt-confession-identity.mjs --token "CCIDv1...." --key ~/.campuscircle-admin-keys/confession_private.pem
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';

function expandHome(p) {
  if (!p) return '';
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : path.resolve(p);
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  const val = process.argv[idx + 1];
  return val && !val.startsWith('--') ? val : null;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function printKeyRecoveryGuide(dir, keyId, publicPem) {
  console.log('\n==============================================================');
  console.log(' CampusCircle Offline Admin Keypair Generated');
  console.log('==============================================================');
  console.log(`Key Fingerprint (keyId): ${keyId}`);
  console.log(`Private Key (KEEP OFFLINE ONLY): ${path.join(dir, 'confession_private.pem')}`);
  console.log(`Public Key (Safe for Backend Env): ${path.join(dir, 'confession_public.pem')}`);
  console.log('\nKEY BACKUP & RECOVERY INSTRUCTIONS:');
  console.log('1. Back up confession_private.pem to an encrypted USB drive or offline password manager.');
  console.log('2. NEVER upload confession_private.pem to GitHub, Render, Cloudflare, or Neon.');
  console.log('3. Set ONLY CONFESSION_ADMIN_PUBLIC_KEY in Render / .env.local.');
  console.log('\nSingle-line CONFESSION_ADMIN_PUBLIC_KEY value:');
  console.log(publicPem.trim().replace(/\n/g, '\\n'));
  console.log('==============================================================\n');
}

function generateAdminKeypair(outDirRaw) {
  const outDir = expandHome(outDirRaw || '~/.campuscircle-admin-keys');
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });

  const privPath = path.join(outDir, 'confession_private.pem');
  const pubPath = path.join(outDir, 'confession_public.pem');

  if (fs.existsSync(privPath) && !hasFlag('--force')) {
    console.error(`Refusing to overwrite existing private key at ${privPath}. Pass --force if you intentionally want to rotate keys (keep the old private key to decrypt older tokens!).`);
    process.exit(1);
  }

  console.log('Generating RSA-4096 keypair locally...');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 4096,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  fs.writeFileSync(privPath, privateKey, { mode: 0o600 });
  fs.writeFileSync(pubPath, publicKey, { mode: 0o644 });

  const keyId = crypto
    .createHash('sha256')
    .update(crypto.createPublicKey(publicKey).export({ type: 'spki', format: 'der' }))
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  printKeyRecoveryGuide(outDir, keyId, publicKey);
}

export function decryptIdentityTokenOffline(token, privateKeyPem) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new Error('Encrypted identity token is empty.');
  }

  const dotIdx = cleanToken.indexOf('.');
  if (dotIdx === -1) {
    throw new Error('Invalid token format: missing version prefix separator.');
  }

  const versionPrefix = cleanToken.slice(0, dotIdx);
  const encodedBody = cleanToken.slice(dotIdx + 1);

  if (versionPrefix !== 'CCIDv1') {
    throw new Error(`Unsupported token version "${versionPrefix}". This utility supports CCIDv1.`);
  }

  let envelope;
  try {
    envelope = JSON.parse(Buffer.from(encodedBody, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid token payload: malformed Base64URL/JSON envelope.');
  }

  if (envelope?.v !== 1 || !envelope.k || !envelope.iv || !envelope.t || !envelope.c) {
    throw new Error('Invalid CCIDv1 envelope: missing cryptographic fields.');
  }

  let privateKeyObj;
  try {
    privateKeyObj = crypto.createPrivateKey(privateKeyPem);
  } catch {
    throw new Error('Invalid private key PEM file or unreadable key format.');
  }

  let dek;
  try {
    dek = crypto.privateDecrypt(
      {
        key: privateKeyObj,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      Buffer.from(envelope.k, 'base64url')
    );
  } catch {
    throw new Error(`Decryption failed: wrong private key (token keyId: ${envelope.keyId || 'unknown'}) or corrupted key wrap.`);
  }

  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      dek,
      Buffer.from(envelope.iv, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(envelope.t, 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.c, 'base64url')),
      decipher.final()
    ]).toString('utf8');

    return JSON.parse(plaintext);
  } catch {
    throw new Error('Authentication tag mismatch: token payload may have been tampered with or corrupted.');
  }
}

async function main() {
  if (hasFlag('--init-keys')) {
    generateAdminKeypair(getArg('--out'));
    return;
  }

  let token = getArg('--token');
  let keyPathArg = getArg('--key') || '~/.campuscircle-admin-keys/confession_private.pem';

  if (!token || !fs.existsSync(expandHome(keyPathArg))) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!token) {
        token = (await rl.question('Paste encrypted identity token (CCIDv1....): ')).trim();
      }
      if (!fs.existsSync(expandHome(keyPathArg))) {
        keyPathArg = (await rl.question(`Path to offline private key [${keyPathArg}]: `)).trim() || keyPathArg;
      }
    } finally {
      rl.close();
    }
  }

  const resolvedKeyPath = expandHome(keyPathArg);
  if (!fs.existsSync(resolvedKeyPath)) {
    console.error(`Error: Private key file not found at ${resolvedKeyPath}`);
    process.exit(1);
  }

  const privateKeyPem = fs.readFileSync(resolvedKeyPath, 'utf8');
  try {
    const identity = decryptIdentityTokenOffline(token, privateKeyPem);
    console.log('\n=== Verified Student Identity (Offline Decryption) ===');
    console.log(`Anonymous ID    : ${identity.anonId}`);
    console.log(`Verified Ref ID : ${identity.verifiedUserRef}`);
    console.log(`Full Name       : ${identity.fullName}`);
    console.log(`Username        : @${identity.username}`);
    console.log(`Department      : ${identity.department || 'N/A'}`);
    console.log(`Semester / Year : ${identity.year || 'N/A'}`);
    console.log(`Section         : ${identity.section || 'N/A'}`);
    console.log(`Token Issued At : ${identity.issuedAt}`);
    console.log('======================================================\n');
  } catch (err) {
    console.error(`\nDecryption Error: ${err.message}`);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
