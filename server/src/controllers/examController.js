import { db } from '../db/db.js';
import {
  parseExamCircularWithGemini,
  normalizeSemesterRoman
} from '../services/examCircularParserService.js';
import {
  V_SEM_CIE2_VERSION,
  V_SEM_SEE_VERSION,
  V_SEM_LAB_VERSION,
  ONE_CREDIT_CIE2_VERSION,
  ONE_CREDIT_CIE2_LAB_ROOMS,
  ONE_CREDIT_CIE2_BY_SEMESTER,
  CODE_ALIASES,
  V_SEM_CIE2_ALL_SUBJECTS,
  V_SEM_CSE_THEORY_IA,
  V_SEM_SEE_ALL_EXAMS,
  DEC_2026_SEE_BY_SEMESTER,
  getDepartmentSubjectCodes,
  resolveSubjectName
} from '../utils/examCatalog.js';

export { V_SEM_CIE2_VERSION, V_SEM_SEE_VERSION, V_SEM_LAB_VERSION };

const STALE_LAB_PLACEHOLDER_DATES = new Set([
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18'
]);

const V_SEM_SEE_CORE_EXAMS = V_SEM_SEE_ALL_EXAMS.filter((e) =>
  DEC_2026_SEE_BY_SEMESTER.V.coreCodes.includes(e.code)
);

