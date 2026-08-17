'use client';

import { memo, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { DRIVERS, type Driver } from './bento-data';

const SORT_KEYS: Array<'trips' | 'rating' | 'area'> = ['trips', 'rating', 'area'];

const spring = { type: 'spring', stiffness: 100, damping: 20 } as const;

function sortDrivers(by: 'trips' | 'rating' | 'area'): Driver[] {
  return [...DRIVERS].sort((a, b) => {
    if (by === 'area') return a.area.localeCompare(b.area);
    return b[by] - a[by];
  });
}

/**
 * The Intelligent List — a driver queue that re-prioritizes itself every few
 * seconds (trips → rating → area). Reordering animates via `layout`.
 * Isolated + memoized: no parent re-renders.
 */
function IntelligentListCard() {
  const [keyIdx, setKeyIdx] = useState(0);
  const [rows, setRows] = useState<Driver[]>(() => sortDrivers('trips'));

  useEffect(() => {
    const t = setInterval(() => {
      setKeyIdx((i) => (i + 1) % SORT_KEYS.length);
    }, 2600);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setRows(sortDrivers(SORT_KEYS[keyIdx]));
  }, [keyIdx]);

  const sortLabel = SORT_KEYS[keyIdx];

  return (
    <div className="b-card flex h-full flex-col p-8">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
            Priority queue
          </p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight">Driver dispatch</h3>
        </div>
        <span className="rounded-full bg-[var(--b-accent-soft)] px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-[var(--b-accent)]">
          sort: {sortLabel}
        </span>
      </div>

      <div className="mt-7 flex-1 space-y-2.5">
        {rows.map((d, i) => (
          <motion.div
            key={d.id}
            layout
            transition={spring}
            className="flex items-center gap-3 rounded-2xl border border-[var(--b-line)] bg-white px-4 py-3"
          >
            <span className="w-5 font-mono text-xs text-[var(--b-faint)]">{String(i + 1).padStart(2, '0')}</span>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${d.online ? 'b-breathe bg-[var(--b-ok)]' : 'bg-[var(--b-faint)]'}`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{d.name}</p>
              <p className="truncate font-mono text-[10px] uppercase tracking-widest text-[var(--b-faint)]">
                {d.area}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-semibold">{d.trips}</p>
              <p className="font-mono text-[10px] text-[var(--b-faint)]">trips</p>
            </div>
            <div className="w-14 text-right">
              <p className="font-mono text-sm font-semibold text-[var(--b-accent)]">{d.rating}</p>
              <p className="font-mono text-[10px] text-[var(--b-faint)]">rating</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

export default memo(IntelligentListCard);
