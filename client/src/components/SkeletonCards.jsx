import React from 'react';

export function FeedPostSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3.5 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
              <div className="space-y-1.5">
                <div className="h-3 w-28 rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="h-2.5 w-20 rounded-full bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
            <div className="h-5 w-20 rounded-full bg-slate-100 dark:bg-slate-800/80" />
          </div>

          <div className="space-y-2">
            <div className="h-3 w-11/12 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-3/4 rounded-full bg-slate-100 dark:bg-slate-800/70" />
          </div>

          {idx === 0 && (
            <div className="h-44 w-full rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          )}

          <div className="flex items-center gap-4 pt-1">
            <div className="h-5 w-12 rounded-full bg-slate-100 dark:bg-slate-800/80" />
            <div className="h-5 w-12 rounded-full bg-slate-100 dark:bg-slate-800/80" />
            <div className="h-5 w-12 rounded-full bg-slate-100 dark:bg-slate-800/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MarketplaceSkeleton({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden animate-pulse"
        >
          <div className="h-44 w-full bg-slate-200 dark:bg-slate-800" />
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="h-4 w-3/5 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-5 w-16 rounded-full bg-slate-100 dark:bg-slate-800/80" />
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-3 w-2/3 rounded-full bg-slate-100 dark:bg-slate-800/70" />
            <div className="flex items-center justify-between pt-2">
              <div className="h-3 w-20 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-8 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ConfessionsSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="p-4 md:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-24 rounded-full bg-pink-100/80 dark:bg-pink-950/50" />
            <div className="h-3 w-16 rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-3.5 w-5/6 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-3.5 w-2/3 rounded-full bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="flex items-center gap-3 pt-1">
            <div className="h-6 w-14 rounded-full bg-slate-100 dark:bg-slate-800" />
            <div className="h-6 w-14 rounded-full bg-slate-100 dark:bg-slate-800" />
            <div className="h-6 w-14 rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DashboardBannerSkeleton() {
  return (
    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="space-y-1.5">
            <div className="h-3 w-36 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-2.5 w-24 rounded-full bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>
        <div className="h-7 w-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
      </div>
      <div className="h-36 sm:h-40 w-full rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
    </div>
  );
}
