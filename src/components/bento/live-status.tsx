'use client';

import { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell } from 'lucide-react';
import { GATEWAYS, NOTIFICATIONS } from './bento-data';

const TONE_COLORS: Record<string, string> = {
  ok: 'var(--b-ok)',
  warn: '#f59e0b',
  busy: 'var(--b-accent)',
};

/**
 * The Live Status — gateway health indicators that breathe, plus a
 * notification badge that pops in with an overshoot spring, stays ~3s,
 * and vanishes. Isolated + memoized.
 */
function LiveStatusCard() {
  const [notifIdx, setNotifIdx] = useState(0);
  const [showNotif, setShowNotif] = useState(false);

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout>;
    const t = setInterval(() => {
      setNotifIdx((i) => (i + 1) % NOTIFICATIONS.length);
      setShowNotif(true);
      hideTimer = setTimeout(() => setShowNotif(false), 3000);
    }, 5200);
    return () => {
      clearInterval(t);
      clearTimeout(hideTimer);
    };
  }, []);

  return (
    <div className="b-card flex h-full flex-col p-8">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
            Live status
          </p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight">Gateways</h3>
        </div>
        <div className="relative">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--b-accent-soft)] text-[var(--b-accent)]">
            <Bell size={16} strokeWidth={1.75} />
          </span>
          <AnimatePresence>
            {showNotif && (
              <motion.span
                key={notifIdx}
                initial={{ scale: 0, y: 6 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0, y: 6 }}
                transition={{ type: 'spring', stiffness: 260, damping: 12 }}
                className="absolute -right-1 -top-1 size-2.5 rounded-full bg-[var(--b-accent)]"
              />
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-7 flex-1 space-y-3">
        {GATEWAYS.map((g) => (
          <div
            key={g.name}
            className="flex items-center justify-between rounded-2xl border border-[var(--b-line)] px-4 py-3"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium">
              <span
                className="b-breathe inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: TONE_COLORS[g.tone] }}
              />
              {g.name}
            </span>
            <span className="font-mono text-xs text-[var(--b-muted)]">{g.value}</span>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {showNotif && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            className="mt-5 rounded-2xl border border-[var(--b-line)] bg-[#f8fafc] px-4 py-3"
          >
            <p className="text-sm font-medium">{NOTIFICATIONS[notifIdx]}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default memo(LiveStatusCard);
