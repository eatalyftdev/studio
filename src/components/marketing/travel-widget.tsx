'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpDown, Bus, CalendarDays, MapPin, Plane, Search, UsersRound } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SectionHeading } from '@/components/marketing/section-heading';

type Tab = 'flights' | 'buses';

function fieldClasses() {
  return cn(
    'flex min-h-[50px] w-full items-center gap-2 rounded-2xl border border-border bg-background px-3 py-2 text-sm',
    'focus-within:ring-2 focus-within:ring-brand focus-within:border-brand transition-shadow duration-200',
  );
}

export function TravelWidget() {
  const { t } = useTranslation();
  const router = useRouter();
  const reduced = useReducedMotion();
  const [tab, setTab] = React.useState<Tab>('flights');
  const [from, setFrom] = React.useState('Douala');
  const [to, setTo] = React.useState('');
  const [date, setDate] = React.useState('');

  const fields = [
    { icon: MapPin, label: t('travel_from'), value: from, ph: 'Douala', set: setFrom, swapable: true },
    { icon: MapPin, label: t('travel_to'), value: to, ph: t('travel_to_ph'), set: setTo, swapable: true },
  ];

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  // The primary CTA has to describe the trip being searched, otherwise it is a
  // dead-end button that reads the same whatever the visitor typed.
  const tripLabel = React.useMemo(() => {
    const route = [from.trim(), to.trim()].filter(Boolean).join(' → ');
    if (!route && !date) return t('tab_search');
    return [t('tab_search'), route, date].filter(Boolean).join(' · ');
  }, [date, from, t, to]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Carry the selection so the destination page can act on it instead of
    // silently discarding what the visitor entered.
    const params = new URLSearchParams();
    if (from.trim()) params.set('from', from.trim());
    if (to.trim()) params.set('to', to.trim());
    if (date) params.set('date', date);
    const query = params.toString();
    router.push(`${tab === 'flights' ? '/travel' : '/bus'}${query ? `?${query}` : ''}`);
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
            {(['flights', 'buses'] as const).map((id) => (
              <button
                key={id}
                role="tab"
                type="button"
                id={`travel-tab-${id}`}
                aria-selected={tab === id}
                aria-controls="travel-panel"
                onClick={() => setTab(id)}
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
                    defaultValue={1}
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
                className="col-span-2 h-14 rounded-2xl bg-brand-gradient text-base font-bold shadow-glow-brand transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:col-span-4"
              >
                <Search className="mr-2 size-5" aria-hidden="true" />
                {tripLabel}
              </Button>
            </div>
          </form>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-xs font-semibold text-muted-foreground"
            >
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
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export default TravelWidget;