'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import {
  ArrowLeft, Copy, Check, Bus, Gift, Gamepad2, Home,
  Sparkles, Zap, Clock, Tag, Users, Star, Ticket,
  ChevronRight, Shield, Info, Wallet, Plane, Wifi,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import LoadingSpinner from '@/components/loading-spinner';
import { ACTIVE_SERVICES, type ServiceConfig } from '@/lib/services-config';

type PromoCode = {
  id: string;
  code?: string;
  title?: string;
  description?: string;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  applicableServices?: string[];
  validFrom?: any;
  validUntil?: any;
  maxUses?: number;
  usedCount?: number;
  maxUsesPerUser?: number;
  minimumOrderAmount?: number;
  maximumDiscountAmount?: number;
  isActive?: boolean;
  creatorId?: string;
  createdAt?: any;
};

const SERVICE_ICONS: Record<string, any> = {
  Bus,
  Gift,
  Gamepad2,
  Home,
  Wallet,
  Plane,
  Wifi,
};

const SERVICE_COLORS: Record<string, {
  gradient: string; gradientDark: string; iconBg: string; tag: string;
  icon: any; link: string; cardBg: string; textAccent: string; border: string;
}> = {
  'bus-service': {
    gradient: 'from-teal-600 via-emerald-500 to-teal-700',
    gradientDark: 'from-teal-900/60 via-emerald-800/40 to-teal-900/60',
    iconBg: 'bg-teal-500/20', tag: 'Bus Booking', icon: Bus,
    link: '/bus', cardBg: 'bg-teal-50 dark:bg-teal-950/30',
    textAccent: 'text-teal-600 dark:text-teal-400',
    border: 'border-teal-100 dark:border-teal-900/50',
  },
  'gift-cards-service': {
    gradient: 'from-pink-600 via-rose-500 to-pink-700',
    gradientDark: 'from-pink-900/60 via-rose-800/40 to-pink-900/60',
    iconBg: 'bg-pink-500/20', tag: 'Gift Cards', icon: Gift,
    link: '/gift-cards', cardBg: 'bg-pink-50 dark:bg-pink-950/30',
    textAccent: 'text-pink-600 dark:text-pink-400',
    border: 'border-pink-100 dark:border-pink-900/50',
  },
  'games-service': {
    gradient: 'from-purple-600 via-violet-500 to-purple-700',
    gradientDark: 'from-purple-900/60 via-violet-800/40 to-purple-900/60',
    iconBg: 'bg-purple-500/20', tag: 'Games', icon: Gamepad2,
    link: '/games', cardBg: 'bg-purple-50 dark:bg-purple-950/30',
    textAccent: 'text-purple-600 dark:text-purple-400',
    border: 'border-purple-100 dark:border-purple-900/50',
  },
  'realty-service': {
    gradient: 'from-amber-600 via-orange-500 to-amber-700',
    gradientDark: 'from-amber-900/60 via-orange-800/40 to-amber-900/60',
    iconBg: 'bg-amber-500/20', tag: 'Home & Realty', icon: Home,
    link: '/realty', cardBg: 'bg-amber-50 dark:bg-amber-950/30',
    textAccent: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-100 dark:border-amber-900/50',
  },
  'wallet-service': {
    gradient: 'from-emerald-600 via-green-500 to-emerald-700',
    gradientDark: 'from-emerald-900/60 via-green-800/40 to-emerald-900/60',
    iconBg: 'bg-emerald-500/20', tag: 'EatPay Wallet', icon: Wallet,
    link: '/payments', cardBg: 'bg-emerald-50 dark:bg-emerald-950/30',
    textAccent: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-100 dark:border-emerald-900/50',
  },
  'travel-service': {
    gradient: 'from-indigo-600 via-blue-500 to-indigo-700',
    gradientDark: 'from-indigo-900/60 via-blue-800/40 to-indigo-900/60',
    iconBg: 'bg-indigo-500/20', tag: 'Travel & Tours', icon: Plane,
    link: '/travel', cardBg: 'bg-indigo-50 dark:bg-indigo-950/30',
    textAccent: 'text-indigo-600 dark:text-indigo-400',
    border: 'border-indigo-100 dark:border-indigo-900/50',
  },
  'esim-service': {
    gradient: 'from-cyan-600 via-sky-500 to-cyan-700',
    gradientDark: 'from-cyan-900/60 via-sky-800/40 to-cyan-900/60',
    iconBg: 'bg-cyan-500/20', tag: 'eSIM & Data', icon: Wifi,
    link: '/esim', cardBg: 'bg-cyan-50 dark:bg-cyan-950/30',
    textAccent: 'text-cyan-600 dark:text-cyan-400',
    border: 'border-cyan-100 dark:border-cyan-900/50',
  },
};

