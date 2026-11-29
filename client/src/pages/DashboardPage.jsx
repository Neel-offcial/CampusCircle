import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  FileUp,
  FileText,
  ShoppingBag,
  Users,
  ExternalLink,
  Lock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import SuperAdminModal from '../components/SuperAdminModal';

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [isIaExpanded, setIsIaExpanded] = useState(false);
  const [showCalendarPreview, setShowCalendarPreview] = useState(false);
  const [myGroups, setMyGroups] = useState([]);
  const [pinnedCalendar, setPinnedCalendar] = useState(null);
  const [pinnedIaSchedule, setPinnedIaSchedule] = useState(null);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const userBatch = user?.batch || 'B1';
  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22' ||
    user?.email?.includes('neel');

  // Theory IA Schedule Data (Sem V Section C)
  const theoryExams = [
    {
      code: 'BAICB501',
      name: 'Artificial Intelligence Concepts',
      date: 'Dec 4 (Wed)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Search Strategies, Heuristics, Alpha-Beta)'
    },
    {
      code: 'BCNSB502',
      name: 'Computer Networks and Security',
      date: 'Dec 5 (Thu)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Application Layer, DNS, TCP Flow Control)'
    },
    {
      code: 'BIDAB503',
      name: 'Intelligent Data Analytics',
      date: 'Dec 6 (Fri)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Data Preprocessing, K-Means Clustering, PCA)'
    },
    {
      code: 'BSTQAB515A',
      name: 'Software Testing & QA',
      date: 'Dec 7 (Sat)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Boundary Value Testing, Path Coverage)'
    }
  ];

  // Lab IA details mapped per batch
  const labIaByBatch = {
    B1: {
      code: 'BRALB507',
      name: 'React and Node JS Lab IA',
      date: 'Dec 2 (Mon)',
      time: '08:30 - 11:30 AM',
      room: 'Lab 326',
      portions: 'Ex 1 to 6 Execution + Express/JWT Viva'
    },
    B2: {
      code: 'BIDAB503L',
      name: 'Intelligent Data Analytics Lab IA',
      date: 'Dec 3 (Tue)',
      time: '10:45 AM - 01:45 PM',
      room: 'Lab 509',
      portions: 'Ex 1 to 5: K-Means, Decision Trees, Normalization'
    },
    B3: {
      code: 'BAICB501L',
      name: 'AI Concepts Lab IA',
      date: 'Dec 4 (Wed)',
      time: '01:30 - 04:30 PM',
      room: 'Lab 508',
      portions: 'Ex 1 to 5: BFS/DFS, A* Algorithm, Minimax'
    }
  };

  const activeLabIa = labIaByBatch[userBatch] || labIaByBatch.B1;

  // Key Academic Calendar Milestones (Odd Sem 2026-27)
  const calendarMilestones = [
    { date: 'Aug 31, 2026', label: 'Commencement of Classes', status: 'past' },
    { date: 'Oct 22 - 24, 2026', label: 'Continuous Internal Evaluation - 1 (CIE-I)', status: 'past' },
    { date: 'Dec 4 - 8, 2026', label: 'Continuous Internal Evaluation - 2 (CIE-II)', status: 'current' },
    { date: 'Dec 21 - 31, 2026', label: 'Practical CIE & IPCC Lab Examinations', status: 'upcoming' },
    { date: 'Dec 30, 2026', label: 'Last Working Day of Semester', status: 'upcoming' }
  ];

  useEffect(() => {
    // 1. Fetch user enrolled groups
    api.get('/groups/my-groups')
      .then((res) => setMyGroups(res.data.groups || []))
      .catch(() => {})
      .finally(() => setLoadingGroups(false));

    // 2. Fetch pinned academic documents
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
    <div className="space-y-5 max-w-7xl mx-auto pb-16">
      {/* Super Admin Control Bar (Visible only to Admin/Neel) */}
      {isAdmin && (
        <div className="flex items-center justify-between p-3 px-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-900/60 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-white">Admin Console</span>
            <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">— Upload Master Timetable, Calendar & IA Schedules</span>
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

      {/* ============================================================== */}
      {/* 1. ENLARGED, DATA-FOCUSED IA-2 WARNING CARD (INTERACTIVE)      */}
      {/* ============================================================== */}
      <div className="rounded-3xl bg-gradient-to-br from-rose-50/90 via-white to-orange-50/60 dark:from-rose-950/40 dark:via-slate-900 dark:to-slate-900 border border-rose-200/80 dark:border-rose-900/60 shadow-sm overflow-hidden transition-all">
        {/* Card Header & Main Highlight */}
        <div className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center text-xl shrink-0 shadow-md shadow-rose-500/20">
                🚨
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white shadow-xs">
                    Approaching in 4 Days (Dec 4)
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    Continuous Internal Evaluation - II
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1.5">
                  AI Concepts (BAICB501) • 09:30 AM
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                  Room LE52 • Modules 1 & 2 • Mandatory 20/50 CIE Eligibility Threshold
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setIsIaExpanded((prev) => !prev)}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/60 font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all"
              >
                <span>{isIaExpanded ? 'Hide Timetable' : 'View Timetable'}</span>
                {isIaExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {/* Batch Specific Lab IA Notice */}
          <div className="mt-3.5 pt-3 border-t border-rose-100 dark:border-rose-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Batch {userBatch} Lab IA:
              </span>
              <span className="font-semibold text-rose-700 dark:text-rose-300">
                {activeLabIa.name} ({activeLabIa.code})
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              {activeLabIa.date} • {activeLabIa.time} • {activeLabIa.room}
            </div>
          </div>
        </div>

        {/* Expandable Timetable Grid (Inside the Card) */}
        {isIaExpanded && (
          <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-rose-100 dark:border-rose-900/50 bg-white/70 dark:bg-slate-900/80 animate-in fade-in duration-150">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                CIE-II Complete 4-Day Theory Timetable
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Room LE52 • Sem V Sec C
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-400 uppercase">
                    <th className="py-2 px-2.5">Date & Day</th>
                    <th className="py-2 px-2.5">Course Code & Title</th>
                    <th className="py-2 px-2.5">Time</th>
                    <th className="py-2 px-2.5">Room</th>
                    <th className="py-2 px-2.5">Portions Covered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {theoryExams.map((exam) => (
                    <tr key={exam.code} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-2.5 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {exam.date}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 mr-2">
                          {exam.code}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {exam.name}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {exam.time}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium text-slate-600 dark:text-slate-300">
                        {exam.room}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400 text-[11px]">
                        {exam.portions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* All Batches Lab IA Reference Strip */}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {Object.entries(labIaByBatch).map(([batchKey, lab]) => (
                <div
                  key={batchKey}
                  className={`p-2.5 rounded-xl border text-xs ${
                    batchKey === userBatch
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900 dark:text-white">
                      Batch {batchKey}
                    </span>
                    {batchKey === userBatch && (
                      <span className="text-[9px] font-black uppercase text-rose-600 dark:text-rose-400">
                        Your Batch ✓
                      </span>
                    )}
                  </div>
                  <p className="font-medium text-slate-700 dark:text-slate-300 line-clamp-1">{lab.name}</p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{lab.date} • {lab.room}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 2. MY GROUPS SECTION                                           */}
      {/* ============================================================== */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">My Academic Groups & Clubs</h2>
          </div>
          <Link
            to="/groups"
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
          >
            <span>All Groups</span>
            <ArrowRight size={13} />
          </Link>
        </div>

        {loadingGroups ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading your groups...</div>
        ) : myGroups.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            You haven't joined any groups yet. <Link to="/explore" className="text-indigo-600 font-bold hover:underline">Explore campus groups</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {myGroups.map((grp) => (
              <Link
                key={grp._id}
                to={`/groups/${grp._id}`}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-600 transition-all group flex items-start gap-3"
              >
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${grp.iconBg || 'from-indigo-600 to-purple-600'} text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform`}>
                  {grp.name?.charAt(0) || 'G'}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-md bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-600 inline-block mb-1">
                    {grp.category}
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                    {grp.name}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {grp.memberCount || 1} members
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 3. INLINE ACADEMIC CALENDAR (DIRECT DISPLAY, NO DOWNLOADS)     */}
      {/* ============================================================== */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar size={18} className="text-amber-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Odd Semester Academic Calendar (2026-27)
              </h2>
              <p className="text-[10px] text-slate-400">Official Atria Academic Activity Timeline</p>
            </div>
          </div>

          {pinnedCalendar && (
            <button
              type="button"
              onClick={() => setShowCalendarPreview((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold hover:bg-amber-100 transition-colors"
            >
              {showCalendarPreview ? 'Hide Official PDF' : 'View Official PDF'}
            </button>
          )}
        </div>

        {/* Inline Milestones Timeline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1">
          {calendarMilestones.map((m, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-2xl border text-xs flex flex-col justify-between ${
                m.status === 'current'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                  : m.status === 'past'
                  ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 opacity-80'
                  : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200/70 dark:border-indigo-800/50'
              }`}
            >
              <div>
                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full inline-block mb-1.5 ${
                  m.status === 'current'
                    ? 'bg-rose-600 text-white'
                    : m.status === 'past'
                    ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                    : 'bg-indigo-600 text-white'
                }`}>
                  {m.status === 'current' ? 'Ongoing Now' : m.status === 'past' ? 'Completed' : 'Upcoming'}
                </span>
                <p className="font-black text-slate-900 dark:text-white text-xs">{m.date}</p>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-2 font-medium leading-snug">
                {m.label}
              </p>
            </div>
          ))}
        </div>

        {/* Embedded In-Page Document Preview */}
        {showCalendarPreview && pinnedCalendar && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 animate-in fade-in">
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 h-96 w-full bg-slate-100 dark:bg-slate-800">
              <iframe
                src={`${import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || ''}/uploads/${pinnedCalendar.filename}#toolbar=0`}
                title="Academic Calendar Circular"
                className="w-full h-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 4. MINIMALIST MARKETPLACE BANNER (REDIRECTS TO /marketplace)   */}
      {/* ============================================================== */}
      <Link
        to="/marketplace"
        className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 text-white border border-indigo-700/40 shadow-sm flex items-center justify-between group hover:border-indigo-400 transition-all cursor-pointer"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600/40 border border-indigo-400/40 flex items-center justify-center text-xl shrink-0 group-hover:scale-105 transition-transform">
            🛍️
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-indigo-200">
                Campus Marketplace & Student Gigs
              </h3>
              <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                Verified Students
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Buy, sell or rent lab kits, scientific calculators, study notes, tech gear & bicycles.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300 group-hover:text-white shrink-0 ml-2">
          <span className="hidden sm:inline">Browse Listings</span>
          <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
        </div>
      </Link>

      {/* Super Admin Modal */}
      {isAdmin && (
        <SuperAdminModal
          isOpen={showAdminModal}
          onClose={() => setShowAdminModal(false)}
        />
      )}
    </div>
  );
}
