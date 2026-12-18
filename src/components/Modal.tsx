"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
  xl,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  xl?: boolean;
}) {
  if (!open) return null;

  const widthClass = xl ? "max-w-6xl" : wide ? "max-w-3xl" : "max-w-2xl";
  const heightClass = xl
    ? "max-h-[min(96dvh,960px)]"
    : "max-h-[min(920px,calc(100dvh-2rem))] sm:max-h-[min(920px,calc(100dvh-4rem))]";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/50 p-0 sm:items-start sm:p-8 dark:bg-black/60">
      <button className="absolute inset-0 cursor-default" aria-label="Fechar" onClick={onClose} />
      <div
        className={`relative z-10 flex ${heightClass} w-full flex-col rounded-t-2xl bg-surface shadow-xl sm:my-4 sm:rounded-2xl ${widthClass}`}
      >
        <div className="flex items-start justify-between border-b border-line-subtle px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0 pr-3">
            <h2 className="text-lg font-semibold text-navy sm:text-xl">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-2 text-faint hover:bg-hover hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-hidden ${xl ? "overflow-y-auto px-4 py-3 sm:px-6 sm:py-4" : "overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"}`}
        >
          {children}
        </div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-6 sm:py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
