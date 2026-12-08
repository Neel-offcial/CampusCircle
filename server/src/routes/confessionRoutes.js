import express from 'express';
import multer from 'multer';
import path from 'path';
import {
  getConfessions,
  createConfession,
  getConfessionMedia,
  addConfessionComment,
  reportConfession,
  reactConfession,
  voteConfession,
  votePoll
} from '../controllers/confessionController.js';
import { authenticate, requireVerified } from '../middleware/auth.js';
import { CONFIG } from '../config/index.js';

const router = express.Router();

// Memory-only image upload so unmoderated confession media never touches public storage
const imageFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PNG, JPG, WebP, or GIF images are allowed on confessions.'), false);
  }
};

const uploadConfessionImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.min(CONFIG.MAX_FILE_SIZE, 10 * 1024 * 1024) },
  fileFilter: imageFilter
});

function userRateLimit({ windowMs, max, label }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.user?._id || req.ip || 'anon';
    const now = Date.now();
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
        message: `Rate limit reached for ${label}. Please wait a few minutes and try again.`
      });
    }
    next();
  };
}

const submitLimiter = userRateLimit({ windowMs: 10 * 60 * 1000, max: 8, label: 'confession submissions' });
const commentLimiter = userRateLimit({ windowMs: 10 * 60 * 1000, max: 15, label: 'comments' });
const engageLimiter = userRateLimit({ windowMs: 5 * 60 * 1000, max: 60, label: 'reactions and votes' });
const reportLimiter = userRateLimit({ windowMs: 15 * 60 * 1000, max: 10, label: 'content reports' });

// Media endpoint uses signed HMAC access token OR Bearer auth and checks moderation status live
router.get('/media/:confessionId', getConfessionMedia);

router.use(authenticate);

router.get('/', getConfessions);
router.post('/', requireVerified, submitLimiter, uploadConfessionImage.single('image'), createConfession);
router.post('/:confessionId/comments', requireVerified, commentLimiter, addConfessionComment);
router.post('/:confessionId/report', requireVerified, reportLimiter, reportConfession);
router.post('/:confessionId/react', engageLimiter, reactConfession);
router.post('/:confessionId/vote', engageLimiter, voteConfession);
router.post('/:confessionId/poll/vote', engageLimiter, votePoll);

export default router;
