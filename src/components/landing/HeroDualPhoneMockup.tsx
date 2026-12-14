'use client';

import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Bus,
  CheckCircle2,
  CreditCard,
  Gift,
  Globe,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wrench,
} from 'lucide-react';

export function HeroDualPhoneMockup() {
  return (
    <div className="relative mx-auto flex flex-col sm:flex-row items-center justify-center gap-6 lg:gap-7 py-4 select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-full bg-gradient-to-tr from-[#005C55]/20 via-transparent to-[#BA1A1A]/15 blur-3xl"
      />

      {/* LEFT PHONE: Dashboard */}
      <div className="relative z-10 w-[285px] sm:w-[295px] rounded-[40px] border-[6px] border-[#181C1C] dark:border-[#3E4947] bg-[#F7FAF8] dark:bg-[#101414] shadow-2xl overflow-hidden transition-transform duration-300 hover:-translate-y-1.5">
        <div className="mx-auto mt-2.5 h-5 w-24 rounded-full bg-[#181C1C] dark:bg-[#0B0F0E]" />
        <div className="p-4 flex flex-col gap-3.5 text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-full bg-[#005C55] text-white font-bold text-xs flex items-center justify-center">
                AM
              </span>
              <div>
                <p className="text-[10px] text-[#3E4947] dark:text-[#BDC9C6]">Good afternoon</p>
                <p className="text-xs font-bold text-[#181C1C] dark:text-[#E0E3E1]">Amadou M.</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#14532D] text-[9px] font-semibold">
                <ShieldCheck className="w-2.5 h-2.5" /> KYC
              </span>
              <span className="w-7 h-7 rounded-full bg-white dark:bg-[#1C2020] border border-[#BDC9C6]/60 dark:border-[#3E4947] flex items-center justify-center text-[#181C1C] dark:text-[#E0E3E1]">
                <Bell className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          <div
            style={{ background: 'linear-gradient(135deg, #005C55 0%, #0F766E 65%, #003733 100%)' }}
            className="rounded-2xl p-3.5 text-white shadow-md flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-white/80 font-semibold">
                EataPay Main Balance
              </span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/15">
                XAF · CM
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold tracking-tight tabular-nums">245,000</span>
              <span className="text-xs font-semibold text-[#A3FAEF]">XAF</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <div className="rounded-xl bg-white/15 py-1.5 px-2 flex items-center justify-center gap-1 text-[10px] font-semibold">
                <ArrowDownLeft className="w-3 h-3 text-[#A3FAEF]" /> Deposit
              </div>
              <div className="rounded-xl bg-white/15 py-1.5 px-2 flex items-center justify-center gap-1 text-[10px] font-semibold">
                <Send className="w-3 h-3 text-[#A3FAEF]" /> Send
              </div>
              <div className="rounded-xl bg-white/15 py-1.5 px-2 flex items-center justify-center gap-1 text-[10px] font-semibold">
                <RefreshCw className="w-3 h-3 text-[#A3FAEF]" /> FX
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-[#181C1C] dark:text-[#E0E3E1]">Services</span>
              <span className="text-[10px] font-semibold text-[#005C55] dark:text-[#80D5CB]">All active</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Bus', Icon: Bus, tone: 'bg-[#C5E6E1] text-[#005C55]' },
                { label: 'eSIM', Icon: Globe, tone: 'bg-[#DCFCE7] text-[#14532D]' },
                { label: 'Gifts', Icon: Gift, tone: 'bg-[#FFDAD6] text-[#93000A]' },
                { label: 'Services', Icon: Wrench, tone: 'bg-[#FEF3C7] text-[#78350F]' },
              ].map(({ label, Icon, tone }) => (
                <div
                  key={label}
                  className="rounded-xl bg-white dark:bg-[#1C2020] border border-[#BDC9C6]/50 dark:border-[#3E4947] p-2 flex flex-col items-center gap-1"
                >
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${tone}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[10px] font-semibold text-[#181C1C] dark:text-[#E0E3E1]">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#1C2020] border border-[#BDC9C6]/60 dark:border-[#3E4947] p-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#005C55]/10 dark:bg-[#80D5CB]/15 text-[#005C55] dark:text-[#80D5CB] flex items-center justify-center">
                <Bus className="w-4 h-4" />
              </span>
              <div>
                <p className="text-[11px] font-bold text-[#181C1C] dark:text-[#E0E3E1]">Douala → Yaoundé</p>
                <p className="text-[10px] text-[#3E4947] dark:text-[#BDC9C6]">VIP Seat 4A · QR Ready</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#14532D] text-[9px] font-bold">
              Confirmed
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT PHONE: Wallet */}
      <div className="relative z-10 w-[285px] sm:w-[295px] rounded-[40px] border-[6px] border-[#181C1C] dark:border-[#3E4947] bg-[#F7FAF8] dark:bg-[#101414] shadow-2xl overflow-hidden sm:translate-y-5 transition-transform duration-300 hover:translate-y-3.5">
        <div className="mx-auto mt-2.5 h-5 w-24 rounded-full bg-[#181C1C] dark:bg-[#0B0F0E]" />
        <div className="p-4 flex flex-col gap-3.5 text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#005C55]/10 dark:bg-[#80D5CB]/15 text-[#005C55] dark:text-[#80D5CB] flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-[#181C1C] dark:text-[#E0E3E1]">EataPay Wallet</p>
                <p className="font-mono text-[9px] text-[#3E4947] dark:text-[#BDC9C6]">WLT-EL-8942CM</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#C5E6E1] text-[#003733] text-[9px] font-bold">
              <Sparkles className="w-2.5 h-2.5" /> Multi-FX
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-white dark:bg-[#1C2020] border border-[#BDC9C6]/60 dark:border-[#3E4947] p-2.5">
              <div className="flex items-center justify-between text-[10px] text-[#3E4947] dark:text-[#BDC9C6]">
                <span>USD Wallet</span>
                <span className="font-mono font-bold text-[#005C55] dark:text-[#80D5CB]">$</span>
              </div>
              <p className="mt-1 text-sm font-extrabold text-[#181C1C] dark:text-[#E0E3E1] tabular-nums">$398.50</p>
              <p className="text-[9px] text-[#15803D]">1 USD = 615 XAF</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#1C2020] border border-[#BDC9C6]/60 dark:border-[#3E4947] p-2.5">
              <div className="flex items-center justify-between text-[10px] text-[#3E4947] dark:text-[#BDC9C6]">
                <span>EUR Wallet</span>
                <span className="font-mono font-bold text-[#005C55] dark:text-[#80D5CB]">€</span>
              </div>
              <p className="mt-1 text-sm font-extrabold text-[#181C1C] dark:text-[#E0E3E1] tabular-nums">€210.00</p>
              <p className="text-[9px] text-[#15803D]">1 EUR = 655.9 XAF</p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F1F4F3] dark:bg-[#181C1C] border border-[#BDC9C6]/50 dark:border-[#3E4947] p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#005C55] dark:text-[#80D5CB]" />
              <div>
                <p className="text-[10px] font-bold text-[#181C1C] dark:text-[#E0E3E1]">MTN MoMo &amp; Orange Money</p>
                <p className="text-[9px] text-[#3E4947] dark:text-[#BDC9C6]">Instant Cash-In &amp; Cash-Out · +237</p>
              </div>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#005C55] dark:text-[#80D5CB]" />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#3E4947] dark:text-[#BDC9C6]">
              Recent Ledger
            </span>
            {[
              { title: 'MTN MoMo Deposit', sub: 'Cameroon · Instant', amt: '+50,000 XAF', pos: true },
              { title: 'Netflix Gift Card', sub: 'Digital Code · $25', amt: '-15,500 XAF', pos: false },
              { title: 'Transfer to Douala', sub: 'Biometric Verified', amt: '-18,500 XAF', pos: false },
            ].map((tx) => (
              <div
                key={tx.title}
                className="rounded-xl bg-white dark:bg-[#1C2020] border border-[#BDC9C6]/50 dark:border-[#3E4947] px-2.5 py-2 flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-[#181C1C] dark:text-[#E0E3E1]">{tx.title}</p>
                    <p className="text-[9px] text-[#3E4947] dark:text-[#BDC9C6]">{tx.sub}</p>
                  </div>
                </div>
                <span
                  className={`font-mono text-[10px] font-bold tabular-nums ${
                    tx.pos ? 'text-[#15803D]' : 'text-[#181C1C] dark:text-[#E0E3E1]'
                  }`}
                >
                  {tx.amt}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default HeroDualPhoneMockup;