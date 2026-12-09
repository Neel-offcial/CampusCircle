import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Users,
  MessageSquare,
  BookOpen,
  Calendar,
  RefreshCw,
  Bell,
  ArrowRight,
  ArrowLeft,
  X,
  CheckCircle2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const TOUR_STEPS = [
  {
    id: 'home',
    target: '[data-tour="home-feed"]',
    route: '/',
    title: 'Home Screen & Campus Hub',
    description:
      'Your central campus hub combining live Campus Pulse stories, discussions, upcoming events, Clubs & Groups, and Atria Sync status.'
  },
  {
    id: 'clubs',
    target: '[data-tour="clubs-groups"]',
    route: '/',
    title: 'Clubs & Groups',
    description:
      'Access your joined clubs and study groups directly from the Home screen or the mobile bottom navigation bar, or explore new clubs.'
  },
  {
    id: 'discussions',
    target: '[data-tour="discussions-posts"]',
    route: '/',
    title: 'Discussions & Posts',
    description:
      'Share updates, photos, polls, Academic SOS questions, or lost & found alerts with your peers in real time.'
  },
  {
    id: 'events',
    target: '[data-tour="events-section"]',
    route: '/?tab=events',
    title: 'Campus & Club Events',
    description:
      'Browse fests and workshops organized by campus clubs, view posters, RSVP, and apply directly via attached registration forms.'
  },
  {
    id: 'atria-sync',
    target: '[data-tour="atria-sync"]',
    route: '/',
    title: 'Atria Sync Portal & Last Updated',
    description:
      'Sync live attendance and IA marks straight from the Atria portal. The Last Updated badge shows when your real data last synced.'
  },
  {
    id: 'academics',
    target: '[data-tour="academic-resources"]',
    route: '/my-tab',
    title: 'Academic Tools & My Tab',
    description:
      'Track upcoming Internal Assessments, live attendance, weekly timetables, Academic Calendar holidays, and GPA predictions.'
  },
  {
    id: 'notifications',
    target: '[data-tour="notifications-bell"]',
    route: '/',
    title: 'In-App Notifications & Alerts',
    description:
      'Get instant confirmation notifications when you register for events—tap any notification to jump directly to event details.'
  }
];

