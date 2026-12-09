import React, { useState, useEffect } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function FeatureHint({ hintId, title, description, className = '' }) {
  const { user, isAuthenticated, updateOnboarding } = useAuth();
  const [hidden, setHidden] = useState(false);

  const storageKey = user?._id ? `cc_hint_${user._id}_${hintId}` : `cc_hint_anon_${hintId}`;

  useEffect(() => {
    const dismissedRemote = Boolean(user?.onboarding?.dismissedHints?.[hintId]);
    const dismissedLocal = localStorage.getItem(storageKey) === '1';
    setHidden(dismissedRemote || dismissedLocal);
  }, [user, hintId, storageKey]);

  if (!isAuthenticated || hidden) return null;

  const handleDismiss = async () => {
    setHidden(true);
    localStorage.setItem(storageKey, '1');
    try {
      await updateOnboarding({ dismissedHintId: hintId });
    } catch {
      // Local persistence already hides the hint immediately
    }
  };

  return (
    <div
      className={`p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-900/60 flex items-start justify-between gap-3 text-xs animate-in fade-in duration-150 ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5">
          <Lightbulb size={14} />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-slate-900 dark:text-white leading-snug">{title}</p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
            {description}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 shrink-0 flex items-center gap-1"
        aria-label={`Dismiss ${title} hint`}
      >
        <span>Got it</span>
        <X size={12} />
      </button>
    </div>
  );
}
