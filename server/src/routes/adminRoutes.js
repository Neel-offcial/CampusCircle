import express from 'express';
import {
  applyCR,
  getMyCRStatus,
  getCRApplications,
  approveCRApplication,
  rejectCRApplication,
  uploadAcademicDocument,
  getAcademicDocuments
} from '../controllers/adminController.js';
import { getAdminAnalytics } from '../controllers/analyticsController.js';
import {
  getModerationDashboard,
  moderateConfessionItem,
  toggleAuthorSuspension,
  logIdentityTokenExport
} from '../controllers/confessionAdminController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(authenticate);

// Student CR routes
router.post('/cr-apply', applyCR);
router.get('/cr-status', getMyCRStatus);

// Academic documents (Available to all authenticated students to read)
router.get('/academic-documents', getAcademicDocuments);

// Super Admin exclusive routes (Neel)
router.get('/cr-applications', requireAdmin, getCRApplications);
router.post('/cr-applications/:id/approve', requireAdmin, approveCRApplication);
router.post('/cr-applications/:id/reject', requireAdmin, rejectCRApplication);
router.post('/academic-documents', requireAdmin, upload.single('file'), uploadAcademicDocument);
router.get('/analytics', requireAdmin, getAdminAnalytics);

// Anonymous Chat & Confession Moderation Console (Super Admin Only)
router.get('/confessions/moderation', requireAdmin, getModerationDashboard);
router.post('/confessions/:confessionId/moderate', requireAdmin, moderateConfessionItem);
router.post('/confessions/:confessionId/suspend', requireAdmin, toggleAuthorSuspension);
router.post('/confessions/:confessionId/audit-token-access', requireAdmin, logIdentityTokenExport);

export default router;
