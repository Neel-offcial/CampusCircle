import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Upload,
  Sparkles,
  Plus,
  Trash2,
  Save,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw
} from 'lucide-react';
import api from '../services/api';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEPARTMENTS = [
  'Computer Science and Engineering',
  'Computer Science and Design',
  'Information Science and Engineering',
  'Artificial Intelligence and Machine Learning',
  'Electronics and Communication Engineering',
  'Electrical and Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering'
];
const SEMESTERS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const SECTIONS = ['A', 'B', 'C', 'D'];

export default function TimetableImporterModal({ isOpen, onClose, user, onSaved }) {
  const isAdmin =
    user?.role === 'admin' ||
    ['neel_dev', 'neel', 'neel_cse22'].includes(user?.username);

  const defaultDept = isAdmin
    ? user?.department || 'Computer Science and Engineering'
    : user?.crSection?.department || user?.department || 'Computer Science and Engineering';
  const defaultSem = isAdmin
    ? user?.semester || 'V'
    : user?.crSection?.semester || user?.semester || 'V';
  const defaultSec = isAdmin
    ? user?.section || 'C'
    : user?.crSection?.section || user?.section || 'C';

  const [department, setDepartment] = useState(defaultDept);
  const [semester, setSemester] = useState(defaultSem);
  const [section, setSection] = useState(defaultSec);
  const [roomNo, setRoomNo] = useState('');
  const [classCoordinator, setClassCoordinator] = useState('');
  const [pdfUrl, setPdfUrl] = useState(null);
  const [days, setDays] = useState([]);
  const [activeDay, setActiveDay] = useState('Monday');

  const [selectedFile, setSelectedFile] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    if (isOpen) {
      loadClassTimetable(department, semester, section);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function loadClassTimetable(dept = department, sem = semester, sec = section) {
    setLoadingExisting(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const res = await api.get(
        `/attendance/timetable?department=${encodeURIComponent(dept)}&semester=${encodeURIComponent(sem)}&section=${encodeURIComponent(sec)}`
      );
      const tt = res.data.timetable;
      setRoomNo(tt?.roomNo || '');
      setClassCoordinator(tt?.classCoordinator || '');
      setPdfUrl(tt?.pdfUrl || null);
      const loadedDays = tt?.days || [];
      setDays(loadedDays);
      if (loadedDays.length > 0 && !loadedDays.some((d) => d.day === activeDay)) {
        setActiveDay(loadedDays[0].day);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: 'Failed to load existing class timetable.' });
    } finally {
      setLoadingExisting(false);
    }
  }

  async function handleParseFile() {
    if (!selectedFile) {
      setStatusMsg({ type: 'error', text: 'Select a PDF or timetable photo first.' });
      return;
    }

    setParsing(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('department', department);
      formData.append('semester', semester);
      formData.append('section', section);
      formData.append('savePdfDocument', 'true');

      const res = await api.post('/attendance/timetable/parse-pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const parsed = res.data.parsedTimetable;
      setRoomNo(parsed.roomNo || roomNo);
      setClassCoordinator(parsed.classCoordinator || classCoordinator);
      setPdfUrl(parsed.pdfUrl || null);
      setDays(parsed.days || []);
      if (parsed.days?.length > 0) {
        setActiveDay(parsed.days[0].day);
      }
      setStatusMsg({
        type: 'success',
        text: 'Gemini AI extracted the timetable! Review periods below and click Publish Interactive Timetable.'
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to extract timetable from file.'
      });
    } finally {
      setParsing(false);
    }
  }

  async function handleParseAllClasses() {
    if (!selectedFile) {
      setStatusMsg({ type: 'error', text: 'Select a PDF or timetable photo first.' });
      return;
    }

    setParsing(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('allClasses', 'true');
      formData.append('autoPublish', 'true');
      formData.append('savePdfDocument', 'true');

      const res = await api.post('/attendance/timetable/parse-pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const list = res.data.timetables || [];
      if (list.length > 0) {
        const first = list[0];
        setDepartment(first.department);
        setSemester(first.semester);
        setSection(first.section);
        setRoomNo(first.roomNo || '');
        setClassCoordinator(first.classCoordinator || '');
        setPdfUrl(first.pdfUrl || null);
        setDays(first.days || []);
        if (first.days?.length > 0) setActiveDay(first.days[0].day);
        if (onSaved) onSaved(first);
      }

      setStatusMsg({
        type: 'success',
        text: res.data.message || `Published ${list.length} classes from PDF!`
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to batch-extract all classes from file.'
      });
    } finally {
      setParsing(false);
    }
  }

  function ensureDayExists(dayName) {
    if (days.some((d) => d.day === dayName)) return days;
    const next = [...days, { day: dayName, classes: [] }];
    next.sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day));
    return next;
  }

  function handleAddPeriod() {
    const baseDays = ensureDayExists(activeDay);
    const updated = baseDays.map((d) =>
      d.day === activeDay
        ? {
            ...d,
            classes: [
              ...(d.classes || []),
              {
                start: '09:30',
                end: '10:30',
                code: '',
                subject: '',
                faculty: '',
                batch: 'ALL',
                room: roomNo || ''
              }
            ]
          }
        : d
    );
    setDays(updated);
  }

  function handleUpdatePeriod(idx, field, value) {
    setDays((prev) =>
      prev.map((d) => {
        if (d.day !== activeDay) return d;
        const classes = [...(d.classes || [])];
        classes[idx] = { ...classes[idx], [field]: value };
        return { ...d, classes };
      })
    );
  }

  function handleRemovePeriod(idx) {
    setDays((prev) =>
      prev.map((d) => {
        if (d.day !== activeDay) return d;
        return { ...d, classes: (d.classes || []).filter((_, i) => i !== idx) };
      })
    );
  }

  async function handleSaveTimetable() {
    const nonEmptyDays = days.filter((d) => (d.classes || []).some((c) => c.subject?.trim()));
    if (nonEmptyDays.length === 0) {
      setStatusMsg({ type: 'error', text: 'Add or parse at least one class period before publishing.' });
      return;
    }

    setSaving(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const cleanedDays = nonEmptyDays.map((d) => ({
        day: d.day,
        classes: (d.classes || []).filter((c) => c.subject?.trim())
      }));

      const res = await api.put('/attendance/timetable', {
        department,
        semester,
        section,
        roomNo,
        classCoordinator,
        pdfUrl,
        days: cleanedDays
      });

      setStatusMsg({ type: 'success', text: res.data.message });
      if (onSaved) onSaved(res.data.timetable);
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save timetable.'
      });
    } finally {
      setSaving(false);
    }
  }

  const currentDayObj = days.find((d) => d.day === activeDay);
  const activePeriods = currentDayObj?.classes || [];

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Calendar size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                Class Timetable PDF Importer & Editor
              </h2>
              <p className="text-[11px] text-slate-400">
                Upload any class PDF/photo to auto-fill periods with Gemini AI, review, and publish live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto mt-4 space-y-4 pr-1">
          {/* Target Class Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/70">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Department
              </label>
              <select
                value={department}
                disabled={!isAdmin}
                onChange={(e) => {
                  const nextDept = e.target.value;
                  setDepartment(nextDept);
                  loadClassTimetable(nextDept, semester, section);
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-60"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Semester
              </label>
              <select
                value={semester}
                disabled={!isAdmin}
                onChange={(e) => {
                  const nextSem = e.target.value;
                  setSemester(nextSem);
                  loadClassTimetable(department, nextSem, section);
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-60"
              >
                {SEMESTERS.map((s) => (
                  <option key={s} value={s}>Sem {s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Section
              </label>
              <select
                value={section}
                disabled={!isAdmin}
                onChange={(e) => {
                  const nextSec = e.target.value;
                  setSection(nextSec);
                  loadClassTimetable(department, semester, nextSec);
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-60"
              >
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>Sec {sec}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Gemini AI Upload + Parse Box */}
          <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>Auto-Extract Schedule from PDF / Image (Gemini AI)</span>
              </div>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-white dark:file:bg-slate-800 file:text-indigo-700 dark:file:text-indigo-300 cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleParseAllClasses}
                  disabled={parsing || !selectedFile}
                  className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  {parsing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  <span>{parsing ? 'Extracting All...' : 'Import ALL Classes in PDF'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleParseFile}
                disabled={parsing || !selectedFile}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                {parsing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                <span>{parsing ? 'Extracting...' : `Extract Only ${semester} ${section}`}</span>
              </button>
            </div>
          </div>

          {statusMsg.text && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                statusMsg.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              {statusMsg.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Room / Coordinator Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Default Classroom
              </label>
              <input
                type="text"
                placeholder="e.g. LE52"
                value={roomNo}
                onChange={(e) => setRoomNo(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Class Coordinator
              </label>
              <input
                type="text"
                placeholder="e.g. Prof. Pratyusha R"
                value={classCoordinator}
                onChange={(e) => setClassCoordinator(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          {/* Weekday Tabs + Add Period */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto">
              {WEEKDAYS.map((day) => {
                const count = (days.find((d) => d.day === day)?.classes || []).length;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setActiveDay(day)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      activeDay === day
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {day.slice(0, 3)} {count > 0 ? `(${count})` : ''}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddPeriod}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1"
            >
              <Plus size={13} />
              <span>Add Period ({activeDay.slice(0, 3)})</span>
            </button>
          </div>

          {/* Editable Periods List */}
          {loadingExisting ? (
            <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw size={14} className="animate-spin" />
              <span>Loading schedule...</span>
            </div>
          ) : activePeriods.length === 0 ? (
            <div className="py-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400">
              No periods listed for {activeDay}. Upload a PDF above or click <strong>Add Period</strong>.
            </div>
          ) : (
            <div className="space-y-2">
              {activePeriods.map((period, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/70 grid grid-cols-2 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={period.start || ''}
                    onChange={(e) => handleUpdatePeriod(idx, 'start', e.target.value)}
                    placeholder="08:30"
                    className="sm:col-span-1 px-2 py-1 text-[11px] font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={period.end || ''}
                    onChange={(e) => handleUpdatePeriod(idx, 'end', e.target.value)}
                    placeholder="09:30"
                    className="sm:col-span-1 px-2 py-1 text-[11px] font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={period.code || ''}
                    onChange={(e) => handleUpdatePeriod(idx, 'code', e.target.value)}
                    placeholder="Code"
                    disabled={period.isBreak}
                    className="sm:col-span-2 px-2 py-1 text-[11px] font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  />
                  <input
                    type="text"
                    value={period.subject || ''}
                    onChange={(e) => handleUpdatePeriod(idx, 'subject', e.target.value)}
                    placeholder="Subject / Break Name"
                    className="col-span-2 sm:col-span-3 px-2 py-1 text-[11px] font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={period.faculty || ''}
                    onChange={(e) => handleUpdatePeriod(idx, 'faculty', e.target.value)}
                    placeholder="Faculty"
                    disabled={period.isBreak}
                    className="sm:col-span-2 px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  />
                  <input
                    type="text"
                    value={period.room || ''}
                    onChange={(e) => handleUpdatePeriod(idx, 'room', e.target.value)}
                    placeholder="Room"
                    disabled={period.isBreak}
                    className="sm:col-span-1 px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  />
                  <select
                    value={period.batch || 'ALL'}
                    disabled={period.isBreak}
                    onChange={(e) => handleUpdatePeriod(idx, 'batch', e.target.value)}
                    className="sm:col-span-1 px-1.5 py-1 text-[11px] font-bold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    <option value="ALL">ALL</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="B3">B3</option>
                  </select>
                  <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1.5">
                    <label className="flex items-center gap-0.5 text-[10px] text-slate-500 cursor-pointer" title="Mark as Lab">
                      <input
                        type="checkbox"
                        checked={Boolean(period.isLab)}
                        onChange={(e) => handleUpdatePeriod(idx, 'isLab', e.target.checked)}
                      />
                      Lab
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemovePeriod(idx)}
                      className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                      title="Remove period"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3.5 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSaveTimetable}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{saving ? 'Publishing...' : `Publish Timetable (${semester} • ${section})`}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
