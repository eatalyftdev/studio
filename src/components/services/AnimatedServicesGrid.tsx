'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Baby,
  BedDouble,
  Bus,
  Gamepad2,
  Gift,
  Home,
  Send,
  Smartphone,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { ServiceConfig } from '@/lib/services-config';
import { SERVICE_CONTENT } from '@/lib/service-content';

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  Bus,
  Wrench,
  Baby,
  Hotel: BedDouble,
  Wallet,
  Gamepad2,
  Send,
  Smartphone,
  Gift,
  Home,
};

function isDirectImageUrl(url?: string): boolean {
  if (!url) return false;
  return /\.(png|jpe?g|webp|gif|svg|avif)(\?.*)?$/i.test(url) || url.startsWith('/') || url.includes('firebasestorage') || url.includes('unsplash.com');
}

export function AnimatedServicesGrid({ services }: { services: ServiceConfig[] }) {
  const reduced = useReducedMotion();
  const [remoteMedia, setRemoteMedia] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/public/service-media', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.media) setRemoteMedia(d.media);
      })
      .catch(() => {});
  }, []);

  if (services.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        Services are being updated. Please check back soon.
      </p>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {services.map((service, index) => {
        const Icon = ICONS[service.icon] ?? Bus;
        const marketingHref = `/services/${service.marketingSlug}`;
        const configuredUrl = remoteMedia[service.slug] || SERVICE_CONTENT[service.slug]?.heroImage;
        const canRenderImg = isDirectImageUrl(configuredUrl);
        const fromLeft = index % 2 === 0;

        return (
          <motion.div
            key={service.slug}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: fromLeft ? -44 : 44, y: 12 }}
            whileInView={{ opacity: 1, x: 0, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.25), ease: 'easeOut' }}
          >
            <Link
              href={marketingHref}
              className="group flex h-full min-w-0 flex-col overflow-hidden rounded-[2rem] border border-border/60 bg-card shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl active:scale-[0.99]"
            >
              <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-primary/15 via-secondary to-primary/5">
                {canRenderImg && configuredUrl ? (
                  <img
                    src={configuredUrl}
                    alt={service.name}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-primary">
                    <motion.div
                      animate={reduced ? undefined : { y: [0, -5, 0] }}
                      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay: index * 0.2 }}
                    >
                      <Icon className="size-14 transition-transform duration-500 group-hover:scale-110" />
                    </motion.div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 to-transparent" />
                <span className="absolute bottom-3.5 left-4 rounded-full border border-white/20 bg-black/35 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-white backdrop-blur">
                  {service.slug === 'wallet'
                    ? 'EatPay Core'
                    : service.slug === 'games'
                      ? 'Boxo Mini-Apps'
                      : 'EataLyft Service'}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <h2 className="text-lg font-black uppercase leading-tight tracking-tight text-foreground">
                  {service.name}
                </h2>
                <p className="mt-2 text-xs font-medium leading-relaxed text-muted-foreground transition-colors group-hover:text-foreground">
                  {service.shortDescription}
                </p>
                <span className="mt-5 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary">
                  How it works
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          </motion.div>
        );
      })}
    </div>
  );
}