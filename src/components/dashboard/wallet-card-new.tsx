'use client';

/**
 * EataPay Wallet Card — full dark card matching the reference design.
 * Balance, sparkline trend, masked card number, 4 action buttons.
 */

import Link from 'next/link';
import { useState, useMemo } from 'react';
import { Eye, EyeOff, Plus, ArrowUpRight, ArrowDownLeft, QrCode } from 'lucide-react';
import { cn } from '@/lib/utils';

interface WalletCardNewProps {
  balance: number;
}

const ACTIONS = [
  { icon: Plus,          label: 'Add Money', href: '/profile/wallet',       bg: 'bg-[#E31E24]',           iconColor: 'text-white' },
  { icon: ArrowUpRight,  label: 'Send',      href: '/profile/wallet/send',  bg: 'bg-white/15',            iconColor: 'text-white' },
  { icon: ArrowDownLeft, label: 'Receive',   href: '/profile/wallet',       bg: 'bg-white/15',            iconColor: 'text-white' },
  { icon: QrCode,        label: 'Scan QR',   href: '/scan',                 bg: 'bg-white/15',            iconColor: 'text-white' },
] as const;

// Simple sparkline SVG — represents a positive growth trend
function Sparkline() {
  return (
    <svg width="64" height="24" viewBox="0 0 64 24" fill="none" className="text-[#1FAE5C]">
      <path
        d="M2,20 L12,16 L22,18 L32,12 L42,10 L52,7 L62,4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M2,20 L12,16 L22,18 L32,12 L42,10 L52,7 L62,4 L62,24 L2,24 Z"
        fill="currentColor"
        opacity="0.15"
      />
    </svg>
  );
}

export function WalletCardNew({ balance }: WalletCardNewProps) {
  const [hidden, setHidden] = useState(false);

  const formatted = useMemo(() => {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(balance);
  }, [balance]);

  // Integer and decimal parts for styled rendering
  const [intPart, decPart] = formatted.split('.');

  return (
    <div className="mx-4 rounded-2xl bg-[#0D0D0D] overflow-hidden shadow-xl">
      <div className="p-4 space-y-4">
        {/* Top row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-white/60 uppercase tracking-widest">EATAPAY WALLET</span>
            <button
              type="button"
              onClick={() => setHidden(v => !v)}
              className="size-5 flex items-center justify-center text-white/50 hover:text-white/80 transition-colors"
            >
              {hidden ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          </div>
          <Link href="/profile/wallet" className="text-[10px] font-black text-white/50 hover:text-white/80 transition-colors uppercase tracking-widest">
            View All
          </Link>
        </div>

        {/* Balance */}
        <div>
          {hidden ? (
            <p className="text-white text-3xl font-black tracking-tighter">XAF ••••••</p>
          ) : (
            <p className="text-white leading-none">
              <span className="text-[13px] font-black opacity-70">XAF </span>
              <span className="text-3xl font-black tracking-tighter">{intPart}</span>
              <span className="text-xl font-black opacity-70">.{decPart}</span>
            </p>
          )}

          {/* Trend indicator */}
          <div className="flex items-center gap-2 mt-2">
            <div className="flex items-center gap-1">
              <span className="text-[#1FAE5C] text-[11px] font-black">▲ +8.2% This Month</span>
            </div>
            <Sparkline />
          </div>
        </div>

        {/* Masked card number row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-white/40 text-base font-mono tracking-widest">●●●●●</span>
            <span className="text-white/80 text-sm font-black font-mono tracking-widest">4242</span>
          </div>
          {/* Mastercard circles */}
          <div className="flex -space-x-2">
            <div className="size-7 rounded-full bg-[#E31E24]/80" />
            <div className="size-7 rounded-full bg-[#F97316]/70" />
          </div>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-4 gap-2">
          {ACTIONS.map(({ icon: Icon, label, href, bg, iconColor }) => (
            <Link
              key={label}
              href={href}
              className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
            >
              <div className={cn('size-11 rounded-full flex items-center justify-center', bg)}>
                <Icon size={18} className={iconColor} />
              </div>
              <span className="text-white/60 text-[9px] font-bold text-center leading-tight">{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
