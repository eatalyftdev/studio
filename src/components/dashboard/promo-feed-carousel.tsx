'use client';

/**
 * Promo section — fed by GET /api/promotions/feed (authenticated, private
 * ~5min). Promo-code cards (copy + Apply deep link) and admin ad cards
 * ("Ad" label, impression/click beacons, no personal data). Empty feed →
 * the section hides (never sample data). Autoplay pauses on touch/hover;
 * disabled under prefers-reduced-motion.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { IconFlame, IconPromoTag } from '@/components/icons/superapp-icons';

export interface FeedPromo {
  kind: 'promo';
  id: string;
  tag: string;
  title: string;
  description: string;
  code: string;
  expiresAt: string | null;
  actionUrl: string | null;
  art: string;
}

export interface FeedAd {
  kind: 'ad';
  id: string;
  headline: string;
  body: string;
  cta: string;
  destination: string;
  art: string;
}

type FeedItem = FeedPromo | FeedAd;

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
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function track(id: string, kind: FeedItem['kind'], event: 'impression' | 'click') {
  try {
    const body = JSON.stringify({ id, kind, event });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/promotions/track', new Blob([body], { type: 'application/json' }));
      return;
    }
    fetch('/api/promotions/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch { /* best-effort */ }
}

function PromoCard({ item, onCopy }: { item: FeedPromo; onCopy: (code: string) => Promise<boolean> }) {
  const [copied, setCopied] = useState(false);
  const shown = useRef(false);
  useEffect(() => {
    if (!shown.current) {
      shown.current = true;
      track(item.id, 'promo', 'impression');
    }
  }, [item.id]);
  return (
    <div className="relative min-w-[270px] max-w-[270px] snap-start overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm sm:min-w-[300px] sm:max-w-[300px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.art} alt="" aria-hidden className="h-20 w-full object-cover" loading="lazy" />
      <div className="space-y-1 p-4">
        <span className="inline-block rounded-md bg-brand px-2 py-0.5 text-[10px] font-extrabold uppercase text-brand-fg">{item.tag}</span>
        <p className="truncate text-sm font-bold text-foreground">{item.title}</p>
        <p className="truncate text-xs text-muted-foreground">{item.description}</p>
        {item.expiresAt && (
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Until {new Date(item.expiresAt).toLocaleDateString()}
          </p>
        )}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={async () => {
              const ok = await onCopy(item.code);
              setCopied(ok);
              if (ok) window.setTimeout(() => setCopied(false), 2000);
            }}
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2 py-1 font-mono text-xs font-bold text-foreground transition-transform active:scale-95"
          >
            {copied ? <Check size={12} className="text-emerald-500" aria-hidden /> : <Copy size={12} aria-hidden />}
            {copied ? 'Copied!' : item.code}
          </button>
          {item.actionUrl && (
            <Link
              href={item.actionUrl}
              prefetch={false}
              onClick={() => track(item.id, 'promo', 'click')}
              className="rounded-lg bg-brand px-3 py-1 text-xs font-black uppercase tracking-widest text-brand-fg no-underline transition-transform active:scale-95"
            >
              Apply
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function AdCard({ item }: { item: FeedAd }) {
  const shown = useRef(false);
  useEffect(() => {
    if (!shown.current) {
      shown.current = true;
      track(item.id, 'ad', 'impression');
    }
  }, [item.id]);
  const internal = item.destination.startsWith('/');
  const body = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.art} alt="" aria-hidden className="h-20 w-full object-cover" loading="lazy" />
      <div className="space-y-1 p-4">
        <span className="inline-block rounded-md bg-secondary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">Ad</span>
        <p className="truncate text-sm font-bold text-foreground">{item.headline}</p>
        <p className="truncate text-xs text-muted-foreground">{item.body}</p>
        <span className="inline-block rounded-lg bg-secondary px-3 py-1 text-xs font-black uppercase tracking-widest text-foreground">{item.cta}</span>
      </div>
    </>
  );
  return (
    <div className="min-w-[270px] max-w-[270px] snap-start overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm sm:min-w-[300px] sm:max-w-[300px]">
      {internal ? (
        <Link href={item.destination} prefetch={false} onClick={() => track(item.id, 'ad', 'click')} className="block no-underline">
          {body}
        </Link>
      ) : (
        <a href={item.destination} target="_blank" rel="noopener sponsored" onClick={() => track(item.id, 'ad', 'click')} className="block no-underline">
          {body}
        </a>
      )}
    </div>
  );
}

export function PromoFeedCarousel() {
  const { toast } = useToast();
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const paused = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/promotions/feed', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j) return;
        setItems([...(j.promos ?? []), ...(j.ads ?? [])]);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onCopy = useCallback(
    async (code: string) => {
      const ok = await copyText(code);
      toast({ title: ok ? 'Promo code copied' : 'Copy failed', description: ok ? code : 'Long-press the code to copy it manually.' });
      return ok;
    },
    [toast],
  );

  useEffect(() => {
    if (!items || items.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => {
      if (paused.current) return;
      setIndex((i) => {
        const next = (i + 1) % (items?.length ?? 1);
        scroller.current?.scrollTo({ left: next * 312, behavior: 'smooth' });
        return next;
      });
    }, 5000);
    return () => window.clearInterval(t);
  }, [items]);

  if (!items || items.length === 0) return null;

  return (
    <section aria-label="Promotions" className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <IconFlame size={14} className="text-brand" aria-hidden />
          Promos & offers
        </h3>
        <div className="flex gap-1.5" aria-hidden>
          {items.map((it, i) => (
            <span key={it.id} className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-5 bg-brand' : 'w-1.5 bg-border')} />
          ))}
        </div>
      </div>
      <div
        ref={scroller}
        onTouchStart={() => { paused.current = true; }}
        onTouchEnd={() => { paused.current = false; }}
        onMouseEnter={() => { paused.current = true; }}
        onMouseLeave={() => { paused.current = false; }}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / 312));
        }}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-1 sm:mx-0 sm:px-1"
      >
        {items.map((it) =>
          it.kind === 'promo' ? <PromoCard key={it.id} item={it} onCopy={onCopy} /> : <AdCard key={it.id} item={it} />,
        )}
      </div>
      {items.every((it) => it.kind === 'ad') && (
        <p className="flex items-center gap-1 px-1 text-[10px] text-muted-foreground">
          <IconPromoTag size={12} aria-hidden /> Sponsored content
        </p>
      )}
    </section>
  );
}
