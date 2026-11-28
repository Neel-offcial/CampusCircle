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
  const [dismissExam, setDismissExam] = useState(() => localStorage.getItem('dismiss_ia_banner') === 'true');

  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22' ||
    user?.email?.includes('neel');

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-16">
      {/* Optional Slim Single-Line IA Schedule Strip (Dismissible) */}
      {!dismissExam && (
        <div className="flex items-center justify-between p-2.5 px-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs animate-in fade-in">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-500 text-white">
              IA-2 Dec 4
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
              AI Concepts (BAINB501) • 09:30 AM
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