const DEFAULT_CONFIG = {
  gradient: 'from-zinc-700 via-zinc-600 to-zinc-800',
  gradientDark: 'from-zinc-900/60 via-zinc-800/40 to-zinc-900/60',
  iconBg: 'bg-zinc-500/20', tag: 'All Services', icon: Zap,
  link: '/dashboard', cardBg: 'bg-zinc-50 dark:bg-zinc-900/50',
  textAccent: 'text-zinc-700 dark:text-zinc-300',
  border: 'border-zinc-100 dark:border-zinc-800',
};

const FILTERS = [
  { id: 'all', label: 'All Offers', icon: Sparkles },
  ...ACTIVE_SERVICES.map(s => ({ id: s.marketingSlug, label: s.name, icon: SERVICE_ICONS[s.icon] ?? Zap })),
];

function getCfg(services?: string[]) {
  if (!services || services.length === 0) return DEFAULT_CONFIG;
  return SERVICE_COLORS[services[0]] ?? DEFAULT_CONFIG;
}

function getDiscountLabel(p: PromoCode) {
  if (!p.discountValue && !p.title) return 'Special';
  if (p.discountValue) {
    return p.discountType === 'percentage' ? `${p.discountValue}%` : `₣${p.discountValue.toLocaleString()}`;
  }
  return p.title || 'Special';
}

