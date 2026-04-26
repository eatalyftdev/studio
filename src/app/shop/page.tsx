'use client';

import Link from 'next/link';
import { ShoppingBasket, ArrowLeft, Sparkles } from 'lucide-react';
import BottomNav from '@/components/bottom-nav';

export default function ShopPage() {
  return (
    <div className="min-h-screen bg-background pb-32">
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-xl border-b border-border/30" style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}>
        <div className="max-w-xl mx-auto w-full px-5 pt-3 pb-3 flex items-center justify-between">
          <Link href="/" aria-label="Back" className="size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="text-base font-black tracking-tight">Shop</h1>
          <span className="size-10" aria-hidden />
        </div>
      </header>

      <main className="max-w-xl mx-auto w-full px-5 pt-12 pb-12 flex flex-col items-center text-center gap-5">
        <div className="size-20 rounded-3xl bg-primary/10 text-primary flex items-center justify-center">
          <ShoppingBasket size={36} />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-black tracking-tighter">Coming Soon</h2>
          <p className="text-sm font-bold text-muted-foreground max-w-sm">
            EataLyft Shop is on its way. Browse essentials, supermarkets, and curated stores — all delivered with the speed you expect.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 text-amber-600 px-3 py-1.5">
          <Sparkles size={12} />
          <span className="text-[10px] font-black uppercase tracking-widest">In design</span>
        </div>
        <Link
          href="/"
          className="mt-4 h-12 px-8 rounded-2xl bg-foreground text-background text-sm font-black tracking-tight flex items-center justify-center active:scale-[0.99] transition-transform"
        >
          Back to Home
        </Link>
      </main>

      <BottomNav />
    </div>
  );
}
