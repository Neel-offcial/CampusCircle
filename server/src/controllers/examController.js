import { db } from '../db/db.js';
import {
  parseExamCircularWithGemini,
  normalizeSemesterRoman
} from '../services/examCircularParserService.js';

export const V_SEM_CIE2_VERSION = 'v-sem-cie2-2026-12-08';

// Official V Sem CIE-II Circular (Dec 21–24, 2026) — all branches
export const V_SEM_CIE2_ALL_SUBJECTS = [
  { code: 'BEFMK506', name: 'Economics and Financial Management', examDate: '2026-12-21', startTime: '10:00 AM', endTime: '12:00 PM' },
  { code: 'BDRSA501', name: 'Design of Reinforced Concrete Structures', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BVLDC501', name: 'VLSI Design', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDBME501', name: 'Data Base Management System', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BICMG501', name: 'Intelligent Computing - Artificial Intelligence and Machine Learning', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BMLGH501', name: 'Machine Learning', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BAINB501', name: 'Artificial Intelligence Concepts and Practice', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BAIMI501', name: 'Artificial Intelligence and Machine Learning', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDMED501', name: 'Design of Machine Elements', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },

  { code: 'BGTEA502', name: 'Geotechnical Engineering', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDSPC502', name: 'Digital Signal Processing', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BOWJE502', name: 'Oops with Java', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDCNI502', name: 'Data Communication & Networking', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BACNF502', name: 'AI for Computer Networks', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCNSB502', name: 'Computer Networks and Security', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BKOMD502', name: 'Kinematics and Dynamics of Machines', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },

  { code: 'BIEHA503', name: 'Irrigation Engineering and Hydraulic Structures', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDIPC503', name: 'Digital Image Processing', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCCTE503', name: 'Communication & Coding Techniques', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BTOCI503', name: 'Theory of Computation', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIDAB503', name: 'Intelligent Data Analytics', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIAEG503', name: 'IOT System Architecture and Embedded Computing', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDTID503', name: 'Digital Twin and Engineering Innovation', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },

  { code: 'BBFEK506', name: 'Biology for Engineers', examDate: '2026-12-24', startTime: '10:00 AM', endTime: '12:00 PM' },
  { code: 'BSWMA515C', name: 'Solid Waste Management', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BPEVC515A', name: 'Power Electronics & EV Technology', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIOTC515B', name: 'Industrial IoT', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BSYVC515D', name: 'System Verilog', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BBDAE515C', name: 'Big Data Analytics', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDMWI515A', name: 'Data Mining and Data Warehousing', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCSOI515C', name: 'Cyber Security Operation', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BPEGI515D', name: 'Prompt Engineering', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDEMH515A', name: 'Data Engineering & MLOps', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDSPH515C', name: 'Data Security & Privacy', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCOVB515A', name: 'Computer Vision', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIDAB515', name: 'Intelligent Data Analytics', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BSTQB515A', name: 'Software Testing and Quality Assurance', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BEHVD515C', name: 'Electric and Hybrid Vehicles', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' }
];

export const V_SEM_CSE_THEORY_IA = [
  {
    code: 'BEFMK506',
    name: 'Economics and Financial Management',
    examDate: '2026-12-21',
    startTime: '10:00 AM',
    endTime: '12:00 PM'
  },
  {
    code: 'BAINB501',
    name: 'Artificial Intelligence Concepts and Practice',
    examDate: '2026-12-21',
    startTime: '02:00 PM',
    endTime: '04:00 PM'
  },
  {
    code: 'BCNSB502',
    name: 'Computer Networks and Security',
    examDate: '2026-12-22',
    startTime: '02:00 PM',
    endTime: '04:00 PM'
  },
  {
    code: 'BIDAB503',
    name: 'Intelligent Data Analytics',
    examDate: '2026-12-23',
    startTime: '02:00 PM',
    endTime: '04:00 PM'
  },
  {
    code: 'BSTQB515A',
    name: 'Software Testing and Quality Assurance',
    examDate: '2026-12-24',
    startTime: '02:00 PM',
    endTime: '04:00 PM'
  }
];

export const DEFAULT_EXAM_SCHEDULE = {
  department: 'Computer Science and Engineering',
  semester: 'V',
  section: 'C',
  circularTitle: 'UG (B.E) - Fifth Semester Continuous Internal Evaluation (CIE) - II Time Table',
  circularVersion: V_SEM_CIE2_VERSION,
  theoryIa: V_SEM_CSE_THEORY_IA,
  allCircularSubjects: V_SEM_CIE2_ALL_SUBJECTS,
  labIa: [
    {
      batch: 'B1',
      code: 'BRALB507',
      name: 'React and Node JS Lab IA',
      examDate: '2026-12-16',
      startTime: '08:30 AM',
      endTime: '11:30 AM',
      room: 'Lab 326',
      portions: 'Prescribed Lab Experiments + Viva Voce',
      lastUpdatedBy: 'Class CR'
    },
    {
      batch: 'B2',
      code: 'BIDAB503L',
      name: 'Intelligent Data Analytics Lab IA',
      examDate: '2026-12-17',
      startTime: '10:45 AM',
      endTime: '01:45 PM',
      room: 'Lab 509',
      portions: 'Prescribed Lab Experiments + Viva Voce',
      lastUpdatedBy: 'Class CR'
    },
    {
      batch: 'B3',
      code: 'BAINB501L',
      name: 'Artificial Intelligence Concepts Lab IA',
      examDate: '2026-12-18',
      startTime: '01:30 PM',
      endTime: '04:30 PM',
      room: 'Lab 508',
      portions: 'Prescribed Lab Experiments + Viva Voce',
      lastUpdatedBy: 'Class CR'
    }
  ],
  seeSchedule: {
    title: 'VTU Semester End Examinations (SEE)',
    commencingDate: '2027-01-12',
    circularUploaded: false,
    exams: []
  },
  seeFinals: {
    title: 'VTU Semester End Examinations (SEE)',
    commencingDate: '2027-01-12',
    eligibilityNotice: 'Strict VTU requirement: Minimum 75% attendance in each course and 20/50 CIE passing marks.',
    hallTicketsRelease: 'Expected 2027-01-05'
  }
};

function computeDaysLeft(examDateStr) {
  if (!examDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(examDateStr)) return null;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = examDateStr.split('-').map(Number);
  const targetMidnight = new Date(y, m - 1, d).getTime();
  return Math.round((targetMidnight - todayMidnight) / 86400000);
}

function withComputedDaysLeft(items = []) {
  return [...items]
    .sort((a, b) => String(a.examDate || '').localeCompare(String(b.examDate || '')))
    .map((item) => ({
      ...item,
      daysLeft: computeDaysLeft(item.examDate)
    }));
}

const CODE_ALIASES = {
  BAICB501: 'BAINB501',
  BSTQAB515A: 'BSTQB515A'
};

async function resolveStudentSubjectsOverlay(user, schedule) {
  if (!user?._id || !Array.isArray(schedule?.allCircularSubjects) || schedule.allCircularSubjects.length === 0) {
    return schedule?.theoryIa || [];
  }

  try {
    const [att, gpa] = await Promise.all([
      db.findOne('attendanceRecords', { userId: user._id }).catch(() => null),
      db.findOne('gpaProfiles', { userId: user._id }).catch(() => null)
    ]);
    const studentCodes = new Set();
    for (const rawCode of [
      ...(att?.subjects || []).map((s) => s.code),
      ...(gpa?.courses || []).map((c) => c.code)
    ]) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      studentCodes.add(code);
      if (CODE_ALIASES[code]) studentCodes.add(CODE_ALIASES[code]);
    }

    if (studentCodes.size > 0) {
      const matched = schedule.allCircularSubjects.filter((item) =>
        studentCodes.has(String(item.code || '').trim().toUpperCase())
      );
      if (matched.length >= 2) {
        return matched;
      }
    }
  } catch {
    // Fallback cleanly to schedule.theoryIa
  }

  return schedule?.theoryIa?.length ? schedule.theoryIa : schedule.allCircularSubjects;
}

