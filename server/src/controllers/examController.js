import { db } from '../db/db.js';
import {
  parseExamCircularWithGemini,
  normalizeSemesterRoman
} from '../services/examCircularParserService.js';
import {
  V_SEM_CIE2_VERSION,
  V_SEM_SEE_VERSION,
  CODE_ALIASES,
  V_SEM_CIE2_ALL_SUBJECTS,
  V_SEM_CSE_THEORY_IA,
  V_SEM_SEE_ALL_EXAMS,
  DEC_2026_SEE_BY_SEMESTER,
  resolveSubjectName
} from '../utils/examCatalog.js';

export { V_SEM_CIE2_VERSION, V_SEM_SEE_VERSION };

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
    hallTicketsRelease: 'Expected Jan 2027'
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
      name: resolveSubjectName(item.code, item.name),
      daysLeft: computeDaysLeft(item.examDate)
    }));
}

async function getStudentCourseCodes(user) {
  if (!user?._id) return new Set();
  const codes = new Set();
  try {
    const [att, gpa] = await Promise.all([
      db.findOne('attendanceRecords', { userId: user._id }).catch(() => null),
      db.findOne('gpaProfiles', { userId: user._id }).catch(() => null)
    ]);
    for (const rawCode of [
      ...(att?.subjects || []).map((s) => s.code),
      ...(gpa?.courses || []).map((c) => c.code)
    ]) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      codes.add(code);
      if (CODE_ALIASES[code]) codes.add(CODE_ALIASES[code]);
    }
  } catch {
    // ignore profile lookup errors
  }
  return codes;
}

function matchSubjectsByCodes(allItems = [], fallbackCore = [], studentCodes = new Set()) {
  if (studentCodes.size > 0 && Array.isArray(allItems) && allItems.length > 0) {
    const matched = allItems.filter((item) =>
      studentCodes.has(String(item.code || '').trim().toUpperCase())
    );
    if (matched.length >= 2) return matched;
  }
  if (Array.isArray(fallbackCore) && fallbackCore.length > 0) return fallbackCore;
  return allItems || [];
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
    semSchedules.find((s) => s.department === dept && s.section === sec) ||
    semSchedules.find((s) => s.department === dept && (!s.section || s.section === 'ALL')) ||
    semSchedules.find((s) => s.department === 'All Departments') ||
    semSchedules[0] ||
    null;

  // Upgrade or seed Sem V CIE-II + Draft SEE
  if (sem === 'V') {
    const needsCie2Upgrade =
      schedule &&
      schedule.circularVersion !== V_SEM_CIE2_VERSION &&
      (schedule.theoryIa || []).some((t) => String(t.examDate || '').startsWith('2026-12-0'));

    const needsSeeUpgrade =
      schedule &&
      schedule.seeSchedule?.seeVersion !== V_SEM_SEE_VERSION &&
      !(schedule.seeSchedule?.circularUploaded && (schedule.seeSchedule?.exams || []).length > 0);

    if (!schedule) {
      schedule = await db.insertOne('examSchedules', {
        ...DEFAULT_EXAM_SCHEDULE,
        department: dept,
        semester: 'V',
        section: sec,
        createdAt: new Date().toISOString()
      });
    } else if (needsCie2Upgrade || needsSeeUpgrade) {
      const patch = {};
      if (needsCie2Upgrade) {
        patch.circularTitle = DEFAULT_EXAM_SCHEDULE.circularTitle;
        patch.circularVersion = V_SEM_CIE2_VERSION;
        patch.theoryIa = DEFAULT_EXAM_SCHEDULE.theoryIa;
        patch.allCircularSubjects = DEFAULT_EXAM_SCHEDULE.allCircularSubjects;
        patch.labIa = (schedule.labIa || []).map((lab) => {
          const isOldDec2To4 = ['2026-12-02', '2026-12-03', '2026-12-04'].includes(lab.examDate);
          if (!isOldDec2To4) return lab;
          const freshLab = DEFAULT_EXAM_SCHEDULE.labIa.find((d) => d.batch === lab.batch);
          return freshLab ? { ...lab, ...freshLab } : lab;
        });
      }
      if (needsSeeUpgrade) {
        patch.seeVersion = V_SEM_SEE_VERSION;
        patch.seeSchedule = DEFAULT_EXAM_SCHEDULE.seeSchedule;
        patch.seeFinals = DEFAULT_EXAM_SCHEDULE.seeFinals;
      }
      schedule = await db.updateById('examSchedules', schedule._id, patch);
    }
  } else if (!schedule && DEC_2026_SEE_BY_SEMESTER[sem]) {
    // Seed ONLY Draft SEE schedule for Sem I / Sem III (Theory IA stays empty until uploaded!)
    const draftSee = DEC_2026_SEE_BY_SEMESTER[sem];
    schedule = await db.insertOne('examSchedules', {
      department: 'All Departments',
      semester: sem,
      section: 'ALL',
      circularTitle: '',
      circularVersion: '',
      seeVersion: V_SEM_SEE_VERSION,
      theoryIa: [],
      allCircularSubjects: [],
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
        hallTicketsRelease: 'Expected Jan 2027'
      },
      createdAt: new Date().toISOString()
    });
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

  const studentCodes = await getStudentCourseCodes(user);
  const personalizedTheory = matchSubjectsByCodes(
    schedule.allCircularSubjects,
    schedule.theoryIa,
    studentCodes
  );
  const personalizedSee = matchSubjectsByCodes(
    schedule.seeSchedule?.allExams || schedule.seeSchedule?.exams,
    schedule.seeSchedule?.exams,
    studentCodes
  );

  const theoryWithDays = withComputedDaysLeft(personalizedTheory);
  const allSubjectsWithDays = withComputedDaysLeft(schedule.allCircularSubjects || personalizedTheory);
  const labWithDays = (schedule.labIa || []).map((l) => ({
    ...l,
    daysLeft: computeDaysLeft(l.examDate)
  }));
  const seeExamsWithDays = withComputedDaysLeft(personalizedSee);
  const allSeeExamsWithDays = withComputedDaysLeft(
    schedule.seeSchedule?.allExams || schedule.seeSchedule?.exams || []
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
