'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Download } from 'lucide-react';
import CommandInputCard from './command-input';
import DataStreamCard from './data-stream';
import FocusModeCard from './focus-mode';
import IntelligentListCard from './intelligent-list';
import LiveStatusCard from './live-status';
import { METRICS } from './bento-data';

const spring = { type: 'spring', stiffness: 100, damping: 20 } as const;

function CardCaption({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mt-3 px-1">
      <p className="text-sm font-medium tracking-tight">{title}</p>
      <p className="mt-0.5 text-xs text-[var(--b-muted)]">{sub}</p>
    </div>
  );
}

export function BentoBoard() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 1100);
    return () => clearTimeout(t);
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1400px] px-6 py-12 md:px-12">
        <div className="space-y-8">
          <div className="flex items-end justify-between">
            <div>
              <div className="b-skeleton h-3 w-40" />
              <div className="b-skeleton mt-3 h-9 w-72" />
            </div>
            <div className="b-skeleton h-10 w-32" />
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i}>
                <div className="b-card h-72" />
              </div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="b-card h-56" />
            </div>
            <div className="lg:col-span-5">
              <div className="b-card h-56" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="mx-auto max-w-[1400px] px-6 py-12 md:px-12"
    >
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--b-accent)]">
            Bento 2.0 · perpetual micro-interactions
          </p>
          <h1 className="mt-3 text-4xl font-semibold leading-none tracking-tighter md:text-5xl">
            Dispatch command center
          </h1>
          <p className="mt-3 font-mono text-xs text-[var(--b-muted)]">
            {new Date().toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            {' '}· Bamenda, Cameroon
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 rounded-full border border-[var(--b-line)] bg-white px-4 py-2 font-mono text-[11px] uppercase tracking-widest text-[var(--b-ok)]">
            <span className="b-breathe inline-block h-1.5 w-1.5 rounded-full bg-[var(--b-ok)]" />
            Live
          </span>
          <button className="flex items-center gap-2 rounded-full bg-[var(--b-ink)] px-5 py-2.5 text-sm font-medium text-white transition-transform active:scale-[0.98]">
            <Download size={15} strokeWidth={2} />
            Export
          </button>
        </div>
      </header>

      {/* Varied stat strip — not three identical columns */}
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="b-card p-8 md:col-span-1"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
            {METRICS[0].label}
          </p>
          <p className="mt-4 font-mono text-6xl font-semibold tracking-tight">{METRICS[0].value}</p>
          <p className="mt-2 font-mono text-xs text-[var(--b-ok)]">{METRICS[0].delta} today</p>
        </motion.div>
        {METRICS.slice(1, 3).map((m, i) => (
          <motion.div
            key={m.label}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring, delay: 0.08 * (i + 1) }}
            className="b-card p-8"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
              {m.label}
            </p>
            <p className="mt-4 font-mono text-4xl font-semibold tracking-tight">{m.value}</p>
            <p className={`mt-2 font-mono text-xs ${m.up ? 'text-[var(--b-ok)]' : 'text-[var(--b-accent)]'}`}>
              {m.delta} {m.up ? 'up' : 'down'}
            </p>
          </motion.div>
        ))}
      </div>

      {/* Row 1 — 3 archetype cards */}
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <CommandInputCard />
          <CardCaption title="Command input" sub="Typewriter prompt engine with a shimmering processing state." />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.08 }}
        >
          <LiveStatusCard />
          <CardCaption title="Live status" sub="Breathing gateway indicators and overshoot notifications." />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.16 }}
        >
          <IntelligentListCard />
          <CardCaption title="Intelligent list" sub="Driver queue that re-prioritizes itself with layout animation." />
        </motion.div>
      </div>

      {/* Row 2 — 70/30 split */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.12 }}
          className="lg:col-span-7"
        >
          <DataStreamCard />
          <CardCaption title="Wide data stream" sub="Seamless infinite carousel of live operational metrics." />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.2 }}
          className="lg:col-span-5"
        >
          <FocusModeCard />
          <CardCaption title="Focus mode" sub="Staggered manifest highlight with a floating action toolbar." />
        </motion.div>
      </div>
    </motion.div>
  );
}
