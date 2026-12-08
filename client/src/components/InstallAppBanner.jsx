import React, { useState, useEffect } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';

const DISMISS_KEY = 'campuscircle_pwa_dismissed_at';
const INSTALLED_KEY = 'campuscircle_pwa_installed';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function detectMobileAndPlatform() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isMobile: false, isIOS: false, isStandalone: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isAndroid = /Android/i.test(ua);
  const isCoarseMobile =
    window.matchMedia?.('(max-width: 768px) and (pointer: coarse)')?.matches || false;
  const isMobile = isIOS || isAndroid || /Mobile/i.test(ua) || isCoarseMobile;

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true ||
    localStorage.getItem(INSTALLED_KEY) === '1';

  return { isMobile, isIOS, isStandalone };
}

export default function InstallAppBanner({ suppressed = false }) {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [{ isMobile, isIOS, isStandalone }, setEnv] = useState(detectMobileAndPlatform);

  useEffect(() => {
    const info = detectMobileAndPlatform();
    setEnv(info);

    if (!info.isMobile || info.isStandalone) return;

    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (dismissedAt && Date.now() - dismissedAt < COOLDOWN_MS) {
      return;
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };

    const handleAppInstalled = () => {
      localStorage.setItem(INSTALLED_KEY, '1');
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Show non-intrusive mobile prompt after brief delay (needed for iOS Safari & browsers that don't emit beforeinstallprompt immediately)
    const timer = setTimeout(() => {
      setVisible(true);
    }, 2200);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (!visible || suppressed || !isMobile || isStandalone) return null;

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  };

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIosGuide((prev) => !prev);
      return;
    }
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          localStorage.setItem(INSTALLED_KEY, '1');
          setVisible(false);
        } else {
          handleDismiss();
        }
        setDeferredPrompt(null);
      } catch {
        setShowIosGuide(true);
      }
      return;
    }
    // Fallback instructions if browser menu install is needed
    setShowIosGuide((prev) => !prev);
  };

  return (
    <div className="fixed bottom-20 lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40 animate-in slide-in-from-bottom-4 duration-200">
      <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-indigo-200/80 dark:border-indigo-900/70 shadow-2xl p-3.5 space-y-2.5">
        <div className="flex items-start gap-3">
          <img
            src="/icons/icon-192.png"
            alt="CampusCircle"
            className="w-11 h-11 rounded-xl shrink-0 shadow-sm"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
                Install CampusCircle App
              </h4>
              <button
                type="button"
                onClick={handleDismiss}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                aria-label="Close install prompt"
              >
                <X size={14} />
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
              Fast launch from your home screen with offline schedule access & instant campus alerts.
            </p>
          </div>
        </div>

        {showIosGuide && (
          <div className="p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60 text-[11px] text-indigo-900 dark:text-indigo-200 space-y-1">
            {isIOS ? (
              <>
                <p className="font-bold">Install on iPhone / iPad (Safari):</p>
                <p className="flex items-center gap-1 flex-wrap">
                  1. Tap the <Share size={12} className="inline text-indigo-600" /> <strong>Share</strong> icon in Safari&apos;s toolbar.
                </p>
                <p className="flex items-center gap-1 flex-wrap">
                  2. Scroll down and tap <PlusSquare size={12} className="inline text-indigo-600" /> <strong>Add to Home Screen</strong>.
                </p>
              </>
            ) : (
              <p>
                Open your browser menu (<strong>⋮</strong>) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors"
          >
            <Download size={13} />
            <span>{isIOS ? 'Add to Home Screen' : 'Install App'}</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}
