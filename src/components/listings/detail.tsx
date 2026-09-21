'use client';

/**
 * PWA listing detail: gallery (swipe + lightbox), facts, ratings, realtor
 * contact (WhatsApp/Call, reveal-on-tap, Verified badge), inquiry, viewing
 * scheduler, report. Contact details gated server-side (/contact endpoint).
 */
import * as React from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';
import { useAuth } from '@/firebase';

interface Photo {
  url: string;
  caption?: string;
  alt?: string;
}

interface Detail {
  id: string;
  title: string;
  description: string;
  kind: string;
  price_minor: number;
  currency: string;
  city_name: string;
  country_code: string;
  neighborhood: string;
  amenities: string[];
  photos: Photo[];
  views: number;
  rating_avg?: number;
  rating_count?: number;
}

interface Contact {
  phone: string;
  whatsappUrl: string;
  callUrl: string;
  verified: boolean;
}

interface Rating {
  rated: boolean;
  avg?: number;
  count?: number;
  breakdown?: Record<string, number>;
  items?: Array<{ id: string; stars: number; comment: string; created_at: string }>;
}

export function ListingDetail({ id }: { id: string }) {
  const { language } = useTranslation();
  const { formatXaf } = useCurrency();
  const auth = useAuth();
  const [item, setItem] = React.useState<Detail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [msg, setMsg] = React.useState('');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [photo, setPhoto] = React.useState(0);
  const [lightbox, setLightbox] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [contact, setContact] = React.useState<Contact | null>(null);
  const [contactBusy, setContactBusy] = React.useState(false);
  const [rating, setRating] = React.useState<Rating | null>(null);
  const [slot, setSlot] = React.useState('');
  const touchX = React.useRef<number | null>(null);

  const priceOriginal = (): string => {
    if (!item) return '';
    if (item.currency === 'XAF') return formatXaf(item.price_minor);
    const dec = item.currency === 'XOF' ? 0 : 2;
    const major = item.price_minor / 10 ** dec;
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: item.currency }).format(major);
    } catch {
      return `${major.toLocaleString()} ${item.currency}`;
    }
  };
  const locale = language === 'fr' ? 'fr-CM' : 'en-CM';

  React.useEffect(() => {
    fetch(`/api/listings/${id}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setItem(j.item))
      .catch(() => {})
      .finally(() => setLoading(false));
    fetch(`/api/listings/${id}/reviews`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setRating(j))
      .catch(() => {});
  }, [id]);

  const authed = async (path: string, body: unknown, method = 'POST') => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) throw new Error('Sign in to continue.');
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.message || j.error || 'Request failed.');
    return j;
  };

  const revealContact = async (channel: 'whatsapp' | 'call' | 'reveal') => {
    setContactBusy(true);
    try {
      const j = await authed(`/api/listings/${id}/contact`, { channel });
      setContact(j as Contact);
      if (channel !== 'reveal' && (j as Contact).whatsappUrl && channel === 'whatsapp') {
        window.open((j as Contact).whatsappUrl, '_blank', 'noopener');
      }
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Contact unavailable.');
    } finally {
      setContactBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10" aria-busy="true" aria-label="Loading">
        <div className="h-72 animate-pulse rounded-3xl bg-muted" />
        <div className="mt-4 h-6 w-2/3 animate-pulse rounded bg-muted" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center">
        <p className="text-muted-foreground">Listing not found or no longer live.</p>
        <Link href="/listings" className="mt-2 inline-block font-semibold text-brand hover:underline">Back to browse</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/listings" className="text-sm font-semibold text-muted-foreground hover:text-foreground">← Browse</Link>

      {/* Gallery: swipe + lightbox */}
      <div className="mt-3 overflow-hidden rounded-3xl border border-border bg-card">
        <button
          type="button"
          aria-label="Open fullscreen gallery"
          onClick={() => { setZoom(1); setLightbox(true); }}
          className="block w-full"
          onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
            if (Math.abs(dx) > 40 && item.photos.length > 1) {
              setPhoto((p) => (p + (dx < 0 ? 1 : -1) + item.photos.length) % item.photos.length);
            }
            touchX.current = null;
          }}
        >
          {item.photos[photo] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.photos[photo].url} alt={item.photos[photo].alt || item.title} className="aspect-[16/9] w-full object-cover" />
          ) : (
            <div className="flex aspect-[16/9] items-center justify-center bg-muted text-6xl" aria-hidden="true">🏠</div>
          )}
        </button>
        {item.photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto p-3">
            {item.photos.map((p, i) => (
              <button key={i} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}${p.caption ? ` — ${p.caption}` : ''}`}
                className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${i === photo ? 'border-brand' : 'border-transparent'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {lightbox && item.photos[photo] && (
        <div role="dialog" aria-modal="true" aria-label="Photo viewer"
          className="fixed inset-0 z-[100] flex flex-col bg-black/95 p-4"
          onClick={() => setLightbox(false)}>
          <div className="flex items-center justify-between text-white">
            <span className="text-sm">{photo + 1} / {item.photos.length}</span>
            <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
              <button aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className="flex size-11 items-center justify-center rounded-full bg-white/10 text-xl">−</button>
              <button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} className="flex size-11 items-center justify-center rounded-full bg-white/10 text-xl">+</button>
              <button aria-label="Close" onClick={() => setLightbox(false)} className="flex size-11 items-center justify-center rounded-full bg-white/10">✕</button>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.photos[photo].url} alt={item.photos[photo].alt || item.title}
              style={{ transform: `scale(${zoom})`, touchAction: zoom > 1 ? 'pan-x pan-y' : 'auto' }}
              className="max-h-full max-w-full object-contain" />
          </div>
          <div className="flex justify-between" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { setZoom(1); setPhoto((p) => (p - 1 + item.photos.length) % item.photos.length); }} className="flex h-11 items-center rounded-xl bg-white/10 px-5 text-white">← Prev</button>
            <button onClick={() => { setZoom(1); setPhoto((p) => (p + 1) % item.photos.length); }} className="flex h-11 items-center rounded-xl bg-white/10 px-5 text-white">Next →</button>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">{item.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{item.kind} · {item.city_name} {item.neighborhood} · 👁 {item.views}</p>
          {(item.rating_count ?? 0) > 0 && (
            <p className="mt-1 text-sm font-bold" aria-label={`Rated ${(item.rating_avg ?? 0).toFixed(1)} out of 5 from ${item.rating_count} reviews`}>
              ⭐ {(item.rating_avg ?? 0).toFixed(1)} <span className="font-normal text-muted-foreground">({item.rating_count})</span>
            </p>
          )}
        </div>
        <p className="text-2xl font-black text-brand">{priceOriginal()}</p>
      </div>

      {item.description && <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">{item.description}</p>}
      {item.amenities.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {item.amenities.map((a) => (
            <span key={a} className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{a}</span>
          ))}
        </div>
      )}

      {/* Ratings (approved only, hidden until ≥1) */}
      {rating?.rated && (
        <div className="mt-6 rounded-2xl border border-border p-5">
          <h2 className="font-bold">⭐ {rating.avg?.toFixed(1)} · {rating.count} review{(rating.count ?? 0) > 1 ? 's' : ''}</h2>
          <div className="mt-2 space-y-1">
            {[5, 4, 3, 2, 1].map((s) => (
              <div key={s} className="flex items-center gap-2 text-xs">
                <span className="w-6">{s}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-brand" style={{ width: `${((rating.breakdown?.[String(s)] ?? 0) / Math.max(rating.count ?? 1, 1)) * 100}%` }} />
                </div>
                <span className="w-6 text-right text-muted-foreground">{rating.breakdown?.[String(s)] ?? 0}</span>
              </div>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {(rating.items ?? []).slice(0, 5).map((r) => (
              <li key={r.id} className="rounded-xl bg-muted/50 p-3 text-sm">
                <p className="font-bold">{'★'.repeat(r.stars)}<span className="text-muted-foreground">{'★'.repeat(5 - r.stars)}</span></p>
                {r.comment && <p className="mt-1">{r.comment}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Reviews unlock after a completed viewing. Fake reviews are moderated.</p>
        </div>
      )}

      {/* Realtor contact: reveal-on-tap + Verified */}
      <div className="mt-6 rounded-2xl border border-border p-5">
        <h2 className="flex items-center gap-2 font-bold">
          Contact realtor
          {contact?.verified && (
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-600">✓ Verified</span>
          )}
        </h2>
        {!contact ? (
          <>
            <p className="mt-1 text-xs text-muted-foreground">Full number reveals on tap. WhatsApp opens with a prefilled message.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => revealContact('whatsapp')} disabled={contactBusy}
                className="inline-flex h-11 items-center rounded-xl bg-[#25D366] px-5 text-sm font-bold text-white disabled:opacity-50">
                💬 WhatsApp
              </button>
              <button onClick={() => revealContact('call')} disabled={contactBusy}
                className="inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg disabled:opacity-50">
                📞 Call
              </button>
            </div>
          </>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="text-lg font-black tracking-wide" aria-label="Realtor phone number">{contact.phone}</p>
            <div className="flex flex-wrap gap-2">
              <a href={contact.whatsappUrl} target="_blank" rel="noopener" className="inline-flex h-11 items-center rounded-xl bg-[#25D366] px-5 text-sm font-bold text-white">💬 Open WhatsApp</a>
              <a href={contact.callUrl} className="inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg">📞 Call now</a>
            </div>
          </div>
        )}
      </div>

      {/* Inquiry */}
      <div className="mt-6 rounded-2xl border border-border p-5">
        <h2 className="font-bold">Send inquiry</h2>
        <textarea
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Hello, I'm interested…"
          aria-label="Inquiry message"
          className="mt-3 w-full rounded-xl border border-border bg-background p-3 text-sm"
        />
        <button
          onClick={() => {
            setNotice(null);
            authed(`/api/listings/${id}/inquire`, { message: msg })
              .then(() => {
                setNotice('Inquiry sent! The realtor was notified.');
                setMsg('');
              })
              .catch((e: Error) => setNotice(e.message));
          }}
          disabled={!msg.trim()}
          className="mt-2 inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg disabled:opacity-50"
        >
          Send inquiry
        </button>
        {notice && <p className="mt-2 text-sm">{notice}</p>}
      </div>

      {/* Viewing scheduler */}
      <div className="mt-6 rounded-2xl border border-border p-5">
        <h2 className="font-bold">Schedule a viewing</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            aria-label="Viewing date and time"
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
          />
          <button
            onClick={() => {
              setNotice(null);
              const iso = slot ? new Date(slot).toISOString() : '';
              authed(`/api/listings/${id}/viewings`, { scheduled_at: iso })
                .then(() => {
                  setNotice('Viewing requested! The realtor will confirm.');
                  setSlot('');
                })
                .catch((e: Error) => setNotice(e.message));
            }}
            disabled={!slot}
            className="inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg disabled:opacity-50"
          >
            Request viewing
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Prices in your currency are approximate; the listing currency ({item.currency}) is authoritative.
        </p>
        <button
          onClick={() => {
            const reason = window.prompt('Report this listing — reason?');
            if (!reason) return;
            authed(`/api/listings/${id}/report`, { reason: reason.slice(0, 80) })
              .then(() => setNotice('Report submitted. Moderators will review.'))
              .catch((e: Error) => setNotice(e.message));
          }}
          className="text-xs font-semibold text-muted-foreground underline hover:text-foreground"
        >
          Report
        </button>
      </div>
    </div>
  );
}

export default ListingDetail;
