import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { CONFIG } from '../config/index.js';
import { db } from '../db/db.js';
import {
  fetchAtriaPortalRecords,
  verifyAtriaPortalOtp,
  resendAtriaPortalOtp
} from '../services/atriaPortalService.js';
import { parseTimetableWithGemini, parseAllTimetablesWithGemini } from '../services/timetableParserService.js';
import { isSuperAdmin } from '../middleware/auth.js';
import { applyPortalDataToGpa } from './gpaController.js';

// Subject alias dictionary to normalize codes between portal and curriculum
export const SUBJECT_ALIASES = {
  'BAINB501': 'BAICB501',
  'BAICB501': 'BAICB501',
  'BSTQAB515': 'BSTQAB515A',
  'BSTQAB515A': 'BSTQAB515A'
};

// Default academic data matching Atria Institute of Technology CSE Sem V Sec C
export const DEFAULT_ATTENDANCE = {
  theory: [
    { name: "Artificial Intelligence Concepts and Practice", code: "BAICB501", conducted: 14, present: 10, absent: 4, section: "theory" },
    { name: "Computer Networks and Security", code: "BCNSB502", conducted: 16, present: 12, absent: 4, section: "theory" },
    { name: "Intelligent Data Analytics", code: "BIDAB503", conducted: 10, present: 9, absent: 1, section: "theory" },
    { name: "Software Testing and Quality Assurance", code: "BSTQAB515A", conducted: 8, present: 7, absent: 1, section: "theory" },
    { name: "Economics and Financial Management", code: "BEFMK506", conducted: 8, present: 6, absent: 2, section: "theory" },
    { name: "Research Methodology and IPR", code: "BRMIK504", conducted: 0, present: 0, absent: 0, section: "theory" } // 0-conducted edge case
  ],
  laboratory: [
    { name: "React and Node JS Lab", code: "BRALB507", conducted: 4, present: 4, absent: 0, section: "laboratory" },
    { name: "Intelligent Data Analytics Lab", code: "BIDAB503L", conducted: 4, present: 3, absent: 1, section: "laboratory" },
    { name: "Artificial Intelligence Concepts Lab", code: "BAICB501L", conducted: 4, present: 1, absent: 3, section: "laboratory" },
    { name: "Computer Networks and Security Lab", code: "BCNSB502L", conducted: 2, present: 2, absent: 0, section: "laboratory" }
  ],
  electives: [],
  extractedAt: new Date().toISOString()
};

