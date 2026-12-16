import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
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
  Share2,
  Send,
  CheckCircle2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api, { resolveAssetUrl } from '../services/api';
import ShareSheetModal from '../components/ShareSheetModal';
import { DashboardBannerSkeleton } from '../components/SkeletonCards';
import { getTabCache, setTabCache } from '../utils/tabCache';

const SuperAdminModal = lazy(() => import('../components/SuperAdminModal'));
const ExamScheduleModal = lazy(() => import('../components/ExamScheduleModal'));

export default function DashboardPage() {
  const { user, isAuthenticated, guestSessionReady, requireAuthForAction, openAuthModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedEventId = searchParams.get('event');
  const [showAdminModal, setShowAdminModal] = useState(false);

  const initialCachedDash = isAuthenticated ? getTabCache('dashboard_v1') : null;

  // Happening on Campus State + Horizontal Swipe State
  const [events, setEvents] = useState(() => initialCachedDash?.events || []);
  const [currentEventIdx, setCurrentEventIdx] = useState(0);
  const [isEventHovered, setIsEventHovered] = useState(false);
  const [selectedEventModal, setSelectedEventModal] = useState(null);
  const [shareEventModal, setShareEventModal] = useState(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const pointerStartXRef = useRef(null);
  const didSwipeRef = useRef(false);
  const wheelLockRef = useRef(0);

  // Approaching IA Banner & Schedule Modal State
  const [examSchedule, setExamSchedule] = useState(() => initialCachedDash?.schedule || null);
  const [scheduleAvailable, setScheduleAvailable] = useState(() => initialCachedDash?.scheduleAvailable ?? true);
  const [iaAvailable, setIaAvailable] = useState(() => initialCachedDash?.iaAvailable ?? true);
  const [seeAvailable, setSeeAvailable] = useState(() => Boolean(initialCachedDash?.seeAvailable));
  const [hasRequestedTimetable, setHasRequestedTimetable] = useState(() =>
    Boolean(initialCachedDash?.hasRequestedTimetable)
  );
  const [requestingTimetable, setRequestingTimetable] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [examModalTab, setExamModalTab] = useState('theory');

  // Marketplace Banner Previews
  const [featuredListings, setFeaturedListings] = useState(() => initialCachedDash?.featuredListings || []);
  const [loadingDashboard, setLoadingDashboard] = useState(() => !initialCachedDash);

  const isAdmin =
    user?.role === 'admin' ||
    user?.username === 'neel_dev' ||
    user?.username === 'neel' ||
    user?.username === 'neel_cse22';

  const pickFirstSubject = (list = []) => {
    if (!Array.isArray(list) || list.length === 0) return null;
    const todayIso = new Date().toISOString().split('T')[0];
    const sorted = [...list].sort((a, b) => String(a.examDate || '').localeCompare(String(b.examDate || '')));
    const firstUpcoming = sorted.find((item) => (item.examDate || '') >= todayIso) || sorted[0];
    if (!firstUpcoming) return null;

    let daysLeft = firstUpcoming.daysLeft;
    if ((daysLeft === undefined || daysLeft === null) && /^\d{4}-\d{2}-\d{2}$/.test(firstUpcoming.examDate || '')) {
      const now = new Date();
      const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const [y, m, d] = firstUpcoming.examDate.split('-').map(Number);
      daysLeft = Math.round((new Date(y, m - 1, d).getTime() - todayMid) / 86400000);
    }
    return {
      name: firstUpcoming.name,
      examDate: firstUpcoming.examDate,
      daysLeft
    };
  };

  const firstApproachingSubject = pickFirstSubject(examSchedule?.theoryIa);
  const firstSeeSubject = pickFirstSubject(examSchedule?.seeSchedule?.exams);

  const handleRequestTimetable = async () => {
    setRequestingTimetable(true);
    try {
      await api.post('/exams/request-timetable', {
        semester: user?.semester || '',
        department: user?.department || '',
        section: user?.section || '',
        examType: 'IA & SEE Timetable'
      });
      setHasRequestedTimetable(true);
    } catch {
      // ignore error quietly
    } finally {
      setRequestingTimetable(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated && !guestSessionReady) return;
    api.get('/feed/dashboard')
      .then((res) => {
        const nextEvents = res.data.events || [];
        const nextFeatured = (res.data.featuredListings || []).slice(0, 4);
        const nextSchedule = res.data.schedule || null;
        const nextAvailable = res.data.scheduleAvailable ?? true;
        const nextIaAvailable = res.data.iaAvailable ?? Boolean(nextSchedule?.theoryIa?.length);
        const nextSeeAvailable = Boolean(res.data.seeAvailable ?? nextSchedule?.seeSchedule?.exams?.length);
        const nextRequested = Boolean(res.data.hasRequestedTimetable);
        setEvents(nextEvents);
        setFeaturedListings(nextFeatured);
        setExamSchedule(nextSchedule);
        setScheduleAvailable(nextAvailable);
        setIaAvailable(nextIaAvailable);
        setSeeAvailable(nextSeeAvailable);
        setHasRequestedTimetable(nextRequested);
        if (isAuthenticated) {
          setTabCache('dashboard_v1', {
            events: nextEvents,
            featuredListings: nextFeatured,
            schedule: nextSchedule,
            scheduleAvailable: nextAvailable,
            iaAvailable: nextIaAvailable,
            seeAvailable: nextSeeAvailable,
            hasRequestedTimetable: nextRequested,
            nextTheory: res.data.nextTheory || null,
            nextSee: res.data.nextSee || null
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoadingDashboard(false));
  }, [isAuthenticated, guestSessionReady]);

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

  // RSVP / Event Registration Handler
  const handleRsvp = async (eventId, status, applyUrl = null) => {
    if (!requireAuthForAction('Sign in to register and join campus events.')) return;
    if (applyUrl && /^https?:\/\//i.test(applyUrl)) {
      window.open(applyUrl, '_blank', 'noopener,noreferrer');
    }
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
      if (res.data?.notificationCreated) {
        window.dispatchEvent(new CustomEvent('campuscircle:notifications-refresh'));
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
      {loadingDashboard && !activeEvent ? (
        <DashboardBannerSkeleton />
      ) : activeEvent ? (
        <div
          data-tour="events-section"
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
                  <div className="relative h-32 sm:h-44 w-full overflow-hidden bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-900">
                    {evt.imageUrl && (
                      <img
                        src={resolveAssetUrl(evt.imageUrl)}
                        alt={evt.title}
                        draggable={false}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    )}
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

                    <div className="pt-2.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium truncate max-w-[50%]">
                        <MapPin size={13} className="text-rose-500 shrink-0" />
                        <span className="truncate">{evt.venue || evt.location || 'Campus'} • {evt.organizerName || evt.groupName || evt.creatorName || 'Campus'}</span>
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
                          onClick={() => handleRsvp(evt._id, 'going', evt.linkUrl)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
                            evt.userRsvp === 'going'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                          }`}
                          title={evt.linkUrl ? 'Register & open event form' : 'Register for event'}
                        >
                          {evt.userRsvp === 'going'
                            ? '✓ Registered'
                            : evt.linkUrl
                            ? 'Register / Apply'
                            : 'Register'}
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
      ) : null}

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
      {/* 2. APPROACHING IA / SEE BANNER & MISSING TIMETABLE REQUEST     */}
      {/* ============================================================== */}
      {iaAvailable && firstApproachingSubject ? (
        <button
          type="button"
          onClick={() => {
            setExamModalTab('theory');
            setShowExamModal(true);
          }}
          className="w-full text-left p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-rose-50 via-white to-indigo-50/70 dark:from-rose-950/35 dark:via-slate-900 dark:to-indigo-950/35 border border-rose-200/80 dark:border-rose-900/50 shadow-xs hover:border-rose-300 dark:hover:border-rose-700 transition-all group flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-sm shadow-rose-500/25 shrink-0">
              <Clock size={20} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-black text-rose-700 dark:text-rose-300">
                  {firstApproachingSubject.daysLeft === 0
                    ? 'IA Approaching Today'
                    : firstApproachingSubject.daysLeft === 1
                    ? 'IA Approaching Tomorrow'
                    : firstApproachingSubject.daysLeft > 1
                    ? `IA Approaching in ${firstApproachingSubject.daysLeft} days`
                    : 'Upcoming IA Schedule'}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/90 dark:bg-slate-800 border border-rose-200/70 dark:border-rose-800/70 text-slate-600 dark:text-slate-300">
                  Sem {examSchedule?.semester || user?.semester || 'V'}
                </span>
              </div>
              <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {firstApproachingSubject.name}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-indigo-600 dark:text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 transition-colors shrink-0 self-start sm:self-center">
            <span>View IA, Lab IA &amp; SEE</span>
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>
      ) : (
        <div className="space-y-3">
          {seeAvailable && firstSeeSubject && (
            <button
              type="button"
              onClick={() => {
                setExamModalTab('see');
                setShowExamModal(true);
              }}
              className="w-full text-left p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-indigo-50 via-white to-violet-50/70 dark:from-indigo-950/35 dark:via-slate-900 dark:to-violet-950/35 border border-indigo-200/80 dark:border-indigo-900/50 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 transition-all group flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-500/25 shrink-0">
                  <Calendar size={20} />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-black text-indigo-700 dark:text-indigo-300">
                      {firstSeeSubject.daysLeft === 0
                        ? 'SEE Starting Today'
                        : firstSeeSubject.daysLeft === 1
                        ? 'SEE Starting Tomorrow'
                        : firstSeeSubject.daysLeft > 1
                        ? `SEE Approaching in ${firstSeeSubject.daysLeft} days`
                        : 'Draft SEE Schedule'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/90 dark:bg-slate-800 border border-indigo-200/70 dark:border-indigo-800/70 text-slate-600 dark:text-slate-300">
                      Sem {examSchedule?.semester || user?.semester}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {firstSeeSubject.name}
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-indigo-600 dark:text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 transition-colors shrink-0 self-start sm:self-center">
                <span>View SEE Schedule</span>
                <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          )}

          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/50 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Calendar size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  IA Timetable Not Uploaded Yet for Semester {user?.semester || ''}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {user?.department || 'Your department'} IA circular hasn&apos;t been added yet. Request admins to upload it.
                </p>
              </div>
            </div>

            {hasRequestedTimetable ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold shrink-0 self-start sm:self-center">
                <CheckCircle2 size={14} />
                <span>Requested ✓</span>
              </span>
            ) : (
              <button
                type="button"
                disabled={requestingTimetable}
                onClick={handleRequestTimetable}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shrink-0 self-start sm:self-center transition-colors"
              >
                <Send size={13} />
                <span>{requestingTimetable ? 'Sending...' : 'Request Timetable'}</span>
              </button>
            )}
          </div>
        </div>
      )}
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
            <div className="relative h-44 sm:h-52 w-full bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-900 shrink-0">
              {selectedEventModal.imageUrl && (
                <img
                  src={resolveAssetUrl(selectedEventModal.imageUrl)}
                  alt={selectedEventModal.title}
                  className="w-full h-full object-cover"
                />
              )}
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
                  <span className="text-[10px] text-slate-400 block font-semibold">
                    {selectedEventModal.organizerType === 'club' ? 'Organized by Club' : 'Organized By'}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block truncate">
                    {selectedEventModal.organizerName || selectedEventModal.groupName || selectedEventModal.creatorName || selectedEventModal.organizer || 'Campus Student'}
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
                    {selectedEventModal.userRsvp === 'going' ? '✓ Registered' : 'Register'}
                  </button>
                  {selectedEventModal.linkUrl && /^https?:\/\//i.test(selectedEventModal.linkUrl) && (
                    <button
                      type="button"
                      onClick={() => handleRsvp(selectedEventModal._id, 'going', selectedEventModal.linkUrl)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1 shadow-xs"
                    >
                      <span>Apply Form</span>
                      <ArrowRight size={13} />
                    </button>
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
      {isAdmin && showAdminModal && (
        <Suspense fallback={null}>
          <SuperAdminModal
            isOpen={showAdminModal}
            onClose={() => setShowAdminModal(false)}
          />
        </Suspense>
      )}

      {/* Upcoming IA, Lab IA & SEE Schedule Modal */}
      {showExamModal && (
        <Suspense fallback={null}>
          <ExamScheduleModal
            isOpen={showExamModal}
            onClose={() => setShowExamModal(false)}
            user={user}
            initialTab={examModalTab}
            onRequested={() => setHasRequestedTimetable(true)}
          />
        </Suspense>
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