export const DEFAULT_EXAM_SCHEDULE = {
  department: 'Computer Science and Engineering',
  semester: 'V',
  section: 'C',
  circularTitle: 'UG (B.E) - Fifth Semester Continuous Internal Evaluation (CIE) - II Time Table',
  circularVersion: V_SEM_CIE2_VERSION,
  seeVersion: V_SEM_SEE_VERSION,
  labVersion: V_SEM_LAB_VERSION,
  theoryIa: V_SEM_CSE_THEORY_IA,
  allCircularSubjects: V_SEM_CIE2_ALL_SUBJECTS,
  labIa: [
    {
      batch: 'ALL',
      code: 'IPCC-LAB',
      name: 'IPCC Courses Lab Examination',
      examDate: '2026-12-28',
      startTime: '09:00 AM',
      endTime: '04:30 PM',
      room: 'Respective Dept Labs',
      portions: 'Official IPCC Lab Examination Window (Dec 28 – Jan 02)',
      lastUpdatedBy: 'Exam Section Circular'
    },
    {
      batch: 'ALL',
      code: 'ASIP-LAB',
      name: 'ASIP SEE Lab Examination',
      examDate: '2027-01-09',
      startTime: '09:00 AM',
      endTime: '04:30 PM',
      room: 'Respective Labs',
      portions: 'Official ASIP Semester End Practical Examination',
      lastUpdatedBy: 'Exam Section Circular'
    },
    {
      batch: 'ALL',
      code: 'SEE-LAB',
      name: 'SEE Practical Lab Examinations',
      examDate: '2027-01-11',
      startTime: '09:00 AM',
      endTime: '04:30 PM',
      room: 'Respective Dept Labs',
      portions: 'External SEE Lab Examination Window (Jan 11 – Jan 20)',
      lastUpdatedBy: 'Exam Section Circular'
    }
  ],
  seeSchedule: {
    title: 'Draft Timetable for Eligible students of Dec 2026 – Jan 2027 SEE',
    commencingDate: '2027-01-22',
    circularUploaded: true,
    isDraft: true,
    seeVersion: V_SEM_SEE_VERSION,
    exams: V_SEM_SEE_CORE_EXAMS,
    allExams: V_SEM_SEE_ALL_EXAMS
  },
  seeFinals: {
    title: 'Draft Timetable for Eligible students of Dec 2026 – Jan 2027 SEE',
    commencingDate: '2027-01-22',
    eligibilityNotice: 'Strict VTU requirement: Minimum 75% attendance in each course and 20/50 CIE passing marks.',
    hallTicketsRelease: '2027-01-07'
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

function resolveRoomForDept(item, dept) {
  if (item?.labRoomsByDept && typeof item.labRoomsByDept === 'object') {
    return item.labRoomsByDept[dept] || item.labRoomsByDept['All Departments'] || item.room || '';
  }
  return item?.room || '';
}

function withComputedDaysLeft(items = [], dept = 'Computer Science and Engineering') {
  return [...items]
    .sort((a, b) => String(a.examDate || '').localeCompare(String(b.examDate || '')))
    .map((item) => ({
      ...item,
      name: resolveSubjectName(item.code, item.name),
      room: resolveRoomForDept(item, dept),
      allDeptRooms: item?.labRoomsByDept?.['All Departments'] || item?.allDeptRooms || '',
      daysLeft: computeDaysLeft(item.examDate)
    }));
}

function extractCodesFromTimetable(timetableDoc) {
  const extracted = [];
  for (const dayEntry of timetableDoc?.days || []) {
    for (const cls of dayEntry?.classes || []) {
      if (cls?.code) extracted.push(cls.code);
    }
  }
  return extracted;
}

async function getStudentCourseCodes(user, dept, sem, sec) {
  const codes = new Set();
  const addCode = (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return;
    codes.add(code);
    if (CODE_ALIASES[code]) codes.add(CODE_ALIASES[code]);
  };

  try {
    const [att, gpa, classTimetables] = await Promise.all([
      user?._id ? db.findOne('attendanceRecords', { userId: user._id }).catch(() => null) : null,
      user?._id ? db.findOne('gpaProfiles', { userId: user._id }).catch(() => null) : null,
      db.find('timetables', { department: dept, semester: sem }).catch(() => [])
    ]);

    const attMatchesDept = !att?.department || att.department === dept;
    if (attMatchesDept) {
      for (const s of att?.subjects || []) addCode(s.code);
    }
    for (const c of gpa?.courses || []) addCode(c.code);

    // If profile has fewer than 2 codes (or matches current dept timetable), merge uploaded class timetable codes
    if (codes.size < 2 && Array.isArray(classTimetables) && classTimetables.length > 0) {
      const targetTt =
        classTimetables.find((t) => t.section === sec) || classTimetables[0];
      for (const rawCode of extractCodesFromTimetable(targetTt)) {
        addCode(rawCode);
      }
    }
  } catch {
    // ignore profile lookup errors
  }
  return codes;
}

function matchSubjectsByCodes(allItems = [], fallbackCore = [], studentCodes = new Set(), deptCodes = new Set()) {
  if (Array.isArray(allItems) && allItems.length > 0) {
    // Small common / one-credit circulars (e.g. Sem I/III 1-credit CIE-II) apply to all branches
    if (allItems.every((item) => item?.isOneCredit) || allItems.length <= 3) {
      return allItems;
    }
    if (studentCodes.size > 0) {
      const matched = allItems.filter((item) =>
        studentCodes.has(String(item.code || '').trim().toUpperCase())
      );
      if (matched.length >= 2) return matched;
    }
    if (deptCodes.size > 0) {
      const deptMatched = allItems.filter((item) =>
        deptCodes.has(String(item.code || '').trim().toUpperCase())
      );
      if (deptMatched.length >= 2) return deptMatched;
    }
  }
  if (Array.isArray(fallbackCore) && fallbackCore.length > 0) return fallbackCore;
  return allItems || [];
}

function patchBefmk506OneCredit(list = []) {
  return (list || []).map((item) => {
    if (String(item?.code || '').trim().toUpperCase() !== 'BEFMK506') return item;
    return {
      ...item,
      startTime: '10:00 AM',
      endTime: '11:00 AM',
      isOneCredit: true,
      labRoomsByDept: ONE_CREDIT_CIE2_LAB_ROOMS
    };
  });
}

/**
 * Load active exam schedule payload for the user's semester/department/section.
 * Serves Semester V CIE-II + Draft SEE, and Semester I/III Draft SEE without cloning Sem V Theory IA.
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
    semSchedules.find((s) => s.department === dept && s.section === sec && s.circularVersion === V_SEM_CIE2_VERSION) ||
    semSchedules.find((s) => s.department === dept && s.section === sec) ||
    semSchedules.find((s) => s.department === dept && (!s.section || s.section === 'ALL')) ||
    semSchedules.find((s) => s.department === 'All Departments') ||
    semSchedules.find((s) => s.circularVersion === V_SEM_CIE2_VERSION) ||
    semSchedules[0] ||
    null;

  // Upgrade or seed Sem V CIE-II + Draft SEE + updated IPCC/SEE Lab schedule
  if (sem === 'V') {
    const needsFullCie2Upgrade =
      schedule &&
      schedule.circularVersion !== V_SEM_CIE2_VERSION &&
      (schedule.theoryIa || []).some((t) => String(t.examDate || '').startsWith('2026-12-0'));

    const needsOneCreditCie2Patch =
      schedule &&
      !needsFullCie2Upgrade &&
      schedule.circularVersion !== V_SEM_CIE2_VERSION;

    const needsSeeUpgrade =
      schedule &&
      schedule.seeSchedule?.seeVersion !== V_SEM_SEE_VERSION &&
      !(schedule.seeSchedule?.circularUploaded && (schedule.seeSchedule?.exams || []).length > 0);

    const needsLabUpgrade =
      schedule &&
      schedule.labVersion !== V_SEM_LAB_VERSION &&
      (schedule.labIa || []).some((l) => STALE_LAB_PLACEHOLDER_DATES.has(String(l.examDate || '').trim()));

    if (!schedule) {
      schedule = await db.insertOne('examSchedules', {
        ...DEFAULT_EXAM_SCHEDULE,
        department: dept,
        semester: 'V',
        section: sec,
        createdAt: new Date().toISOString()
      });
    } else if (needsFullCie2Upgrade || needsOneCreditCie2Patch || needsSeeUpgrade || needsLabUpgrade) {
      const patch = {};
      if (needsFullCie2Upgrade) {
        patch.circularTitle = DEFAULT_EXAM_SCHEDULE.circularTitle;
        patch.circularVersion = V_SEM_CIE2_VERSION;
        patch.theoryIa = DEFAULT_EXAM_SCHEDULE.theoryIa;
        patch.allCircularSubjects = DEFAULT_EXAM_SCHEDULE.allCircularSubjects;
      } else if (needsOneCreditCie2Patch) {
        patch.circularVersion = V_SEM_CIE2_VERSION;
        patch.theoryIa = patchBefmk506OneCredit(schedule.theoryIa);
        patch.allCircularSubjects = patchBefmk506OneCredit(schedule.allCircularSubjects);
      }
      if (needsLabUpgrade || needsFullCie2Upgrade) {
        const customLabs = (schedule.labIa || []).filter(
          (lab) => !STALE_LAB_PLACEHOLDER_DATES.has(String(lab.examDate || '').trim())
        );
        patch.labVersion = V_SEM_LAB_VERSION;
        patch.labIa = customLabs.length > 0 ? customLabs : DEFAULT_EXAM_SCHEDULE.labIa;
      }
      if (needsSeeUpgrade) {
        patch.seeVersion = V_SEM_SEE_VERSION;
        patch.seeSchedule = DEFAULT_EXAM_SCHEDULE.seeSchedule;
        patch.seeFinals = DEFAULT_EXAM_SCHEDULE.seeFinals;
      }
      schedule = await db.updateById('examSchedules', schedule._id, patch);
    }
  } else if (DEC_2026_SEE_BY_SEMESTER[sem]) {
    const draftSee = DEC_2026_SEE_BY_SEMESTER[sem];
    const oneCreditTheory = ONE_CREDIT_CIE2_BY_SEMESTER[sem] || [];
    if (!schedule) {
      schedule = await db.insertOne('examSchedules', {
        department: 'All Departments',
        semester: sem,
        section: 'ALL',
        circularTitle: oneCreditTheory.length > 0 ? 'One Credit Course CIE II Examination (Dec 21–22, 2026)' : '',
        circularVersion: oneCreditTheory.length > 0 ? ONE_CREDIT_CIE2_VERSION : '',
        oneCreditCie2Version: ONE_CREDIT_CIE2_VERSION,
        seeVersion: V_SEM_SEE_VERSION,
        theoryIa: oneCreditTheory,
        allCircularSubjects: oneCreditTheory,
        labIa: [],
        seeSchedule: {
          title: 'Draft Timetable for Eligible students of Dec 2026 – Jan 2027 SEE',
          commencingDate: draftSee.commencingDate,
          circularUploaded: true,
          isDraft: true,
          seeVersion: V_SEM_SEE_VERSION,
          exams: draftSee.allExams,
          allExams: draftSee.allExams
        },
        seeFinals: {
          title: 'Draft Timetable for Eligible students of Dec 2026 – Jan 2027 SEE',
          commencingDate: draftSee.commencingDate,
          eligibilityNotice: 'Strict VTU requirement: Minimum 75% attendance in each course and 20/50 CIE passing marks.',
          hallTicketsRelease: '2027-01-07'
        },
        createdAt: new Date().toISOString()
      });
    } else if (oneCreditTheory.length > 0 && schedule.oneCreditCie2Version !== ONE_CREDIT_CIE2_VERSION) {
      const existingCodes = new Set((schedule.theoryIa || []).map((t) => String(t.code || '').toUpperCase()));
      const mergedTheory = [
        ...(schedule.theoryIa || []),
        ...oneCreditTheory.filter((o) => !existingCodes.has(String(o.code || '').toUpperCase()))
      ];
      const existingAllCodes = new Set((schedule.allCircularSubjects || []).map((t) => String(t.code || '').toUpperCase()));
      const mergedAll = [
        ...(schedule.allCircularSubjects || []),
        ...oneCreditTheory.filter((o) => !existingAllCodes.has(String(o.code || '').toUpperCase()))
      ];
      schedule = await db.updateById('examSchedules', schedule._id, {
        circularTitle: schedule.circularTitle || 'One Credit Course CIE II Examination (Dec 21–22, 2026)',
        oneCreditCie2Version: ONE_CREDIT_CIE2_VERSION,
        theoryIa: mergedTheory,
        allCircularSubjects: mergedAll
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
      iaAvailable: false,
      seeAvailable: false,
      requestedSemester: sem,
      requestedDepartment: dept,
      hasRequestedTimetable: Boolean(existingReq),
      nextTheory: null,
      nextSee: null,
      myBatchLab: null,
      studentBatch,
      isCR,
      isAdmin
    };
  }

  const studentCodes = await getStudentCourseCodes(user, dept, sem, sec);
  const deptCodes = getDepartmentSubjectCodes(dept, sem);
  const personalizedTheory = matchSubjectsByCodes(
    schedule.allCircularSubjects,
    schedule.theoryIa,
    studentCodes,
    deptCodes
  );
  const personalizedSee = matchSubjectsByCodes(
    schedule.seeSchedule?.allExams || schedule.seeSchedule?.exams,
    schedule.seeSchedule?.exams,
    studentCodes,
    deptCodes
  );

  const theoryWithDays = withComputedDaysLeft(personalizedTheory, dept);
  const allSubjectsWithDays = withComputedDaysLeft(schedule.allCircularSubjects || personalizedTheory, dept);
  const labWithDays = (schedule.labIa || []).map((l) => ({
    ...l,
    room: resolveRoomForDept(l, dept),
    daysLeft: computeDaysLeft(l.examDate)
  }));
  const seeExamsWithDays = withComputedDaysLeft(personalizedSee, dept);
  const allSeeExamsWithDays = withComputedDaysLeft(
    schedule.seeSchedule?.allExams || schedule.seeSchedule?.exams || [],
    dept
  );

  const iaAvailable = theoryWithDays.length > 0;
  const seeAvailable = seeExamsWithDays.length > 0;
  const scheduleAvailable = iaAvailable || seeAvailable || labWithDays.length > 0;

  const existingReq = !iaAvailable && user?._id
    ? await db.findOne('timetableRequests', {
        userId: user._id,
        semester: sem,
        status: 'pending'
      })
    : null;

  const enrichedSchedule = {
    ...schedule,
    theoryIa: theoryWithDays,
    allCircularSubjects: allSubjectsWithDays,
    labIa: labWithDays,
    seeSchedule: {
      ...(schedule.seeSchedule || DEFAULT_EXAM_SCHEDULE.seeSchedule),
      exams: seeExamsWithDays,
      allExams: allSeeExamsWithDays
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const upcomingTheory = theoryWithDays.filter((t) => (t.examDate || '') >= todayStr);
  const nextTheory = upcomingTheory.length > 0 ? upcomingTheory[0] : theoryWithDays[0] || null;
  const upcomingSee = seeExamsWithDays.filter((e) => (e.examDate || '') >= todayStr);
  const nextSee = upcomingSee.length > 0 ? upcomingSee[0] : seeExamsWithDays[0] || null;
  const myBatchLab = labWithDays.find((l) => l.batch === studentBatch) || labWithDays[0] || null;

  return {
    schedule: enrichedSchedule,
    scheduleAvailable,
    iaAvailable,
    seeAvailable,
    requestedSemester: sem,
    requestedDepartment: dept,
    hasRequestedTimetable: Boolean(existingReq),
    nextTheory,
    nextSee,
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
 * Admin: upload & parse single- or multi-semester IA (CIE) / SEE circular PDF/image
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

    const dept = String(requestedDept || 'All Departments').trim();
    const groups = parsed.schedulesBySemester || [{ semester: parsed.semester, entries: parsed.entries }];
    const savedSchedules = [];
    let totalSubjects = 0;
    let totalFulfilled = 0;

    for (const group of groups) {
      const sem = group.semester;
      const entries = group.entries || [];
      if (entries.length === 0) continue;
      totalSubjects += entries.length;

      const existingList = await db.find('examSchedules', { semester: sem });
      const targetDoc =
        existingList.find((s) => s.department === dept) ||
        existingList.find((s) => s.department === 'All Departments') ||
        existingList[0] ||
        null;

      const patch = {
        department: targetDoc?.department || dept,
        semester: sem,
        section: targetDoc?.section || 'ALL',
        academicYear: parsed.academicYear,
        lastModifiedAt: new Date().toISOString(),
        lastModifiedBy: req.user.fullName || req.user.username
      };

      if (parsed.examType === 'see') {
        const firstDate = entries[0]?.examDate || '2027-01-21';
        patch.seeVersion = `see-circular-${Date.now()}`;
        patch.seeSchedule = {
          ...(targetDoc?.seeSchedule || DEFAULT_EXAM_SCHEDULE.seeSchedule),
          title: parsed.title,
          commencingDate: firstDate,
          circularUploaded: true,
          isDraft: parsed.isDraft,
          seeVersion: patch.seeVersion,
          exams: entries,
          allExams: entries
        };
        patch.seeFinals = {
          ...(targetDoc?.seeFinals || DEFAULT_EXAM_SCHEDULE.seeFinals),
          title: parsed.title,
          commencingDate: firstDate
        };
      } else if (parsed.examType === 'lab_ia') {
        patch.labIa = entries.map((entry, i) => ({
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
        patch.circularTitle = parsed.title;
        patch.circularVersion = `circular-${Date.now()}`;
        patch.theoryIa = entries;
        patch.allCircularSubjects = entries;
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
          seeSchedule: {
            title: 'VTU Semester End Examinations (SEE)',
            commencingDate: '2027-01-21',
            circularUploaded: false,
            exams: [],
            allExams: []
          },
          ...patch,
          createdAt: new Date().toISOString()
        });
      }
      savedSchedules.push(saved);

      const pendingReqs = await db.find('timetableRequests', {
        semester: sem,
        status: 'pending'
      });
      if (pendingReqs.length > 0) {
        totalFulfilled += pendingReqs.length;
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
    }

    const semLabels = groups.map((g) => `Sem ${g.semester}`).join(', ');
    res.status(201).json({
      message: `✓ Extracted ${totalSubjects} entries (${parsed.examType.toUpperCase()}) across ${semLabels} and published live!`,
      parsed,
      schedules: savedSchedules,
      fulfilledRequestsCount: totalFulfilled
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

/**
 * Admin (No AI): Get raw stored exam schedule for any semester for manual editing
 */
export async function getAdminExamSchedule(req, res) {
  try {
    const sem = normalizeSemesterRoman(req.query.semester, 'V');
    const payload = await fetchSchedulePayloadForUser({
      ...req.user,
      semester: sem,
      department: req.query.department || req.user?.department || 'Computer Science and Engineering'
    });
    const rawSchedules = await db.find('examSchedules', { semester: sem });
    const rawSchedule =
      rawSchedules.find((s) => s._id === payload.schedule?._id) || rawSchedules[0] || payload.schedule || null;

    res.json({
      semester: sem,
      schedule: rawSchedule
    });
  } catch (err) {
    console.error('[ExamController] getAdminExamSchedule error:', err);
    res.status(500).json({ message: 'Failed to load exam schedule for editing.' });
  }
}

/**
 * Admin (No AI): Manually add, update, or delete an exam entry (Theory IA, Lab IA, or SEE)
 */
export async function upsertManualExamEntry(req, res) {
  try {
    const {
      semester,
      department = 'All Departments',
      category = 'theory_ia', // 'theory_ia' | 'lab_ia' | 'see'
      action = 'add', // 'add' | 'update' | 'delete'
      index,
      entry = {},
      circularTitle
    } = req.body || {};

    const sem = normalizeSemesterRoman(semester, 'V');
    const cleanDept = String(department || 'All Departments').trim();

    if (action !== 'delete' && (!String(entry.name || '').trim() || !String(entry.examDate || '').trim())) {
      return res.status(400).json({ message: 'Subject name and exam date are required.' });
    }

    const semSchedules = await db.find('examSchedules', { semester: sem });
    let schedule =
      semSchedules.find((s) => s.department === cleanDept) ||
      semSchedules.find((s) => s.department === 'All Departments') ||
      semSchedules[0] ||
      null;

    if (!schedule) {
      schedule = await db.insertOne('examSchedules', {
        department: cleanDept,
        semester: sem,
        section: 'ALL',
        circularTitle: circularTitle || `Semester ${sem} Exam Schedule`,
        circularVersion: `manual-${Date.now()}`,
        theoryIa: [],
        allCircularSubjects: [],
        labIa: [],
        seeSchedule: {
          title: `Semester ${sem} SEE Schedule`,
          commencingDate: entry.examDate || '2027-01-21',
          circularUploaded: false,
          exams: [],
          allExams: []
        },
        seeFinals: DEFAULT_EXAM_SCHEDULE.seeFinals,
        createdAt: new Date().toISOString()
      });
    }

    const normalizedEntry = {
      code: String(entry.code || '').trim().toUpperCase(),
      name: String(entry.name || '').trim(),
      examDate: String(entry.examDate || '').trim(),
      startTime: String(entry.startTime || '').trim(),
      endTime: String(entry.endTime || '').trim(),
      room: String(entry.room || '').trim(),
      ...(category === 'lab_ia'
        ? {
            batch: String(entry.batch || 'ALL').trim().toUpperCase(),
            portions: String(entry.portions || 'Prescribed Lab Experiments').trim(),
            lastUpdatedBy: req.user.fullName || req.user.username
          }
        : {}),
      ...(entry.isOneCredit ? { isOneCredit: true } : {}),
      manualEditedAt: new Date().toISOString()
    };

    const patch = {
      lastModifiedAt: new Date().toISOString(),
      lastModifiedBy: req.user.fullName || req.user.username
    };
    if (circularTitle) patch.circularTitle = String(circularTitle).trim();

    const applyListMutation = (list = []) => {
      const next = [...(Array.isArray(list) ? list : [])];
      const idx = Number(index);
      if (action === 'delete') {
        if (!Number.isInteger(idx) || idx < 0 || idx >= next.length) {
          throw new Error('Invalid entry index to delete.');
        }
        next.splice(idx, 1);
      } else if (action === 'update') {
        if (!Number.isInteger(idx) || idx < 0 || idx >= next.length) {
          throw new Error('Invalid entry index to update.');
        }
        next[idx] = { ...next[idx], ...normalizedEntry };
      } else {
        next.push(normalizedEntry);
      }
      return next.sort((a, b) => String(a.examDate || '').localeCompare(String(b.examDate || '')));
    };

    if (category === 'lab_ia') {
      patch.labIa = applyListMutation(schedule.labIa);
    } else if (category === 'see') {
      const baseSee = schedule.seeSchedule || {
        title: `Semester ${sem} SEE Schedule`,
        commencingDate: normalizedEntry.examDate || '2027-01-21',
        circularUploaded: true,
        exams: [],
        allExams: []
      };
      const baseList =
        Array.isArray(baseSee.allExams) && baseSee.allExams.length > 0 ? baseSee.allExams : baseSee.exams || [];
      const nextSee = applyListMutation(baseList);
      patch.seeSchedule = {
        ...baseSee,
        circularUploaded: nextSee.length > 0,
        commencingDate: nextSee[0]?.examDate || baseSee.commencingDate,
        exams: nextSee,
        allExams: nextSee
      };
    } else {
      const baseList =
        Array.isArray(schedule.allCircularSubjects) && schedule.allCircularSubjects.length > 0
          ? schedule.allCircularSubjects
          : schedule.theoryIa || [];
      const nextTheory = applyListMutation(baseList);
      patch.theoryIa = nextTheory;
      patch.allCircularSubjects = nextTheory;
      if (!schedule.circularTitle && !patch.circularTitle) {
        patch.circularTitle = `Semester ${sem} Internal Assessment Schedule`;
      }
    }

    const updated = await db.updateById('examSchedules', schedule._id, patch);

    if (action !== 'delete') {
      const pendingReqs = await db.find('timetableRequests', { semester: sem, status: 'pending' });
      if (pendingReqs.length > 0) {
        await Promise.allSettled(
          pendingReqs.map((r) =>
            db.updateById('timetableRequests', r._id, {
              status: 'fulfilled',
              fulfilledAt: new Date().toISOString(),
              fulfilledBy: req.user.username
            })
          )
        );
      }
    }

    res.json({
      message:
        action === 'delete'
          ? `Removed exam entry from Sem ${sem}.`
          : action === 'update'
          ? `Updated "${normalizedEntry.name}" in Sem ${sem}.`
          : `Added "${normalizedEntry.name}" to Sem ${sem} (no AI used).`,
      schedule: updated
    });
  } catch (err) {
    console.error('[ExamController] upsertManualExamEntry error:', err);
    res.status(err.message?.includes('Invalid entry') ? 400 : 500).json({
      message: err.message || 'Failed to save manual exam entry.'
    });
  }
}
