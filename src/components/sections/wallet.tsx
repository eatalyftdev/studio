'use client';

import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, CreditCard, ShieldCheck, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function WalletSection() {
  return (
    <section id="wallet" className="overflow-hidden bg-secondary/60 py-16 sm:py-20 lg:py-28">
      <div className="container mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 md:grid-cols-2 md:gap-14 lg:px-8">
        <div className="max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            <ShieldCheck className="size-3.5" /> Secure everyday payments
          </p>
          <h2 className="mt-5 text-3xl font-black tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            Etherpay <span className="text-primary">Wallet</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            One wallet for your EataLyft services. Keep track of your available balance, payments and activity in one clear place.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {[
              { icon: CreditCard, title: 'Flexible payments', detail: 'Pay for supported services from one place.' },
              { icon: ShieldCheck, title: 'Clear activity', detail: 'Review transactions and payment status.' },
            ].map(({ icon: Icon, title, detail }) => (
              <div key={title} className="flex gap-3 rounded-2xl border border-border/60 bg-background/80 p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <span>
                  <strong className="block text-sm font-bold text-foreground">{title}</strong>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{detail}</span>
                </span>
              </div>
            ))}
          </div>
          <Button asChild size="lg" className="mt-8 h-12 rounded-xl px-6">
            <Link href="/payments">Explore Etherpay <ArrowUpRight className="ml-2 size-4" /></Link>
          </Button>
        </div>

        <div className="mx-auto w-full max-w-md">
          <div className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-slate-950 via-slate-900 to-primary/80 p-5 text-white shadow-2xl sm:p-7">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-primary/40 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 size-56 rounded-full bg-white/10 blur-3xl" />
            <div className="relative flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                  <Wallet className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-extrabold tracking-wide">Etherpay</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60">EataLyft wallet</span>
                </span>
              </div>
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider">XAF</span>
            </div>
            <div className="relative mt-9 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/65">Your available balance</p>
              <p className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">•••••• XAF</p>
              <p className="mt-2 text-xs text-white/60">Your live balance is shown securely after sign-in.</p>
            </div>
            <div className="relative mt-5 grid grid-cols-3 gap-2">
              {[
                { icon: ArrowDownLeft, label: 'Add money' },
                { icon: ArrowUpRight, label: 'Send' },
                { icon: CreditCard, label: 'Pay' },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-2 py-3 text-center">
                  <Icon className="size-5" />
                  <span className="text-[10px] font-bold">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