function formatDate(ts: any) {
  if (!ts) return null;
  try {
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch { return null; }
}

function daysLeft(ts: any) {
  if (!ts) return null;
  try {
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    const diff = Math.ceil((d.getTime() - Date.now()) / 86400000);
    return diff > 0 ? diff : null;
  } catch { return null; }
}

/* ─── Card variant 1: Bold Gradient Hero ─── */
function HeroCard({ promo, onCopy, copied }: { promo: PromoCode; onCopy: (c: string) => void; copied: string | null }) {
  const cfg = getCfg(promo.applicableServices);
  const Icon = cfg.icon;
  const discount = getDiscountLabel(promo);
  const isPercent = promo.discountType === 'percentage';
  const days = daysLeft(promo.validUntil);

  return (
    <Link href={cfg.link} className={cn('group relative rounded-[2rem] overflow-hidden bg-gradient-to-br p-6 shadow-2xl active:scale-[0.98] transition-all duration-300 block', cfg.gradient)}>
      <div className="absolute -top-10 -right-10 size-40 bg-white/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-8 -left-8 size-28 bg-black/10 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10">
        <div className="flex items-start justify-between mb-4">
          <div className={cn('flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 border border-white/30 backdrop-blur-sm')}>
            <Icon size={11} className="text-white" />
            <span className="text-white text-[9px] font-black uppercase tracking-widest">{cfg.tag}</span>
          </div>
          {days && (
            <div className="flex items-center gap-1 bg-black/20 rounded-full px-2.5 py-1 border border-white/10">
              <Clock size={10} className="text-white/80" />
              <span className="text-white/90 text-[9px] font-black">{days}d left</span>
            </div>
          )}
        </div>

        <div className="flex items-end gap-3 mb-3">
          <div>
            <p className="text-white/70 text-[9px] font-black uppercase tracking-widest mb-0.5">
              {isPercent ? 'Discount' : 'Save up to'}
            </p>
            <h3 className="text-white font-black leading-none">
              <span className="text-5xl tracking-tighter">{discount}</span>
              {isPercent && <span className="text-2xl ml-1">OFF</span>}
            </h3>
          </div>
          <div className="ml-auto size-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
            <Icon size={32} className="text-white/90" />
          </div>
        </div>

        <p className="text-white/80 text-[11px] font-semibold leading-snug mb-4 line-clamp-2">
          {promo.description || 'Limited time offer on selected services.'}
        </p>

        {promo.minimumOrderAmount && (
          <p className="text-white/60 text-[9px] font-bold mb-3">Min. order: ₣{promo.minimumOrderAmount.toLocaleString()}</p>
        )}

        <div className="flex items-center gap-2">
          {promo.code && (
            <button
              type="button"
              onClick={e => { e.preventDefault(); onCopy(promo.code!); }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/20 border border-white/30 backdrop-blur-sm text-white font-mono font-black text-xs tracking-widest hover:bg-white/30 active:scale-95 transition-all"
            >
              {copied === promo.code ? <Check size={12} /> : <Copy size={12} />}
              {promo.code}
            </button>
          )}
          <div className="ml-auto size-9 rounded-full bg-white/20 border border-white/30 flex items-center justify-center group-hover:bg-white/30 transition-all">
            <ChevronRight size={15} className="text-white group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      </div>
    </Link>
  );
}

/* ─── Card variant 2: Ticket / Coupon style ─── */
function TicketCard({ promo, onCopy, copied }: { promo: PromoCode; onCopy: (c: string) => void; copied: string | null }) {
  const cfg = getCfg(promo.applicableServices);
  const Icon = cfg.icon;
  const discount = getDiscountLabel(promo);
  const days = daysLeft(promo.validUntil);

  return (
    <div className={cn('relative rounded-[1.75rem] overflow-hidden border shadow-md bg-white dark:bg-zinc-900', cfg.border)}>
      <div className="flex">
        {/* Left accent strip */}
        <div className={cn('w-2 flex-shrink-0 bg-gradient-to-b', cfg.gradient)} />

        {/* Main content */}
        <div className="flex-1 p-5">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <Icon size={12} className={cfg.textAccent} />
                <span className={cn('text-[9px] font-black uppercase tracking-widest', cfg.textAccent)}>{cfg.tag}</span>
              </div>
              <p className="text-zinc-500 dark:text-zinc-400 text-[10px] font-medium line-clamp-2 max-w-[200px]">
                {promo.description || 'Exclusive offer for EataLyft users.'}
              </p>
            </div>
            <div className={cn('w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0', cfg.iconBg)}>
              <Ticket size={24} className={cfg.textAccent} />
            </div>
          </div>

          {/* Dashed divider */}
          <div className="border-t-2 border-dashed border-zinc-100 dark:border-zinc-800 my-3 relative">
            <div className="absolute -left-7 top-1/2 -translate-y-1/2 size-5 rounded-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800" />
            <div className="absolute -right-7 top-1/2 -translate-y-1/2 size-5 rounded-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800" />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-[8px] font-black text-zinc-400 uppercase tracking-widest mb-0.5">Discount</p>
              <p className={cn('text-3xl font-black tracking-tighter leading-none', cfg.textAccent)}>
                {discount} {promo.discountType === 'percentage' ? 'OFF' : ''}
              </p>
            </div>
            {promo.code && (
              <button
                type="button"
                onClick={() => onCopy(promo.code!)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2.5 rounded-xl font-mono font-black text-[11px] tracking-widest transition-all active:scale-95',
                  copied === promo.code
                    ? 'bg-green-500 text-white'
                    : cn('bg-gradient-to-br text-white shadow-md', cfg.gradient),
                )}
              >
                {copied === promo.code ? <Check size={12} /> : <Copy size={12} />}
                {promo.code}
              </button>
            )}
          </div>

          {(days || promo.minimumOrderAmount) && (
            <div className="flex gap-3 mt-3">
              {days && (
                <div className="flex items-center gap-1">
                  <Clock size={10} className="text-zinc-400" />
                  <span className="text-[9px] text-zinc-400 font-bold">Expires in {days} days</span>
                </div>
              )}
              {promo.minimumOrderAmount && (
                <div className="flex items-center gap-1">
                  <Tag size={10} className="text-zinc-400" />
                  <span className="text-[9px] text-zinc-400 font-bold">Min ₣{promo.minimumOrderAmount.toLocaleString()}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Card variant 3: Minimal clean card ─── */
function MinimalCard({ promo, onCopy, copied }: { promo: PromoCode; onCopy: (c: string) => void; copied: string | null }) {
  const cfg = getCfg(promo.applicableServices);
  const Icon = cfg.icon;
  const discount = getDiscountLabel(promo);
  const days = daysLeft(promo.validUntil);

  return (
    <div className={cn('rounded-[1.75rem] border p-5 shadow-sm bg-white dark:bg-zinc-900 space-y-4', cfg.border)}>
      <div className="flex items-center gap-3">
        <div className={cn('size-10 rounded-2xl flex items-center justify-center', cfg.iconBg)}>
          <Icon size={18} className={cfg.textAccent} />
        </div>
        <div className="flex-1 min-w-0">
          <p className={cn('text-[9px] font-black uppercase tracking-widest', cfg.textAccent)}>{cfg.tag}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium leading-tight line-clamp-1">{promo.description || 'Tap to use'}</p>
        </div>
        {days && (
          <span className="text-[8px] font-black text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded-lg">{days}d</span>
        )}
      </div>

      <div className="flex items-center justify-between">
        <p className={cn('text-4xl font-black tracking-tighter leading-none', cfg.textAccent)}>
          {discount}
          {promo.discountType === 'percentage' && <span className="text-xl ml-0.5">%</span>}
        </p>
        {promo.maximumDiscountAmount && (
          <p className="text-[9px] text-zinc-400 font-bold text-right">Up to<br/>₣{promo.maximumDiscountAmount.toLocaleString()}</p>
        )}
      </div>

      {promo.code && (
        <button
          type="button"
          onClick={() => onCopy(promo.code!)}
          className={cn(
            'w-full flex items-center justify-center gap-2 py-3 rounded-2xl font-mono font-black text-sm tracking-widest transition-all active:scale-95',
            copied === promo.code
              ? 'bg-green-500 text-white shadow-md shadow-green-500/20'
              : cn('bg-gradient-to-r text-white shadow-md', cfg.gradient),
          )}
        >
          {copied === promo.code ? <Check size={14} /> : <Copy size={14} />}
          {copied === promo.code ? 'Copied!' : promo.code}
        </button>
      )}

      {promo.minimumOrderAmount && (
        <p className="text-[9px] text-zinc-400 font-medium text-center">
          Minimum order: ₣{promo.minimumOrderAmount.toLocaleString()}
        </p>
      )}
    </div>
  );
}

/* ─── Card variant 4: Split — image-style dark card ─── */
function SplitCard({ promo, onCopy, copied }: { promo: PromoCode; onCopy: (c: string) => void; copied: string | null }) {
  const cfg = getCfg(promo.applicableServices);
  const Icon = cfg.icon;
  const discount = getDiscountLabel(promo);
  const days = daysLeft(promo.validUntil);
  const usageLeft = promo.maxUses != null && promo.usedCount != null ? promo.maxUses - promo.usedCount : null;
  const pctUsed = (promo.maxUses && promo.usedCount) ? Math.round((promo.usedCount / promo.maxUses) * 100) : null;

  return (
    <div className="rounded-[2rem] overflow-hidden border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-md flex flex-col">
      {/* Colored top bar with big discount */}
      <div className={cn('relative px-6 py-5 bg-gradient-to-br overflow-hidden', cfg.gradient)}>
        <div className="absolute -top-6 -right-6 size-28 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Icon size={11} className="text-white/70" />
              <span className="text-white/70 text-[8px] font-black uppercase tracking-widest">{cfg.tag}</span>
            </div>
            <p className="text-white text-[9px] font-bold mb-1 opacity-80 leading-tight max-w-[180px] line-clamp-2">
              {promo.description || 'Exclusive promo code'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-white/60 text-[8px] font-black uppercase">Save</p>
            <p className="text-white text-4xl font-black tracking-tighter leading-none">{discount}</p>
            {promo.discountType === 'percentage' && <p className="text-white/70 text-sm font-black -mt-1">OFF</p>}
          </div>
        </div>
      </div>

      {/* Bottom detail section */}
      <div className="px-5 py-4 space-y-3">
        {/* Usage bar */}
        {pctUsed != null && (
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-[8px] font-black text-zinc-400 uppercase tracking-widest">Usage</span>
              <span className="text-[8px] font-black text-zinc-500">{usageLeft} left</span>
            </div>
            <div className="h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full bg-gradient-to-r', cfg.gradient)}
                style={{ width: `${Math.min(pctUsed, 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          {promo.code && (
            <button
              type="button"
              onClick={() => onCopy(promo.code!)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-2xl font-mono font-black text-sm tracking-widest transition-all active:scale-95',
                copied === promo.code
                  ? 'bg-green-500 text-white'
                  : cn('bg-gradient-to-r text-white', cfg.gradient),
              )}
            >
              {copied === promo.code ? <Check size={13} /> : <Copy size={13} />}
              {promo.code}
            </button>
          )}
          {days && (
            <div className="flex flex-col items-center px-3 py-2 rounded-2xl bg-zinc-50 dark:bg-zinc-800 min-w-[52px]">
              <span className={cn('text-lg font-black leading-none', cfg.textAccent)}>{days}</span>
              <span className="text-[7px] text-zinc-400 font-bold uppercase">days</span>
            </div>
          )}
        </div>

        {promo.minimumOrderAmount && (
          <p className="text-[9px] text-zinc-400 text-center font-medium">
            Min. ₣{promo.minimumOrderAmount.toLocaleString()} · {promo.maxUsesPerUser ? `${promo.maxUsesPerUser}× per user` : 'No per-user limit'}
          </p>
        )}
      </div>
    </div>
  );
}

/* ─── Card variant 5: Badge style ─── */
function BadgeCard({ promo, onCopy, copied }: { promo: PromoCode; onCopy: (c: string) => void; copied: string | null }) {
  const cfg = getCfg(promo.applicableServices);
  const Icon = cfg.icon;
  const discount = getDiscountLabel(promo);
  const days = daysLeft(promo.validUntil);

  return (
    <div className={cn('rounded-[2rem] p-5 border shadow-sm space-y-4 relative overflow-hidden', cfg.cardBg, cfg.border)}>
      {/* Background badge mark */}
      <div className={cn('absolute -top-4 -right-4 size-24 rounded-full opacity-20 bg-gradient-to-br', cfg.gradient)} />

      <div className="flex items-center gap-3">
        <div className={cn('size-12 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-md', cfg.gradient)}>
          <Icon size={22} className="text-white" />
        </div>
        <div>
          <p className={cn('text-[9px] font-black uppercase tracking-widest', cfg.textAccent)}>{cfg.tag}</p>
          <p className="text-zinc-800 dark:text-white font-black text-base leading-tight">
            {discount} {promo.discountType === 'percentage' ? 'OFF' : 'Discount'}
          </p>
        </div>
        {days && days <= 7 && (
          <div className="ml-auto px-2 py-1 rounded-lg bg-red-500 text-white">
            <p className="text-[8px] font-black uppercase leading-none">Expires</p>
            <p className="text-[10px] font-black leading-none">{days}d</p>
          </div>
        )}
      </div>

      <p className="text-zinc-600 dark:text-zinc-300 text-[11px] font-medium leading-relaxed line-clamp-3">
        {promo.description || 'Use this code at checkout to save on your next booking.'}
      </p>

      {promo.minimumOrderAmount && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-white/50 dark:bg-white/5 border border-zinc-100 dark:border-zinc-800">
          <Shield size={12} className={cfg.textAccent} />
          <p className="text-[9px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
            Min. order ₣{promo.minimumOrderAmount.toLocaleString()}
            {promo.maximumDiscountAmount && ` · Max save ₣${promo.maximumDiscountAmount.toLocaleString()}`}
          </p>
        </div>
      )}

      {promo.code && (
        <button
          type="button"
          onClick={() => onCopy(promo.code!)}
          className={cn(
            'w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-mono font-black text-sm tracking-widest transition-all active:scale-95 shadow-md',
            copied === promo.code
              ? 'bg-green-500 text-white shadow-green-500/20'
              : cn('bg-gradient-to-r text-white', cfg.gradient),
          )}
        >
          {copied === promo.code ? <><Check size={14} /> Copied!</> : <><Copy size={14} />{promo.code}</>}
        </button>
      )}
    </div>
  );
}

/* ─── Card variant 6: Compact horizontal ─── */
function CompactCard({ promo, onCopy, copied }: { promo: PromoCode; onCopy: (c: string) => void; copied: string | null }) {
  const cfg = getCfg(promo.applicableServices);
  const Icon = cfg.icon;
  const discount = getDiscountLabel(promo);
  const days = daysLeft(promo.validUntil);

  return (
    <div className={cn('rounded-[1.75rem] border p-4 bg-white dark:bg-zinc-900 shadow-sm flex items-center gap-4', cfg.border)}>
      <div className={cn('size-14 rounded-2xl bg-gradient-to-br flex items-center justify-center flex-shrink-0 shadow-md', cfg.gradient)}>
        <Icon size={24} className="text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className={cn('text-[8px] font-black uppercase tracking-widest', cfg.textAccent)}>{cfg.tag}</span>
          {days && <span className="text-[8px] text-zinc-400 font-bold">· {days}d left</span>}
        </div>
        <p className="text-zinc-800 dark:text-white font-black text-base leading-none">{discount} {promo.discountType === 'percentage' ? 'OFF' : ''}</p>
        <p className="text-zinc-500 text-[9px] font-medium mt-0.5 line-clamp-1">{promo.description || 'Limited time offer'}</p>
      </div>
      {promo.code && (
        <button
          type="button"
          onClick={() => onCopy(promo.code!)}
          className={cn(
            'flex-shrink-0 flex flex-col items-center gap-1 px-3 py-2.5 rounded-2xl font-mono font-black text-[10px] tracking-wider transition-all active:scale-95',
            copied === promo.code
              ? 'bg-green-500 text-white'
              : cn('bg-gradient-to-b text-white', cfg.gradient),
          )}
        >
          {copied === promo.code ? <Check size={13} /> : <Copy size={13} />}
          <span className="leading-none">{promo.code}</span>
        </button>
      )}
    </div>
  );
}

/* ─── Card renderer — picks a variant based on index & promo ─── */
function PromoCard({ promo, index, onCopy, copied }: { promo: PromoCode; index: number; onCopy: (c: string) => void; copied: string | null }) {
  const variant = index % 6;
  const isPercent = promo.discountType === 'percentage';
  const isBig = promo.discountValue && (isPercent ? promo.discountValue >= 20 : promo.discountValue >= 1000);

  if (variant === 0 || (isBig && index < 3)) return <HeroCard promo={promo} onCopy={onCopy} copied={copied} />;
  if (variant === 1) return <TicketCard promo={promo} onCopy={onCopy} copied={copied} />;
  if (variant === 2) return <MinimalCard promo={promo} onCopy={onCopy} copied={copied} />;
  if (variant === 3) return <SplitCard promo={promo} onCopy={onCopy} copied={copied} />;
  if (variant === 4) return <BadgeCard promo={promo} onCopy={onCopy} copied={copied} />;
  return <CompactCard promo={promo} onCopy={onCopy} copied={copied} />;
}

/* ─── Fallback promos when Firestore is empty ─── */
const FALLBACK_PROMOS: PromoCode[] = [
  { id: 'f1', code: 'EAT50', discountType: 'percentage', discountValue: 50, applicableServices: ['Food'], description: 'First 3 food orders for new users. Delivered fresh, fast.', minimumOrderAmount: 1000, maxUses: 200, usedCount: 43 },
  { id: 'f2', code: 'RIDE20', discountType: 'percentage', discountValue: 20, applicableServices: ['Rides'], description: 'Valid on your next 2 rides. Any destination, any time.', maximumDiscountAmount: 2000, maxUsesPerUser: 2 },
  { id: 'f3', code: 'ESEND15', discountType: 'percentage', discountValue: 15, applicableServices: ['Parcels'], description: 'Ship anything across Cameroon at 15% off this week.', minimumOrderAmount: 500, maxUses: 100, usedCount: 12 },
  { id: 'f4', code: 'HOTEL500', discountType: 'fixed', discountValue: 5000, applicableServices: ['Hotels'], description: 'Flat ₣5,000 off any hotel booking above ₣20,000.', minimumOrderAmount: 20000 },
  { id: 'f5', code: 'BUS10', discountType: 'percentage', discountValue: 10, applicableServices: ['Bus'], description: 'Book any inter-city bus ticket and save 10%.', maxUsesPerUser: 3 },
  { id: 'f6', code: 'WELCOME30', discountType: 'percentage', discountValue: 30, applicableServices: [], description: 'Welcome offer — 30% off any first booking across all services.', maxUses: 500, usedCount: 178 },
];

export default function OffersPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [activeFilter, setActiveFilter] = useState('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const promosQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'promo_codes'), where('isActive', '==', true), orderBy('createdAt', 'desc'));
  }, [firestore]);

  const { data: rawPromos, isLoading } = useCollection<PromoCode>(promosQuery);

  const promos: PromoCode[] = useMemo(() => {
    const live = (rawPromos || []).filter(p => p.id !== '_init');
    const source = live.length > 0 ? live : FALLBACK_PROMOS;

    if (activeFilter === 'all') return source;
    return source.filter(p => {
      if (!p.applicableServices || p.applicableServices.length === 0) return true;
      return p.applicableServices.includes(activeFilter);
    });
  }, [rawPromos, activeFilter]);

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      toast({ title: 'Code copied!', description: `${code} is ready to paste at checkout.`, variant: 'success' });
      setTimeout(() => setCopiedCode(null), 3000);
    });
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 pb-32">

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-100 dark:border-zinc-800 px-4 py-3.5 flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="size-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center active:scale-90 transition"
        >
          <ArrowLeft size={18} className="text-zinc-700 dark:text-white" />
        </button>
        <div className="flex-1">
          <h1 className="font-black text-lg text-zinc-900 dark:text-white tracking-tight leading-none">Offers for you</h1>
          <p className="text-[10px] text-zinc-400 font-medium mt-0.5">Active promo codes — tap to copy</p>
        </div>
        <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <Gift size={17} className="text-primary" />
        </div>
      </header>

      {/* Hero banner */}
      <div className="px-4 pt-4">
        <div className="relative rounded-[2rem] overflow-hidden bg-gradient-to-br from-primary via-red-600 to-rose-700 p-6 shadow-xl shadow-primary/20">
          <div className="absolute -top-8 -right-8 size-44 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-10 -left-10 size-36 bg-black/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex items-center gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles size={12} className="text-yellow-300" />
                <span className="text-yellow-200 text-[9px] font-black uppercase tracking-widest">Exclusive deals</span>
              </div>
              <h2 className="text-white font-black text-2xl leading-tight tracking-tight">Save on every<br/>trip & order</h2>
              <p className="text-white/70 text-[11px] font-medium mt-2">Copy a code below and apply at checkout</p>
            </div>
            <div className="size-20 rounded-3xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center flex-shrink-0">
              <Tag size={36} className="text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto px-4 py-4 scrollbar-none snap-x">
        {FILTERS.map(f => {
          const Icon = f.icon;
          const isActive = activeFilter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setActiveFilter(f.id)}
              className={cn(
                'flex items-center gap-1.5 px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest flex-shrink-0 snap-start transition-all active:scale-95',
                isActive
                  ? 'bg-primary text-white shadow-md shadow-primary/25'
                  : 'bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border border-zinc-100 dark:border-zinc-800',
              )}
            >
              <Icon size={12} />
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Info strip */}
      <div className="px-4 mb-4">
        <div className="flex items-center gap-2 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-2xl px-4 py-3">
          <Info size={14} className="text-blue-500 flex-shrink-0" />
          <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
            Copy a code and paste it at checkout to get your discount. One code per order.
          </p>
        </div>
      </div>

      {/* Cards grid */}
      <div className="px-4 space-y-4">
        {isLoading && (rawPromos === undefined) ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner />
          </div>
        ) : promos.length === 0 ? (
          <div className="text-center py-20 space-y-3">
            <div className="size-20 bg-zinc-100 dark:bg-zinc-800 rounded-3xl flex items-center justify-center mx-auto">
              <Gift size={36} className="text-zinc-400" />
            </div>
            <p className="font-black text-zinc-600 dark:text-zinc-300 text-lg">No offers in this category</p>
            <p className="text-sm text-zinc-400">Try a different filter above</p>
            <button onClick={() => setActiveFilter('all')} className="text-primary text-sm font-black hover:underline">
              View all offers
            </button>
          </div>
        ) : (
          <>
            {/* Stats row */}
            <div className="grid grid-cols-3 gap-2 mb-2">
              {[
                { icon: Tag,   val: `${promos.length}`,  label: 'Active codes' },
                { icon: Zap,   val: `${promos.filter(p => p.discountType === 'percentage').length}`, label: '% discounts' },
                { icon: Users, val: promos.filter(p => !p.applicableServices || p.applicableServices.length === 0).length.toString(), label: 'All services' },
              ].map(s => (
                <div key={s.label} className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-2xl p-3 text-center">
                  <s.icon size={14} className="text-primary mx-auto mb-1" />
                  <p className="text-base font-black text-zinc-900 dark:text-white leading-none">{s.val}</p>
                  <p className="text-[8px] text-zinc-400 font-bold uppercase tracking-wide mt-0.5 leading-tight">{s.label}</p>
                </div>
              ))}
            </div>

            {promos.map((promo, i) => (
              <PromoCard key={promo.id} promo={promo} index={i} onCopy={handleCopy} copied={copiedCode} />
            ))}

            {/* Bottom note */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-2xl p-4 text-center space-y-1 mt-4">
              <Star size={18} className="text-primary mx-auto" />
              <p className="text-xs font-black text-zinc-700 dark:text-white">New offers added weekly</p>
              <p className="text-[10px] text-zinc-400 font-medium">Follow EataLyft on social media for exclusive flash deals</p>
            </div>
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