export const DEFAULT_TIMETABLE = {
  academicYear: "2026-27",
  semester: "V",
  section: "C",
  roomNo: "LE52",
  classCoordinator: "Ms. Pratyusha R",
  effectiveFrom: "31/08/2026",
  breaks: [
    { name: "Morning Tea Break", start: "10:30", end: "10:45", icon: "tea" },
    { name: "Lunch Break", start: "12:45", end: "13:30", icon: "lunch" }
  ],
  days: [
    {
      day: "Monday",
      classes: [
        { start: "08:30", end: "09:30", code: "BSTQAB515A", subject: "Software Testing & QA", faculty: "Prof. Pallavi U (PU)", batch: "ALL", room: "LE52" },
        { start: "09:30", end: "10:30", code: "BIDAB503", subject: "Intelligent Data Analytics", faculty: "Dr. Devi Kannan (DK)", batch: "ALL", room: "LE52" },
        { start: "10:30", end: "10:45", isBreak: true, subject: "Tea Break" },
        { start: "10:45", end: "12:45", code: "BCNSB502L", subject: "CNS Lab", faculty: "Ms. Shammi L (SL)", batch: "B1", room: "Lab 508", isLab: true },
        { start: "10:45", end: "12:45", code: "BAICB501L", subject: "AI Lab", faculty: "Prof. Preetha M (PM)", batch: "B2", room: "Lab A1", isLab: true },
        { start: "10:45", end: "12:45", code: "BIDAB503L", subject: "IDA Lab", faculty: "Dr. Devi Kannan (DK)", batch: "B3", room: "Lab 509", isLab: true },
        { start: "12:45", end: "13:30", isBreak: true, subject: "Lunch Break" },
        { start: "13:30", end: "14:30", code: "BEFMK506", subject: "Economics & Financial Mgmt", faculty: "Ms. P R Madhushree (PRM)", batch: "ALL", room: "LE52" },
        { start: "14:30", end: "15:30", code: "BSTQAB515A", subject: "Software Testing & QA", faculty: "Prof. Pallavi U (PU)", batch: "ALL", room: "LE52" },
        { start: "15:30", end: "17:30", code: "TPEC1", subject: "Technical Proficiency Course 1", faculty: "Faculty", batch: "ALL", room: "LE52" }
      ]
    },
    {
      day: "Tuesday",
      classes: [
        { start: "08:30", end: "10:30", code: "BCNSB502L", subject: "CNS Lab", faculty: "Ms. Shammi L (SL)", batch: "B2", room: "Lab 508", isLab: true },
        { start: "08:30", end: "10:30", code: "BRALB507", subject: "React & Node JS Lab", faculty: "Prof. Pratyusha R (PR)", batch: "B3", room: "Lab 326", isLab: true },
        { start: "08:30", end: "10:30", code: "BIDAB503L", subject: "IDA Lab", faculty: "Dr. Devi Kannan (DK)", batch: "B1", room: "Lab 314", isLab: true },
        { start: "10:30", end: "10:45", isBreak: true, subject: "Tea Break" },
        { start: "10:45", end: "11:45", code: "BIDAB503", subject: "Intelligent Data Analytics", faculty: "Dr. Devi Kannan (DK)", batch: "ALL", room: "LE52" },
        { start: "11:45", end: "12:45", code: "BAICB501", subject: "AI & Applications", faculty: "Prof. Preetha M (PM)", batch: "ALL", room: "LE52" },
        { start: "12:45", end: "13:30", isBreak: true, subject: "Lunch Break" },
        { start: "13:30", end: "14:30", code: "BCNSB502", subject: "Computer Networks & Security", faculty: "Ms. Shammi L (SL)", batch: "ALL", room: "LE52" },
        { start: "14:30", end: "16:30", code: "NCMC", subject: "Non-Credit Mandatory Course", faculty: "Coordinator", batch: "ALL", room: "LE52" }
      ]
    },
    {
      day: "Wednesday",
      classes: [
        { start: "08:30", end: "09:30", code: "BSTQAB515A", subject: "Software Testing & QA", faculty: "Prof. Pallavi U (PU)", batch: "ALL", room: "LE52" },
        { start: "09:30", end: "10:30", code: "BIDAB503", subject: "Intelligent Data Analytics", faculty: "Dr. Devi Kannan (DK)", batch: "ALL", room: "LE52" },
        { start: "10:30", end: "10:45", isBreak: true, subject: "Tea Break" },
        { start: "10:45", end: "12:45", code: "BCNSB502L", subject: "CNS Lab", faculty: "Ms. Shammi L (SL)", batch: "B3", room: "Lab 508", isLab: true },
        { start: "10:45", end: "12:45", code: "BRALB507", subject: "React & Node JS Lab", faculty: "Prof. Pratyusha R (PR)", batch: "B2", room: "Lab 326", isLab: true },
        { start: "10:45", end: "12:45", code: "BAICB501L", subject: "AI Lab", faculty: "Ms. Chandana B (CB)", batch: "B1", room: "Lab 509", isLab: true },
        { start: "12:45", end: "13:30", isBreak: true, subject: "Lunch Break" },
        { start: "13:30", end: "14:30", code: "BAICB501", subject: "AI & Applications", faculty: "Prof. Preetha M (PM)", batch: "ALL", room: "LE52" },
        { start: "14:30", end: "16:30", code: "SKILL", subject: "Skill Enhancement", faculty: "Coordinator", batch: "ALL", room: "LE52" }
      ]
    },
    {
      day: "Thursday",
      classes: [
        { start: "08:30", end: "10:30", code: "BAICB501L", subject: "AI Lab", faculty: "Ms. Chandana B (CB)", batch: "B3", room: "Lab A1", isLab: true },
        { start: "08:30", end: "10:30", code: "BRALB507", subject: "React & Node JS Lab", faculty: "Prof. Pratyusha R (PR)", batch: "B1", room: "Lab 326", isLab: true },
        { start: "08:30", end: "10:30", code: "BIDAB503L", subject: "IDA Lab", faculty: "Dr. Devi Kannan (DK)", batch: "B2", room: "Lab 509", isLab: true },
        { start: "10:30", end: "10:45", isBreak: true, subject: "Tea Break" },
        { start: "10:45", end: "11:45", code: "BAICB501", subject: "AI & Applications", faculty: "Prof. Preetha M (PM)", batch: "ALL", room: "LE52" },
        { start: "11:45", end: "12:45", code: "BCNSB502", subject: "Computer Networks & Security", faculty: "Ms. Shammi L (SL)", batch: "ALL", room: "LE52" },
        { start: "12:45", end: "13:30", isBreak: true, subject: "Lunch Break" },
        { start: "13:30", end: "17:30", code: "BASDPK588", subject: "Sustainability Development Project - 3", faculty: "Department Mentors", batch: "ALL", room: "Lab Center", type: "project" }
      ]
    },
    {
      day: "Friday",
      classes: [
        { start: "08:30", end: "09:30", code: "BCNSB502", subject: "Computer Networks & Security", faculty: "Ms. Shammi L (SL)", batch: "ALL", room: "LE52" },
        { start: "09:30", end: "10:30", code: "BEFMK506", subject: "Economics & Financial Mgmt", faculty: "Ms. P R Madhushree (PRM)", batch: "ALL", room: "LE52" },
        { start: "10:30", end: "10:45", isBreak: true, subject: "Tea Break" },
        { start: "10:45", end: "11:45", code: "BRMIK504", subject: "Research Methodology & IPR", faculty: "Ms. Tanzeem M (TM)", batch: "ALL", room: "LE52" },
        { start: "11:45", end: "12:45", code: "LIBRARY", subject: "Library Session", faculty: "Librarian", batch: "ALL", room: "Library" },
        { start: "12:45", end: "13:30", isBreak: true, subject: "Lunch Break" },
        { start: "13:30", end: "15:30", code: "MENTOR", subject: "Mentor - Mentee Session", faculty: "Faculty Mentors", batch: "ALL", room: "LE52" }
      ]
    }
  ]
};

