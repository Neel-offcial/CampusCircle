import React, { useState, useEffect } from 'react';
import {
  Clock,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  BookOpen,
  Layers,
  Coffee,
  Utensils,
  FileText,
  ExternalLink,
  Upload,
  Send
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import AtriaPortalSyncModal from '../components/AtriaPortalSyncModal';
import TimetableImporterModal from '../components/TimetableImporterModal';
import FeatureHint from '../components/FeatureHint';
import { getCurrentWeekHolidays } from '../data/academicCalendar';
import { getTabCache, setTabCache } from '../utils/tabCache';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat'
};

const SUBJECT_CODE_ALIASES = {
  BAINB501: 'BAICB501',
  BAICB501: 'BAICB501',
  BAINB501L: 'BAICB501L',
  BAICB501L: 'BAICB501L',
  BSTQAB515: 'BSTQAB515A',
  BSTQB515A: 'BSTQAB515A',
  BSTQAB515A: 'BSTQAB515A',
  BSIPK588: 'BASDPK588',
  BASDPK588: 'BASDPK588'
};

function normalizeSubjectCode(code) {
  if (!code) return '';
  const cleaned = String(code).trim().toUpperCase().replace(/\s+/g, '');
  return SUBJECT_CODE_ALIASES[cleaned] || cleaned;
}

function isLabSubject(sub) {
  const code = String(sub?.code || '').trim().toUpperCase();
  const name = String(sub?.name || sub?.subject || '').toLowerCase();
  return Boolean(sub?.isLab) || sub?.section === 'laboratory' || code.endsWith('L') || name.includes('lab');
}

