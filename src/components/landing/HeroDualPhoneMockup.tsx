'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  BusFront,
  Gift,
  Plane,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

export default function HeroDualPhoneMockup() {
  return (
    <div
      role="img"
      aria-label="EataLyft mobile app preview showing a digital wallet and everyday services"
      className="relative mx-auto flex h-[470px] w-full max-w-[520px] items-center justify-center sm:h-[520px]"
    >
      <div className="absolute left-[4%] top-8 z-10 w-[ min(66%, 270px)] -rotate-[8deg] rounded-[2.6rem] border-[7px] border-[#202525] bg-[#202525] p-1.5 shadow-[0_28px_70px_rgba(0,0,0,0.28)] sm:left-[8%] sm:top-7">
        <div className="overflow-hidden rounded-[2rem] bg-[#F7F8F7] text-[#181C1C]">
          <div className="flex items-center justify-between px-5 pb-3 pt-4 text-[9px] font-bold">
            <span>9:41</span>
            <span>● ● ●</span>
          </div>
          <div className="bg-gradient-to-br from-[#BA1A1A] via-[#D52B2B] to-[#7F1010] px-4 pb-5 pt-3 text-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wide">EataLyft</span>
              <span className="rounded-full bg-white/15 p-1.5"><Wallet className="size-3.5" /></span>
            </div>
            <p className="mt-5 text-[10px] text-white/75">Total balance</p>
            <p className="mt-1 text-[25px] font-bold tracking-tight">125,500 <span className="text-[11px] font-semibold">XAF</span></p>
            <div className="mt-4 flex gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 text-[9px] font-bold text-[#BA1A1A]"><ArrowDownLeft className="size-3" /> Add money</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/35 px-3 py-2 text-[9px] font-semibold text-white"><ArrowUpRight className="size-3" /> Send</span>
            </div>
          </div>
          <div className="px-3 pb-4 pt-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-bold">Quick actions</span>
              <span className="text-[9px] font-semibold text-[#BA1A1A]">See all</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { icon: Send, label: 'Send', tone: 'bg-[#FCE8E7] text-[#BA1A1A]' },
                { icon: BusFront, label: 'Bus', tone: 'bg-[#E7EFFB] text-[#315B9A]' },
                { icon: Gift, label: 'Gifts', tone: 'bg-[#F3EAF8] text-[#80509A]' },
                { icon: Plane, label: 'Travel', tone: 'bg-[#E5F2EA] text-[#267448]' },
              ].map(({ icon: Icon, label, tone }) => (
                <div key={label} className="flex flex-col items-center gap-1.5">
                  <span className={`flex size-9 items-center justify-center rounded-xl ${tone}`}><Icon className="size-4" /></span>
                  <span className="text-[8px] font-medium text-[#3E4947]">{label}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-[11px] font-bold">Recent activity</span>
              <span className="text-[9px] text-[#687370]">View all</span>
            </div>
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-[#FCE8E7] text-[#BA1A1A]"><BusFront className="size-3.5" /></span>
                <span className="flex-1 text-[9px] font-semibold">Bus ticket</span>
                <span className="text-[9px] font-bold">-4,200</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-[#E5F2EA] text-[#267448]"><ArrowDownLeft className="size-3.5" /></span>
                <span className="flex-1 text-[9px] font-semibold">Wallet top-up</span>
                <span className="text-[9px] font-bold text-[#267448]">+25,000</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute right-[2%] top-16 z-20 w-[min(59%,235px)] rotate-[8deg] rounded-[2.5rem] border-[7px] border-[#202525] bg-[#202525] p-1.5 shadow-[0_28px_70px_rgba(0,0,0,0.25)] sm:right-[5%] sm:top-14">
        <div className="overflow-hidden rounded-[1.95rem] bg-white text-[#181C1C]">
          <div className="flex items-center justify-between px-4 pb-3 pt-4 text-[9px] font-bold">
            <span>9:41</span>
            <span>● ● ●</span>
          </div>
          <div className="px-3 pb-4 pt-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[9px] text-[#687370]">Welcome back</p>
                <p className="text-[15px] font-bold">What do you need?</p>
              </div>
              <span className="flex size-8 items-center justify-center rounded-full bg-[#FCE8E7] text-[#BA1A1A]"><Wallet className="size-4" /></span>
            </div>
            <div className="mt-4 rounded-2xl bg-[#F7F8F7] p-3">
              <p className="text-[9px] font-semibold text-[#687370]">Explore EataLyft</p>
              <p className="mt-1 text-[13px] font-bold leading-snug">Everything you need, in one place.</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#E2E7E5]"><div className="h-full w-2/3 rounded-full bg-[#BA1A1A]" /></div>
            </div>
            <p className="mb-2 mt-5 text-[11px] font-bold">Popular services</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { icon: BusFront, title: 'Bus booking', sub: 'Travel with ease', tone: 'bg-[#E7EFFB] text-[#315B9A]' },
                { icon: Plane, title: 'eSIM & travel', sub: 'Stay connected', tone: 'bg-[#E5F2EA] text-[#267448]' },
                { icon: Gift, title: 'Gift cards', sub: 'Send a gift', tone: 'bg-[#F3EAF8] text-[#80509A]' },
                { icon: Send, title: 'Transfers', sub: 'Move money', tone: 'bg-[#FCE8E7] text-[#BA1A1A]' },
              ].map(({ icon: Icon, title, sub, tone }) => (
                <div key={title} className="rounded-xl border border-[#E8ECEA] p-2.5">
                  <span className={`mb-3 flex size-8 items-center justify-center rounded-xl ${tone}`}><Icon className="size-4" /></span>
                  <p className="text-[9px] font-bold">{title}</p>
                  <p className="mt-0.5 text-[8px] text-[#687370]">{sub}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#F7F8F7] p-2.5">
              <ShieldCheck className="size-4 shrink-0 text-[#267448]" />
              <span className="text-[8px] font-medium text-[#3E4947]">Secure payments, protected by EataLyft</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
