import express from 'express';
import {
  getAttendance,
  syncAttendance,
  getTimetable,
  listTimetables,
  parseTimetablePdf,
  saveTimetable,
  crawlerSyncAtriaPortal
} from '../controllers/attendanceController.js';
import { authenticate, requireCR } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(authenticate);

router.get('/', getAttendance);
router.post('/sync', syncAttendance);
router.post('/portal-login-sync', crawlerSyncAtriaPortal);
router.get('/timetable', getTimetable);
router.get('/timetables', listTimetables);
router.post('/timetable/parse-pdf', requireCR, upload.single('file'), parseTimetablePdf);
router.put('/timetable', requireCR, saveTimetable);

export default router;
