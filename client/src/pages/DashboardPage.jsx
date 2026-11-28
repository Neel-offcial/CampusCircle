import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ArrowUpRight,
  Upload,
  ShoppingBag
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ExamScheduleModal from '../components/ExamScheduleModal';
import SuperAdminModal from '../components/SuperAdminModal';
import MarketplacePage from './MarketplacePage';

export default function DashboardPage() {
  const { user } = useAuth();
  const [showExamModal, setShowExamModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);

  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22' ||
    user?.email?.includes('neel');

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* ============================================================== */}
      {/* 1. SECTION EXAM & LAB IA SCHEDULE BANNER                       */}
      {/* ============================================================== */}
      <div
        onClick={() => setShowExamModal(true)}
        className="p-4 md:p-5 rounded-3xl bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-indigo-500/10 border border-rose-500/30 dark:border-rose-500/40 shadow-sm cursor-pointer hover:border-rose-500 hover:shadow-md transition-all group flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white flex items-center justify-center font-black text-xl shrink-0 shadow-md shadow-rose-500/20">
            🚨
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500 text-white">
                Approaching in 4 Days (Dec 4)
              </span>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                IA-2: AI Concepts (BAINB501) • 09:30 AM (LH-501)
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Modules 1 & 2 • <strong>Batch {user?.batch || 'B1'} Lab IA:</strong> React Lab on Dec 2 (Lab 326)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start md:self-auto flex-wrap">
          {isAdmin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowAdminModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-xs shadow-xs hover:bg-purple-100 dark:hover:bg-purple-900/40 transition-all flex items-center gap-1.5"
            >
              <Upload size={14} className="text-purple-600 dark:text-purple-400" />
              <span>Upload Timetable/Calendar (Admin)</span>
            </button>
          )}

          <button
            type="button"
            className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 font-bold text-xs shadow-xs group-hover:bg-indigo-600 group-hover:text-white transition-all shrink-0 flex items-center gap-1.5"
          >
            <Calendar size={14} />
            <span>View Date-Sheet & Portions</span>
            <ArrowUpRight size={13} />
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. CAMPUS MARKETPLACE & STUDENT GIGS (SHIFTED TO MY TAB)       */}
      {/* ============================================================== */}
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
