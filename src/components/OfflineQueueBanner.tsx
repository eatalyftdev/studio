'use client';

/**
 * @fileOverview OfflineQueueBanner — Non-blocking offline queue status bar.
 *
 * Shows a compact fixed bar when there are queued, syncing, or failed booking
 * actions in the IndexedDB queue. Distinct from the full-screen OfflineDetector:
 * this component is informational and always dismissable.
 *
 * States:
 *  🟡 QUEUED   — action saved, waiting for connectivity
 *  🔵 SYNCING  — actively transmitting to backend
 *  🔴 FAILED   — max retries exceeded, tap to retry
 */

import React, { useState } from 'react';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { cn } from '@/lib/utils';
import { Wifi, WifiOff, RotateCcw, X, Loader2, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';

const TYPE_LABEL: Record<string, string> = {
  ride:   'Ride Booking',
  food:   'Food Order',
  parcel: 'Parcel Delivery',
  wallet: 'Wallet Request',
};

export default function OfflineQueueBanner() {
  const { items, isOnline, queued, syncing, failed, retry, dismiss } = useOfflineQueue();
  const [expanded, setExpanded] = useState(false);

  const totalActive = queued + syncing + failed;
  if (totalActive === 0) return null;

  const dominant =
    syncing > 0 ? 'syncing' :
    failed  > 0 ? 'failed'  :
    'queued';

  const colors = {
    queued:  { bar: 'bg-amber-500',  text: 'text-amber-500',  border: 'border-amber-500/30', bg: 'bg-amber-500/10'  },
    syncing: { bar: 'bg-blue-500',   text: 'text-blue-500',   border: 'border-blue-500/30',  bg: 'bg-blue-500/10'   },
    failed:  { bar: 'bg-rose-500',   text: 'text-rose-500',   border: 'border-rose-500/30',  bg: 'bg-rose-500/10'   },
  }[dominant];

  const StatusIcon = syncing > 0
    ? () => <Loader2 size={13} className="text-blue-400 animate-spin" />
    : failed  > 0
    ? () => <AlertTriangle size={13} className="text-rose-400" />
    : () => <WifiOff size={13} className="text-amber-400" />;

  const summaryText =
    syncing > 0 ? `Sending ${syncing} action${syncing > 1 ? 's' : ''}…` :
    failed  > 0 ? `${failed} action${failed > 1 ? 's' : ''} failed — tap to retry` :
    queued  > 0 ? `${queued} action${queued > 1 ? 's' : ''} queued offline` :
    '';

  return (
    <div
      className={cn(
        'fixed bottom-0 left-0 right-0 z-[9990] flex flex-col',
        'border-t shadow-2xl backdrop-blur-xl transition-all duration-300',
        colors.border,
        'bg-[#0a0a0a]/95',
      )}
      style={{ fontFamily: "'Space Grotesk', system-ui, sans-serif" }}
    >
      {/* Thin top accent bar */}
      <div className={cn('h-0.5 w-full', colors.bar, syncing > 0 && 'animate-pulse')} />

      {/* Main summary row */}
      <div className="flex items-center gap-3 px-4 py-2.5">
        <StatusIcon />

        <div className="flex-1 min-w-0">
          <span className="text-[11px] font-black uppercase tracking-widest text-white/80">
            {summaryText}
          </span>
          {!isOnline && (
            <span className="ml-2 text-[9px] font-bold text-amber-400/70 uppercase tracking-widest">
              • No Connection
            </span>
          )}
          {isOnline && syncing === 0 && (
            <span className="ml-2 text-[9px] font-bold text-emerald-400/70 uppercase tracking-widest">
              • Online
            </span>
          )}
        </div>

        {failed > 0 && (
          <button
            onClick={() => items.filter(i => i.status === 'failed').forEach(i => retry(i.id))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest hover:bg-rose-400 transition-all active:scale-95"
          >
            <RotateCcw size={11} />
            Retry All
          </button>
        )}

        <button
          onClick={() => setExpanded(v => !v)}
          className="size-7 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 transition-all"
          aria-label="Toggle queue details"
        >
          {expanded ? <ChevronDown size={14} className="text-white/50" /> : <ChevronUp size={14} className="text-white/50" />}
        </button>
      </div>

      {/* Expanded detail list */}
      {expanded && (
        <div className="border-t border-white/[0.06] divide-y divide-white/[0.04] max-h-60 overflow-y-auto">
          {items.map(action => {
            const aColors =
              action.status === 'syncing' ? colors :
              action.status === 'failed'  ? { text: 'text-rose-400',  bg: 'bg-rose-500/10',  border: 'border-rose-500/20'  } :
                                            { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' };

            const AIcon =
              action.status === 'syncing' ? () => <Loader2 size={12} className="text-blue-400 animate-spin shrink-0" /> :
              action.status === 'failed'  ? () => <AlertTriangle size={12} className="text-rose-400 shrink-0" /> :
                                            () => <WifiOff size={12} className="text-amber-400 shrink-0" />;

            return (
              <div key={action.id} className={cn('flex items-center gap-3 px-4 py-3', aColors.bg)}>
                <AIcon />
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-widest text-white/80 truncate">
                    {action.label || TYPE_LABEL[action.type] || action.type}
                  </p>
                  <p className={cn('text-[8px] font-bold uppercase tracking-widest mt-0.5', aColors.text)}>
                    {action.status === 'syncing' && 'Transmitting…'}
                    {action.status === 'queued'  && `Queued • ${action.retries > 0 ? `${action.retries} retr${action.retries === 1 ? 'y' : 'ies'}` : 'Waiting'}`}
                    {action.status === 'failed'  && `Failed after ${action.retries} attempts`}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {action.status === 'failed' && (
                    <button
                      onClick={() => retry(action.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/30 text-rose-400 text-[8px] font-black uppercase tracking-widest hover:bg-rose-500/30 transition-all active:scale-95"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    onClick={() => dismiss(action.id)}
                    className="size-6 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 transition-all"
                    aria-label="Dismiss"
                  >
                    <X size={11} className="text-white/40" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
