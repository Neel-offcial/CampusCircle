import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ArrowRight,
  ShieldCheck,
  FileUp,
  ShoppingBag,
  Users,
  X,
  Star,
  Share2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api, { resolveAssetUrl } from '../services/api';
import SuperAdminModal from '../components/SuperAdminModal';
import ShareSheetModal from '../components/ShareSheetModal';

export default function DashboardPage() {
  const { user, isAuthenticated, requireAuthForAction, openAuthModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedEventId = searchParams.get('event');
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [myGroups, setMyGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(true);

  // Happening on Campus State + Horizontal Swipe State
  const [events, setEvents] = useState([]);
  const [currentEventIdx, setCurrentEventIdx] = useState(0);
  const [isEventHovered, setIsEventHovered] = useState(false);
  const [selectedEventModal, setSelectedEventModal] = useState(null);
  const [shareEventModal, setShareEventModal] = useState(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const pointerStartXRef = useRef(null);
  const didSwipeRef = useRef(false);
  const wheelLockRef = useRef(0);

  // Compact Upcoming IA State
  const [examSchedule, setExamSchedule] = useState(null);
  const [expandedIaId, setExpandedIaId] = useState(null);

  // Marketplace Banner Previews
  const [featuredListings, setFeaturedListings] = useState([]);

  const userBatch = user?.batch || 'B1';
  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22';

  // Theory IA Schedule Data (Sem V Section C)
  const theoryExams = [
    {
      code: 'BAICB501',
      name: 'Artificial Intelligence Concepts',
      date: 'Dec 4 (Wed)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Search Strategies, Heuristics, Alpha-Beta)',
      isNext: true,
      daysLeft: 4
    },
    {
      code: 'BCNSB502',
      name: 'Computer Networks and Security',
      date: 'Dec 5 (Thu)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Application Layer, DNS, TCP Flow Control)',
      isNext: false,
      daysLeft: 5
    },
    {
      code: 'BIDAB503',
      name: 'Intelligent Data Analytics',
      date: 'Dec 6 (Fri)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Data Preprocessing, K-Means Clustering, PCA)',
      isNext: false,
      daysLeft: 6
    },
    {
      code: 'BSTQAB515A',
      name: 'Software Testing & QA',
      date: 'Dec 7 (Sat)',
      time: '09:30 - 10:45 AM',
      room: 'Room LE52',
      portions: 'Modules 1 & 2 (Boundary Value Testing, Path Coverage)',
      isNext: false,
      daysLeft: 7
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

  const upcomingIaEntries = (() => {
    const theorySource = examSchedule?.theoryIa?.length ? examSchedule.theoryIa : theoryExams;
    const batchLab =
      examSchedule?.labIa?.find((l) => l.batch === userBatch) ||
      activeLabIa;

    const list = theorySource.map((t, idx) => ({
      id: `theory-${t.code || idx}`,
      name: t.name,
      date: t.examDate || t.date || 'TBA',
      type: 'Theory IA',
      daysLeft: t.daysLeft
    }));

    if (batchLab) {
      list.push({
        id: `lab-${batchLab.code || userBatch}`,
        name: batchLab.name,
        date: batchLab.examDate || batchLab.date || 'TBA',
        type: `Batch ${userBatch} Lab IA`,
        daysLeft: batchLab.daysLeft
      });
    }
    return list;
  })();

  useEffect(() => {
    // Publicly previewable feeds (protected writes & expiry enforced on server)
    api.get('/feed/events')
      .then((res) => setEvents(res.data.events || []))
      .catch(() => {});

    api.get('/marketplace/listings?sort=popular')
      .then((res) => setFeaturedListings((res.data.listings || []).slice(0, 4)))
      .catch(() => {});

    if (isAuthenticated) {
      api.get('/groups/my-groups')
        .then((res) => setMyGroups(res.data.groups || []))
        .catch(() => {})
        .finally(() => setLoadingGroups(false));

      api.get('/exams/schedule')
        .then((res) => setExamSchedule(res.data.schedule || null))
        .catch(() => {});
    } else {
      setLoadingGroups(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!focusedEventId || events.length === 0) return;
    const idx = events.findIndex((e) => e._id === focusedEventId);
    if (idx !== -1) {
      setCurrentEventIdx(idx);
      setSelectedEventModal(events[idx]);
    }
  }, [focusedEventId, events]);

  // Auto-slide events every 4.5 seconds unless hovered or dragging
  useEffect(() => {
    if (events.length <= 1 || isEventHovered || dragOffsetPx !== 0) return;
    const timer = setInterval(() => {
      setCurrentEventIdx((prev) => (prev + 1) % events.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [events.length, isEventHovered, dragOffsetPx]);

  const goPrevEvent = () => {
    if (events.length <= 1) return;
    setCurrentEventIdx((prev) => (prev > 0 ? prev - 1 : events.length - 1));
  };

  const goNextEvent = () => {
    if (events.length <= 1) return;
    setCurrentEventIdx((prev) => (prev + 1) % events.length);
  };

  const handleBannerPointerDown = (e) => {
    if (events.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerStartXRef.current = e.clientX;
    didSwipeRef.current = false;
  };

  const handleBannerPointerMove = (e) => {
    if (pointerStartXRef.current === null) return;
    const delta = e.clientX - pointerStartXRef.current;
    if (Math.abs(delta) > 8) {
      didSwipeRef.current = true;
    }
    setDragOffsetPx(Math.max(-140, Math.min(140, delta)));
  };

  const handleBannerPointerEnd = () => {
    if (pointerStartXRef.current === null) return;
    if (dragOffsetPx <= -45) {
      goNextEvent();
    } else if (dragOffsetPx >= 45) {
      goPrevEvent();
    }
    pointerStartXRef.current = null;
    setDragOffsetPx(0);
    setTimeout(() => {
      didSwipeRef.current = false;
    }, 60);
  };

  const handleBannerWheel = (e) => {
    if (events.length <= 1) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 28) {
      const now = Date.now();
      if (now - wheelLockRef.current < 400) return;
      wheelLockRef.current = now;
      if (e.deltaX > 0) goNextEvent();
      else goPrevEvent();
    }
  };

  const activeEvent = events.length > 0 ? events[currentEventIdx % events.length] : null;

  // RSVP Handler
  const handleRsvp = async (eventId, status) => {
    if (!requireAuthForAction('Sign in to RSVP and join campus events.')) return;
    try {
      const res = await api.post(`/feed/events/${eventId}/rsvp`, { status });
      setEvents((prev) =>
        prev.map((evt) =>
          evt._id === eventId
            ? {
                ...evt,
                userRsvp: res.data.userRsvp,
                goingCount: res.data.goingCount,
                interestedCount: res.data.interestedCount
              }
            : evt
        )
      );
      if (selectedEventModal && selectedEventModal._id === eventId) {
        setSelectedEventModal((prev) => ({
          ...prev,
          userRsvp: res.data.userRsvp,
          goingCount: res.data.goingCount,
          interestedCount: res.data.interestedCount
        }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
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
      {/* 1. HAPPENING ON CAMPUS (MOVED FROM HOME TAB)                   */}
      {/* ============================================================== */}
      {activeEvent && (
        <div
          onMouseEnter={() => setIsEventHovered(true)}
          onMouseLeave={() => setIsEventHovered(false)}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3.5"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Calendar size={16} />
              </div>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Happening on Campus
                </h2>
                <p className="text-[11px] text-slate-400 font-medium">Fests, Tech & Contests</p>
              </div>
            </div>

            {events.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentEventIdx((prev) => (prev > 0 ? prev - 1 : events.length - 1))}
                  className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors"
                  title="Previous event"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-[10px] font-mono font-bold text-slate-400 px-1">
                  {(currentEventIdx % events.length) + 1}/{events.length}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentEventIdx((prev) => (prev + 1) % events.length)}
                  className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors"
                  title="Next event"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Horizontal Swipe Carousel */}
          <div
            onPointerDown={handleBannerPointerDown}
            onPointerMove={handleBannerPointerMove}
            onPointerUp={handleBannerPointerEnd}
            onPointerCancel={handleBannerPointerEnd}
            onPointerLeave={handleBannerPointerEnd}
            onWheel={handleBannerWheel}
            className="overflow-hidden rounded-2xl touch-pan-y cursor-grab active:cursor-grabbing select-none"
          >
            <div
              className="flex transition-transform duration-300 ease-out"
              style={{
                transform: `translateX(calc(-${(currentEventIdx % events.length) * 100}% + ${dragOffsetPx}px))`
              }}
            >
              {events.map((evt) => (
                <div
                  key={evt._id}
                  onClick={() => {
                    if (!didSwipeRef.current) {
                      setSelectedEventModal(evt);
                    }
                  }}
                  className="w-full shrink-0 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 transition-colors group"
                >
                  {/* Banner Thumbnail */}
                  <div className="relative h-32 sm:h-44 w-full overflow-hidden bg-slate-900">
                    <img
                      src={resolveAssetUrl(evt.imageUrl)}
                      alt={evt.title}
                      draggable={false}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-black/30 to-black/20" />

                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-rose-600 text-white shadow-xs">
                        {evt.category}
                      </span>
                      {evt.urgency && (
                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-400 text-slate-950">
                          {evt.urgency}
                        </span>
                      )}
                    </div>

                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                      <span className="text-xs font-mono font-bold text-amber-300">
                        {evt.date}
                      </span>
                      <span className="text-[10px] text-white/80 bg-black/40 px-2 py-0.5 rounded-full backdrop-blur-xs">
                        {events.length > 1 ? 'Swipe or Tap for Details →' : 'Tap for Details →'}
                      </span>
                    </div>
                  </div>

                  {/* Details & RSVP */}
                  <div className="p-3.5 sm:p-4 space-y-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {evt.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {evt.description}
                    </p>

                    <div className="pt-2.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium truncate max-w-[50%]">
                        <MapPin size={13} className="text-rose-500 shrink-0" />
                        <span className="truncate">{evt.venue}</span>
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                        <span className="text-xs font-semibold text-slate-400 hidden sm:inline">
                          👥 {evt.goingCount || 0} going
                        </span>
                        <button
                          type="button"
                          onClick={() => setShareEventModal(evt)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 transition-colors"
                          title="Invite friends on WhatsApp & more"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRsvp(evt._id, 'interested')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                            evt.userRsvp === 'interested'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {evt.userRsvp === 'interested' ? '★ Interested' : '☆ Interested'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRsvp(evt._id, 'going')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
                            evt.userRsvp === 'going'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                          }`}
                        >
                          {evt.userRsvp === 'going' ? '✓ Going' : '+ Going'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sliding Indicator Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {events.map((evt, idx) => (
              <button
                key={evt._id}
                type="button"
                onClick={() => setCurrentEventIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === (currentEventIdx % events.length)
                    ? 'w-6 bg-rose-500'
                    : 'w-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300'
                }`}
                title={evt.title}
              />
            ))}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2 & 3. ACADEMIC IA + MY GROUPS (AUTHENTICATED ONLY)            */}
      {/* ============================================================== */}
      {!isAuthenticated ? (
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-indigo-900/50 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Unlock Your Class Timetable, Upcoming IA &amp; Study Groups
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sign in with your campus account to view personalized IA schedules, live attendance, and joined groups.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('Sign in to unlock your personal academic schedule & groups.')}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition-colors"
          >
            Sign In to Unlock
          </button>
        </div>
      ) : (
        <>
      {/* ============================================================== */}
      {/* 2. COMPACT UPCOMING IA SECTION (CLICK ENTRY TO REVEAL DATE)    */}
      {/* ============================================================== */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Upcoming Internal Assessments
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Tap an assessment subject to view scheduled date details
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 self-start sm:self-auto">
            {upcomingIaEntries.length} Upcoming
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {upcomingIaEntries.map((exam) => {
            const isExpanded = expandedIaId === exam.id;
            return (
              <div
                key={exam.id}
                className={`rounded-2xl border transition-all ${
                  isExpanded
                    ? 'bg-indigo-50/50 dark:bg-indigo-950/25 border-indigo-200 dark:border-indigo-800/70'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedIaId(isExpanded ? null : exam.id)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
                >
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {exam.name}
                  </span>
                  <span className="text-slate-400 shrink-0">
                    {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </span>
                </button>

                {isExpanded && (
                  <div className="px-3.5 pb-3 pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-300">
                        {exam.type}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {exam.date}
                      </span>
                    </div>
                    {exam.daysLeft ? (
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        In {exam.daysLeft} days
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. MY GROUPS SECTION                                           */}
      {/* ============================================================== */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users size={17} className="text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">My Academic Groups & Clubs</h2>
          </div>
          <Link
            to="/groups"
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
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
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-600 transition-all group flex items-start gap-3"
              >
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${grp.iconBg || 'from-indigo-600 to-purple-600'} text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform`}>
                  {grp.name?.charAt(0) || 'G'}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-600 inline-block mb-1">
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
        </>
      )}

      {/* ============================================================== */}
      {/* 4. CAMPUS MARKETPLACE BANNER WITH CLICKABLE POST PREVIEWS      */}
      {/* ============================================================== */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <ShoppingBag size={24} />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Campus Student Marketplace
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Verified Atria Students
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  0% Brokerage
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Buy, sell, or rent semester essentials from peers — scientific calculators, lab coats & kits, handwritten notes, projects, and student gigs.
              </p>
            </div>
          </div>

          <Link
            to="/marketplace"
            className="self-start md:self-center shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs group"
          >
            <span>Browse Marketplace</span>
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        {/* Selected Marketplace Listing Previews */}
        {featuredListings.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {featuredListings.map((item) => (
              <Link
                key={item._id}
                to={`/marketplace?listing=${item._id}`}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-indigo-300 dark:hover:border-indigo-700 overflow-hidden transition-all group flex flex-col justify-between"
              >
                <div>
                  {item.imageUrl ? (
                    <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                      <img
                        src={resolveAssetUrl(item.imageUrl)}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-600 text-white shadow-xs">
                        {item.price > 0 ? `₹${item.price}` : 'Free'}
                      </span>
                    </div>
                  ) : (
                    <div className="h-20 w-full bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-2.5 flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                        {item.category}
                      </span>
                      <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                        {item.price > 0 ? `₹${item.price}` : 'Free'}
                      </span>
                    </div>
                  )}

                  <div className="p-3 space-y-1">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="px-3 pb-2.5 flex items-center justify-between text-[10px] text-slate-400">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                    {item.sellerAlias}
                  </span>
                  <span className="flex items-center gap-0.5 text-amber-500 font-bold shrink-0">
                    <Star size={10} fill="currentColor" /> {item.sellerRating || 4.9}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* EVENT DETAILS MODAL                                           */}
      {/* ============================================================== */}
      {selectedEventModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in"
          onClick={() => setSelectedEventModal(null)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 relative max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Banner with Close Button */}
            <div className="relative h-44 sm:h-52 w-full bg-slate-900 shrink-0">
              <img
                src={resolveAssetUrl(selectedEventModal.imageUrl)}
                alt={selectedEventModal.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-black/40 to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedEventModal(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90 transition-colors"
              >
                <X size={16} />
              </button>
              <div className="absolute bottom-3 left-4 right-4">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-600 text-white mr-2">
                  {selectedEventModal.category}
                </span>
                <span className="text-xs font-mono font-bold text-amber-300">
                  {selectedEventModal.date}
                </span>
                <h2 className="text-base sm:text-lg font-bold text-white mt-1 leading-snug">
                  {selectedEventModal.title}
                </h2>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              <div>
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Event Overview & Agenda
                </h4>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                  {selectedEventModal.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">Location / Venue</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1 mt-0.5">
                    <MapPin size={12} className="text-rose-500" />
                    {selectedEventModal.venue || selectedEventModal.location || 'Campus'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">Organized By</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block truncate">
                    {selectedEventModal.groupName || selectedEventModal.organizer || 'Student Council'}
                  </span>
                </div>
              </div>

              {/* Action Row */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 gap-2">
                <span className="text-xs text-slate-500">
                  👥 <strong>{selectedEventModal.goingCount || 0}</strong> students going
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShareEventModal(selectedEventModal)}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 text-slate-700 dark:text-slate-200 hover:text-indigo-600 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 size={13} />
                    <span>Invite</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRsvp(selectedEventModal._id, 'going')}
                    className={'px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs ' + (
                      selectedEventModal.userRsvp === 'going'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 hover:bg-rose-700 text-white'
                    )}
                  >
                    {selectedEventModal.userRsvp === 'going' ? '✓ Registered / Going' : 'RSVP Going'}
                  </button>
                  {selectedEventModal.linkUrl && (
                    <a
                      href={selectedEventModal.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1 shadow-xs"
                    >
                      <span>Register Link</span>
                      <ArrowRight size={13} />
                    </a>
                  )}
                </div>
              </div>

              {/* More Campus Events List */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  More Campus Events ({events.length})
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {events.filter(e => e._id !== selectedEventModal._id).map((otherEvt) => (
                    <div
                      key={otherEvt._id}
                      onClick={() => setSelectedEventModal(otherEvt)}
                      className="p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-bold text-slate-800 dark:text-slate-200 truncate">{otherEvt.title}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{otherEvt.date}</p>
                      </div>
                      <span className="text-[10px] text-indigo-600 font-bold shrink-0">View &rarr;</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Modal */}
      {isAdmin && (
        <SuperAdminModal
          isOpen={showAdminModal}
          onClose={() => setShowAdminModal(false)}
        />
      )}

      {/* Event Invite Share Sheet */}
      <ShareSheetModal
        isOpen={Boolean(shareEventModal)}
        onClose={() => setShareEventModal(null)}
        kind="event"
        item={shareEventModal}
      />
    </div>
  );
}