function processSubjects(subjectList, defaultSection) {
  return (subjectList || []).map(sub => {
    const conducted = Number(sub.conducted) || 0;
    const present = Number(sub.present) || 0;
    const absent = Number(sub.absent) || Math.max(0, conducted - present);
    const section = sub.section || defaultSection;

    // 0-Conducted Edge Case handling:
    // If conducted = 0, do not treat as 0% or danger; mark as neutral unconducted
    if (conducted === 0) {
      return {
        ...sub,
        conducted: 0,
        present: 0,
        absent: 0,
        percentage: null,
        isZeroConducted: true,
        neededFor75: 0,
        canMiss75: 0,
        status: 'neutral',
        statusText: 'No classes conducted yet',
        section
      };
    }

    const percentage = Number(((present / conducted) * 100).toFixed(1));

    let neededFor75 = 0;
    let canMiss75 = 0;

    if (percentage < 75) {
      // Classes needed consecutively to achieve 75%
      let curPres = present;
      let curCond = conducted;
      while ((curPres / curCond) * 100 < 75 && neededFor75 < 200) {
        curPres++;
        curCond++;
        neededFor75++;
      }
    } else {
      // Classes can skip before dropping below 75%
      let curCond = conducted;
      while ((present / (curCond + 1)) * 100 >= 75 && canMiss75 < 200) {
        curCond++;
        canMiss75++;
      }
    }

    return {
      ...sub,
      conducted,
      present,
      absent,
      percentage,
      isZeroConducted: false,
      neededFor75,
      canMiss75,
      status: percentage >= 75 ? 'good' : percentage >= 65 ? 'warning' : 'danger',
      statusText: percentage >= 75 ? `Safe (+${canMiss75} classes)` : `Shortage (Need ${neededFor75})`,
      section
    };
  });
}

