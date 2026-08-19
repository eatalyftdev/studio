'use client';

import Image from 'next/image';
import { motion, type Variants } from 'framer-motion';
import { ArrowRight, MapPin, Smartphone } from 'lucide-react';
import { MagneticButton } from './magnetic-button';

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 100, damping: 20 },
  },
};

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-[var(--mkt-line)]">
      {/* Low-chroma tonal atmosphere — no neon, no purple */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 right-[-10%] h-[560px] w-[560px] rounded-full bg-[var(--mkt-accent-soft)] blur-[140px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[var(--mkt-bg)] to-transparent"
      />

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="relative mx-auto grid min-h-[100dvh] max-w-[1400px] items-center gap-14 px-6 pb-24 pt-36 md:grid-cols-12 md:gap-6 md:px-12"
      >
        {/* ── Left: asymmetric statement (no center bias) ─────────────── */}
        <div className="md:col-span-7">
          <motion.div
            variants={item}
            className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--mkt-accent)]"
          >
            <span className="mkt-pulse-dot inline-block size-1.5 rounded-full bg-[var(--mkt-accent)]" />
            Bamenda · Douala · Yaoundé
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-8 text-[2.9rem] font-semibold leading-[0.98] tracking-tighter md:text-7xl"
          >
            Move Cameroon
            <br />
            <span className="text-[var(--mkt-muted)]">one essential</span>{' '}
            <span className="text-[var(--mkt-accent)]">at a time.</span>
          </motion.h1>

          <motion.p
            variants={item}
            className="mt-8 max-w-[65ch] text-lg leading-relaxed text-[var(--mkt-muted)]"
          >
            EataLyft brings the active core of everyday services into one account —
            book a bus, find a stay, request home care, coordinate Agent fulfillment,
            and pay securely in XAF across Cameroon.
          </motion.p>

          <motion.div variants={item} className="mt-10 flex flex-wrap items-center gap-4">
            <MagneticButton onClick={() => { window.location.href = '/user/signup'; }} className="group flex items-center gap-2.5 rounded-full bg-[var(--mkt-accent)] px-7 py-4 text-[15px] font-medium text-white shadow-[0_16px_40px_-12px_rgba(192,90,65,0.45)] transition-colors hover:bg-[var(--mkt-accent-strong)]">
              Start a request
              <ArrowRight
                size={17}
                strokeWidth={2}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </MagneticButton>
            <a
              href="#services"
              className="rounded-full border border-[var(--mkt-line)] px-7 py-4 text-[15px] font-medium text-[var(--mkt-text)] transition-colors hover:bg-white/5 active:scale-[0.98]"
            >
              Explore services
            </a>
          </motion.div>

          <motion.div
            variants={item}
            className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--mkt-faint)]"
          >
            <span>Bus</span>
            <span className="size-1 rounded-full bg-[var(--mkt-line)]" />
            <span>Hotels</span>
            <span className="size-1 rounded-full bg-[var(--mkt-line)]" />
            <span>Home care</span>
            <span className="size-1 rounded-full bg-[var(--mkt-line)]" />
            <span>Agents</span>
            <span className="size-1 rounded-full bg-[var(--mkt-line)]" />
            <span>Payments</span>
          </motion.div>
        </div>

        {/* ── Right: offset collage with floating glass chips ─────────── */}
        <motion.div
          variants={item}
          className="relative md:col-span-5 md:mt-20 md:pl-6"
        >
          <div className="relative overflow-hidden rounded-[2rem] border border-[var(--mkt-line)] bg-[var(--mkt-surface)] shadow-[0_32px_80px_-24px_rgba(0,0,0,0.6)]">
            <div className="relative aspect-[3/4]">
              <Image
                src="/images/services/bus-booking.jpg"
                alt="EataLyft ride in Bamenda"
                fill
                sizes="(max-width: 768px) 100vw, 40vw"
                className="object-cover"
                priority
              />
            </div>
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/70 via-transparent to-transparent"
            />
          </div>

          {/* Floating glass chip — pickup */}
          <div className="mkt-float absolute -left-4 top-10 md:-left-10">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-[var(--mkt-accent-soft)] text-[var(--mkt-accent)]">
                  <MapPin size={15} strokeWidth={1.75} />
                </span>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--mkt-faint)]">
                    Pickup
                  </p>
                  <p className="text-[13px] font-medium">Bamenda CBD</p>
                </div>
              </div>
            </div>
          </div>

          {/* Floating glass chip — driver status */}
          <div className="mkt-float-delay absolute -right-3 bottom-14 md:-right-8">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <span className="mkt-pulse-dot inline-block size-2 rounded-full bg-emerald-400" />
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--mkt-faint)]">
                    EATALYFT-CORE-4821
                  </p>
                  <p className="text-[13px] font-medium">                    Agent workflow ready · XAF enabled</p>
                </div>
              </div>
            </div>
          </div>

          {/* App store hint */}
          <div className="mt-6 flex items-center gap-3 font-mono text-[11px] uppercase tracking-widest text-[var(--mkt-faint)]">
            <Smartphone size={15} strokeWidth={1.75} className="text-[var(--mkt-accent)]" />
            <span>App Store · Google Play</span>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}
