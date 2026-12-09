import express from 'express';
import {
  initiateRegistration,
  completeRegistration,
  login,
  initiateForgotPassword,
  resetPasswordWithOtp,
  changePassword,
  sendEduOtp,
  verifyEduOtp,
  getMe,
  updateProfile,
  updateOnboarding,
  issueOrResumeGuestSession
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

function createAuthRateLimiter(windowMs, maxRequests, label) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.user?._id || req.ip || 'anon';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
    }
    entry.count += 1;
    hits.set(key, entry);
    if (hits.size > 2000) {
      for (const [k, v] of hits.entries()) {
        if (now > v.resetAt) hits.delete(k);
      }
    }
    if (entry.count > maxRequests) {
      return res.status(429).json({
        message: `Too many ${label} attempts. Please wait a few minutes and try again.`
      });
    }
    next();
  };
}

const loginLimiter = createAuthRateLimiter(15 * 60 * 1000, 30, 'sign-in');
const resetInitLimiter = createAuthRateLimiter(15 * 60 * 1000, 8, 'password reset');
const resetCompleteLimiter = createAuthRateLimiter(15 * 60 * 1000, 10, 'password verification');
const changePwdLimiter = createAuthRateLimiter(15 * 60 * 1000, 10, 'password change');

// 2-Step Strict @atria.edu Registration
router.post('/register/initiate', resetInitLimiter, initiateRegistration);
router.post('/register/complete', resetCompleteLimiter, completeRegistration);
router.post('/login', loginLimiter, login);
router.post('/forgot-password/initiate', resetInitLimiter, initiateForgotPassword);
router.post('/forgot-password/reset', resetCompleteLimiter, resetPasswordWithOtp);
router.post('/guest-session', issueOrResumeGuestSession);

// Authenticated Routes
router.get('/me', authenticate, getMe);
router.put('/profile', authenticate, updateProfile);
router.put('/onboarding', authenticate, updateOnboarding);
router.post('/change-password', authenticate, changePwdLimiter, changePassword);
router.post('/edu/send-otp', authenticate, sendEduOtp);
router.post('/edu/verify-otp', authenticate, verifyEduOtp);

export default router;