function isElementVisible(el) {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findVisibleTarget(selector) {
  const candidates = Array.from(document.querySelectorAll(selector));
  return candidates.find(isElementVisible) || candidates[0] || null;
}

export default function OnboardingOverlay() {
  const {
    user,
    isAuthenticated,
    tourRunOpen,
    setTourRunOpen,
    updateOnboarding
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [showWelcome, setShowWelcome] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState(null);

  const isAuthPage = ['/login', '/register', '/forgot-password'].includes(location.pathname);

  // Trigger Welcome Screen once for first-time authenticated users
  useEffect(() => {
    if (!isAuthenticated || !user?._id || isAuthPage) {
      setShowWelcome(false);
      return;
    }

    const doneKey = `cc_onboarding_done_${user._id}`;
    const doneLocal = localStorage.getItem(doneKey) === '1';
    const doneRemote = Boolean(
      user.onboarding?.welcomeSeen ||
        user.onboarding?.tourCompleted ||
        user.onboarding?.tourSkipped
    );

    if (!doneLocal && !doneRemote && !tourRunOpen) {
      setShowWelcome(true);
    }
  }, [isAuthenticated, user, isAuthPage, tourRunOpen]);

  const measureCurrentTarget = useCallback(() => {
    if (!tourRunOpen) {
      setTargetRect(null);
      return;
    }
    const step = TOUR_STEPS[stepIdx];
    if (!step) return;
    const el = findVisibleTarget(step.target);
    if (!el) {
      setTargetRect(null);
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    const updateRect = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setTargetRect({
          top: Math.max(8, r.top - 6),
          left: Math.max(8, r.left - 6),
          width: Math.min(window.innerWidth - 16, r.width + 12),
          height: r.height + 12
        });
      } else {
        setTargetRect(null);
      }
    };
    updateRect();
    const t = setTimeout(updateRect, 260);
    return () => clearTimeout(t);
  }, [tourRunOpen, stepIdx]);

  useEffect(() => {
    if (!tourRunOpen) return;
    const step = TOUR_STEPS[stepIdx];
    if (step?.route) {
      const [targetPath, targetSearch] = step.route.split('?');
      const expectedSearch = targetSearch ? `?${targetSearch}` : '';
      if (location.pathname !== targetPath || (expectedSearch && location.search !== expectedSearch)) {
        navigate(step.route);
      }
    }

    const timer = setTimeout(() => {
      measureCurrentTarget();
    }, 180);

    window.addEventListener('resize', measureCurrentTarget);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measureCurrentTarget);
    };
  }, [tourRunOpen, stepIdx, location.pathname, location.search, navigate, measureCurrentTarget]);

  const persistCompletion = async (fields) => {
    if (user?._id) {
      localStorage.setItem(`cc_onboarding_done_${user._id}`, '1');
    }
    try {
      await updateOnboarding({ welcomeSeen: true, ...fields });
    } catch {
      // Local state still keeps onboarding dismissed
    }
  };

  const handleSkipWelcome = async () => {
    setShowWelcome(false);
    await persistCompletion({ tourSkipped: true });
  };

  const handleStartTour = async () => {
    setShowWelcome(false);
    setStepIdx(0);
    setTourRunOpen(true);
    await persistCompletion({});
  };

  const handleSkipTour = async () => {
    setTourRunOpen(false);
    setTargetRect(null);
    await persistCompletion({ tourSkipped: true });
  };

  const handleFinishTour = async () => {
    setTourRunOpen(false);
    setTargetRect(null);
    await persistCompletion({ tourCompleted: true });
    navigate('/');
  };

  if (isAuthPage || !isAuthenticated) return null;

  // Compute responsive tooltip position near highlighted element
  const getPopoverStyle = () => {
    if (typeof window === 'undefined' || !targetRect) return undefined;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardHeightEstimate = 230;
    const spaceBelow = vh - (targetRect.top + targetRect.height);
    const placeAbove = spaceBelow < cardHeightEstimate && targetRect.top > cardHeightEstimate;

    if (vw < 640) {
      // Mobile: dock cleanly above bottom nav or top depending on target location
      return targetRect.top > vh * 0.5
        ? { top: '16px', left: '12px', right: '12px' }
        : { bottom: '76px', left: '12px', right: '12px' };
    }

    const left = Math.max(16, Math.min(vw - 376, targetRect.left));
    const top = placeAbove
      ? Math.max(16, targetRect.top - cardHeightEstimate - 12)
      : Math.min(vh - cardHeightEstimate - 16, targetRect.top + targetRect.height + 12);

    return { top: `${top}px`, left: `${left}px`, width: '360px' };
  };

  return createPortal(
    <>
      {/* PART A: FIRST-TIME WELCOME SCREEN */}
      {showWelcome && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-700 p-6 text-white relative">
              <button
                type="button"
                onClick={handleSkipWelcome}
                className="absolute top-4 right-4 p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white"
                aria-label="Skip welcome"
              >
                <X size={16} />
              </button>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center font-black text-xl">
                  C
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight">
                    Welcome to CampusCircle, {user?.fullName?.split(' ')[0] || user?.username}!
                  </h2>
                  <p className="text-xs text-indigo-100">
                    Your all-in-one Atria student community &amp; academic companion
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { icon: MessageSquare, title: 'Discussions & Stories', desc: 'Share campus updates, polls, and 24h stories', tone: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' },
                  { icon: Users, title: 'Clubs & Study Groups', desc: 'Join clubs, chat with peers, and collaborate', tone: 'text-purple-600 bg-purple-50 dark:bg-purple-950/50' },
                  { icon: Calendar, title: 'Campus Events', desc: 'Discover fests, view posters & register directly', tone: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50' },
                  { icon: RefreshCw, title: 'Atria Sync Portal', desc: 'Sync live attendance, IA marks & class schedules', tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
                  { icon: BookOpen, title: 'Academic Calendar & GPA', desc: 'View holiday calendars, IAs & GPA projections', tone: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
                  { icon: Bell, title: 'Smart Notifications', desc: 'Event confirmations & IA/assignment deadline alerts', tone: 'text-sky-600 bg-sky-50 dark:bg-sky-950/50' }
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.title}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex items-start gap-2.5"
                    >
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${f.tone}`}>
                        <Icon size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">{f.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                          {f.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleSkipWelcome}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  onClick={handleStartTour}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-500/20 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles size={14} />
                  <span>Start Interactive Tour (7 Steps)</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PART B: INTERACTIVE GUIDED TOUR SPOTLIGHT */}
      {tourRunOpen && (
        <div className="fixed inset-0 z-[115] pointer-events-auto">
          {/* Backdrop overlay when target element is scrolled/hidden, or spotlight box-shadow */}
          {!targetRect ? (
            <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]" />
          ) : (
            <div
              className="fixed rounded-2xl ring-2 ring-indigo-500 pointer-events-none transition-all duration-300"
              style={{
                top: `${targetRect.top}px`,
                left: `${targetRect.left}px`,
                width: `${targetRect.width}px`,
                height: `${targetRect.height}px`,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.72)'
              }}
            />
          )}

          {/* Tour Step Popover */}
          <div
            className={`fixed z-10 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 transition-all duration-200 ${
              !targetRect ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,360px)]' : ''
            }`}
            style={targetRect ? getPopoverStyle() : undefined}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">
                Step {stepIdx + 1} of {TOUR_STEPS.length}
              </span>
              <button
                type="button"
                onClick={handleSkipTour}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-0.5"
              >
                <span>Skip</span>
                <X size={13} />
              </button>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {TOUR_STEPS[stepIdx].title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                {TOUR_STEPS[stepIdx].description}
              </p>
            </div>

            {/* Progress bar */}
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${((stepIdx + 1) / TOUR_STEPS.length) * 100}%` }}
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-40 flex items-center gap-1"
              >
                <ArrowLeft size={13} />
                <span>Previous</span>
              </button>

              {stepIdx < TOUR_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  <span>Next</span>
                  <ArrowRight size={13} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishTour}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  <CheckCircle2 size={13} />
                  <span>Finish</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
