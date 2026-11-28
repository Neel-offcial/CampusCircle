import express from 'express';
import { getAttendance, syncAttendance, getTimetable, crawlerSyncAtriaPortal } from '../controllers/attendanceController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/', getAttendance);
router.post('/sync', syncAttendance);
router.post('/portal-login-sync', crawlerSyncAtriaPortal);
router.get('/timetable', getTimetable);

export default router;
