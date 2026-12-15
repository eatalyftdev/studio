'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Gamepad2, Gift, Receipt, Smartphone } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/firebase';

/**
 * Live Boxo services row for the web services hub. Loads launchable services
 * from `GET /api/boxo/services` (server registry — env + Firestore
 * `boxo_services`) and links each card into the `/boxo/{appId}` host, which
 * performs `POST /api/boxo/connect` before opening the mini-app.
 */

interface BoxoServiceItem {
  category: string;
  appId: string;
  label: string;
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  esim: Smartphone,
  giftcards: Gift,
  games: Gamepad2,
  billpay: Receipt,
};

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  esim: 'Instant QR eSIM activation for 150+ destinations',
  giftcards: 'Amazon, Apple, Steam, Netflix & PlayStation vouchers',
  games: 'PUBG UC, Free Fire Diamonds, Roblox & EA FC Points',
  billpay: 'Pay utilities, TV and telecom bills in XAF',
};

export function BoxoServicesSection() {
  const auth = useAuth();
  const [services, setServices] = useState<BoxoServiceItem[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        if (!cancelled) setSignedOut(true);
        return;
      }
      try {
        const res = await fetch('/api/boxo/services', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const body = (await res.json().catch(() => null)) as { services?: BoxoServiceItem[] } | null;
        if (!cancelled) setServices(body?.services ?? []);
      } catch {
        if (!cancelled) setServices([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth]);

  if (signedOut || !services || services.length === 0) return null;

  return (
    <section className="border-t border-border/60 px-4 py-16 md:px-8 md:py-20">
      <div className="mx-auto max-w-7xl">
        <p className="text-[11px] font-black uppercase tracking-[0.28em] text-primary">Boxo Super-App</p>
        <h2 className="mt-3 text-3xl font-black uppercase tracking-tight md:text-4xl">Digital services, paid in XAF</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((svc) => {
            const Icon = CATEGORY_ICONS[svc.category] ?? Smartphone;
            return (
              <Link
                key={`${svc.category}-${svc.appId}`}
                href={`/boxo/${encodeURIComponent(svc.appId)}`}
                className="group rounded-2xl border border-border bg-card p-6 transition hover:border-primary/50"
              >
                <span className="inline-flex rounded-xl bg-primary/10 p-3 text-primary">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <span className="mt-4 flex items-center justify-between text-lg font-bold">
                  {svc.label}
                  <ArrowUpRight className="h-5 w-5 text-muted-foreground transition group-hover:text-primary" aria-hidden />
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {CATEGORY_DESCRIPTIONS[svc.category] ?? 'Powered by Boxo'}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
