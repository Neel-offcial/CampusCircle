import express from 'express';
import multer from 'multer';
import {
  getExamSchedule,
  updateLabIaSchedule,
  requestTimetable,
  getTimetableRequests,
  uploadAndParseExamCircular,
  getAdminExamSchedule,
  upsertManualExamEntry
} from '../controllers/examController.js';
import { authenticate, requireCR, requireAdmin } from '../middleware/auth.js';

const router = express.Router();
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

router.use(authenticate);

// Read exam schedule (Theory IA, Lab IA, SEE)
router.get('/schedule', getExamSchedule);

// Request missing semester timetable
router.post('/request-timetable', requestTimetable);

// Admin: view pending student requests, parse circular, or edit schedules manually (no AI)
router.get('/requests', requireAdmin, getTimetableRequests);
router.post('/parse-circular', requireAdmin, memoryUpload.single('file'), uploadAndParseExamCircular);
router.get('/admin/schedule', requireAdmin, getAdminExamSchedule);
router.put('/admin/manual', requireAdmin, upsertManualExamEntry);

// Update Lab IA schedule (CR or Admin only, strictly section scoped)
router.put('/lab-ia', requireCR, updateLabIaSchedule);

export default router;
