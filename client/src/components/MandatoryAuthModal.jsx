import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import {
  Lock,
  User,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Calendar,
  ShoppingBag,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function MandatoryAuthModal({
  isOpen,
  isMandatory = true,
  reason = '',
  onClose,
  onSuccessRedirect
}) {
  const { login } = useAuth();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Block Escape key when mandatory auth gate is active
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (isMandatory) {
          e.preventDefault();
          e.stopPropagation();
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, isMandatory, onClose]);

  if (!isOpen) return null;

  const currentTarget = `${location.pathname}${location.search || ''}` || '/';
  const encodedRedirect = encodeURIComponent(currentTarget);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      if (onSuccessRedirect) {
        onSuccessRedirect(currentTarget);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto"
      onClick={() => {
        if (!isMandatory && onClose) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden grid md:grid-cols-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Benefits Panel */}
        <div className="md:col-span-2 bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 p-6 sm:p-7 text-white flex flex-col justify-between relative">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-extrabold text-xl">
                C
              </div>
              <div>
                <h2 className="text-lg font-black tracking-tight">CampusCircle</h2>
                <p className="text-[11px] text-indigo-100">Atria Student Network</p>
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold leading-snug">
                Join the verified campus conversation
              </h3>
              <p className="text-xs text-indigo-100/90 mt-1.5 leading-relaxed">
                Your 15-second preview is complete. Sign in or register to unlock full campus access and keep browsing seamlessly.
              </p>
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <div className="flex items-center gap-2 bg-white/10 rounded-xl p-2.5 border border-white/10">
                <ShieldCheck size={15} className="text-emerald-300 shrink-0" />
                <span>Like, comment & join class discussions</span>
              </div>
              <div className="flex items-center gap-2 bg-white/10 rounded-xl p-2.5 border border-white/10">
                <Calendar size={15} className="text-amber-300 shrink-0" />
                <span>Live attendance, timetable & IA alerts</span>
              </div>
              <div className="flex items-center gap-2 bg-white/10 rounded-xl p-2.5 border border-white/10">
                <ShoppingBag size={15} className="text-sky-300 shrink-0" />
                <span>Inquire on 0% brokerage marketplace items</span>
              </div>
              <div className="flex items-center gap-2 bg-white/10 rounded-xl p-2.5 border border-white/10">
                <Sparkles size={15} className="text-pink-300 shrink-0" />
                <span>Anonymous confessions & study groups</span>
              </div>
            </div>
          </div>

          <p className="text-[10px] text-indigo-200 mt-5">
            Exclusive to verified campus students
          </p>
        </div>

        {/* Right Authentication Form */}
        <div className="md:col-span-3 p-6 sm:p-8 flex flex-col justify-center relative">
          {!isMandatory && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          )}

          <div className="mb-5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 mb-2">
              <Lock size={11} />
              {isMandatory ? 'Sign In Required' : 'Student Access'}
            </span>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Sign in to continue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {reason || 'Log in or create your verified student account to return directly to this page.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Username or Email
              </label>
              <div className="relative">
                <User size={15} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username or @atria.edu email"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <Link
                  to={`/forgot-password?redirect=${encodedRedirect}`}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-md shadow-indigo-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            >
              <span>{loading ? 'Signing in...' : 'Sign In & Continue'}</span>
              <ArrowRight size={15} />
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              New to CampusCircle?
            </span>
            <Link
              to={`/register?redirect=${encodedRedirect}`}
              className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              <span>Register with @atria.edu</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
