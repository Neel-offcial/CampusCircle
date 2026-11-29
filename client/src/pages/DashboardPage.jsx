import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ArrowUpRight,
  Upload,
  ShieldCheck,
  FileUp,
  FileText,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import ExamScheduleModal from '../components/ExamScheduleModal';
import SuperAdminModal from '../components/SuperAdminModal';
import MarketplacePage from './MarketplacePage';

export default function DashboardPage() {
  const { user } = useAuth();
  const [showExamModal, setShowExamModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [dismissExam, setDismissExam] = useState(() => localStorage.getItem('dismiss_ia_banner') === 'true');
  const [pinnedCalendar, setPinnedCalendar] = useState(null);
  const [pinnedIaSchedule, setPinnedIaSchedule] = useState(null);

  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22' ||
    user?.email?.includes('neel');

  useEffect(() => {
    // Fetch latest academic calendar + IA schedule docs
    Promise.all([
      api.get('/admin/academic-documents?type=calendar').catch(() => ({ data: { documents: [] } })),
      api.get('/admin/academic-documents?type=ia_schedule').catch(() => ({ data: { documents: [] } }))
    ]).then(([calRes, iaRes]) => {
      const calDocs = calRes.data?.documents || [];
      const iaDocs = iaRes.data?.documents || [];
      if (calDocs.length > 0) setPinnedCalendar(calDocs[0]);
      if (iaDocs.length > 0) setPinnedIaSchedule(iaDocs[0]);
    });
  }, []);

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-16">
      {/* Admin Upload Button — only visible to Neel/admin */}
      {isAdmin && (
        <div className="flex items-center justify-between p-3 px-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-900/60 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="font-bold text-slate-800 dark:text-slate-200">Admin Panel</span>
            <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">— Upload timetables, academic calendars, IA schedules</span>
          </div>
          <button
            type="button"
            onClick={() => setShowAdminModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition-colors"
          >
            <FileUp size={13} />
            <span>Upload Docs</span>
          </button>
        </div>
      )}


      {!dismissExam && (
        <div className="flex items-center justify-between p-2.5 px-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs animate-in fade-in">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-500 text-white">
              IA-2 Dec 4
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
              AI Concepts (BAICB501) • 09:30 AM
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowExamModal(true)}
              className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline text-[11px] flex items-center gap-0.5"
            >
              <span>Date-Sheet</span>
              <ArrowUpRight size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                setDismissExam(true);
                localStorage.setItem('dismiss_ia_banner', 'true');
              }}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-bold px-1"
              title="Dismiss"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Pinned Academic Calendar (if admin uploaded one) */}
      {pinnedCalendar && (
        <a
          href={`${import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || ''}/uploads/${pinnedCalendar.filename}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between p-3 px-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 text-xs hover:border-amber-400 transition-colors group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <FileText size={15} />
            </div>
            <div>
              <p className="font-black text-slate-900 dark:text-white text-xs">{pinnedCalendar.title}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                Academic Calendar • {pinnedCalendar.semester && `Sem ${pinnedCalendar.semester} •`} {pinnedCalendar.academicYear}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold group-hover:gap-2 transition-all">
            <span className="hidden sm:inline">View PDF</span>
            <ExternalLink size={13} />
          </div>
        </a>
      )}

      {/* Pinned IA Schedule (if admin uploaded one) */}
      {pinnedIaSchedule && (
        <a
          href={`${import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || ''}/uploads/${pinnedIaSchedule.filename}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between p-3 px-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs hover:border-rose-400 transition-colors group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <Calendar size={15} />
            </div>
            <div>
              <p className="font-black text-slate-900 dark:text-white text-xs">{pinnedIaSchedule.title}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                IA / CIE Schedule • Sem {pinnedIaSchedule.semester} • {pinnedIaSchedule.academicYear}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold group-hover:gap-2 transition-all">
            <span className="hidden sm:inline">View PDF</span>
            <ExternalLink size={13} />
          </div>
        </a>
      )}

      {/* CAMPUS MARKETPLACE & STUDENT GIGS */}
      <MarketplacePage />

      {/* Global Modals for Exam Schedule & Admin Upload */}
      <ExamScheduleModal
        isOpen={showExamModal}
        onClose={() => setShowExamModal(false)}
        userBatch={user?.batch || 'B1'}
      />

      {isAdmin && (
        <SuperAdminModal
          isOpen={showAdminModal}
          onClose={() => setShowAdminModal(false)}
        />
      )}
    </div>
  );
}
