import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';

interface SaveStatusBannerProps {
  compact?: boolean;
  className?: string;
}

export function SaveStatusBanner({ compact = false, className = '' }: SaveStatusBannerProps) {
  const { saveStatus, retryLastSave, clearSaveStatus, isMutating } = useTournament();

  if (saveStatus.state === 'idle') return null;

  if (saveStatus.state === 'saving') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center justify-between gap-3 rounded-lg border border-[#D4AF37]/40 bg-[#141108] text-[#FFD700] ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs mb-4'
        } ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#FFD700]" />
          <span className="font-semibold truncate">
            {saveStatus.label || 'Saving...'}
            {saveStatus.detail ? ` (${saveStatus.detail})` : ''}
          </span>
        </div>
      </div>
    );
  }

  if (saveStatus.state === 'saved') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-950/35 text-emerald-200 ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs mb-4'
        } ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span className="font-semibold truncate">
            {saveStatus.label || 'Saved successfully.'}
            {saveStatus.detail ? ` — ${saveStatus.detail}` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={clearSaveStatus}
          className="p-1 rounded text-emerald-300/80 hover:text-white cursor-pointer shrink-0"
          aria-label="Dismiss save confirmation"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/50 bg-[#1f0b10] text-rose-200 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs mb-4'
      } ${className}`}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
        <div className="min-w-0">
          <span className="font-bold text-rose-100">{saveStatus.label || 'Failed to save.'}</span>{' '}
          {saveStatus.detail && (
            <span className="text-rose-200/90 break-words">{saveStatus.detail}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {saveStatus.canRetry && (
          <button
            type="button"
            disabled={isMutating}
            onClick={() => void retryLastSave()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        )}
        <button
          type="button"
          onClick={clearSaveStatus}
          className="p-1 rounded text-rose-300/80 hover:text-white cursor-pointer"
          aria-label="Dismiss save error"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
