import Image from 'next/image';
import {
  Bus,
  Car,
  ChevronRight,
  Package,
  Smartphone,
  UtensilsCrossed,
} from 'lucide-react';
import { MagneticButton } from './magnetic-button';

/* ── Services — asymmetric zig-zag rows (no 3-column card rows) ─────────── */

const SERVICES = [
  {
    icon: Car,
    title: 'Rides',
    body: 'Hail a car or moto in seconds. Transparent fares computed per kilometre, live driver tracking, and MTN / Orange mobile-money payment at the tap of a button.',
    image: 'https://picsum.photos/seed/eatalyft-svc-ride/1200/800',
    alt: 'EataLyft ride hailing',
  },
  {
    icon: UtensilsCrossed,
    title: 'Food delivery',
    body: 'From Mankon suya to downtown Ndolé — order from local restaurants and get it hot at your door. Real-time courier tracking, no hidden fees.',
    image: 'https://picsum.photos/seed/eatalyft-svc-food/1200/800',
    alt: 'EataLyft food delivery',
  },
  {
    icon: Package,
    title: 'Parcels & logistics',
    body: 'Send a package across town or across the region. Scheduled pickups, tracked drop-offs, and agents who confirm every hand-off.',
    image: 'https://picsum.photos/seed/eatalyft-svc-parcel/1200/800',
    alt: 'EataLyft parcel delivery',
  },
  {
    icon: Bus,
    title: 'Buses & agencies',
    body: 'Book inter-city bus tickets from vetted agencies. Choose your seat, pay by mobile money, and board with a digital ticket.',
    image: 'https://picsum.photos/seed/eatalyft-svc-bus/1200/800',
    alt: 'EataLyft bus booking',
  },
];

