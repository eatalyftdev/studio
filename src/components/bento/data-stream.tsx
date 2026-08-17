'use client';

import { memo } from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { METRICS } from './bento-data';

/**
 * The Wide Data Stream — an infinite horizontal carousel of metrics that
 * loops seamlessly (x: 0% → -50% over duplicated content, linear repeat).
 * Isolated + memoized.
 */
function DataStreamCard() {
  return (
    <div className="b-card flex h-full flex-col overflow-hidden p-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
          Wide data stream
        </p>
        <h3 className="mt-2 text-lg font-semibold tracking-tight">Live metrics</h3>
      </div>

      <div className="relative mt-7 flex-1">
        <motion.div
          className="flex w-max gap-4"
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 26, ease: 'linear', repeat: Infinity }}
        >
          {[...METRICS, ...METRICS].map((m, i) => (
            <div
              key={`${m.label}-${i}`}
              className="w-56 shrink-0 rounded-2xl border border-[var(--b-line)] bg-[#f8fafc] px-5 py-5"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--b-faint)]">
                {m.label}
              </p>
              <div className="mt-3 flex items-end justify-between">
                <p className="font-mono text-2xl font-semibold tracking-tight">{m.value}</p>
                <span
                  className={`flex items-center gap-1 font-mono text-xs ${
                    m.up ? 'text-[var(--b-ok)]' : 'text-[var(--b-accent)]'
                  }`}
                >
                  {m.up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                  {m.delta}
                </span>
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}

export default memo(DataStreamCard);
