'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ChevronRight, ShieldCheck } from 'lucide-react';

export function GiftCardsSection({ redeemHref = '/login' }: { redeemHref?: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [currentIdx, setCurrentIdx] = useState(1);
  const total = 5;

  const scrollGiftCards = (dir: -1 | 1) => {
    const next = Math.max(1, Math.min(total, currentIdx + dir));
    setCurrentIdx(next);
    if (trackRef.current) {
      trackRef.current.scrollBy({ left: dir * 372, behavior: 'smooth' });
    }
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const idx = Math.max(1, Math.min(total, Math.round(el.scrollLeft / 372) + 1));
    if (idx !== currentIdx) setCurrentIdx(idx);
  };

  return (
    <section
      id="gift-cards"
      aria-label="Gift cards showcase"
      className="w-full max-w-6xl mx-auto px-6 py-12 flex flex-col gap-6"
    >
      {/* Header + Carousel Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-3 max-w-2xl">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#181C1C] border border-[#BDC9C6] dark:border-[#3E4947] text-[11px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB] uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-[#BA1A1A] dark:bg-[#FFB4AB]" aria-hidden="true" />
              <span>Gift Cards</span>
            </span>
          </div>

          <h2 className="text-3xl sm:text-[40px] sm:leading-[46px] font-bold tracking-tight text-[#181C1C] dark:text-[#E0E3E1]">
            The perfect gift, <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">delivered instantly</span>
          </h2>

          <p className="text-base font-medium text-[#3E4947] dark:text-[#BDC9C6]">
            Redeem top brands right from your EataPay wallet — no ambiguity, no delay.
          </p>
        </div>

        {/* Carousel Arrows & Counter */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-[15px] font-semibold text-[#3E4947] dark:text-[#BDC9C6] tabular-nums">
            0{currentIdx} / 0{total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollGiftCards(-1)}
              aria-label="Previous gift cards"
              className="w-11 h-11 rounded-full bg-white dark:bg-[#181C1C] border border-[#BDC9C6] dark:border-[#3E4947] text-[#181C1C] dark:text-[#E0E3E1] flex items-center justify-center shadow-sm hover:bg-[#F1F4F3] dark:hover:bg-[#262B2A] active:scale-95 transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollGiftCards(1)}
              aria-label="Next gift cards"
              className="w-11 h-11 rounded-full bg-white dark:bg-[#181C1C] border border-[#BDC9C6] dark:border-[#3E4947] text-[#181C1C] dark:text-[#E0E3E1] flex items-center justify-center shadow-sm hover:bg-[#F1F4F3] dark:hover:bg-[#262B2A] active:scale-95 transition-all"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Snap Carousel */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="flex gap-6 overflow-x-auto snap-x snap-mandatory pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* 1. Netflix */}
        <article className="snap-start shrink-0 w-[348px] flex flex-col gap-3 group">
          <div
            style={{ background: 'linear-gradient(135deg, #141414 0%, #24070B 55%, #8F060D 100%)' }}
            className="relative w-full h-[220px] rounded-3xl overflow-hidden shadow-md border border-white/10 p-4 flex flex-col justify-between select-none transition-transform duration-200 group-hover:-translate-y-1"
          >
            <div className="relative z-10 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-widest uppercase text-white/80">Gift Card</span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-white font-mono text-[11px] tabular-nums">$50</span>
            </div>
            <div className="relative z-10 flex items-center justify-center my-auto">
              <svg className="h-14 w-auto" viewBox="0 0 180 48" fill="none" role="img" aria-label="Netflix">
                <path d="M12 4H20V44H12V4Z" fill="#B20710" />
                <path d="M28 4H36V44H28V4Z" fill="#B20710" />
                <path d="M12 4L28 44H36L20 4H12Z" fill="#E50914" />
                <text x="50" y="33" fill="#FFFFFF" fontWeight="700" fontSize="24" letterSpacing="2">NETFLIX</text>
              </svg>
            </div>
            <div className="relative z-10 flex items-center justify-between text-white/75 text-xs">
              <span>Streaming &amp; Films</span>
              <span className="font-mono text-[11px] tracking-wider">US · DIGITAL</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-base font-semibold text-[#181C1C] dark:text-[#E0E3E1]">Netflix Gift Card</h3>
              <p className="text-xs text-[#3E4947] dark:text-[#BDC9C6]">Instant Delivery · $25 – $200</p>
            </div>
            <Link
              href={redeemHref}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#BA1A1A] text-white text-xs font-semibold shadow-sm hover:opacity-95 shrink-0"
            >
              <span>Redeem</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </article>

        {/* 2. Spotify */}
        <article className="snap-start shrink-0 w-[348px] flex flex-col gap-3 group">
          <div
            style={{ background: 'linear-gradient(135deg, #121212 0%, #102819 60%, #0D381E 100%)' }}
            className="relative w-full h-[220px] rounded-3xl overflow-hidden shadow-md border border-white/10 p-4 flex flex-col justify-between select-none transition-transform duration-200 group-hover:-translate-y-1"
          >
            <div className="relative z-10 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-widest uppercase text-white/80">Gift Card</span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-white font-mono text-[11px] tabular-nums">$30</span>
            </div>
            <div className="relative z-10 flex items-center justify-center my-auto">
              <svg className="h-12 w-auto" viewBox="0 0 185 44" fill="none" role="img" aria-label="Spotify">
                <circle cx="22" cy="22" r="20" fill="#1DB954" />
                <path d="M12.5 17.5C18.5 15.7 26.5 16 32 19" stroke="#121212" strokeWidth="3" strokeLinecap="round" />
                <path d="M14 23C19 21.5 25.5 21.8 30 24.3" stroke="#121212" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M15.5 28.2C19.5 27 24.5 27.3 28 29.2" stroke="#121212" strokeWidth="2.2" strokeLinecap="round" />
                <text x="52" y="30" fill="#FFFFFF" fontWeight="700" fontSize="24" letterSpacing="-0.3">Spotify</text>
              </svg>
            </div>
            <div className="relative z-10 flex items-center justify-between text-white/85 text-xs">
              <span>Premium Individual · 3 Mo</span>
              <span className="font-mono text-[11px] tracking-wider">GLOBAL</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-base font-semibold text-[#181C1C] dark:text-[#E0E3E1]">Spotify Premium</h3>
              <p className="text-xs text-[#3E4947] dark:text-[#BDC9C6]">Instant Delivery · $10 – $99</p>
            </div>
            <Link
              href={redeemHref}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#BA1A1A] text-white text-xs font-semibold shadow-sm hover:opacity-95 shrink-0"
            >
              <span>Redeem</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </article>

        {/* 3. Amazon */}
        <article className="snap-start shrink-0 w-[348px] flex flex-col gap-3 group">
          <div
            style={{ background: 'linear-gradient(135deg, #232F3E 0%, #1B2430 55%, #131921 100%)' }}
            className="relative w-full h-[220px] rounded-3xl overflow-hidden shadow-md border border-white/10 p-4 flex flex-col justify-between select-none transition-transform duration-200 group-hover:-translate-y-1"
          >
            <div className="relative z-10 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-widest uppercase text-white/80">eGift Card</span>
              <span className="px-2 py-0.5 rounded-full bg-[#FF9900] text-[#131921] font-mono text-[11px] font-semibold tabular-nums">$100</span>
            </div>
            <div className="relative z-10 flex items-center justify-center my-auto">
              <svg className="h-14 w-auto" viewBox="0 0 180 52" fill="none" role="img" aria-label="Amazon">
                <text x="26" y="30" fill="#FFFFFF" fontWeight="700" fontSize="28" letterSpacing="-0.5">amazon</text>
                <path d="M36 37C60 46 98 46 126 36" stroke="#FF9900" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M120 33L128 36L123 43" stroke="#FF9900" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="relative z-10 flex items-center justify-between text-white/75 text-xs">
              <span>Marketplace &amp; Prime</span>
              <span className="font-mono text-[11px] tracking-wider">NO EXPIRY</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-base font-semibold text-[#181C1C] dark:text-[#E0E3E1]">Amazon eGift Card</h3>
              <p className="text-xs text-[#3E4947] dark:text-[#BDC9C6]">Instant Delivery · $15 – $500</p>
            </div>
            <Link
              href={redeemHref}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#BA1A1A] text-white text-xs font-semibold shadow-sm hover:opacity-95 shrink-0"
            >
              <span>Redeem</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </article>

        {/* 4. Apple */}
        <article className="snap-start shrink-0 w-[348px] flex flex-col gap-3 group">
          <div
            style={{ background: 'linear-gradient(135deg, #FFFFFF 0%, #F4F6F8 55%, #E3E8EE 100%)' }}
            className="relative w-full h-[220px] rounded-3xl overflow-hidden shadow-md border border-[#BDC9C6] p-4 flex flex-col justify-between select-none transition-transform duration-200 group-hover:-translate-y-1"
          >
            <div className="relative z-10 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-widest uppercase text-[#3E4947]">Gift Card</span>
              <span className="px-2 py-0.5 rounded-full bg-[#181C1C] text-[#F7FAF8] font-mono text-[11px] tabular-nums">$50</span>
            </div>
            <div className="relative z-10 flex items-center justify-center my-auto">
              <svg className="h-11 w-auto" viewBox="0 0 155 44" fill="none" role="img" aria-label="Apple">
                <path d="M31.6 22.8C31.5 18.6 35 16.5 35.2 16.4C33.2 13.5 30.2 13.1 29.1 13C26.5 12.7 24 14.5 22.7 14.5C21.3 14.5 19.3 13 17.1 13C14.3 13 11.7 14.7 10.2 17.2C7.2 22.4 9.4 30 12.3 34.2C13.7 36.3 15.4 38.6 17.6 38.5C19.8 38.4 20.6 37.1 23.2 37.1C25.8 37.1 26.5 38.5 28.8 38.5C31.1 38.5 32.6 36.4 34 34.3C35.6 31.9 36.3 29.5 36.3 29.4C36.2 29.3 31.7 27.6 31.6 22.8Z" fill="#181C1C" />
                <path d="M27.4 10.3C28.6 8.8 29.4 6.8 29.2 4.8C27.5 4.9 25.4 5.9 24.2 7.4C23.1 8.7 22.2 10.8 22.4 12.7C24.3 12.9 26.2 11.7 27.4 10.3Z" fill="#181C1C" />
                <text x="48" y="30" fill="#181C1C" fontWeight="600" fontSize="24" letterSpacing="-0.4">Apple</text>
              </svg>
            </div>
            <div className="relative z-10 flex items-center justify-between text-[#3E4947] text-xs">
              <span>App Store · iCloud+ · Music</span>
              <span className="font-mono text-[11px] tracking-wider">US STORE</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-base font-semibold text-[#181C1C] dark:text-[#E0E3E1]">Apple Gift Card</h3>
              <p className="text-xs text-[#3E4947] dark:text-[#BDC9C6]">Instant Delivery · $15 – $250</p>
            </div>
            <Link
              href={redeemHref}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#BA1A1A] text-white text-xs font-semibold shadow-sm hover:opacity-95 shrink-0"
            >
              <span>Redeem</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </article>

        {/* 5. PlayStation Store */}
        <article className="snap-start shrink-0 w-[348px] flex flex-col gap-3 group">
          <div
            style={{ background: 'linear-gradient(135deg, #003087 0%, #00439C 55%, #005BB5 100%)' }}
            className="relative w-full h-[220px] rounded-3xl overflow-hidden shadow-md border border-white/10 p-4 flex flex-col justify-between select-none transition-transform duration-200 group-hover:-translate-y-1"
          >
            <div className="relative z-10 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-widest uppercase text-white/80">Store Card</span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-white font-mono text-[11px] tabular-nums">$50</span>
            </div>
            <div className="relative z-10 flex flex-col items-center justify-center my-auto gap-2">
              <svg className="h-8 w-auto" viewBox="0 0 132 28" fill="none" role="img" aria-label="PlayStation Symbols">
                <polygon points="14,4 24,22 4,22" stroke="#FFFFFF" strokeWidth="2.6" strokeLinejoin="round" />
                <circle cx="48" cy="14" r="9" stroke="#FFFFFF" strokeWidth="2.6" />
                <path d="M74 6L90 22M90 6L74 22" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
                <rect x="108" y="5" width="18" height="18" rx="2" stroke="#FFFFFF" strokeWidth="2.6" />
              </svg>
              <span className="text-base font-semibold text-white tracking-wide">PlayStation Store</span>
            </div>
            <div className="relative z-10 flex items-center justify-between text-white/80 text-xs">
              <span>PS5 · PS4 · Add-Ons</span>
              <span className="font-mono text-[11px] tracking-wider">DIGITAL CODE</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-base font-semibold text-[#181C1C] dark:text-[#E0E3E1]">PlayStation Store</h3>
              <p className="text-xs text-[#3E4947] dark:text-[#BDC9C6]">Instant Delivery · $10 – $100</p>
            </div>
            <Link
              href={redeemHref}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#BA1A1A] text-white text-xs font-semibold shadow-sm hover:opacity-95 shrink-0"
            >
              <span>Redeem</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </article>
      </div>

      {/* Bottom Delivery Guarantee */}
      <div className="pt-3 border-t border-[#BDC9C6]/60 dark:border-[#3E4947]/60 flex flex-col sm:flex-row items-center justify-between gap-2">
        <p className="text-sm text-[#3E4947] dark:text-[#BDC9C6]">
          All cards are delivered to your wallet the second your payment clears.
        </p>
        <div className="flex items-center gap-1.5 text-[#005C55] dark:text-[#80D5CB]">
          <ShieldCheck className="w-4 h-4" />
          <span className="text-[11px] font-semibold">100% Verified Digital Codes</span>
        </div>
      </div>
    </section>
  );
}