'use client';

/**
 * Promo & deals strip — horizontally swipeable promo-code cards with
 * 1-click copy. Additive: does not touch wallet fetchers, service grid,
 * or routing. Brand tokens + Poppins inherited; no new palette.
 */
import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { IconFlame, IconPromoTag } from '@/components/icons/superapp-icons';

export interface PromoDeal {
  id: string;
  tag: string;
  tagVariant?: 'default' | 'success' | 'accent';
  title: string;
  description: string;
  code: string;
  emojiOrIcon?: string;
  actionUrl?: string;
  isExternalAd?: boolean;
}

const DEALS: PromoDeal[] = [
  {
    id: 'bus50',
    tag: 'Promo 50%',
    tagVariant: 'default',
    title: 'VIP Bus Express Deal',
    description: 'Douala to Yaoundé Route',
    code: 'EATALYFT50',
    emojiOrIcon: '🚌',
    actionUrl: '/bus',
  },
  {
    id: 'momofree',
    tag: 'Zero Fees',
    tagVariant: 'success',
    title: 'Free MoMo Top Ups',
    description: 'MTN & Orange zero surcharge',
    code: 'MOMOFREE',
    emojiOrIcon: '📱',
    actionUrl: '/profile/wallet',
  },
  {
    id: 'kribi25',
    tag: 'Weekend Lux',
    tagVariant: 'accent',
    title: 'Kribi Beach Villas',
    description: 'Save 25,000 XAF on 2 nights',
    code: 'KRIBI25',
    emojiOrIcon: '🏖️',
    actionUrl: '/hotels',
  },
];

const TAG_STYLES: Record<NonNullable<PromoDeal['tagVariant']>, string> = {
  default: 'bg-brand text-brand-fg',
  success: 'bg-emerald-500 text-white',
  accent: 'bg-indigo-500 text-white',
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      // eslint-disable-next-line deprecation/deprecation
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function DealCard({ deal }: { deal: PromoDeal }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    const ok = await copyText(deal.code);
    setCopied(ok);
    toast({
      title: ok ? 'Promo code copied' : 'Copy failed',
      description: ok ? deal.code : 'Long-press the code to copy it manually.',
    });
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex min-w-[270px] max-w-[270px] snap-start items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-sm transition-colors hover:border-brand/40 sm:min-w-[300px] sm:max-w-[300px]">
      <div className="min-w-0 space-y-1">
        <span className={cn('inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase', TAG_STYLES[deal.tagVariant ?? 'default'])}>
          {deal.tag}
        </span>
        {deal.actionUrl ? (
          <Link href={deal.actionUrl} prefetch={false} className="block truncate text-sm font-bold text-foreground no-underline hover:text-brand">
            {deal.title}
          </Link>
        ) : (
          <p className="truncate text-sm font-bold text-foreground">{deal.title}</p>
        )}
        <p className="truncate text-xs text-muted-foreground">{deal.description}</p>
        <button
          type="button"
          onClick={onCopy}
          aria-live="polite"
          className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2 py-1 font-mono text-xs font-bold text-foreground transition-transform active:scale-95"
        >
          {copied ? <Check size={12} className="text-emerald-500" aria-hidden /> : <Copy size={12} aria-hidden />}
          {copied ? 'Copied!' : deal.code}
        </button>
      </div>
      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-2xl" aria-hidden>
        {deal.emojiOrIcon ?? <IconPromoTag size={24} className="text-brand" />}
      </span>
    </div>
  );
}

export function PromoDealsCarousel({ deals = DEALS }: { deals?: PromoDeal[] }) {
  if (deals.length === 0) return null;
  return (
    <section aria-label="Hot deals" className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <IconFlame size={14} className="text-brand" aria-hidden />
          Hot Deals
        </h3>
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-1 sm:mx-0 sm:px-1">
        {deals.map((d) => (
          <DealCard key={d.id} deal={d} />
        ))}
      </div>
    </section>
  );
}