export async function getAttendance(req, res) {
  try {
    const record = await db.findOne('attendanceRecords', { userId: req.user._id });
    const attendance = record ? record.data : DEFAULT_ATTENDANCE;

    // Strictly separate Theory and Laboratory ledgers (never merged mathematically)
    const theorySubjects = processSubjects(attendance.theory, 'theory');
    const labSubjects = processSubjects(attendance.laboratory, 'laboratory');
    const electiveSubjects = processSubjects(attendance.electives, 'electives');

    const allActive = [...theorySubjects, ...labSubjects, ...electiveSubjects];

    let totalConducted = 0;
    let totalPresent = 0;
    let belowTargetCount = 0;

    allActive.forEach(sub => {
      if (!sub.isZeroConducted) {
        totalConducted += sub.conducted;
        totalPresent += sub.present;
        if (sub.percentage < 75) {
          belowTargetCount++;
        }
      }
    });

    const overallPercentage = totalConducted > 0
      ? Number(((totalPresent / totalConducted) * 100).toFixed(1))
      : 100;

    const actualLastSyncedAt = record
      ? attendance.extractedAt || record.updatedAt || record.createdAt || null
      : null;

    res.json({
      overall: {
        percentage: overallPercentage,
        totalConducted,
        totalPresent,
        belowTargetCount,
        extractedAt: actualLastSyncedAt
      },
      theory: theorySubjects,
      laboratory: labSubjects,
      electives: electiveSubjects,
      subjects: allActive,
      isLiveSynced: Boolean(record),
      lastSyncedAt: actualLastSyncedAt
    });
  } catch (err) {
    console.error('[Attendance] Get error:', err);
    res.status(500).json({ message: 'Failed to fetch attendance.' });
  }
}

export async function syncAttendance(req, res) {
  try {
    let payload = req.body.attendance;

    // Support both direct object or wrapper under { studentHubAttendance: ... }
    if (req.body.studentHubAttendance) {
      payload = req.body.studentHubAttendance;
    }

    if (!payload || (!payload.theory && !payload.laboratory && !Array.isArray(payload))) {
      return res.status(400).json({ message: 'Invalid attendance payload. Expected studentHubAttendance schema.' });
    }

    // If sent as raw array of subjects, split into theory and laboratory
    if (Array.isArray(payload)) {
      const theory = [];
      const laboratory = [];
      payload.forEach(item => {
        if (item.section === 'laboratory' || item.name?.toLowerCase().includes('lab') || item.code?.endsWith('L')) {
          laboratory.push({ ...item, section: 'laboratory' });
        } else {
          theory.push({ ...item, section: 'theory' });
        }
      });
      payload = { theory, laboratory, electives: [] };
    }

    const enrichedPayload = {
      theory: payload.theory || [],
      laboratory: payload.laboratory || [],
      electives: payload.electives || [],
      extractedAt: payload.extractedAt || new Date().toISOString()
    };

    const existing = await db.findOne('attendanceRecords', { userId: req.user._id });
    if (existing) {
      await db.updateById('attendanceRecords', existing._id, { data: enrichedPayload });
    } else {
      await db.insertOne('attendanceRecords', {
        userId: req.user._id,
        data: enrichedPayload
      });
    }

    res.json({
      message: 'Attendance data synced successfully!',
      extractedAt: enrichedPayload.extractedAt
    });
  } catch (err) {
    console.error('[Attendance] Sync error:', err);
    res.status(500).json({ message: 'Failed to sync attendance data.' });
  }
}

const DEPT_ALIASES = {
  cse: 'Computer Science and Engineering',
  cs: 'Computer Science and Engineering',
  'computer science': 'Computer Science and Engineering',
  'computer science and engineering': 'Computer Science and Engineering',
  ise: 'Information Science and Engineering',
  is: 'Information Science and Engineering',
  'information science and engineering': 'Information Science and Engineering',
  aiml: 'Artificial Intelligence and Machine Learning',
  'ai&ml': 'Artificial Intelligence and Machine Learning',
  'artificial intelligence and machine learning': 'Artificial Intelligence and Machine Learning',
  csd: 'Computer Science and Design',
  'cs&d': 'Computer Science and Design',
  'computer science and design': 'Computer Science and Design',
  ece: 'Electronics and Communication Engineering',
  ec: 'Electronics and Communication Engineering',
  'electronics and communication engineering': 'Electronics and Communication Engineering',
  eee: 'Electrical and Electronics Engineering',
  'electrical and electronics engineering': 'Electrical and Electronics Engineering',
  me: 'Mechanical Engineering',
  mech: 'Mechanical Engineering',
  'mechanical engineering': 'Mechanical Engineering',
  ce: 'Civil Engineering',
  civil: 'Civil Engineering',
  'civil engineering': 'Civil Engineering'
};

const SEM_NUM_TO_ROMAN = {
  '1': 'I', '2': 'II', '3': 'III', '4': 'IV',
  '5': 'V', '6': 'VI', '7': 'VII', '8': 'VIII'
};

