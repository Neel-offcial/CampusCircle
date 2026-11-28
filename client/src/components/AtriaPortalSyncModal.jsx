import React, { useState } from 'react';
import {
  Lock,
  User,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import api from '../services/api';

export default function AtriaPortalSyncModal({ isOpen, onClose, onSuccess }) {
  const [usn, setUsn] = useState(() => localStorage.getItem('atria_portal_usn') || '');
  const [password, setPassword] = useState('');
  const [rememberUsn, setRememberUsn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!usn.trim() || !password.trim()) {
      setError('Please enter both your Atria Portal USN and Password.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      const cleanUsn = usn.trim().toUpperCase();
      const res = await api.post('/attendance/portal-login-sync', {
        username: cleanUsn,
        password: password.trim()
      });

      if (rememberUsn) {
        localStorage.setItem('atria_portal_usn', cleanUsn);
      }

      setSuccessMsg(res.data.message || 'Records successfully synced from Atria Digital Campus!');
      setPassword('');

      if (onSuccess) {
        onSuccess(res.data);
      }

      setTimeout(() => {
        onClose();
        setSuccessMsg('');
      }, 1500);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to connect to Atria Digital Campus. Please verify your USN and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative">
        <button
          onClick={onClose}
          disabled={loading}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
        >
          <X size={18} />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs shrink-0">
            <RefreshCw size={22} className={loading ? 'animate-spin' : ''} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Sync Atria Digital Campus
            </h2>
            <p className="text-[11px] text-slate-400">
              Live crawler reads attendance & IA marks directly from your portal
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 mb-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 mb-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Admission No. / USN *
            </label>
            <div className="relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                autoCapitalize="characters"
                disabled={loading}
                value={usn}
                onChange={(e) => setUsn(e.target.value.toUpperCase())}
                placeholder="e.g. 1AT22CS085 or Admission No."
                className="w-full pl-10 pr-3.5 py-2.5 text-xs font-mono font-bold uppercase rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Portal Password *
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                disabled={loading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your Atria portal password"
                className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-600 dark:text-slate-400 select-none">
              <input
                type="checkbox"
                checked={rememberUsn}
                onChange={(e) => setRememberUsn(e.target.checked)}
                className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
              />
              <span>Remember USN on this device</span>
            </label>

            <a
              href="https://atriadigitalcampus.com/EDUApp/student/"
              target="_blank"
              rel="noreferrer"
              className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              <span>Student Portal URL</span>
              <ExternalLink size={10} />
            </a>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Logging in & Extracting Records...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={15} />
                  <span>Sync My Records</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
