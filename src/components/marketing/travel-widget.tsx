'use client';

import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpDown,
  Bus,
  CalendarDays,
  Clock,
  Loader2,
  MapPin,
  Plane,
  Search,
  UsersRound,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SectionHeading } from '@/components/marketing/section-heading';
import type { PublicTripItem } from '@/app/api/public/trips/route';

type Tab = 'flights' | 'buses';

function fieldClasses() {
  return cn(
    'flex min-h-[50px] w-full items-center gap-2 rounded-2xl border border-border bg-background px-3 py-2 text-sm',
    'focus-within:ring-2 focus-within:ring-brand focus-within:border-brand transition-shadow duration-200',
  );
}

export function TravelWidget() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [tab, setTab] = React.useState<Tab>('buses');
  const [from, setFrom] = React.useState('Douala');
  const [to, setTo] = React.useState('');
  const [date, setDate] = React.useState('');
  const [passengers, setPassengers] = React.useState(1);
  const [expanded, setExpanded] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [trips, setTrips] = React.useState<PublicTripItem[]>([]);

  const fields = [
    { icon: MapPin, label: t('travel_from'), value: from, ph: 'Douala', set: setFrom, swapable: true },
    { icon: MapPin, label: t('travel_to'), value: to, ph: t('travel_to_ph'), set: setTo, swapable: true },
  ];

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const tripLabel = React.useMemo(() => {
    const route = [from.trim(), to.trim()].filter(Boolean).join(' -> ');
    if (!route && !date) return t('tab_search');
    return [t('tab_search'), route, date].filter(Boolean).join(' - ');
  }, [date, from, t, to]);

  const fetchLiveTrips = React.useCallback(
    async (targetTab: Tab) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ mode: targetTab });
        if (from.trim()) params.set('from', from.trim());
        if (to.trim()) params.set('to', to.trim());
        if (date) params.set('date', date);
        const res = await fetch(`/api/public/trips?${params.toString()}`, { cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        setTrips(Array.isArray(json?.trips) ? json.trips : []);
      } catch {
        setTrips([]);
      } finally {
        setLoading(false);
      }
    },
    [from, to, date],
  );

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpanded(true);
    await fetchLiveTrips(tab);
  };

  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('sec_travel')}
          title={t('travel_h')}
          titleAccent={t('travel_h_accent')}
          sub={t('travel_sub')}
        />

        <div className="rounded-[2rem] border border-border/70 bg-surface p-3 shadow-pop sm:p-4">
          <div
            role="tablist"
            aria-label={t('sec_travel')}
            className="mb-3 grid w-full grid-cols-2 gap-1 rounded-2xl border border-border/60 bg-muted/40 p-1 sm:w-fit"
          >
            {(['buses', 'flights'] as const).map((id) => (
              <button
                key={id}
                role="tab"
                type="button"
                id={`travel-tab-${id}`}
                aria-selected={tab === id}
                aria-controls="travel-panel"
                onClick={() => {
                  setTab(id);
                  if (expanded) void fetchLiveTrips(id);
                }}
                className={cn(
                  'inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:px-5',
                  tab === id
                    ? 'bg-background text-foreground shadow-sm ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {id === 'flights' ? (
                  <Plane className="size-4 shrink-0 text-brand" aria-hidden="true" />
                ) : (
                  <Bus className="size-4 shrink-0 text-brand" aria-hidden="true" />
                )}
                <span className="truncate">{t(id === 'flights' ? 'tab_flights' : 'tab_buses')}</span>
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} role="tabpanel" id="travel-panel" aria-labelledby={`travel-tab-${tab}`}>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              {fields.map(({ icon: Icon, label, value, ph, set, swapable }) => (
                <div key={label} className={cn(fieldClasses(), 'col-span-2 sm:col-span-1')}>
                  <Icon className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`travel-${label}`} className="block truncate text-[10px] font-bold uppercase leading-tight tracking-widest text-muted-foreground">
                      {label}
                    </label>
                    <input
                      id={`travel-${label}`}
                      value={value}
                      placeholder={ph}
                      onChange={(e) => set(e.target.value)}
                      className="w-full bg-transparent text-sm font-semibold leading-tight text-foreground outline-none placeholder:text-muted-foreground/70"
                    />
                  </div>
                  {swapable && (
                    <button
                      type="button"
                      onClick={swap}
                      aria-label={t('travel_swap')}
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <ArrowUpDown className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}

              <div className={fieldClasses()}>
                <CalendarDays className="size-4 shrink-0 text-brand" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="travel-date" className="block truncate text-[10px] font-bold uppercase leading-tight tracking-widest text-muted-foreground">
                    {t('travel_date')}
                  </label>
                  <input
                    id="travel-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-sm font-semibold leading-tight text-foreground outline-none"
                  />
                </div>
              </div>

              <div className={fieldClasses()}>
                <UsersRound className="size-4 shrink-0 text-brand" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="travel-count" className="block truncate text-[10px] font-bold uppercase leading-tight tracking-widest text-muted-foreground">
                    {t('travel_count')}
                  </label>
                  <select
                    id="travel-count"
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    className="w-full min-w-0 cursor-pointer bg-transparent text-sm font-semibold leading-tight text-foreground outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? t('travel_person') : t('travel_people')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="col-span-2 h-14 rounded-2xl bg-brand-gradient text-base font-bold text-white shadow-glow-brand transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:col-span-4"
              >
                {loading ? <Loader2 className="mr-2 size-5 animate-spin" /> : <Search className="mr-2 size-5" aria-hidden="true" />}
                {tripLabel}
              </Button>
            </div>
          </form>

          {/* Inline Live Database Trip Results */}
          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 space-y-3 border-t border-border/70 pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                      {loading
                        ? `Searching live ${tab === 'buses' ? 'bus manifests' : 'flight schedules'}...`
                        : `Active ${tab === 'buses' ? 'Bus Trips' : 'Flights'} (${trips.length})`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setExpanded(false)}
                      className="text-xs font-bold text-primary hover:underline"
                    >
                      Collapse
                    </button>
                  </div>

                  {!loading && trips.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-background p-6 text-center">
                      <p className="text-sm font-bold text-foreground">
                        No scheduled {tab === 'buses' ? 'bus trips' : 'flights'} matched this route right now.
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Try clearing the destination or date filter to view all active departures in our system.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {trips.map((trip) => {
                        const totalXaf = trip.priceXaf * passengers;
                        const bookTarget =
                          tab === 'buses'
                            ? `/bus/${encodeURIComponent(trip.id)}/book?passengers=${passengers}`
                            : `/travel?tripId=${encodeURIComponent(trip.id)}&passengers=${passengers}`;
                        const continueHref = `/user/login?redirect=${encodeURIComponent(bookTarget)}`;

                        return (
                          <div
                            key={trip.id}
                            className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-background p-4 shadow-sm transition-colors hover:border-primary/40"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary">
                                  {tab === 'buses' ? <Bus className="size-3" /> : <Plane className="size-3" />}
                                  {trip.operator}
                                </span>
                                <p className="mt-2 text-base font-extrabold text-foreground">
                                  {trip.from} to {trip.to}
                                </p>
                                <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                                  <span className="inline-flex items-center gap-1 font-semibold">
                                    <Clock className="size-3" /> {trip.departure}
                                  </span>
                                  <span>-</span>
                                  <span>{trip.duration}</span>
                                  <span>-</span>
                                  <span>{trip.tier}</span>
                                </p>
                              </div>
                              <div className="text-right">
                                {trip.priceXaf > 0 && (
                                  <p className="text-lg font-black text-primary">
                                    XAF {totalXaf.toLocaleString()}
                                  </p>
                                )}
                                <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  {trip.seatsLeft} seats available
                                </p>
                              </div>
                            </div>

                            <Link
                              href={continueHref}
                              prefetch={false}
                              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition-opacity hover:opacity-95"
                            >
                              <span>Continue to Booking ({passengers} {passengers === 1 ? 'Seat' : 'Seats'})</span>
                              <ArrowRight className="size-3.5" />
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-xs font-semibold text-muted-foreground">
            {tab === 'flights' ? (
              <>
                <span className="rounded-full bg-brand-soft px-3 py-1.5 text-brand">{t('travel_note_1')}</span>
                <span className="rounded-full bg-success-soft px-3 py-1.5 text-success">{t('travel_note_2')}</span>
                <span className="rounded-full bg-info-soft px-3 py-1.5 text-info">{t('travel_note_3')}</span>
              </>
            ) : (
              <>
                <span className="rounded-full bg-brand-soft px-3 py-1.5 text-brand">{t('travel_note_4')}</span>
                <span className="rounded-full bg-success-soft px-3 py-1.5 text-success">{t('travel_note_5')}</span>
                <span className="rounded-full bg-info-soft px-3 py-1.5 text-info">{t('travel_note_6')}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default TravelWidget;