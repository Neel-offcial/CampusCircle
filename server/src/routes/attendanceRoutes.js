import express from 'express';
import {
  getAttendance,
  syncAttendance,
  getTimetable,
  listTimetables,
  parseTimetablePdf,
  parseExistingTimetableDoc,
  saveTimetable,
  crawlerSyncAtriaPortal
} from '../controllers/attendanceController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(authenticate);

router.get('/', getAttendance);
router.post('/sync', syncAttendance);
router.post('/portal-login-sync', crawlerSyncAtriaPortal);
router.get('/timetable', getTimetable);
router.get('/timetables', listTimetables);
router.post('/timetable/parse-pdf', requireAdmin, upload.single('file'), parseTimetablePdf);
router.post('/timetable/parse-document/:docId', requireAdmin, parseExistingTimetableDoc);
router.put('/timetable', requireAdmin, saveTimetable);

export default router;
