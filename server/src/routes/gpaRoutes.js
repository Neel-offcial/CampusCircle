import express from 'express';
import { getGpaProfile, saveGpaProfile, syncPortalMarks } from '../controllers/gpaController.js';
import {
  crawlerSyncAtriaPortal,
  verifyAtriaPortalOtpSync,
  resendAtriaPortalOtpSync
} from '../controllers/attendanceController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/', getGpaProfile);
router.post('/', saveGpaProfile);
router.post('/sync-portal', syncPortalMarks);
router.post('/portal-login-sync', crawlerSyncAtriaPortal);
router.post('/portal-verify-otp', verifyAtriaPortalOtpSync);
router.post('/portal-resend-otp', resendAtriaPortalOtpSync);

export default router;
