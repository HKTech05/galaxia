"use client";

import { Clock, Lock } from "lucide-react";

interface LockedCategoryBannerProps {
  title: string;
  message: string;
  countdownLabel: string;
}

export function LockedCategoryBanner({
  title,
  message,
  countdownLabel,
}: LockedCategoryBannerProps) {
  return (
    <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50/85 px-3.5 py-2.5 text-rose-950 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-600/15 text-rose-700">
          <Lock className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0 leading-snug">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold tracking-wide uppercase">
              {title}
            </span>
            {countdownLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800">
                <Clock className="h-3 w-3" />
                Remaining {countdownLabel}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs opacity-85">{message}</p>
        </div>
      </div>
    </div>
  );
}
