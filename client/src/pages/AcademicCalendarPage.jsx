import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Sparkles,
  BookOpen,
  Sun
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getTabCache, setTabCache } from '../utils/tabCache';
import {
  ACADEMIC_CALENDAR_EVENTS,
  formatIsoDate,
  getHolidayInfo
} from '../data/academicCalendar';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CATEGORY_STYLES = {
  holiday: {
    pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    dot: 'bg-emerald-500',
    label: 'Holiday'
  },
  exam: {
    pill: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    dot: 'bg-amber-500',
    label: 'Exam / IA'
  },
  milestone: {
    pill: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    dot: 'bg-indigo-500',
    label: 'Academic'
  }
};

function mapScheduleToExamEvents(sched) {
  if (!sched) return [];
  return [
    ...(sched.theoryIa || []).map((t) => ({
      date: t.examDate,
      title: `${t.name} (IA)`,
      category: 'exam',
      description: t.startTime
        ? `Internal Assessment (${t.startTime}${t.endTime ? ` – ${t.endTime}` : ''})`
        : 'Upcoming Internal Assessment'
    })),
    ...(sched.labIa || []).map((l) => ({
      date: l.examDate,
      title: l.batch && l.batch !== 'ALL' ? `${l.name} (${l.batch})` : l.name,
      category: 'exam',
      description: l.portions || (l.batch && l.batch !== 'ALL' ? `Lab IA — Batch ${l.batch}` : 'Lab Examination')
    })),
    ...(sched.seeSchedule?.exams || []).map((e) => ({
      date: e.examDate,
      title: `${e.name} (SEE)`,
      category: 'exam',
      description: e.startTime
        ? `Semester End Exam (${e.code || ''} • ${e.startTime}${e.endTime ? ` – ${e.endTime}` : ''})`
        : `Semester End Exam${e.code ? ` (${e.code})` : ''}`
    }))
  ].filter((e) => e.date);
}