export function Services() {
  return (
    <section id="services" className="mx-auto max-w-[1400px] px-6 py-28 md:px-12">
      <div className="grid gap-10 md:grid-cols-12 md:items-end">
        <h2 className="text-4xl font-semibold leading-none tracking-tighter md:col-span-8 md:text-6xl">
          One app,
          <br />
          <span className="text-[var(--mkt-muted)]">every kind of move.</span>
        </h2>
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--mkt-faint)] md:col-span-4 md:text-right">
          Ride · Food · Parcel · Bus
        </p>
      </div>

      <div className="mt-16">
        {SERVICES.map((s, i) => (
          <div
            key={s.title}
            className="grid items-center gap-10 border-t border-[var(--mkt-line)] py-16 md:grid-cols-12 md:gap-8"
          >
            <div className={`md:col-span-5 ${i % 2 === 1 ? 'md:order-2' : ''}`}>
              <span className="grid size-12 place-items-center rounded-2xl bg-[var(--mkt-accent-soft)] text-[var(--mkt-accent)]">
                <s.icon size={22} strokeWidth={1.75} />
              </span>
              <h3 className="mt-6 text-2xl font-semibold tracking-tight">
                {s.title}
              </h3>
              <p className="mt-4 max-w-[48ch] leading-relaxed text-[var(--mkt-muted)]">
                {s.body}
              </p>
              <a
                href="#cta"
                className="group mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--mkt-accent)] transition-colors hover:text-[var(--mkt-accent-strong)]"
              >
                Book {s.title.toLowerCase()}
                <ChevronRight
                  size={15}
                  strokeWidth={2}
                  className="transition-transform duration-300 group-hover:translate-x-1"
                />
              </a>
            </div>
            <div
              className={`relative overflow-hidden rounded-[2rem] border border-[var(--mkt-line)] md:col-span-7 ${
                i % 2 === 1 ? 'md:order-1' : ''
              }`}
            >
              <div className="relative aspect-[16/9]">
                <Image
                  src={s.image}
                  alt={s.alt}
                  fill
                  sizes="(max-width: 768px) 100vw, 58vw"
                  className="object-cover"
                />
              </div>
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/50 to-transparent"
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── How it works — numbered, offset, vertical rhythm lines ─────────────── */

const STEPS = [
  {
    n: '01',
    title: 'Pick your move',
    body: 'Choose a ride, a meal, a parcel, or a bus ticket. Estimate the fare before you confirm.',
  },
  {
    n: '02',
    title: 'Pay your way',
    body: 'MTN Mobile Money, Orange Money, or your EataPay wallet. No cash juggling, no card forms.',
  },
  {
    n: '03',
    title: 'Follow it live',
    body: 'Track your driver, courier, or order in real time from pickup to hand-off.',
  },
  {
    n: '04',
    title: 'Rate the ride',
    body: 'Every trip builds a score. Better drivers, better couriers, better service for everyone.',
  },
];

export function Steps() {
  return (
    <section id="how" className="border-y border-[var(--mkt-line)] bg-[var(--mkt-surface)]">
      <div className="mx-auto max-w-[1400px] px-6 py-28 md:px-12">
        <div className="grid gap-4 md:grid-cols-12 md:items-end">
          <h2 className="text-4xl font-semibold leading-none tracking-tighter md:col-span-8 md:text-6xl">
            From tap
            <br />
            <span className="text-[var(--mkt-muted)]">to drop-off.</span>
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--mkt-faint)] md:col-span-4 md:text-right">
            Four steps, no friction
          </p>
        </div>

        <div className="mt-16 grid gap-x-14 gap-y-14 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <div
              key={s.n}
              className={`flex gap-6 border-l border-[var(--mkt-line)] pl-7 ${
                i % 2 === 1 ? 'md:mt-24' : ''
              }`}
            >
              <span className="font-mono text-sm text-[var(--mkt-accent)]">
                {s.n}
              </span>
              <div>
                <h3 className="text-xl font-semibold tracking-tight">{s.title}</h3>
                <p className="mt-3 max-w-[46ch] leading-relaxed text-[var(--mkt-muted)]">
                  {s.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Reviews — split quote wall, no card boxes ──────────────────────────── */

const QUOTES = [
  {
    text: 'I book a car to the market before sunrise and pay with MTN before I step out. EataLyft is how Bamenda moves now.',
    name: 'Ndifor Brenda',
    role: 'Commuters & residents · Bamenda',
  },
  {
    text: 'Our restaurant doubled its evening radius. Couriers show up, orders arrive hot, and the settlement lands in our wallet the same night.',
    name: 'Tazah Elvis',
    role: 'Restaurant owner · Mankon',
  },
];

export function Quotes() {
  return (
    <section id="reviews" className="mx-auto max-w-[1400px] px-6 py-28 md:px-12">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--mkt-accent)]">
        Reviews
      </p>
      <div className="mt-12 grid gap-14 md:grid-cols-2 md:gap-20">
        {QUOTES.map((q) => (
          <blockquote key={q.name} className="border-t border-[var(--mkt-line)] pt-8">
            <p className="text-2xl font-medium leading-snug tracking-tight md:text-[1.7rem]">
              &ldquo;{q.text}&rdquo;
            </p>
            <footer className="mt-6">
              <p className="text-sm font-medium">{q.name}</p>
              <p className="mt-1 font-mono text-[11px] uppercase tracking-widest text-[var(--mkt-faint)]">
                {q.role}
              </p>
            </footer>
          </blockquote>
        ))}
      </div>
    </section>
  );
}

/* ── CTA — asymmetric close, magnetic action ────────────────────────────── */

export function CTA() {
  return (
    <section
      id="cta"
      className="relative overflow-hidden border-t border-[var(--mkt-line)]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute left-[-8%] top-1/2 h-[420px] w-[420px] -translate-y-1/2 rounded-full bg-[var(--mkt-accent-soft)] blur-[130px]"
      />
      <div className="relative mx-auto grid max-w-[1400px] items-center gap-12 px-6 py-32 md:grid-cols-12 md:px-12">
        <div className="md:col-span-7">
          <h2 className="text-5xl font-semibold leading-[0.98] tracking-tighter md:text-7xl">
            Ready to
            <br />
            <span className="text-[var(--mkt-accent)]">move?</span>
          </h2>
          <p className="mt-7 max-w-[52ch] text-lg leading-relaxed text-[var(--mkt-muted)]">
            Download EataLyft, top up your wallet, and take your first ride in
            under five minutes.
          </p>
        </div>
        <div className="flex flex-col items-start gap-5 md:col-span-5 md:items-end">
          <MagneticButton className="flex items-center gap-2.5 rounded-full bg-[var(--mkt-accent)] px-8 py-4 text-[15px] font-medium text-white shadow-[0_16px_40px_-12px_rgba(192,90,65,0.45)] transition-colors hover:bg-[var(--mkt-accent-strong)]">
            Book your first ride
          </MagneticButton>
          <div className="flex flex-wrap gap-3">
            <span className="flex items-center gap-2.5 rounded-xl border border-[var(--mkt-line)] px-4 py-3">
              <Smartphone size={16} strokeWidth={1.75} className="text-[var(--mkt-accent)]" />
              <span className="text-sm font-medium">App Store</span>
            </span>
            <span className="flex items-center gap-2.5 rounded-xl border border-[var(--mkt-line)] px-4 py-3">
              <Smartphone size={16} strokeWidth={1.75} className="text-[var(--mkt-accent)]" />
              <span className="text-sm font-medium">Google Play</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Footer ─────────────────────────────────────────────────────────────── */

const FOOTER_COLS = [
  {
    title: 'Product',
    links: ['Rides', 'Food delivery', 'Parcels', 'Buses', 'Hotels'],
  },
  {
    title: 'Company',
    links: ['About', 'Partners', 'Agencies', 'Careers'],
  },
  {
    title: 'Support',
    links: ['Help centre', 'Safety', 'Terms', 'Privacy'],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-[var(--mkt-line)]">
      <div className="mx-auto max-w-[1400px] px-6 py-16 md:px-12">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-[var(--mkt-accent-soft)] text-[var(--mkt-accent)]">
                <Car size={17} strokeWidth={1.75} />
              </span>
              <span className="text-[17px] font-semibold tracking-tight">EataLyft</span>
            </div>
            <p className="mt-4 max-w-[36ch] text-sm leading-relaxed text-[var(--mkt-muted)]">
              The all-in-one mobility and delivery super app for Cameroon.
            </p>
          </div>
          {FOOTER_COLS.map((col) => (
            <div key={col.title} className="md:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--mkt-faint)]">
                {col.title}
              </p>
              <ul className="mt-5 space-y-3">
                {col.links.map((l) => (
                  <li key={l}>
                    <a
                      href="#"
                      className="text-sm text-[var(--mkt-muted)] transition-colors hover:text-[var(--mkt-text)]"
                    >
                      {l}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-16 flex flex-col gap-3 border-t border-[var(--mkt-line)] pt-6 font-mono text-[11px] uppercase tracking-widest text-[var(--mkt-faint)] md:flex-row md:items-center md:justify-between">
          <span>© 2026 EataLyft SARL · Bamenda, Cameroon</span>
          <span>Support +237 676 998 732</span>
        </div>
      </div>
    </footer>
  );
}
