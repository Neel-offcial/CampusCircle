import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import compression from 'compression';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

import { CONFIG } from './config/index.js';
import { db } from './db/db.js';
import { setupSocket } from './socket/index.js';

// Route imports
import authRoutes from './routes/authRoutes.js';
import groupRoutes from './routes/groupRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import assignmentRoutes from './routes/assignmentRoutes.js';
import announcementRoutes from './routes/announcementRoutes.js';
import confessionRoutes from './routes/confessionRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import gpaRoutes from './routes/gpaRoutes.js';
import feedRoutes from './routes/feedRoutes.js';
import marketplaceRoutes from './routes/marketplaceRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import examRoutes from './routes/examRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import shareRoutes from './routes/shareRoutes.js';
import { checkAndDispatchAlerts } from './services/pushNotificationService.js';
import { isObjectStorageEnabled, getPublicObjectUrl, STORAGE_BUCKET } from './services/storageService.js';
import { getEmailProviderStatus } from './services/emailService.js';
import { getPublicKeyStatus } from './utils/confessionCrypto.js';
import { trackVisit } from './controllers/analyticsController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

// Explicit origin allowlist for CORS (browser clients, extensions, and local dev)
const EXTRA_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const STATIC_ALLOWED_ORIGINS = new Set([
  'https://campuscircle.atriaedu.workers.dev',
  'https://campuscircle-pw0k.onrender.com',
  'https://campuscircle-api-gxny.onrender.com',
  ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL.trim()] : []),
  ...EXTRA_ORIGINS
]);

function isOriginAllowed(origin) {
  if (!origin) return true; // Non-browser clients / same-origin requests
  if (STATIC_ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    if (parsed.hostname.endsWith('.atriaedu.workers.dev')) return true;
    if (parsed.protocol === 'chrome-extension:') return true;
  } catch {
    return false;
  }
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true
};

// Lightweight in-memory rate limiter for auth/OTP endpoints
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 30 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    let entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (hits.size > 5000) {
      for (const [k, v] of hits) {
        if (now > v.resetAt) hits.delete(k);
      }
    }
    if (entry.count > max) {
      return res.status(429).json({
        message: 'Too many authentication attempts. Please wait a few minutes and try again.'
      });
    }
    next();
  };
}

const authRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });

// Initialize Socket.IO
const io = new Server(server, {
  cors: corsOptions
});

// Setup sockets
setupSocket(io);

// Make io accessible in request context if needed
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Middleware
app.use(compression());
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ensure upload and data directories exist
if (!fs.existsSync(CONFIG.UPLOAD_DIR)) {
  fs.mkdirSync(CONFIG.UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(CONFIG.DATA_DIR)) {
  fs.mkdirSync(CONFIG.DATA_DIR, { recursive: true });
}

// Block direct public viewing or downloading of PDF files while keeping images & non-PDFs accessible
app.use('/uploads', (req, res, next) => {
  if (req.path.toLowerCase().endsWith('.pdf')) {
    return res.status(403).json({ message: 'PDF viewing and downloading has been disabled.' });
  }
  return next();
});

// Static upload previews (fallback to Neon Object Storage when file is not on local disk)
app.use('/uploads', express.static(CONFIG.UPLOAD_DIR, { maxAge: '1d' }));
app.get('/uploads/:filename', (req, res, next) => {
  if (isObjectStorageEnabled()) {
    return res.redirect(getPublicObjectUrl(req.params.filename));
  }
  return next();
});

// API Routes
app.use('/api/auth/login', authRateLimiter);
app.use('/api/auth/register', authRateLimiter);
app.use('/api/auth/edu', authRateLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/confessions', confessionRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/gpa', gpaRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/share', shareRoutes);
app.use('/share', shareRoutes);
app.post('/api/analytics/visit', trackVisit);

// Periodic alert scan for IA (7 days), Assignments (24h), and Events (24h)
setInterval(() => {
  checkAndDispatchAlerts().catch(err => console.error('[PushAlerts] Interval scan error:', err.message));
}, 60 * 60 * 1000); // Check every hour

// Health check endpoint (fast shallow check for uptime pings; ?deep=true checks Postgres)
app.get('/api/health', async (req, res) => {
  const payload = {
    status: 'online',
    platform: 'CampusCircle API',
    version: '1.0.0',
    uptimeSeconds: Math.round(process.uptime()),
    database: db.isPostgres ? 'neon-postgres' : 'local-json',
    storage: isObjectStorageEnabled() ? `neon-object-storage (${STORAGE_BUCKET})` : 'local-disk',
    email: getEmailProviderStatus(),
    confessionsEncryption: getPublicKeyStatus(),
    timestamp: new Date().toISOString()
  };

  if (req.query.deep === 'true' && db.isPostgres && db.pool) {
    try {
      await db.pool.query('SELECT 1');
      payload.databaseReachable = true;
    } catch (err) {
      payload.databaseReachable = false;
      payload.databaseError = err.message;
      return res.status(503).json({ ...payload, status: 'degraded' });
    }
  }

  return res.json(payload);
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Error Handler]:', err.message);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error'
  });
});

// Serve compiled React frontend in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(
    '/assets',
    express.static(path.join(clientDist, 'assets'), { maxAge: '365d', immutable: true })
  );
  app.use(express.static(clientDist, { maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/socket.io') || req.path.startsWith('/share')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Initialize database then start Server
async function startServer() {
  try {
    await db.init();

    server.listen(CONFIG.PORT, () => {
      const storageLabel = isObjectStorageEnabled()
        ? `Neon Object Storage (${STORAGE_BUCKET})`
        : `Local Ephemeral Disk (${CONFIG.UPLOAD_DIR})`;
      const keyHealth = getPublicKeyStatus();
      const keyLabel = keyHealth.valid
        ? `Ready (KeyID: ${keyHealth.keyId})`
        : `Not Ready (${keyHealth.reason})`;

      console.log(`======================================================`);
      console.log(`🚀 CampusCircle Server running on http://localhost:${CONFIG.PORT}`);
      console.log(`🗄️  Database: ${db.isPostgres ? 'Neon PostgreSQL (Cloud)' : 'Local JSON (db.json)'}`);
      console.log(`📡 Socket.IO real-time engine activated`);
      console.log(`📁 Media Storage: ${storageLabel}`);
      console.log(`🔐 Confession Identity Key: ${keyLabel}`);
      console.log(`======================================================`);
    });
  } catch (err) {
    console.error('❌ Failed to initialize CampusCircle Server:', err);
    process.exit(1);
  }
}

startServer();
