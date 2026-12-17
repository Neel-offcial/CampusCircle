import React, { useState, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  BookOpen,
  FlaskConical,
  GraduationCap,
  Edit2,
  CheckCircle2,
  Send,
  Upload
} from 'lucide-react';
import api from '../services/api';

const SuperAdminModal = lazy(() => import('./SuperAdminModal'));

function formatShortDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || 'TBA';
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function formatDaysLeftBadge(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return null;
  if (daysLeft < 0) return 'Completed';
  if (daysLeft === 0) return 'Today';
  if (daysLeft === 1) return 'Tomorrow';
  return `In ${daysLeft} days`;
}

export default function ExamScheduleModal({ isOpen, onClose, user, onRequested, initialTab = 'theory' }) {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState(initialTab || 'theory'); // 'theory' | 'lab' | 'see'
  const [showAllCircularSubjects, setShowAllCircularSubjects] = useState(false);
  const [showAllSeeSubjects, setShowAllSeeSubjects] = useState(false);
  const [scheduleData, setScheduleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingBatch, setEditingBatch] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [showAdminUpload, setShowAdminUpload] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const isCR = user?.role === 'cr';
  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22' ||
    user?.email?.includes('neel');

  useEffect(() => {
    loadSchedule();
  }, []);

  async function loadSchedule() {
    setLoading(true);
    try {
      const resSchedule = await api.get('/exams/schedule');
      setScheduleData(resSchedule.data);
    } catch (err) {
      console.error('[ExamModal] Load error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestTimetable() {
    setRequesting(true);
    setFeedback('');
    try {
      const res = await api.post('/exams/request-timetable', {
        semester: scheduleData?.requestedSemester || user?.semester || '',
        department: scheduleData?.requestedDepartment || user?.department || '',
        section: user?.section || '',
        examType: 'IA & SEE Timetable'
      });
      setScheduleData((prev) => ({ ...(prev || {}), hasRequestedTimetable: true }));
      setFeedback('✓ ' + (res.data?.message || 'Timetable request sent to admins!'));
      if (onRequested) onRequested();
    } catch (err) {
      setFeedback('❌ ' + (err.response?.data?.message || 'Failed to submit timetable request.'));
    } finally {
      setRequesting(false);
    }
  }

  function startEdit(labItem) {
    setEditingBatch(labItem.batch);
    setEditFormData({
      batch: labItem.batch,
      examDate: labItem.examDate,
      startTime: labItem.startTime,
      endTime: labItem.endTime,
      room: labItem.room,
      portions: labItem.portions,
      faculty: labItem.faculty,
      department: user?.department || 'Computer Science and Engineering',
      semester: schedule?.semester || user?.semester || 'V',
      section: user?.section || 'C'
    });
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      const res = await api.put('/exams/lab-ia', editFormData);
      setFeedback('✓ ' + res.data.message);
      setEditingBatch(null);
      loadSchedule();
    } catch (err) {
      setFeedback('❌ ' + (err.response?.data?.message || 'Failed to update schedule.'));
    } finally {
      setSaving(false);
    }
  }

  const scheduleAvailable = scheduleData?.scheduleAvailable !== false && Boolean(scheduleData?.schedule);
  const schedule = scheduleData?.schedule;
  const nextTheory = scheduleData?.nextTheory;
  const theoryCore = schedule?.theoryIa || [];
  const allSubjects = schedule?.allCircularSubjects || theoryCore;
  const displayedTheory = showAllCircularSubjects ? allSubjects : theoryCore;
  const seeExams = schedule?.seeSchedule?.exams || [];
  const allSeeExams = schedule?.seeSchedule?.allExams || seeExams;
  const displayedSee = showAllSeeSubjects ? allSeeExams : seeExams;

  const nextDaysBadge = formatDaysLeftBadge(nextTheory?.daysLeft);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 relative max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-500 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-rose-500/20 shrink-0">
              <Calendar size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  Upcoming IA, Lab IA &amp; SEE Schedule
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 shrink-0">
                  Sem {schedule?.semester || scheduleData?.requestedSemester || user?.semester || 'V'}
                  {user?.section ? ` • Sec ${user.section}` : ''}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {schedule?.circularTitle || 'Official Assessment Date-Sheet, Lab Slots & SEE'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 mt-4 text-xs font-bold gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('theory')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'theory'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <BookOpen size={13} />
            <span>Theory IA</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('lab')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'lab'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FlaskConical size={13} />
            <span>Lab IA</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('see')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'see'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <GraduationCap size={13} />
            <span>SEE</span>
          </button>
        </div>

        {feedback && (
          <div className="mt-3 p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 text-xs font-semibold flex items-center justify-between border border-indigo-200 dark:border-indigo-800">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')} className="text-indigo-400 hover:text-indigo-600">
              <X size={13} />
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto mt-4 pr-1 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading exam date-sheet...</div>
          ) : !scheduleAvailable ? (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center mx-auto">
                <Calendar size={20} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Exam Timetable Not Uploaded Yet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  No IA or SEE circular has been uploaded yet for{' '}
                  <strong>Semester {scheduleData?.requestedSemester || user?.semester}</strong> (
                  {scheduleData?.requestedDepartment || user?.department || 'your department'}).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {scheduleData?.hasRequestedTimetable ? (
                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                    <CheckCircle2 size={14} />
                    <span>Timetable Request Sent to Admins</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={requesting}
                    onClick={handleRequestTimetable}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                  >
                    <Send size={13} />
                    <span>{requesting ? 'Sending Request...' : 'Request Timetable'}</span>
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAdminUpload(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
                  >
                    <Upload size={13} />
                    <span>Upload Exam Circular</span>
                  </button>
                )}
              </div>
            </div>
          ) : activeTab === 'theory' ? (
            /* TAB 1: THEORY IA */
            <div className="space-y-3">
              {nextTheory && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      First Approaching Subject
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white mt-0.5">
                      {nextTheory.name} — {nextDaysBadge || formatShortDate(nextTheory.examDate)}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatShortDate(nextTheory.examDate)}
                      {nextTheory.startTime ? ` • ${nextTheory.startTime}${nextTheory.endTime ? ` - ${nextTheory.endTime}` : ''}` : ''}
                    </p>
                  </div>
                  {nextTheory.daysLeft >= 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-rose-600 text-white text-[11px] font-black shrink-0">
                      {nextDaysBadge}
                    </span>
                  )}
                </div>
              )}

              {allSubjects.length > theoryCore.length && (
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Showing {showAllCircularSubjects ? 'all subjects from official circular' : 'your branch schedule'}
                  </span>
                  <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setShowAllCircularSubjects(false)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        !showAllCircularSubjects
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      My Branch ({theoryCore.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAllCircularSubjects(true)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        showAllCircularSubjects
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      All Sem {schedule?.semester} ({allSubjects.length})
                    </button>
                  </div>
                </div>
              )}

              {displayedTheory.length === 0 ? (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    No Theory IA timetable uploaded yet for Semester {schedule?.semester || user?.semester}.
                  </p>
                  {scheduleData?.hasRequestedTimetable ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      <CheckCircle2 size={14} />
                      <span>IA Timetable Requested ✓</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={requesting}
                      onClick={handleRequestTimetable}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                    >
                      <Send size={13} />
                      <span>{requesting ? 'Sending Request...' : 'Request IA Timetable'}</span>
                    </button>
                  )}
                </div>
              ) : (
                displayedTheory.map((exam, idx) => {
                  const badge = formatDaysLeftBadge(exam.daysLeft);
                  return (
                    <div
                      key={`${exam.code || 'sub'}-${idx}`}
                      className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {exam.name}
                          </span>
                          {exam.code && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                              {exam.code}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                            <Calendar size={12} /> {formatShortDate(exam.examDate)}
                          </span>
                          {exam.startTime && (
                            <span className="flex items-center gap-1">
                              <Clock size={12} /> {exam.startTime}
                              {exam.endTime ? ` - ${exam.endTime}` : ''}
                            </span>
                          )}
                          {exam.room && (
                            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                              <MapPin size={12} /> Rooms: {exam.room}
                            </span>
                          )}
                        </div>
                      </div>
                      {badge && (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 self-start sm:self-center ${
                            exam.daysLeft >= 0 && exam.daysLeft <= 7
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : exam.daysLeft > 7
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : activeTab === 'lab' ? (
            /* TAB 2: LAB IA (BATCH WISE) */
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Batch-Wise Lab Internal Assessment
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Lab IA schedules are managed by Section CRs &amp; Faculty Coordinators.
                  </p>
                </div>
                {(isCR || isAdmin) && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-500 text-white shrink-0">
                    CR Edit Enabled
                  </span>
                )}
              </div>

              {(schedule?.labIa || []).length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No Lab IA dates scheduled yet for this semester.
                </div>
              ) : (
                schedule.labIa.map((lab) => (
                  <div
                    key={lab.batch}
                    className={`p-4 rounded-2xl bg-white dark:bg-slate-800/80 border transition-all ${
                      user?.batch === lab.batch
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'border-slate-200/80 dark:border-slate-700/60'
                    }`}
                  >
                    {editingBatch === lab.batch ? (
                      <form onSubmit={handleSaveEdit} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                            Editing Lab IA for Batch {lab.batch}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingBatch(null)}
                            className="text-xs text-slate-400 hover:text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Date</label>
                            <input
                              type="date"
                              value={editFormData.examDate}
                              onChange={(e) => setEditFormData({ ...editFormData, examDate: e.target.value })}
                              className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Room / Lab</label>
                            <input
                              type="text"
                              value={editFormData.room}
                              onChange={(e) => setEditFormData({ ...editFormData, room: e.target.value })}
                              className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Start Time</label>
                            <input
                              type="text"
                              value={editFormData.startTime}
                              onChange={(e) => setEditFormData({ ...editFormData, startTime: e.target.value })}
                              className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">End Time</label>
                            <input
                              type="text"
                              value={editFormData.endTime}
                              onChange={(e) => setEditFormData({ ...editFormData, endTime: e.target.value })}
                              className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Portions / Experiments</label>
                          <input
                            type="text"
                            value={editFormData.portions}
                            onChange={(e) => setEditFormData({ ...editFormData, portions: e.target.value })}
                            className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={saving}
                          className="w-full py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-xs shadow-xs hover:bg-indigo-700"
                        >
                          {saving ? 'Saving & Broadcasting...' : 'Save & Notify Classmates'}
                        </button>
                      </form>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                              Batch {lab.batch}
                            </span>
                            <span className="text-xs font-black text-slate-900 dark:text-white">
                              {lab.name}
                            </span>
                            {user?.batch === lab.batch && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                Your Batch ✓
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                            <span className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                              <Calendar size={12} /> {formatShortDate(lab.examDate)}
                            </span>
                            {lab.startTime && (
                              <span className="flex items-center gap-1">
                                <Clock size={12} /> {lab.startTime}
                                {lab.endTime ? ` - ${lab.endTime}` : ''}
                              </span>
                            )}
                            {lab.room && (
                              <span className="flex items-center gap-1">
                                <MapPin size={12} /> {lab.room}
                              </span>
                            )}
                          </div>
                          {lab.portions && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              <strong>Portions:</strong> {lab.portions}
                            </p>
                          )}
                        </div>

                        {(isCR || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => startEdit(lab)}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1 shrink-0"
                          >
                            <Edit2 size={12} />
                            <span>Reschedule</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            /* TAB 3: SEMESTER END EXAMINATIONS (SEE) */
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                        Semester End Examinations (SEE)
                      </span>
                      {schedule?.seeSchedule?.isDraft && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-400/30">
                          Draft Timetable
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-black mt-0.5">
                      {schedule?.seeSchedule?.title || schedule?.seeFinals?.title || 'VTU Semester End Examinations (SEE)'}
                    </h3>
                  </div>
                  <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                    Commencing {formatShortDate(schedule?.seeSchedule?.commencingDate || schedule?.seeFinals?.commencingDate)}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {schedule?.seeFinals?.eligibilityNotice ||
                    'Minimum 75% attendance per course and passing CIE marks (20/50) required for hall ticket eligibility.'}
                </p>
              </div>

              {allSeeExams.length > seeExams.length && (
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Showing {showAllSeeSubjects ? 'all subjects from official SEE circular' : 'your branch SEE schedule'}
                  </span>
                  <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setShowAllSeeSubjects(false)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        !showAllSeeSubjects
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      My Branch ({seeExams.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAllSeeSubjects(true)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        showAllSeeSubjects
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      All Sem {schedule?.semester} ({allSeeExams.length})
                    </button>
                  </div>
                </div>
              )}

              {displayedSee.length > 0 ? (
                <div className="space-y-2.5">
                  {displayedSee.map((exam, idx) => (
                    <div
                      key={`${exam.code || 'see'}-${idx}`}
                      className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {exam.name}
                          </span>
                          {exam.code && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                              {exam.code}
                            </span>
                          )}
                          {exam.scheme && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                              {exam.scheme}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                            <Calendar size={12} /> {formatShortDate(exam.examDate)}
                          </span>
                          {exam.startTime && (
                            <span className="flex items-center gap-1">
                              <Clock size={12} /> {exam.startTime}
                              {exam.endTime ? ` - ${exam.endTime}` : ''}
                            </span>
                          )}
                          {exam.room && (
                            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                              <MapPin size={12} /> Rooms: {exam.room}
                            </span>
                          )}
                        </div>
                      </div>
                      {formatDaysLeftBadge(exam.daysLeft) && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 shrink-0 self-start sm:self-center">
                          {formatDaysLeftBadge(exam.daysLeft)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-center space-y-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Detailed subject-wise SEE circular has not been released/uploaded yet.
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Once the SEE timetable circular is issued, it will appear right here with dates &amp; timings.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setShowAdminUpload(true)}
                      className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
                    >
                      <Upload size={13} />
                      <span>Upload SEE Circular PDF</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Embedded SuperAdminModal for Direct Admin Circular Upload */}
        {showAdminUpload && (
          <Suspense fallback={null}>
            <SuperAdminModal
              isOpen={showAdminUpload}
              onClose={() => {
                setShowAdminUpload(false);
                loadSchedule();
              }}
              initialTab="upload"
            />
          </Suspense>
        )}
      </div>
    </div>,
    document.body
  );
}
