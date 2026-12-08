import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, ExternalLink, X, Sparkles } from 'lucide-react';
import { buildSharePayload } from '../utils/shareTemplates';

export default function ShareSheetModal({ isOpen, onClose, kind = 'post', item }) {
  const [copiedMode, setCopiedMode] = useState(null); // 'link' | 'invite' | null
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    setCopiedMode(null);
    setPreviewError(false);
  }, [isOpen, item?._id, kind]);

  if (!isOpen || !item) return null;

  const payload = buildSharePayload({ kind, item });
  if (!payload) return null;

  const copyText = async (text, mode) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      // Fallback ignored cleanly
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-500" />
              <span>{payload.headerTitle}</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {payload.authorLabel} • {payload.category}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
          >
            <X size={18} />
          </button>
        </div>

        {/* Dynamic Branded WhatsApp Preview Card */}
        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/50">
          {!previewError ? (
            <img
              src={payload.ogImageUrl}
              alt={payload.title}
              onError={() => setPreviewError(true)}
              className="w-full aspect-[1200/630] object-cover bg-indigo-950"
            />
          ) : (
            <div className="p-4 bg-indigo-950 text-white space-y-1">
              <span className="text-[10px] font-bold uppercase text-indigo-300">{payload.category}</span>
              <p className="text-xs font-bold">{payload.title}</p>
              <p className="text-[11px] text-slate-300 line-clamp-2">{payload.excerpt}</p>
            </div>
          )}
          <div className="p-2.5 px-3 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed max-h-28 overflow-y-auto">
            {payload.whatsappText}
          </div>
        </div>

        {/* Share Channels */}
        <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(payload.whatsappText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold shrink-0">
              W
            </span>
            <span>WhatsApp</span>
          </a>

          <a
            href={`https://t.me/share/url?url=${encodeURIComponent(payload.shareUrl)}&text=${encodeURIComponent(payload.telegramText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-900 text-sky-700 dark:text-sky-300 hover:bg-sky-100 transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-sky-500 text-white flex items-center justify-center text-xs font-bold shrink-0">
              T
            </span>
            <span>Telegram</span>
          </a>

          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(payload.twitterText)}&url=${encodeURIComponent(payload.shareUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center text-xs font-bold shrink-0">
              X
            </span>
            <span>X / Twitter</span>
          </a>

          <button
            type="button"
            onClick={() => copyText(payload.whatsappText, 'invite')}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
              {copiedMode === 'invite' ? <Check size={14} /> : <Copy size={14} />}
            </span>
            <span>{copiedMode === 'invite' ? 'Copied Invite!' : 'Copy Invite'}</span>
          </button>

          {typeof navigator !== 'undefined' && navigator.share && (
            <button
              type="button"
              onClick={() =>
                navigator
                  .share({
                    title: payload.title,
                    text: payload.whatsappText,
                    url: payload.shareUrl
                  })
                  .catch(() => {})
              }
              className="col-span-2 flex items-center justify-center gap-2 p-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
            >
              <ExternalLink size={14} />
              <span>More Apps (System Share)</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
