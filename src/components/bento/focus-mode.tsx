'use client';

import { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, MapPin, MessageSquare, Phone, Repeat } from 'lucide-react';
import { MANIFEST_LINES } from './bento-data';

const ROW_H = 44; // px per manifest row (h-11)
const BASE_Y = 20; // first row offset

/**
 * The Contextual UI (Focus Mode) — a mission manifest where each line is
 * highlighted in a staggered loop; a floating action toolbar springs in next
 * to the active line. Isolated + memoized.
 */
function FocusModeCard() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setActive((i) => (i + 1) % MANIFEST_LINES.length), 2200);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="b-card flex h-full flex-col p-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
          Focus mode
        </p>
        <h3 className="mt-2 text-lg font-semibold tracking-tight">Mission manifest</h3>
      </div>

      <div className="relative mt-7 flex-1">
        {/* Rows leave a right gutter for the contextual toolbar (transform-only) */}
        <div className="space-y-1 pr-12">
          {MANIFEST_LINES.map((line, i) => (
            <div
              key={i}
              className={`flex h-11 items-center rounded-xl px-3 text-sm transition-colors duration-300 ${
                i === active
                  ? 'bg-[var(--b-accent-soft)] text-[var(--b-ink)]'
                  : i < active
                    ? 'text-[var(--b-faint)]'
                    : 'text-[var(--b-muted)]'
              }`}
            >
              <span className="mr-3 font-mono text-[10px] text-[var(--b-faint)]">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="truncate">{line}</span>
            </div>
          ))}
        </div>

        {/* Floating action toolbar — springs in beside the active row via
            transform only (never animate top/left — perf guardrail). */}
        <AnimatePresence>
          <motion.div
            key={active}
            initial={{ opacity: 0, x: -8, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1, y: active * ROW_H }}
            exit={{ opacity: 0, x: -8, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            style={{ top: BASE_Y }}
            className="absolute right-0 flex flex-col gap-1.5"
          >
            {[
              { icon: Phone, label: 'Call driver' },
              { icon: MessageSquare, label: 'Message' },
              { icon: MapPin, label: 'Track' },
              { icon: Repeat, label: 'Re-route' },
            ].map((a) => (
              <span
                key={a.label}
                title={a.label}
                className="grid size-9 place-items-center rounded-xl border border-[var(--b-line)] bg-white text-[var(--b-muted)] shadow-sm transition-colors hover:text-[var(--b-accent)]"
              >
                <a.icon size={15} strokeWidth={1.75} />
              </span>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-[var(--b-line)] pt-4">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--b-faint)]">
          EATALYFT-RIDE-4821
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--b-ok)]">
          <Check size={12} strokeWidth={2.5} />
          synced
        </span>
      </div>
    </div>
  );
}

export default memo(FocusModeCard);