function normalizeDepartment(dept) {
  const clean = String(dept || '').trim();
  return DEPT_ALIASES[clean.toLowerCase()] || clean || 'Computer Science and Engineering';
}

function normalizeSemester(sem) {
  const clean = String(sem || '').trim().toUpperCase();
  return SEM_NUM_TO_ROMAN[clean] || clean || 'V';
}

function normalizeSection(sec) {
  return String(sec || '').trim().toUpperCase() || 'C';
}

function resolveTargetClass(user, source = {}) {
  return {
    department: normalizeDepartment(source.department || user?.department),
    semester: normalizeSemester(source.semester || user?.semester),
    section: normalizeSection(source.section || user?.section)
  };
}

function canManageClassTimetable(user, target) {
  if (isSuperAdmin(user)) return true;
  if (user?.role !== 'cr') return false;

  const crDept = normalizeDepartment(user.crSection?.department || user.department);
  const crSem = normalizeSemester(user.crSection?.semester || user.semester);
  const crSec = normalizeSection(user.crSection?.section || user.section);

  return (
    crDept.toLowerCase() === target.department.toLowerCase() &&
    crSem === target.semester &&
    crSec === target.section
  );
}

export async function getTimetable(req, res) {
  try {
    const target = resolveTargetClass(req.user, req.query);
    const saved = await db.find('timetables');

    const match =
      saved.find(
        (t) =>
          normalizeDepartment(t.department).toLowerCase() === target.department.toLowerCase() &&
          normalizeSemester(t.semester) === target.semester &&
          normalizeSection(t.section) === target.section
      ) ||
      saved.find(
        (t) =>
          normalizeDepartment(t.department).toLowerCase() === target.department.toLowerCase() &&
          normalizeSemester(t.semester) === target.semester &&
          normalizeSection(t.section) === 'ALL'
      );

    if (match) {
      const { pdfUrl: _hiddenPdfUrl, ...safeTimetable } = match;
      return res.json({ timetable: safeTimetable, source: 'database' });
    }

    const isDefaultClass =
      target.department.toLowerCase() === 'computer science and engineering' &&
      target.semester === 'V' &&
      target.section === 'C';

    if (isDefaultClass) {
      return res.json({
        timetable: {
          department: 'Computer Science and Engineering',
          ...DEFAULT_TIMETABLE
        },
        source: 'default'
      });
    }

    return res.json({
      timetable: {
        ...target,
        academicYear: '2026-27',
        days: [],
        isPlaceholder: true
      },
      source: 'none'
    });
  } catch (err) {
    console.error('[Timetable] Get error:', err);
    res.status(500).json({ message: 'Failed to load class timetable.' });
  }
}

export async function listTimetables(req, res) {
  try {
    const saved = await db.find('timetables');
    saved.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
    const sanitized = saved.map(({ pdfUrl: _hiddenPdfUrl, ...rest }) => rest);
    res.json({ timetables: sanitized });
  } catch (err) {
    console.error('[Timetable] List error:', err);
    res.status(500).json({ message: 'Failed to list saved timetables.' });
  }
}

async function upsertTimetableRecord(user, payload) {
  const department = normalizeDepartment(payload.department);
  const semester = normalizeSemester(payload.semester);
  const section = normalizeSection(payload.section);
  const days = Array.isArray(payload.days) ? payload.days : [];

  const all = await db.find('timetables');
  const existing = all.find(
    (t) =>
      normalizeDepartment(t.department).toLowerCase() === department.toLowerCase() &&
      normalizeSemester(t.semester) === semester &&
      normalizeSection(t.section) === section
  );

  const recordData = {
    department,
    semester,
    section,
    academicYear: payload.academicYear || '2026-27',
    roomNo: payload.roomNo || existing?.roomNo || '',
    classCoordinator: payload.classCoordinator || existing?.classCoordinator || '',
    effectiveFrom: payload.effectiveFrom || existing?.effectiveFrom || '',
    pdfUrl: payload.pdfUrl || existing?.pdfUrl || null,
    days,
    updatedBy: user.fullName || user.username,
    updatedById: user._id,
    updatedAt: new Date().toISOString()
  };

  if (existing) {
    return db.updateById('timetables', existing._id, recordData);
  }
  return db.insertOne('timetables', recordData);
}