/**
 * Load active exam schedule payload for the user's semester/department/section.
 * Never clones V Sem default timetable onto other semesters (returns scheduleAvailable: false instead).
 */
export async function fetchSchedulePayloadForUser(user) {
  const dept = user?.department || 'Computer Science and Engineering';
  const sem = normalizeSemesterRoman(user?.semester, 'V');
  const sec = user?.section || 'C';
  const studentBatch = user?.batch || 'B1';
  const isCR = user?.role === 'cr';
  const isAdmin =
    user?.role === 'admin' ||
    ['neel_dev', 'neel', 'neel_cse22'].includes(user?.username);

  const semSchedules = await db.find('examSchedules', { semester: sem });

  let schedule =
    semSchedules.find((s) => s.department === dept && s.section === sec) ||
    semSchedules.find((s) => s.department === dept && (!s.section || s.section === 'ALL')) ||
    semSchedules.find((s) => s.department === 'All Departments') ||
    semSchedules[0] ||
    null;

  // For V Sem, create default CIE-II schedule if empty OR upgrade stale Dec 4-7 placeholder dates
  if (sem === 'V') {
    const hasStalePlaceholderDates =
      schedule &&
      schedule.circularVersion !== V_SEM_CIE2_VERSION &&
      (schedule.theoryIa || []).some((t) => String(t.examDate || '').startsWith('2026-12-0'));

    if (!schedule) {
      schedule = await db.insertOne('examSchedules', {
        ...DEFAULT_EXAM_SCHEDULE,
        department: dept,
        semester: 'V',
        section: sec,
        createdAt: new Date().toISOString()
      });
    } else if (hasStalePlaceholderDates) {
      const preservedLabIa = (schedule.labIa || []).map((lab) => {
        const isOldDec2To4 = ['2026-12-02', '2026-12-03', '2026-12-04'].includes(lab.examDate);
        if (!isOldDec2To4) return lab;
        const freshLab = DEFAULT_EXAM_SCHEDULE.labIa.find((d) => d.batch === lab.batch);
        return freshLab ? { ...lab, ...freshLab } : lab;
      });
      schedule = await db.updateById('examSchedules', schedule._id, {
        circularTitle: DEFAULT_EXAM_SCHEDULE.circularTitle,
        circularVersion: V_SEM_CIE2_VERSION,
        theoryIa: DEFAULT_EXAM_SCHEDULE.theoryIa,
        allCircularSubjects: DEFAULT_EXAM_SCHEDULE.allCircularSubjects,
        labIa: preservedLabIa,
        seeSchedule: schedule.seeSchedule || DEFAULT_EXAM_SCHEDULE.seeSchedule
      });
    }
  }

  if (!schedule) {
    const existingReq = user?._id
      ? await db.findOne('timetableRequests', {
          userId: user._id,
          semester: sem,
          status: 'pending'
        })
      : null;

    return {
      schedule: null,
      scheduleAvailable: false,
      requestedSemester: sem,
      requestedDepartment: dept,
      hasRequestedTimetable: Boolean(existingReq),
      nextTheory: null,
      myBatchLab: null,
      studentBatch,
      isCR,
      isAdmin
    };
  }

  const personalizedTheory = await resolveStudentSubjectsOverlay(user, schedule);
  const theoryWithDays = withComputedDaysLeft(personalizedTheory);
  const allSubjectsWithDays = withComputedDaysLeft(schedule.allCircularSubjects || personalizedTheory);
  const labWithDays = (schedule.labIa || []).map((l) => ({
    ...l,
    daysLeft: computeDaysLeft(l.examDate)
  }));
  const seeExamsWithDays = withComputedDaysLeft(schedule.seeSchedule?.exams || []);

  const enrichedSchedule = {
    ...schedule,
    theoryIa: theoryWithDays,
    allCircularSubjects: allSubjectsWithDays,
    labIa: labWithDays,
    seeSchedule: {
      ...(schedule.seeSchedule || DEFAULT_EXAM_SCHEDULE.seeSchedule),
      exams: seeExamsWithDays
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const upcomingTheory = theoryWithDays.filter((t) => (t.examDate || '') >= todayStr);
  const nextTheory = upcomingTheory.length > 0 ? upcomingTheory[0] : theoryWithDays[0] || null;
  const myBatchLab = labWithDays.find((l) => l.batch === studentBatch) || labWithDays[0] || null;

  return {
    schedule: enrichedSchedule,
    scheduleAvailable: true,
    requestedSemester: sem,
    requestedDepartment: dept,
    hasRequestedTimetable: false,
    nextTheory,
    myBatchLab,
    studentBatch,
    isCR,
    isAdmin
  };
}

/**
 * Get active exam schedule for the student's semester/section
 */
export async function getExamSchedule(req, res) {
  try {
    const payload = await fetchSchedulePayloadForUser(req.user);
    res.json(payload);
  } catch (err) {
    console.error('[ExamController] getExamSchedule error:', err);
    res.status(500).json({ message: 'Failed to retrieve exam schedule.' });
  }
}

/**
 * Student request for missing IA / SEE / Class timetable for their semester
 */
export async function requestTimetable(req, res) {
  try {
    const sem = normalizeSemesterRoman(req.body?.semester || req.user?.semester, '');
    const dept = String(req.body?.department || req.user?.department || 'Computer Science and Engineering').trim();
    const sec = String(req.body?.section || req.user?.section || '').trim();
    const examType = String(req.body?.examType || 'IA / SEE Timetable').trim();
    const note = String(req.body?.note || '').trim();

    if (!sem) {
      return res.status(400).json({ message: 'Semester is required to request a timetable.' });
    }

    const existing = await db.findOne('timetableRequests', {
      userId: req.user._id,
      semester: sem,
      status: 'pending'
    });

    if (existing) {
      return res.json({
        requested: true,
        alreadyRequested: true,
        message: `Your request for Semester ${sem} timetable is already queued for admins.`,
        request: existing
      });
    }

    const reqDoc = await db.insertOne('timetableRequests', {
      userId: req.user._id,
      requesterName: req.user.fullName || req.user.username,
      requesterUsername: req.user.username,
      department: dept,
      semester: sem,
      section: sec,
      examType,
      note,
      status: 'pending',
      createdAt: new Date().toISOString()
    });

    // Notify Admins about the missing semester timetable request
    const allUsers = await db.find('users', {});
    const admins = allUsers.filter(
      (u) =>
        u.role === 'admin' ||
        ['neel_dev', 'neel', 'neel_cse22'].includes(u.username)
    );
    await Promise.allSettled(
      admins.map((admin) =>
        db.insertOne('notifications', {
          userId: admin._id,
          type: 'timetable_request',
          title: `📅 Timetable Requested: Sem ${sem}`,
          message: `${req.user.fullName || req.user.username} requested the ${examType} for ${dept} • Sem ${sem}.`,
          url: '/my-tab',
          read: false,
          createdAt: new Date().toISOString()
        })
      )
    );

    res.status(201).json({
      requested: true,
      alreadyRequested: false,
      message: `Request sent! Admins have been notified to upload Semester ${sem} timetable.`,
      request: reqDoc
    });
  } catch (err) {
    console.error('[ExamController] requestTimetable error:', err);
    res.status(500).json({ message: 'Failed to submit timetable request.' });
  }
}

/**
 * Admin: list student timetable requests
 */
export async function getTimetableRequests(req, res) {
  try {
    const requests = await db.find('timetableRequests', {}, { sort: { createdAt: -1 } });
    res.json({ requests });
  } catch (err) {
    console.error('[ExamController] getTimetableRequests error:', err);
    res.status(500).json({ message: 'Failed to load timetable requests.' });
  }
}

/**
 * Admin: upload & parse IA (CIE) or SEE circular PDF/image with Gemini Vision and publish
 */
export async function uploadAndParseExamCircular(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a circular PDF or image.' });
    }

    const requestedType = req.body.examType || 'auto';
    const requestedSemester = req.body.semester || '';
    const requestedDept = req.body.department || 'All Departments';
    const academicYear = req.body.academicYear || '2026-27';

    const parsed = await parseExamCircularWithGemini({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype || 'application/pdf',
      examType: requestedType,
      semester: requestedSemester,
      department: requestedDept,
      academicYear
    });

    const sem = parsed.semester;
    const dept = String(requestedDept || 'All Departments').trim();

    const existingList = await db.find('examSchedules', { semester: sem });
    let targetDoc =
      existingList.find((s) => s.department === dept) ||
      existingList.find((s) => s.department === 'All Departments') ||
      existingList[0] ||
      null;

    const patch = {
      department: dept,
      semester: sem,
      section: targetDoc?.section || 'ALL',
      academicYear: parsed.academicYear,
      circularTitle: parsed.title,
      circularVersion: `circular-${Date.now()}`,
      lastModifiedAt: new Date().toISOString(),
      lastModifiedBy: req.user.fullName || req.user.username
    };

    if (parsed.examType === 'see') {
      const firstDate = parsed.entries[0]?.examDate || '2027-01-12';
      patch.seeSchedule = {
        ...(targetDoc?.seeSchedule || DEFAULT_EXAM_SCHEDULE.seeSchedule),
        title: parsed.title,
        commencingDate: firstDate,
        circularUploaded: true,
        exams: parsed.entries
      };
      patch.seeFinals = {
        ...(targetDoc?.seeFinals || DEFAULT_EXAM_SCHEDULE.seeFinals),
        title: parsed.title,
        commencingDate: firstDate
      };
    } else if (parsed.examType === 'lab_ia') {
      patch.labIa = parsed.entries.map((entry, i) => ({
        batch: entry.batch || `B${(i % 3) + 1}`,
        code: entry.code,
        name: entry.name,
        examDate: entry.examDate,
        startTime: entry.startTime || '09:00 AM',
        endTime: entry.endTime || '12:00 PM',
        room: 'Lab',
        portions: 'Prescribed Lab Experiments',
        lastUpdatedBy: req.user.fullName || 'Admin'
      }));
    } else {
      patch.theoryIa = parsed.entries;
      patch.allCircularSubjects = parsed.entries;
    }

    let saved;
    if (targetDoc) {
      saved = await db.updateById('examSchedules', targetDoc._id, patch);
    } else {
      saved = await db.insertOne('examSchedules', {
        ...DEFAULT_EXAM_SCHEDULE,
        theoryIa: [],
        allCircularSubjects: [],
        labIa: [],
        ...patch,
        createdAt: new Date().toISOString()
      });
    }

    // Mark matching pending student timetable requests as fulfilled & notify them
    const pendingReqs = await db.find('timetableRequests', {
      semester: sem,
      status: 'pending'
    });
    if (pendingReqs.length > 0) {
      await Promise.allSettled(
        pendingReqs.map(async (r) => {
          await db.updateById('timetableRequests', r._id, {
            status: 'fulfilled',
            fulfilledAt: new Date().toISOString(),
            fulfilledBy: req.user.username
          });
          await db.insertOne('notifications', {
            userId: r.userId,
            type: 'timetable_fulfilled',
            title: `✅ Sem ${sem} Exam Schedule Uploaded`,
            message: `${parsed.title} is now live in your My Tab dashboard.`,
            url: '/my-tab',
            read: false,
            createdAt: new Date().toISOString()
          });
        })
      );
    }

    res.status(201).json({
      message: `✓ Extracted ${parsed.entries.length} subjects (${parsed.examType.toUpperCase()}) for Semester ${sem} and published live!`,
      parsed,
      schedule: saved,
      fulfilledRequestsCount: pendingReqs.length
    });
  } catch (err) {
    console.error('[ExamController] parse-circular error:', err);
    res.status(500).json({ message: err.message || 'Failed to parse exam circular.' });
  }
}

