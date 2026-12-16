import React, { useState, Suspense } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  TrendingUp,
  Clock,
  Flame,
  Users,
  Menu,
  X,
  WifiOff
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Sidebar, { SidebarContent } from './Sidebar';
import Navbar from './Navbar';
import EduVerificationModal from './EduVerificationModal';
import CreateGroupModal from './CreateGroupModal';
import { FeedPostSkeleton } from './SkeletonCards';
import { preloadRouteChunk } from '../utils/routeLoaders';

export default function Layout() {
  const { isOffline } = useAuth();
  const [isVerifyOpen, setIsVerifyOpen] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex bg-[#f8fafc] dark:bg-[#0b0f17] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* Desktop Fixed Sidebar */}
      <Sidebar onOpenCreateGroup={() => setIsCreateGroupOpen(true)} />

      {/* Mobile Slide-Over Drawer */}
      {isMobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-fade-in"
            onClick={() => setIsMobileNavOpen(false)}
          />
          {/* Drawer Panel */}
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0e131f] h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            <div className="p-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                  C
                </div>
                <span className="font-extrabold text-base text-slate-900 dark:text-white">
                  CampusCircle
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Close navigation"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarContent
                onOpenCreateGroup={() => {
                  setIsCreateGroupOpen(true);
                  setIsMobileNavOpen(false);
                }}
                onItemClick={() => setIsMobileNavOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar
          onOpenVerifyModal={() => setIsVerifyOpen(true)}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onToggleMobileMenu={() => setIsMobileNavOpen((prev) => !prev)}
        />

        {isOffline && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/70 px-4 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-center gap-2 font-medium">
            <WifiOff size={14} className="shrink-0" />
            <span>You are offline — showing cached campus data. Your session stays signed in.</span>
          </div>
        )}

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 lg:pb-8 flex flex-col">
          <div className="flex-1">
            <Suspense fallback={<FeedPostSkeleton count={2} />}>
              <Outlet context={{ searchQuery, onOpenCreateGroup: () => setIsCreateGroupOpen(true) }} />
            </Suspense>
          </div>

          <footer className="mt-8 pt-3.5 border-t border-slate-200/60 dark:border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500 select-none">
            <div className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-4 h-4 rounded-md bg-gradient-to-tr from-indigo-600 to-violet-500 inline-flex items-center justify-center text-white font-bold text-[9px]">
                C
              </span>
              <span className="font-semibold text-slate-500 dark:text-slate-400">CampusCircle</span>
              <span>•</span>
              <span>Atria Campus Companion</span>
            </div>
            <a
              href={typeof window !== 'undefined' ? window.location.origin : '/'}
              className="font-mono text-[11px] text-indigo-500/80 dark:text-indigo-400/80 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
            >
              {typeof window !== 'undefined' ? window.location.origin : 'CampusCircle'}
            </a>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Persistent on Phone) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0e131f]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 px-1 py-1.5 flex items-center justify-around shadow-lg">
        <NavLink
          to="/"
          end
          data-tour="home-feed"
          onTouchStart={() => preloadRouteChunk('/')}
          onMouseEnter={() => preloadRouteChunk('/')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
              isActive ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <Flame size={18} />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/my-tab"
          data-tour="academic-resources"
          onTouchStart={() => preloadRouteChunk('/my-tab')}
          onMouseEnter={() => preloadRouteChunk('/my-tab')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
              isActive ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <LayoutGrid size={18} />
          <span>My Tab</span>
        </NavLink>
        <NavLink
          to="/gpa-predictor"
          onTouchStart={() => preloadRouteChunk('/gpa-predictor')}
          onMouseEnter={() => preloadRouteChunk('/gpa-predictor')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
              isActive ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <TrendingUp size={18} />
          <span>GPA</span>
        </NavLink>
        <NavLink
          to="/attendance"
          onTouchStart={() => preloadRouteChunk('/attendance')}
          onMouseEnter={() => preloadRouteChunk('/attendance')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
              isActive ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <Clock size={18} />
          <span>Attendance</span>
        </NavLink>
        <NavLink
          to="/groups"
          data-tour="clubs-groups"
          onTouchStart={() => preloadRouteChunk('/groups')}
          onMouseEnter={() => preloadRouteChunk('/groups')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
              isActive ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <Users size={18} />
          <span>Clubs & Groups</span>
        </NavLink>
      </nav>

      {/* Global Modals */}
      <EduVerificationModal
        isOpen={isVerifyOpen}
        onClose={() => setIsVerifyOpen(false)}
      />

      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
      />
    </div>
  );
}