export async function parseTimetablePdf(req, res) {
  try {
    if (!isSuperAdmin(req.user)) {
      return res.status(403).json({
        message: 'Only administrators are permitted to upload timetable PDFs.'
      });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a timetable PDF or image file.' });
    }

    const fileBuffer = req.file.buffer || (req.file.path ? fs.readFileSync(req.file.path) : null);
    if (!fileBuffer) {
      return res.status(400).json({ message: 'Could not read uploaded file contents.' });
    }

    const isAllClasses =
      req.body.allClasses === 'true' ||
      req.body.allClasses === true ||
      normalizeSection(req.body.section) === 'ALL' ||
      req.body.semester === 'All Semesters';

    // Timetable PDF uploads are parsed strictly as schedule data (not circulars/announcements)
    if (isAllClasses) {
      const extractedList = await parseAllTimetablesWithGemini({
        buffer: fileBuffer,
        mimeType: req.file.mimetype || 'application/pdf',
        academicYear: req.body.academicYear || '2026-27'
      });

      const publishedTimetables = [];
      for (const item of extractedList) {
        const saved = await upsertTimetableRecord(req.user, item);
        publishedTimetables.push(saved);
        if (req.io) {
          req.io.emit('timetable:updated', {
            department: saved.department,
            semester: saved.semester,
            section: saved.section
          });
        }
      }

      const summary = publishedTimetables
        .map((t) => `${t.department} (Sem ${t.semester} Sec ${t.section})`)
        .join(', ');

      return res.json({
        message: `✓ Extracted and updated ${publishedTimetables.length} class timetables from PDF: ${summary}`,
        count: publishedTimetables.length,
        timetables: publishedTimetables,
        parsedTimetable: publishedTimetables[0] || null
      });
    }

    const target = resolveTargetClass(req.user, req.body);

    const parsedTimetable = await parseTimetableWithGemini({
      buffer: fileBuffer,
      mimeType: req.file.mimetype || 'application/pdf',
      department: target.department,
      semester: target.semester,
      section: target.section,
      academicYear: req.body.academicYear || '2026-27'
    });

    let publishedTimetable = null;
    if (req.body.autoPublish === 'true') {
      publishedTimetable = await upsertTimetableRecord(req.user, {
        ...parsedTimetable,
        department: target.department,
        semester: target.semester,
        section: target.section
      });

      if (req.io) {
        req.io.emit('timetable:updated', {
          department: target.department,
          semester: target.semester,
          section: target.section
        });
      }
    }

    res.json({
      message: publishedTimetable
        ? `✓ Timetable parsed with Gemini AI and published for ${target.department} • Sem ${target.semester} • Sec ${target.section}!`
        : '✓ Timetable extracted from PDF! Review the periods below and click Publish to make it live.',
      parsedTimetable: {
        ...parsedTimetable,
        department: target.department,
        semester: target.semester,
        section: target.section
      },
      publishedTimetable
    });
  } catch (err) {
    console.error('[Timetable] Parse PDF error:', err);
    res.status(500).json({ message: err.message || 'Failed to parse timetable PDF.' });
  }
}

export async function saveTimetable(req, res) {
  try {
    const target = resolveTargetClass(req.user, req.body);
    if (!canManageClassTimetable(req.user, target)) {
      return res.status(403).json({
        message: 'CR accounts can only edit timetables for their assigned department, semester, and section.'
      });
    }

    if (!Array.isArray(req.body.days) || req.body.days.length === 0) {
      return res.status(400).json({ message: 'At least one weekday schedule is required.' });
    }

    const saved = await upsertTimetableRecord(req.user, {
      ...req.body,
      department: target.department,
      semester: target.semester,
      section: target.section
    });

    if (req.io) {
      req.io.emit('timetable:updated', {
        department: target.department,
        semester: target.semester,
        section: target.section
      });
    }

    res.json({
      message: `✓ Interactive timetable saved for ${target.department} • Sem ${target.semester} • Sec ${target.section}!`,
      timetable: saved
    });
  } catch (err) {
    console.error('[Timetable] Save error:', err);
    res.status(500).json({ message: 'Failed to save class timetable.' });
  }
}