export default function AcademicCalendarPage() {
  const { user } = useAuth();
  const calCacheKey = `calendar_${user?.department || ''}_${user?.semester || ''}`;
  const initialCalCache = getTabCache(calCacheKey);
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedIso, setSelectedIso] = useState(formatIsoDate(today));
  const [filterCategory, setFilterCategory] = useState('all'); // 'all' | 'holiday' | 'exam' | 'milestone'
  const [calendarDocs, setCalendarDocs] = useState(() => initialCalCache?.documents || []);
  const [examEvents, setExamEvents] = useState(() => mapScheduleToExamEvents(initialCalCache?.schedule));

  useEffect(() => {
    const cached = getTabCache(calCacheKey);
    if (cached) {
      setCalendarDocs(cached.documents || []);
      setExamEvents(mapScheduleToExamEvents(cached.schedule));
    }

    const deptQuery = user?.department ? `&department=${encodeURIComponent(user.department)}` : '';
    const semQuery = user?.semester ? `&semester=${encodeURIComponent(user.semester)}` : '';
    Promise.all([
      api.get(`/admin/academic-documents?type=calendar${deptQuery}${semQuery}`).catch(() => ({ data: { documents: [] } })),
      api.get('/exams/schedule').catch(() => ({ data: {} }))
    ]).then(([docRes, examRes]) => {
      const docs = docRes.data.documents || [];
      const sched = examRes.data?.schedule || null;
      setCalendarDocs(docs);
      if (sched) setExamEvents(mapScheduleToExamEvents(sched));
      setTabCache(calCacheKey, { documents: docs, schedule: sched });
    });
  }, [user?.department, user?.semester, calCacheKey]);

  const allEvents = useMemo(() => {
    const seen = new Set();
    return [...ACADEMIC_CALENDAR_EVENTS, ...examEvents].filter((evt) => {
      const key = `${evt.date}:${evt.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [examEvents]);

  const filteredEvents = useMemo(() => {
    if (filterCategory === 'all') return allEvents;
    return allEvents.filter((e) => e.category === filterCategory);
  }, [allEvents, filterCategory]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(viewYear, viewMonth, day);
      const iso = formatIsoDate(dateObj);
      const holiday = getHolidayInfo(dateObj, examEvents);
      const dayEvents = filteredEvents.filter((e) => e.date === iso);
      cells.push({ day, iso, dateObj, holiday, events: dayEvents });
    }
    return cells;
  }, [viewYear, viewMonth, filteredEvents, examEvents]);

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedIso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [selectedIso]);

  const selectedHoliday = getHolidayInfo(selectedDateObj, examEvents);
  const selectedDayEvents = allEvents.filter((e) => e.date === selectedIso);

  const monthEventsList = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return filteredEvents
      .filter((e) => e.date.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredEvents, viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayIso = formatIsoDate(today);

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <CalendarDays size={22} className="text-indigo-600" />
            Academic Calendar
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Interactive semester calendar, campus holidays, and assessment milestones (AY 2026-27)
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex-wrap">
          {[
            { id: 'all', label: 'All' },
            { id: 'holiday', label: 'Holidays' },
            { id: 'exam', label: 'Exams & IA' },
            { id: 'milestone', label: 'Milestones' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCategory(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filterCategory === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout: Interactive Month Grid + Day Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-8 p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                  setSelectedIso(todayIso);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center"
                title="Previous month"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center"
                title="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Legend */}
          <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Holiday / Off
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              IA / Exams
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
              Academic Milestone
            </span>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {DAY_HEADERS.map((d) => (
              <div
                key={d}
                className={`text-[11px] font-bold uppercase py-1 ${
                  d === 'Sun' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-xl bg-slate-50/40 dark:bg-slate-800/20" />;
              }
              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;
              const isHoliday = Boolean(cell.holiday);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedIso(cell.iso)}
                  className={`h-14 sm:h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                      : isHoliday
                      ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 hover:border-emerald-400'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold ${
                        isToday
                          ? 'px-1.5 py-0.5 rounded-md bg-indigo-600 text-white'
                          : isHoliday
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {isHoliday && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title={cell.holiday.title} />
                    )}
                  </div>

                  {cell.events.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap overflow-hidden">
                      {cell.events.slice(0, 3).map((evt, eIdx) => {
                        const dot = CATEGORY_STYLES[evt.category]?.dot || 'bg-indigo-500';
                        return <span key={eIdx} className={`w-1.5 h-1.5 rounded-full ${dot}`} title={evt.title} />;
                      })}
                      <span className="hidden sm:inline text-[9px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {cell.events[0].title}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details + Monthly Schedule */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Selected Date
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedDateObj.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </h3>
              </div>
              {selectedHoliday && (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Holiday
                </span>
              )}
            </div>

            {selectedHoliday && (
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs flex items-start gap-2.5">
                <Sun size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-emerald-900 dark:text-emerald-200">{selectedHoliday.title}</p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300/90 mt-0.5">
                    No classes scheduled — enjoy the day!
                  </p>
                </div>
              </div>
            )}

            {selectedDayEvents.length === 0 && !selectedHoliday ? (
              <div className="py-4 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                Regular academic day — no special calendar events listed.
              </div>
            ) : (
              <div className="space-y-2">
                {selectedDayEvents.map((evt, i) => {
                  const style = CATEGORY_STYLES[evt.category] || CATEGORY_STYLES.milestone;
                  return (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border ${style.pill}`}>
                          {style.label}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{evt.title}</p>
                      {evt.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{evt.description}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Month Highlights */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-600" />
              <span>{MONTH_NAMES[viewMonth]} Schedule Highlights</span>
            </h3>

            {monthEventsList.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">No special dates recorded for {MONTH_NAMES[viewMonth]}.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {monthEventsList.map((evt, idx) => {
                  const style = CATEGORY_STYLES[evt.category] || CATEGORY_STYLES.milestone;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedIso(evt.date)}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{evt.title}</p>
                        <p className="text-[10px] font-mono text-slate-400">{evt.date}</p>
                      </div>
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${style.pill}`}>
                        {style.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Uploaded Official Calendar Circulars */}
          {calendarDocs.length > 0 && (
            <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <BookOpen size={14} className="text-indigo-600" />
                <span>Official VTU / College PDFs</span>
              </h3>
              {calendarDocs.map((doc) => (
                <a
                  key={doc._id}
                  href={resolveAssetUrl(doc.fileUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 hover:border-indigo-300 flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText size={14} className="text-indigo-600 shrink-0" />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{doc.title}</span>
                  </div>
                  <Download size={13} className="text-indigo-600 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