export default function AttendancePage() {
  const { user } = useAuth();
  const isAdminUser =
    user?.role === 'admin' ||
    ['neel_dev', 'neel', 'neel_cse22'].includes(user?.username);

  const canEditTimetable = isAdminUser;

  const [viewDept, setViewDept] = useState(user?.department || 'Computer Science and Engineering');
  const [viewSem, setViewSem] = useState(user?.semester || 'V');
  const [viewSec, setViewSec] = useState(user?.section || 'C');

  const initialAttParams = isAdminUser && viewDept
    ? `?department=${encodeURIComponent(viewDept)}&semester=${encodeURIComponent(viewSem)}&section=${encodeURIComponent(viewSec)}`
    : '';
  const initialAttCache = getTabCache(`attendance_${initialAttParams || 'default'}`);

  const [attendance, setAttendance] = useState(() => initialAttCache?.attendance || null);
  const [timetable, setTimetable] = useState(() => initialAttCache?.timetable || null);
  const [loading, setLoading] = useState(() => !initialAttCache);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState(null); // For Planner modal
  const [syncMessage, setSyncMessage] = useState('');
  const [importerOpen, setImporterOpen] = useState(false);
  const [requestingClassTt, setRequestingClassTt] = useState(false);
  const [requestedClassTt, setRequestedClassTt] = useState(false);

  const handleRequestClassTimetable = async () => {
    setRequestingClassTt(true);
    try {
      await api.post('/exams/request-timetable', {
        semester: timetable?.semester || user?.semester || '',
        department: timetable?.department || user?.department || '',
        section: timetable?.section || user?.section || '',
        examType: 'Class Timetable'
      });
      setRequestedClassTt(true);
    } catch {
      // ignore error quietly
    } finally {
      setRequestingClassTt(false);
    }
  };

  // Day-of-Week selector (defaults to current day of the week)
  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const initialDay = WEEKDAYS.includes(todayName) ? todayName : 'Monday';
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const weekHolidays = getCurrentWeekHolidays();

  const loadData = async (targetClass = null) => {
    try {
      const targetDept = targetClass?.department ?? viewDept ?? user?.department ?? '';
      const targetSem = targetClass?.semester ?? viewSem ?? user?.semester ?? '';
      const targetSec = targetClass?.section ?? viewSec ?? user?.section ?? '';

      const ttParams = isAdminUser && targetDept
        ? `?department=${encodeURIComponent(targetDept)}&semester=${encodeURIComponent(targetSem)}&section=${encodeURIComponent(targetSec)}`
        : '';

      const cacheKey = `attendance_${ttParams || 'default'}`;
      const cached = getTabCache(cacheKey);
      if (cached) {
        setAttendance(cached.attendance);
        setTimetable(cached.timetable);
        setLoading(false);
      }

      const [attRes, timeRes] = await Promise.all([
        api.get('/attendance'),
        api.get(`/attendance/timetable${ttParams}`)
      ]);
      setAttendance(attRes.data);
      setTimetable(timeRes.data.timetable);
      setTabCache(cacheKey, {
        attendance: attRes.data,
        timetable: timeRes.data.timetable
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const overall = attendance?.overall;

  // Selected Day's Schedule filtered by the user's registered batch (B1, B2, or B3)
  const userBatch = user?.batch || 'B1';
  const activeDaySchedule = timetable?.days?.find(
    (d) => d.day.toLowerCase() === selectedDay.toLowerCase()
  );

  const filteredClasses = (activeDaySchedule?.classes || []).filter((c) => {
    if (c.isBreak) return true;
    if (!c.batch || c.batch === 'ALL') return true;
    return c.batch === userBatch;
  });

  const allAttendanceSubjects = attendance?.subjects?.length
    ? attendance.subjects
    : [
        ...(attendance?.theory || []),
        ...(attendance?.laboratory || []),
        ...(attendance?.electives || [])
      ];

  const getAttendanceForClass = (cls) => {
    if (!cls || cls.isBreak) return null;
    const targetCode = normalizeSubjectCode(cls.code);
    if (targetCode) {
      const byCode = allAttendanceSubjects.find(
        (sub) => normalizeSubjectCode(sub.code) === targetCode
      );
      if (byCode) return byCode;
    }

    const targetName = String(cls.subject || '').trim().toLowerCase();
    if (!targetName) return null;
    const clsIsLab = isLabSubject(cls);
    return (
      allAttendanceSubjects.find(
        (sub) =>
          isLabSubject(sub) === clsIsLab &&
          String(sub.name || '').trim().toLowerCase() === targetName
      ) || null
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Clock size={22} className="text-indigo-600" />
            Attendance & Timetable
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium mt-0.5">
            Atria Institute of Technology CSE Sem V Sec C
          </p>
        </div>

        <div data-tour="atria-sync" className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
            Last Updated:{' '}
            <strong className="text-slate-900 dark:text-white">
              {attendance?.lastSyncedAt
                ? new Date(attendance.lastSyncedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                : 'Not synced yet'}
            </strong>
          </span>
          <button
            onClick={() => setSyncModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={13} />
            <span>⚡ Sync Atria Portal</span>
          </button>
        </div>
      </div>

      <FeatureHint
        hintId="attendance_sync"
        title="Atria Portal Sync & Live Timetable"
        description="Sync directly with Atria Digital Campus to update real attendance ledgers and Last Updated timestamp, and view weekly timetable holidays automatically."
      />

      {syncMessage && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={15} />
          <span>{syncMessage}</span>
        </div>
      )}

      {/* COMBINED OVERALL ATTENDANCE & CLASSES CONDUCTED HEADER */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-base shadow-md shadow-indigo-500/20 shrink-0">
            {overall?.percentage || 77.2}%
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                Overall Attendance: {overall?.percentage || 77.2}%
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                (overall?.percentage || 77.2) >= 75
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
              }`}>
                {(overall?.percentage || 77.2) >= 75 ? 'Above 75% Target ✓' : 'Below 75% Target ⚠️'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <strong>{overall?.totalPresent || 186}</strong> attended of <strong>{overall?.totalConducted || 241}</strong> classes conducted
              {overall?.belowTargetCount > 0 && (
                <span className="text-rose-600 dark:text-rose-400 font-bold ml-2">
                  • {overall.belowTargetCount} Shortages (&lt;75%)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-44 bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              (overall?.percentage || 77.2) >= 75 ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
            style={{ width: `${Math.min(overall?.percentage || 77.2, 100)}%` }}
          />
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 1: COMPACT THEORY SUBJECTS LEDGER */}
      {/* ============================================================== */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <BookOpen size={15} className="text-indigo-600" />
            Theory Subjects
          </h2>
          <span className="text-[10px] font-bold text-slate-400">
            {attendance?.theory?.length || 0} Subjects (VTU 75% Target)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(attendance?.theory || []).map((sub) => (
            <div
              key={sub.code}
              onClick={() => setSelectedSubject(sub)}
              className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 hover:border-indigo-400 dark:hover:border-indigo-500 cursor-pointer transition-all hover:bg-slate-100/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.2 rounded border border-indigo-200/50 dark:border-indigo-800">
                    {sub.code}
                  </span>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                    {sub.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  <span>{sub.isZeroConducted ? '0 conducted' : `${sub.present}/${sub.conducted} attended`}</span>
                  <span>•</span>
                  {sub.isZeroConducted ? (
                    <span className="text-slate-400 italic">Not started</span>
                  ) : sub.percentage < 75 ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-0.5">
                      <AlertTriangle size={10} /> Need {sub.neededFor75}
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      Safe (+{sub.canMiss75})
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className={`text-xs font-black px-2 py-0.5 rounded-lg ${
                  sub.isZeroConducted
                    ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    : sub.percentage >= 75
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                }`}>
                  {sub.isZeroConducted ? 'N/A' : `${sub.percentage}%`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 2: COMPACT LABORATORY LEDGER */}
      {/* ============================================================== */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Layers size={15} className="text-indigo-600" />
            Laboratory Practicals
          </h2>
          <span className="text-[10px] font-bold text-slate-400">
            {attendance?.laboratory?.length || 0} Labs
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(attendance?.laboratory || []).map((sub) => (
            <div
              key={sub.code}
              onClick={() => setSelectedSubject(sub)}
              className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 hover:border-indigo-400 dark:hover:border-indigo-500 cursor-pointer transition-all hover:bg-slate-100/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[10px] font-mono font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.2 rounded border border-teal-200/50 dark:border-teal-800">
                    {sub.code}
                  </span>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                    {sub.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                  <span>{sub.present}/{sub.conducted}</span>
                  <span>•</span>
                  {sub.percentage < 75 ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold">Need {sub.neededFor75}</span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">Safe (+{sub.canMiss75})</span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className={`text-xs font-black px-2 py-0.5 rounded-lg ${
                  sub.percentage >= 75
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                }`}>
                  {sub.percentage}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 3: TIMETABLE - DAY OF WEEK SELECTOR & SINGLE DAY VIEW  */}
      {/* ============================================================== */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Calendar size={15} className="text-indigo-600" />
                Class Timetable ({selectedDay})
              </h2>
              <p className="text-[11px] text-slate-400">
                {timetable?.department ? `${timetable.department} • Sem ${timetable.semester || user?.semester} • Sec ${timetable.section || user?.section}` : 'Select day of the week to view schedule'}
              </p>
            </div>
            {canEditTimetable && (
              <button
                type="button"
                onClick={() => setImporterOpen(true)}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors"
              >
                <Upload size={12} />
                <span>Update / Upload PDF</span>
              </button>
            )}
          </div>

          {/* Day of Week Selector Pills + Admin Class Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {isAdminUser && (
              <div className="flex items-center gap-1.5 text-[11px]">
                <select
                  value={viewDept}
                  onChange={(e) => {
                    const next = e.target.value;
                    setViewDept(next);
                    loadData({ department: next, semester: viewSem, section: viewSec });
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 max-w-[140px]"
                  title="Preview Department Timetable"
                >
                  <option value="Computer Science and Engineering">CSE</option>
                  <option value="Computer Science and Design">CSD</option>
                  <option value="Information Science and Engineering">ISE</option>
                  <option value="Artificial Intelligence and Machine Learning">AIML</option>
                  <option value="Electronics and Communication Engineering">ECE</option>
                  <option value="Electrical and Electronics Engineering">EEE</option>
                  <option value="Mechanical Engineering">ME</option>
                  <option value="Civil Engineering">Civil</option>
                </select>
                <select
                  value={viewSem}
                  onChange={(e) => {
                    const next = e.target.value;
                    setViewSem(next);
                    loadData({ department: viewDept, semester: next, section: viewSec });
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
                  title="Preview Semester"
                >
                  {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'].map((s) => (
                    <option key={s} value={s}>Sem {s}</option>
                  ))}
                </select>
                <select
                  value={viewSec}
                  onChange={(e) => {
                    const next = e.target.value;
                    setViewSec(next);
                    loadData({ department: viewDept, semester: viewSem, section: next });
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
                  title="Preview Section"
                >
                  {['A', 'B', 'C', 'D'].map((sec) => (
                    <option key={sec} value={sec}>Sec {sec}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto max-w-full">
            {WEEKDAYS.map((day) => {
              const isSelected = selectedDay === day;
              const isToday = todayName === day;
              const holidayForDay = weekHolidays[day];
              const dayClassesCount = (
                timetable?.days?.find((d) => d.day.toLowerCase() === day.toLowerCase())?.classes || []
              ).filter((c) => !c.isBreak && (!c.batch || c.batch === 'ALL' || c.batch === userBatch)).length;
              const isHolidayOrOff = Boolean(holidayForDay) || (Boolean(timetable) && !timetable.isPlaceholder && dayClassesCount === 0);

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  title={holidayForDay ? `Holiday: ${holidayForDay.title}` : isHolidayOrOff ? `${day}: No classes scheduled` : day}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    isSelected
                      ? isHolidayOrOff
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-indigo-600 text-white shadow-xs'
                      : isHolidayOrOff
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{DAY_SHORT[day]}</span>
                  {holidayForDay && (
                    <span className={`text-[9px] font-extrabold uppercase px-1 rounded ${isSelected ? 'bg-white/20 text-white' : 'bg-emerald-200/70 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200'}`}>
                      Off
                    </span>
                  )}
                  {isToday && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : isHolidayOrOff ? 'bg-emerald-500' : 'bg-indigo-500'}`} />
                  )}
                </button>
              );
            })}
            </div>
          </div>
        </div>

        {/* Selected Day's Schedule List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pb-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {selectedDay}'s Classes
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/60">
              Personalized for Batch {userBatch}
            </span>
          </div>

          {weekHolidays[selectedDay] ? (
            <div className="py-7 px-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-center space-y-1">
              <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                No classes today — {weekHolidays[selectedDay].title}!
              </p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                Enjoy your holiday and recharge for the rest of the week.
              </p>
            </div>
          ) : !filteredClasses || filteredClasses.length === 0 ? (
            <div className={`py-7 px-4 rounded-2xl border text-center space-y-1 ${
              timetable?.isPlaceholder
                ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
            }`}>
              {timetable?.isPlaceholder ? (
                <div className="space-y-3 py-1">
                  <p className="text-xs">
                    No interactive timetable published yet for <strong>{timetable.department}</strong> • Sem{' '}
                    <strong>{timetable.semester}</strong> • Sec <strong>{timetable.section}</strong>.
                  </p>
                  {requestedClassTt ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      <CheckCircle2 size={13} />
                      <span>Timetable Request Sent ✓</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={requestingClassTt}
                      onClick={handleRequestClassTimetable}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                    >
                      <Send size={12} />
                      <span>{requestingClassTt ? 'Sending Request...' : 'Request Timetable'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                    No classes today!
                  </p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    Nothing scheduled for {selectedDay} — enjoy your day off!
                  </p>
                </>
              )}
            </div>
          ) : (
            filteredClasses.map((c, i) => {
              if (c.isBreak) {
                const isLunch = c.subject?.toLowerCase().includes('lunch');
                return (
                  <div
                    key={i}
                    className="py-1.5 px-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/50 dark:border-amber-900/40 text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      {isLunch ? <Utensils size={12} /> : <Coffee size={12} />}
                      {c.subject}
                    </span>
                    <span className="font-mono text-[10px] opacity-80">{c.start} - {c.end}</span>
                  </div>
                );
              }

              const subjectAtt = getAttendanceForClass(c);

              return (
                <div
                  key={i}
                  className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                    c.isLab
                      ? 'bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
                      : 'bg-slate-50/60 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[11px] text-indigo-600 dark:text-indigo-400 shrink-0 w-24">
                      {c.start} - {c.end}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="text-slate-800 dark:text-slate-100 font-semibold truncate">
                          {c.subject}
                        </strong>
                        {subjectAtt && (
                          <span
                            title={
                              subjectAtt.isZeroConducted || subjectAtt.percentage === null
                                ? 'No classes conducted yet'
                                : `${subjectAtt.present}/${subjectAtt.conducted} attended`
                            }
                            className={`text-[10px] font-bold px-1.5 py-[1px] rounded leading-tight ${
                              subjectAtt.isZeroConducted || subjectAtt.percentage === null
                                ? 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                : subjectAtt.percentage >= 75
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60'
                            }`}
                          >
                            {subjectAtt.isZeroConducted || subjectAtt.percentage === null
                              ? 'N/A'
                              : `${subjectAtt.percentage}%`}
                          </span>
                        )}
                        {c.code && (
                          <span className="text-[10px] font-mono text-slate-400 bg-white dark:bg-slate-800 px-1 rounded border border-slate-200 dark:border-slate-700">
                            {c.code}
                          </span>
                        )}
                        {c.isLab && (
                          <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200">
                            Lab
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {c.faculty}
                      </p>
                    </div>
                  </div>

                  {c.room && (
                    <div className="shrink-0 self-end sm:self-center">
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        {c.room}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* ATTENDANCE PLANNER MODAL */}
      {/* ============================================================== */}
      {selectedSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative">
            <button
              onClick={() => setSelectedSubject(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 text-lg font-bold"
            >
              ×
            </button>

            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded">
              {selectedSubject.code}
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1">
              {selectedSubject.name}
            </h2>

            <div className="my-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Current Attendance</span>
                <span className="text-lg font-black text-slate-900 dark:text-white">
                  {selectedSubject.isZeroConducted ? 'N/A' : `${selectedSubject.percentage}%`}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Classes Attended</span>
                <span className="font-bold">{selectedSubject.present} of {selectedSubject.conducted}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
                {selectedSubject.isZeroConducted ? (
                  <p className="text-slate-500 font-semibold">
                    No classes conducted yet for this semester. Attendance records will activate once the first class is registered.
                  </p>
                ) : selectedSubject.percentage < 75 ? (
                  <p className="text-rose-600 dark:text-rose-400 font-bold">
                    ⚠ Shortage Alert: You need to attend {selectedSubject.neededFor75} consecutive classes to cross 75%.
                  </p>
                ) : (
                  <p className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ Above Cutoff: You can safely miss {selectedSubject.canMiss75} class{selectedSubject.canMiss75 > 1 ? 'es' : ''} before dropping below 75%.
                  </p>
                )}
              </div>
            </div>

            {/* Projection Table */}
            {!selectedSubject.isZeroConducted && (
              <div>
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  Projection If You Attend Next Upcoming Classes:
                </h4>
                <div className="space-y-1.5 text-xs font-medium">
                  {[1, 2, 3, 4, 5].map((count) => {
                    const projPres = selectedSubject.present + count;
                    const projCond = selectedSubject.conducted + count;
                    const projPercent = ((projPres / projCond) * 100).toFixed(1);
                    return (
                      <div key={count} className="flex justify-between py-1 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                        <span>Attend next {count} class{count > 1 ? 'es' : ''}</span>
                        <strong className={projPercent >= 75 ? 'text-emerald-600' : 'text-rose-500'}>
                          {projPercent}% ({projPres}/{projCond})
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              onClick={() => setSelectedSubject(null)}
              className="w-full mt-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-xs"
            >
              Close Planner
            </button>
          </div>
        </div>
      )}

      {/* Direct Atria EDU Portal Crawler Sync Modal */}
      <AtriaPortalSyncModal
        isOpen={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        onSuccess={(data) => {
          loadData();
          setSyncMessage(data.message || 'Live Attendance successfully synced with Atria EDU Portal!');
          setTimeout(() => setSyncMessage(''), 4500);
        }}
      />

      {/* Gemini PDF Timetable Importer & Editor Modal (CR / Admin) */}
      <TimetableImporterModal
        isOpen={importerOpen}
        onClose={() => setImporterOpen(false)}
        user={user}
        onSaved={(tt) => {
          if (isAdminUser && tt) {
            setViewDept(tt.department);
            setViewSem(tt.semester);
            setViewSec(tt.section);
            loadData({ department: tt.department, semester: tt.semester, section: tt.section });
          } else {
            loadData();
          }
          setSyncMessage(`✓ Interactive class timetable updated for ${tt?.department || ''} Sem ${tt?.semester || ''} Sec ${tt?.section || ''}!`);
          setTimeout(() => setSyncMessage(''), 4500);
        }}
      />
    </div>
  );
}