export async function parseExistingTimetableDoc(req, res) {
  try {
    const doc = await db.findById('academicDocuments', req.params.docId);
    if (!doc) {
      return res.status(404).json({ message: 'Academic document not found.' });
    }

    const isAllClasses =
      req.body.allClasses === true ||
      req.body.allClasses === 'true' ||
      normalizeSection(req.body.section || doc.section) === 'ALL' ||
      doc.semester === 'All Semesters';

    let fileBuffer = null;
    if (doc.fileUrl && /^https?:\/\//i.test(doc.fileUrl)) {
      const resp = await fetch(doc.fileUrl, { signal: AbortSignal.timeout(30000) });
      if (!resp.ok) {
        return res.status(502).json({ message: 'Failed to download stored timetable PDF from object storage.' });
      }
      fileBuffer = Buffer.from(await resp.arrayBuffer());
    } else if (doc.filename) {
      const localPath = path.join(CONFIG.UPLOAD_DIR, doc.filename);
      if (fs.existsSync(localPath)) {
        fileBuffer = fs.readFileSync(localPath);
      }
    }

    if (!fileBuffer) {
      return res.status(404).json({ message: 'Stored timetable PDF file is unavailable.' });
    }

    if (isAllClasses) {
      if (!isSuperAdmin(req.user)) {
        return res.status(403).json({
          message: 'Only Super Administrators can batch-import all classes from a multi-page PDF.'
        });
      }

      const extractedList = await parseAllTimetablesWithGemini({
        buffer: fileBuffer,
        mimeType: doc.mimeType || 'application/pdf',
        academicYear: doc.academicYear || '2026-27'
      });

      const publishedTimetables = [];
      for (const item of extractedList) {
        const saved = await upsertTimetableRecord(req.user, {
          ...item,
          pdfUrl: doc.fileUrl
        });
        publishedTimetables.push(saved);
        if (req.io) {
          req.io.emit('timetable:updated', {
            department: saved.department,
            semester: saved.semester,
            section: saved.section
          });
        }
      }

      const summary = publishedTimetables
        .map((t) => `${t.department} (Sem ${t.semester} Sec ${t.section})`)
        .join(', ');

      return res.json({
        message: `✓ Extracted and updated ${publishedTimetables.length} class timetables from PDF: ${summary}`,
        count: publishedTimetables.length,
        timetables: publishedTimetables
      });
    }

    const target = resolveTargetClass(req.user, {
      department: req.body.department || doc.department,
      semester: req.body.semester || doc.semester,
      section: req.body.section || doc.section || 'C'
    });

    if (!canManageClassTimetable(req.user, target)) {
      return res.status(403).json({
        message: 'CR accounts can only apply timetables for their assigned class.'
      });
    }

    const parsedTimetable = await parseTimetableWithGemini({
      buffer: fileBuffer,
      mimeType: doc.mimeType || 'application/pdf',
      department: target.department,
      semester: target.semester,
      section: target.section,
      academicYear: doc.academicYear || '2026-27'
    });

    const publishedTimetable = await upsertTimetableRecord(req.user, {
      ...parsedTimetable,
      department: target.department,
      semester: target.semester,
      section: target.section,
      pdfUrl: doc.fileUrl
    });

    if (req.io) {
      req.io.emit('timetable:updated', {
        department: target.department,
        semester: target.semester,
        section: target.section
      });
    }

    res.json({
      message: `✓ Extracted PDF and updated interactive timetable cards for ${target.department} • Sem ${target.semester} • Sec ${target.section}!`,
      timetable: publishedTimetable
    });
  } catch (err) {
    console.error('[Timetable] Parse existing doc error:', err);
    res.status(500).json({ message: err.message || 'Failed to parse stored timetable PDF.' });
  }
}

const pendingPortalOtpSessions = new Map();
const OTP_SESSION_TTL_MS = 10 * 60 * 1000;

function pruneExpiredOtpSessions() {
  const now = Date.now();
  for (const [sid, data] of pendingPortalOtpSessions.entries()) {
    if (!data || now > data.expiresAt) {
      pendingPortalOtpSessions.delete(sid);
    }
  }
}

