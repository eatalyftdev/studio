'use client';

import * as React from 'react';
import { ArrowRight, CheckCircle2, Gift, Search, ShieldCheck, Sparkles, Zap, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';
import {
  GIFT_CARD_CATEGORIES,
  type GiftCardCategory,
  type GiftCardProduct,
} from '@/lib/catalog/gift-cards-data';
import { useGiftCards } from '@/hooks/use-gift-cards';

const xaf = (n: number) => `${Math.round(n).toLocaleString('en-US')} XAF`;

const BRAND_LOGOS: Record<string, string> = {
  netflix: 'netflix',
  spotify: 'spotify',
  steam: 'steam',
  playstation: 'playstation',
  xbox: 'xbox',
  apple: 'apple',
  googleplay: 'googleplay',
  amazon: 'amazon',
  uber: 'uber',
  airbnb: 'airbnb',
};


const steps = [
  { icon: Search, title: 'gc_step1_title', desc: 'gc_step1_desc' },
  { icon: Gift, title: 'gc_step2_title', desc: 'gc_step2_desc' },
  { icon: Zap, title: 'gc_step3_title', desc: 'gc_step3_desc' },
] as const;

const guarantees = [
  { icon: Zap, text: 'gc_sec_1' },
  { icon: ShieldCheck, text: 'gc_sec_2' },
  { icon: CheckCircle2, text: 'gc_sec_3' },
] as const;

function GiftCardTile({ product, amount, onAmount, onBuy }: {
  product: GiftCardProduct;
  amount: number;
  onAmount: (n: number) => void;
  onBuy: () => void;
}) {
  const { t } = useTranslation();
  const safeAmount = product.denominations.includes(amount) ? amount : product.denominations[0];

  return (
    <div className="group flex flex-col rounded-3xl border border-border/70 bg-background p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-card">
      <div
        className={cn(
          'relative flex h-28 items-end overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white',
          product.gradient,
        )}
      >
        <div aria-hidden="true" className="absolute -right-8 -top-10 size-32 rounded-full bg-white/15 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/95 p-2 shadow-lg">
            {BRAND_LOGOS[product.id] ? (
              <img
                src={`https://cdn.simpleicons.org/${BRAND_LOGOS[product.id]}/111827`}
                alt=""
                width={32}
                height={32}
                loading="lazy"
                className="max-h-8 max-w-8 object-contain"
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <span className="text-lg font-black text-slate-900">{product.brand.charAt(0)}</span>
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold tracking-tight">{product.brand}</p>
            <p className="text-[11px] font-semibold text-white/80">{product.category}</p>
          </div>
        </div>
        {product.popular && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/15 px-2 py-0.5 text-[10px] font-bold ring-1 ring-white/25">
            <Sparkles className="size-3" aria-hidden="true" />
            {t('esim_badge_popular')}
          </span>
        )}
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{product.blurb}</p>

      <div className="mt-4 border-t border-border/60 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">{t('gc_denominations')}</span>
          <span className="text-xs font-bold text-brand">{t('gc_from')} {xaf(Math.min(...product.denominations))}</span>
        </div>
        <div className="mt-2.5 flex gap-2">
          <select
            value={safeAmount}
            onChange={(e) => onAmount(Number(e.target.value))}
            aria-label={`${product.brand} ${t('gc_denominations')}`}
            className="h-11 min-w-0 flex-1 cursor-pointer rounded-2xl border border-border bg-muted/30 px-3 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {product.denominations.map((d) => (
              <option key={d} value={d}>
                {xaf(d)}
              </option>
            ))}
          </select>
          <Button onClick={onBuy} className="h-11 shrink-0 rounded-2xl px-4 text-sm font-semibold shadow-card">
            {t('gc_buy')}
            <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function GiftCardsCatalog() {
  const { t } = useTranslation();
  const { products: liveProducts, source } = useGiftCards();
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState<(typeof GIFT_CARD_CATEGORIES)[number]>('All');
  const [amounts, setAmounts] = React.useState<Record<string, number>>({});
  const [selected, setSelected] = React.useState<GiftCardProduct | null>(null);

  const products = liveProducts.filter((p) => {
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || p.brand.toLowerCase().includes(q);
    const matchesCategory = category === 'All' || p.category === category;
    return matchesQuery && matchesCategory;
  });

  const setAmount = (id: string) => (n: number) => setAmounts((prev) => ({ ...prev, [id]: n }));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      {source === 'fallback' && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm font-semibold text-amber-800 dark:text-amber-200">
          {t('gc_demo_note')} — {t('gc_demo_desc')}
        </div>
      )}

      <div className="mt-10 max-w-3xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand">
          <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
          {t('gc_eyebrow')}
        </p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {t('gc_h')} <span className="text-gradient-brand">{t('gc_h_accent')}</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('gc_sub')}
        </p>
      </div>

      <div className="sticky top-16 z-30 mt-10 rounded-3xl border border-border/70 bg-background/90 p-3 shadow-card backdrop-blur-xl">
        <div className="flex h-11 items-center gap-2 rounded-2xl border border-border bg-muted/30 px-3.5">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('gc_search_ph')}
            aria-label={t('gc_search_ph')}
            className="w-full bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {GIFT_CARD_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={cn(
                'inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                category === cat
                  ? 'bg-brand text-brand-fg shadow-card'
                  : 'bg-muted/40 text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`gc_cat_${cat.toLowerCase()}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => (
          <GiftCardTile
            key={product.id}
            product={product}
            amount={amounts[product.id] ?? product.denominations[0]}
            onAmount={setAmount(product.id)}
            onBuy={() => setSelected(product)}
          />
        ))}
      </div>

      {products.length === 0 && (
        <p className="mt-10 text-center text-sm text-muted-foreground">{t('gc_none')}</p>
      )}

      <div className="mt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand">
            {t('gc_how_eyebrow')}
          </p>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t('gc_how_h')}
          </h2>
          <p className="mt-3 text-base text-muted-foreground">{t('gc_how_sub')}</p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, desc }, i) => (
            <div
              key={title}
              className="flex flex-col items-center gap-4 rounded-[1.75rem] border border-border/60 bg-surface p-8 text-center"
            >
              <span className="relative inline-flex size-16 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <Icon className="size-6" aria-hidden="true" />
                <span className="absolute -right-1.5 -top-1.5 inline-flex size-6 items-center justify-center rounded-lg bg-brand-gradient text-[10px] font-extrabold text-white">
                  {i + 1}
                </span>
              </span>
              <div>
                <p className="text-base font-bold text-foreground">{t(title)}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t(desc)}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {guarantees.map(({ icon: Icon, text }) => (
            <span
              key={text}
              className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-background px-4 py-2.5 text-sm font-semibold text-foreground"
            >
              <Icon className="size-4 text-brand" aria-hidden="true" />
              {t(text)}
            </span>
          ))}
        </div>
      </div>

      {selected && (
        <div className="fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-border bg-background/95 p-4 shadow-pop backdrop-blur-xl">
          <span className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-extrabold text-white', selected.gradient)}>
            {selected.brand.charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-foreground">
              {selected.brand} · {xaf(amounts[selected.id] ?? selected.denominations[0])}
            </p>
            <p className="text-xs text-muted-foreground">{t('gc_demo_picked')}</p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-semibold">
            {t('gc_buy')}
          </Button>
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label={t('esim_close')}
            className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default GiftCardsCatalog;