/**
 * Update flexible Lab IA Schedule (CR or Admin only)
 * Strictly verifies section boundary for CR!
 */
export async function updateLabIaSchedule(req, res) {
  try {
    const { department, semester, section, batch, examDate, startTime, endTime, room, portions, faculty } = req.body;

    const targetDept = department || req.user?.department || 'Computer Science and Engineering';
    const targetSem = normalizeSemesterRoman(semester || req.user?.semester, 'V');
    const targetSec = section || req.user?.section || 'C';

    const isNeel =
      req.user.role === 'admin' ||
      req.user.username === 'neel_dev' ||
      req.user.username === 'neel' ||
      req.user.username === 'neel_cse22' ||
      (req.user.email && req.user.email.toLowerCase().includes('neel'));

    if (req.user.role === 'cr' && !isNeel) {
      const crSec = req.user.crSection;
      if (!crSec || crSec.section !== targetSec) {
        return res.status(403).json({
          message: `Forbidden: You are the CR for Section ${crSec?.section || 'Unknown'}. You cannot modify Lab IA schedules for Section ${targetSec}.`
        });
      }
    }

    let schedule = await db.findOne('examSchedules', {
      department: targetDept,
      semester: targetSem,
      section: targetSec
    });

    if (!schedule && targetSem === 'V') {
      schedule = await db.insertOne('examSchedules', {
        ...DEFAULT_EXAM_SCHEDULE,
        department: targetDept,
        semester: targetSem,
        section: targetSec,
        createdAt: new Date().toISOString()
      });
    }

    if (!schedule) {
      return res.status(404).json({ message: `No exam schedule found for Semester ${targetSem}.` });
    }

    const updatedLabIa = (schedule.labIa || []).map((item) => {
      if (item.batch === batch) {
        return {
          ...item,
          examDate: examDate || item.examDate,
          startTime: startTime || item.startTime,
          endTime: endTime || item.endTime,
          room: room || item.room,
          portions: portions || item.portions,
          faculty: faculty || item.faculty,
          lastUpdatedBy: `${req.user.fullName} (Sec ${targetSec} CR)`,
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    });

    const updated = await db.updateById('examSchedules', schedule._id, {
      labIa: updatedLabIa,
      lastModifiedAt: new Date().toISOString(),
      lastModifiedBy: req.user.fullName
    });

    const officialGroup =
      (await db.findOne('groups', { name: `CSE 5th Sem - Section ${targetSec} (Official)` })) ||
      (await db.findOne('groups', { name: 'CSE 5th Sem - Section C (Official)' }));

    if (officialGroup) {
      await db.insertOne('announcements', {
        groupId: officialGroup._id,
        createdBy: req.user._id,
        authorName: req.user.fullName,
        authorRole: 'CR',
        title: `📢 Lab IA Rescheduled: Batch ${batch}`,
        content: `Attention Batch ${batch}: Lab IA has been scheduled for ${examDate} from ${startTime} to ${endTime} in ${room}. Portions: ${portions || 'Prescribed lab programs'}.`,
        isPinned: true,
        createdAt: new Date().toISOString()
      });
    }

    if (req.io) {
      req.io.emit('exam:lab-ia-updated', {
        section: targetSec,
        batch,
        examDate,
        startTime,
        room,
        updatedBy: req.user.fullName
      });
    }

    res.json({
      message: `Lab IA schedule for Batch ${batch} (Sec ${targetSec}) updated and broadcast to classmates!`,
      schedule: updated
    });
  } catch (err) {
    console.error('[ExamController] updateLabIaSchedule error:', err);
    res.status(500).json({ message: 'Failed to update Lab IA schedule.' });
  }
}