async function persistSyncedPortalRecords(userId, scrapedData) {
  const attendancePayload = {
    theory: scrapedData.theory || [],
    laboratory: scrapedData.laboratory || [],
    electives: scrapedData.electives || [],
    extractedAt: scrapedData.extractedAt
  };

  const existingAtt = await db.findOne('attendanceRecords', { userId });
  if (existingAtt) {
    await db.updateById('attendanceRecords', existingAtt._id, {
      data: attendancePayload,
      studentUsn: scrapedData.studentUsn
    });
  } else {
    await db.insertOne('attendanceRecords', {
      userId,
      studentUsn: scrapedData.studentUsn,
      data: attendancePayload
    });
  }

  const gpaResult = await applyPortalDataToGpa(userId, scrapedData);

  return {
    message: `✓ Successfully synced ${scrapedData.theory.length} Theory & ${scrapedData.laboratory.length} Lab courses from Atria Portal!`,
    extractedAt: scrapedData.extractedAt,
    studentUsn: scrapedData.studentUsn,
    theoryCount: scrapedData.theory.length,
    labCount: scrapedData.laboratory.length,
    gpa: gpaResult
  };
}

/**
 * Server-Side Crawler: Authenticate into Atria Digital Campus (EDUApp)
 * and directly extract attendance & IA marks tables (or pause cleanly for Atria 2FA OTP).
 */
export async function crawlerSyncAtriaPortal(req, res) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Atria Portal USN and Password are required.' });
    }

    const portalResult = await fetchAtriaPortalRecords(username, password);

    if (portalResult?.requiresOtp && portalResult.otpSession) {
      pruneExpiredOtpSessions();
      const otpSessionId = crypto.randomUUID();
      pendingPortalOtpSessions.set(otpSessionId, {
        userId: String(req.user._id),
        otpSession: portalResult.otpSession,
        expiresAt: Date.now() + OTP_SESSION_TTL_MS
      });

      return res.json({
        requiresOtp: true,
        otpSessionId,
        promptText: portalResult.otpSession.promptText,
        username: portalResult.otpSession.username,
        canResend: Boolean(portalResult.otpSession.resendUrl)
      });
    }

    const responsePayload = await persistSyncedPortalRecords(req.user._id, portalResult);
    return res.json(responsePayload);
  } catch (err) {
    console.error('[Atria Crawler Error]:', err.message);
    res.status(400).json({ message: err.message || 'Authentication with Atria Digital Campus failed.' });
  }
}

/**
 * Step 2: Complete Atria Portal 2FA Email OTP Verification & Sync Records
 */
export async function verifyAtriaPortalOtpSync(req, res) {
  try {
    const { otpSessionId, otp } = req.body || {};
    pruneExpiredOtpSessions();

    const stored = otpSessionId ? pendingPortalOtpSessions.get(String(otpSessionId)) : null;
    if (!stored || stored.userId !== String(req.user._id) || Date.now() > stored.expiresAt) {
      if (otpSessionId) pendingPortalOtpSessions.delete(String(otpSessionId));
      return res.status(410).json({
        message: 'Atria Portal OTP session expired. Please enter your USN and password again.'
      });
    }

    const scrapedData = await verifyAtriaPortalOtp(stored.otpSession, otp);
    if (scrapedData?.requiresOtp) {
      return res.status(400).json({
        message: 'OTP verification did not complete. Please double-check the 6-digit code and try again.'
      });
    }

    pendingPortalOtpSessions.delete(String(otpSessionId));
    const responsePayload = await persistSyncedPortalRecords(req.user._id, scrapedData);
    return res.json(responsePayload);
  } catch (err) {
    console.error('[Atria OTP Verify Error]:', err.message);
    res.status(400).json({ message: err.message || 'OTP verification failed.' });
  }
}

/**
 * Optional Step 2b: Trigger Atria Portal Resend OTP on active pending session
 */
export async function resendAtriaPortalOtpSync(req, res) {
  try {
    const { otpSessionId } = req.body || {};
    pruneExpiredOtpSessions();

    const stored = otpSessionId ? pendingPortalOtpSessions.get(String(otpSessionId)) : null;
    if (!stored || stored.userId !== String(req.user._id) || Date.now() > stored.expiresAt) {
      if (otpSessionId) pendingPortalOtpSessions.delete(String(otpSessionId));
      return res.status(410).json({
        message: 'Atria Portal OTP session expired. Please enter your USN and password again.'
      });
    }

    const resendResult = await resendAtriaPortalOtp(stored.otpSession);
    stored.expiresAt = Date.now() + OTP_SESSION_TTL_MS;
    return res.json(resendResult);
  } catch (err) {
    console.error('[Atria OTP Resend Error]:', err.message);
    res.status(400).json({ message: err.message || 'Failed to resend Atria Portal OTP.' });
  }
}
