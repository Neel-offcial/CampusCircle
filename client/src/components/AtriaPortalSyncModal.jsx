import React, { useState } from 'react';
import {
  Lock,
  User,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  ShieldCheck,
  KeyRound,
  ArrowLeft
} from 'lucide-react';
import api from '../services/api';
import OtpCodeInput from './OtpCodeInput';

export default function AtriaPortalSyncModal({ isOpen, onClose, onSuccess }) {
  const [usn, setUsn] = useState(() => localStorage.getItem('atria_portal_usn') || '');
  const [password, setPassword] = useState('');
  const [rememberUsn, setRememberUsn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [otpStep, setOtpStep] = useState(null); // { otpSessionId, promptText, canResend }
  const [otpCode, setOtpCode] = useState('');

  if (!isOpen) return null;

  const completeSyncSuccess = (data) => {
    setSuccessMsg(data.message || 'Records successfully synced from Atria Digital Campus!');
    setPassword('');
    setOtpCode('');
    setOtpStep(null);

    if (onSuccess) {
      onSuccess(data);
    }

    setTimeout(() => {
      onClose();
      setSuccessMsg('');
    }, 1500);
  };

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

      if (res.data?.requiresOtp && res.data?.otpSessionId) {
        setPassword('');
        setOtpCode('');
        setOtpStep({
          otpSessionId: res.data.otpSessionId,
          promptText: res.data.promptText || 'Enter the 6-digit OTP sent to your Atria email.',
          canResend: Boolean(res.data.canResend)
        });
        return;
      }

      completeSyncSuccess(res.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to connect to Atria Digital Campus. Please verify your USN and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpCode.trim()) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      const res = await api.post('/attendance/portal-verify-otp', {
        otpSessionId: otpStep.otpSessionId,
        otp: otpCode.trim()
      });
      completeSyncSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed. Please check the code and retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpStep?.otpSessionId) return;
    setResending(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.post('/attendance/portal-resend-otp', {
        otpSessionId: otpStep.otpSessionId
      });
      setSuccessMsg(res.data?.message || 'New OTP requested from Atria Digital Campus.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not resend OTP. Go back and sign in again.');
    } finally {
      setResending(false);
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

        {otpStep ? (
          <form onSubmit={handleVerifyOtp} className="space-y-3.5">
            <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <KeyRound size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Atria Portal OTP Verification</span>
              </div>
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300 leading-relaxed">
                {otpStep.promptText}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                6-Digit OTP *
              </label>
              <OtpCodeInput
                autoFocus
                maxLength={6}
                disabled={loading}
                value={otpCode}
                onChange={(val) => {
                  setError('');
                  setOtpCode(val);
                }}
                onPasteError={(msg) => setError(msg)}
                placeholder="000000"
                className="pl-3.5 py-2.5 text-center text-sm font-mono font-bold tracking-[0.35em] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                disabled={loading || resending}
                onClick={() => {
                  setOtpStep(null);
                  setOtpCode('');
                  setError('');
                  setSuccessMsg('');
                }}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold flex items-center gap-1"
              >
                <ArrowLeft size={13} />
                <span>Back to Login</span>
              </button>

              {otpStep.canResend && (
                <button
                  type="button"
                  disabled={loading || resending}
                  onClick={handleResendOtp}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline font-bold disabled:opacity-50"
                >
                  {resending ? 'Resending...' : 'Resend OTP'}
                </button>
              )}
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Verifying OTP &amp; Extracting Records...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={15} />
                    <span>Verify OTP &amp; Sync Records</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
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
        )}
      </div>
    </div>
  );
}
