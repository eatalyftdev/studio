'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  CreditCard,
  Gift,
  HelpCircle,
  Home,
  Layers,
  LogOut,
  Plane,
  Receipt,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { getDashboardForRole } from '@/lib/route-policy';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const PRIMARY_LINKS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/services', label: 'Services', icon: Layers },
  { href: '/listings', label: 'Listings', icon: Building2 },
  { href: '/hotels', label: 'Hotels', icon: Plane },
  { href: '/payments', label: 'EatPay', icon: CreditCard },
] as const;

const MORE_ITEMS = [
  {
    href: '/gift-cards',
    title: 'Gift Cards',
    subtitle: 'Instant global & local vouchers',
    icon: Gift,
  },
  {
    href: '/esim',
    title: 'Travel eSIM',
    subtitle: '4G/5G roaming in 190+ countries',
    icon: Smartphone,
  },
  {
    href: '/billpay',
    title: 'Bill Payments',
    subtitle: 'DSTV, ENEO, CamWater & airtime',
    icon: Receipt,
  },
  {
    href: '/offers',
    title: 'Offers & Promos',
    subtitle: 'Active XAF discount codes',
    icon: Tag,
  },
  {
    href: '/about',
    title: 'About EataLyft',
    subtitle: 'Our Cameroon super-app mission',
    icon: Sparkles,
  },
  {
    href: '/faq',
    title: 'Help & Support',
    subtitle: '24/7 customer & partner desk',
    icon: HelpCircle,
  },
] as const;

export function PublicNav() {
  const pathname = usePathname() || '/';
  const { user } = useUser();
  const auth = useAuth();
  const { language, setLanguage, t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const [themeMounted, setThemeMounted] = React.useState(false);
  React.useEffect(() => { setThemeMounted(true); }, []);
  const isDark = themeMounted && resolvedTheme === 'dark';

  const [isScrolled, setIsScrolled] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [brandName, setBrandName] = React.useState('EataLyft');

  const trackRef = React.useRef<HTMLDivElement>(null);
  const linkRefs = React.useRef<Array<HTMLAnchorElement | null>>([]);
  const moreRef = React.useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = React.useState<{ left: number; width: number; visible: boolean }>({
    left: 6,
    width: 0,
    visible: false,
  });

  const dashboardHref = user ? getDashboardForRole(user.role) : '/user/signup';

  React.useEffect(() => {
    let active = true;
    fetch('/api/app-config?app=user&role=public', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const configured = payload?.configs?.site_branding?.name;
        if (active && typeof configured === 'string' && configured.trim()) {
          setBrandName(configured.trim().slice(0, 40));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  React.useEffect(() => {
    setMoreOpen(false);
    setDrawerOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setDrawerOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const moveIndicatorToIndex = React.useCallback((idx: number) => {
    const track = trackRef.current;
    const el = linkRefs.current[idx];
    if (!track || !el) return;
    const trackRect = track.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setIndicator({
      left: elRect.left - trackRect.left,
      width: elRect.width,
      visible: true,
    });
  }, []);

  const resetIndicatorToActive = React.useCallback(() => {
    const activeIdx = PRIMARY_LINKS.findIndex((l) =>
      l.href === '/' ? pathname === '/' : pathname === l.href || pathname.startsWith(`${l.href}/`),
    );
    moveIndicatorToIndex(activeIdx >= 0 ? activeIdx : 0);
  }, [pathname, moveIndicatorToIndex]);

  React.useEffect(() => {
    resetIndicatorToActive();
    window.addEventListener('resize', resetIndicatorToActive);
    return () => window.removeEventListener('resize', resetIndicatorToActive);
  }, [resetIndicatorToActive]);

  return (
    <>
      {/* Top spacer so fixed floating pill never collides with hero sections */}
      <div aria-hidden="true" className="h-[80px] md:h-[96px] w-full shrink-0" />

      {/* Desktop Floating Pill Navbar (> 760px) */}
      <header
        data-public-nav="desktop"
        className={cn(
          'fixed left-1/2 z-[1200] hidden w-[min(1200px,calc(100%-28px))] -translate-x-1/2 transition-all duration-200 md:block',
          isScrolled ? 'top-3' : 'top-[18px]',
        )}
      >
        <div className="flex items-center justify-between gap-4 rounded-full border border-border/60 bg-background/90 px-[18px] py-3 shadow-[0_12px_32px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06)] backdrop-blur-[15px]">
          {/* Left Zone: Brand Anchor */}
          <Link
            href="/"
            prefetch={false}
            aria-label={`${brandName} � Home`}
            className="group flex shrink-0 items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex size-[42px] items-center justify-center rounded-full bg-primary/10 p-1.5 ring-1 ring-primary/20 transition-transform duration-200 group-hover:scale-105">
              <span className="flex size-full items-center justify-center rounded-full bg-brand-gradient text-base font-extrabold text-white shadow-sm">
                {brandName.charAt(0).toUpperCase()}
              </span>
            </span>
            <span className="hidden flex-col lg:flex">
              <span className="text-[1rem] font-extrabold leading-tight tracking-tight text-foreground">
                {brandName}
              </span>
              <span className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-primary">
                Cameroon Super App
              </span>
            </span>
          </Link>

          {/* Center Zone: Inner Pill Track with Sliding Active Indicator */}
          <div
            ref={trackRef}
            onMouseLeave={resetIndicatorToActive}
            className="relative flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border/50 bg-muted/80 p-1.5"
          >
            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${indicator.left}px)`,
                width: `${indicator.width}px`,
                opacity: indicator.visible ? 1 : 0,
              }}
              className="pointer-events-none absolute left-0 top-1.5 h-[calc(100%-12px)] rounded-full border border-primary/25 bg-primary/12 transition-[transform,width,opacity] duration-200 ease-out"
            />

            {PRIMARY_LINKS.map((link, idx) => {
              const Icon = link.icon;
              const isActive =
                link.href === '/'
                  ? pathname === '/'
                  : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch={false}
                  ref={(el) => {
                    linkRefs.current[idx] = el;
                  }}
                  onMouseEnter={() => moveIndicatorToIndex(idx)}
                  onFocus={() => moveIndicatorToIndex(idx)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative z-[1] inline-flex items-center gap-2 rounded-full px-3.5 py-2.5 text-[0.8rem] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-primary',
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}

            {/* More 2-Column Mega-Dropdown */}
            <div ref={moreRef} className="relative z-[1]">
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-[0.8rem] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  moreOpen ? 'text-primary' : 'text-muted-foreground hover:text-primary',
                )}
              >
                <span>More</span>
                <ChevronDown
                  className={cn('size-3.5 transition-transform duration-200', moreOpen && 'rotate-180')}
                  aria-hidden="true"
                />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="absolute right-[-40px] top-[calc(100%+12px)] z-[1400] grid w-[360px] max-w-[calc(100vw-32px)] grid-cols-2 gap-2 rounded-2xl border border-border bg-popover p-2.5 shadow-[0_16px_36px_-8px_rgba(15,23,42,0.18)]"
                >
                  {MORE_ITEMS.map((item) => {
                    const ItemIcon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        prefetch={false}
                        onClick={() => setMoreOpen(false)}
                        className="group flex items-start gap-2.5 rounded-xl border border-border/50 bg-muted/40 p-2.5 transition-colors hover:border-primary/30 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary transition-transform group-hover:scale-105">
                          <ItemIcon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12.5px] font-bold text-foreground">
                            {item.title}
                          </span>
                          <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                            {item.subtitle}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Zone: Action Pills */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="hidden h-[42px] w-[42px] items-center justify-center rounded-full border border-border/60 bg-background/80 text-foreground transition-colors hover:bg-accent lg:inline-flex"
            >
              {isDark ? <Sparkles className="size-4 text-amber-500" /> : <span className="text-xs font-extrabold">☾</span>}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
              aria-label="Switch language"
              className="hidden h-[42px] items-center justify-center rounded-full border border-border/60 bg-background/80 px-3.5 text-[0.75rem] font-extrabold uppercase text-foreground transition-colors hover:bg-accent lg:inline-flex"
            >
              {language}
            </button>

            {!user && (
              <Link
                href="/user/login"
                prefetch={false}
                className="hidden h-[42px] items-center justify-center rounded-full bg-primary/12 px-4 text-[0.76rem] font-extrabold text-primary transition-colors hover:bg-primary/20 lg:inline-flex"
              >
                {t('sign_in')}
              </Link>
            )}

            <Link
              href={dashboardHref}
              prefetch={false}
              className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-full bg-brand-gradient px-4 text-[0.76rem] font-extrabold text-white shadow-glow-brand transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <span>{user ? t('dashboard') : t('get_started')}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Floating Pill Bar (<= 760px) */}
      <div
        data-public-nav="mobile"
        className="fixed left-3 right-3 top-3 z-[1201] flex w-[calc(100%-24px)] items-center justify-between rounded-full border border-border/60 bg-background/95 py-2 pl-3.5 pr-2.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)] backdrop-blur-[15px] md:hidden"
      >
        <Link
          href="/"
          prefetch={false}
          aria-label={`${brandName} � Home`}
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="flex size-[30px] items-center justify-center rounded-full bg-brand-gradient text-xs font-extrabold text-white">
            {brandName.charAt(0).toUpperCase()}
          </span>
          <span className="text-[0.9rem] font-extrabold tracking-tight text-foreground">
            {brandName}
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href={dashboardHref}
            prefetch={false}
            className="inline-flex h-9 items-center justify-center rounded-full bg-brand-gradient px-3.5 text-xs font-extrabold text-white shadow-sm"
          >
            {user ? t('dashboard') : t('get_started')}
          </Link>

          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="flex size-10 items-center justify-center rounded-full border border-border/60 bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="relative flex h-4 w-5 flex-col justify-between" aria-hidden="true">
              <span
                className={cn(
                  'block h-0.5 w-full rounded-full bg-current transition-transform duration-200',
                  drawerOpen && 'translate-y-[7px] rotate-45',
                )}
              />
              <span
                className={cn(
                  'block h-0.5 w-full rounded-full bg-current transition-opacity duration-200',
                  drawerOpen && 'opacity-0',
                )}
              />
              <span
                className={cn(
                  'block h-0.5 w-full rounded-full bg-current transition-transform duration-200',
                  drawerOpen && '-translate-y-[7px] -rotate-45',
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Slide-Over Backdrop */}
      {drawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-[4599] bg-slate-950/50 backdrop-blur-[4px] transition-opacity md:hidden"
        />
      )}

      {/* Mobile Curved Slide-Over Drawer */}
      <aside
        aria-label="Mobile Navigation"
        aria-hidden={!drawerOpen}
        className={cn(
          'fixed bottom-0 right-0 top-0 z-[4601] flex w-[min(100%,320px)] flex-col rounded-l-[24px] border-l border-border bg-background shadow-[-12px_0_40px_rgba(0,0,0,0.22)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] md:hidden',
          drawerOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none',
        )}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-gradient text-xs font-extrabold text-white">
              {brandName.charAt(0).toUpperCase()}
            </span>
            <span className="text-sm font-extrabold text-foreground">{brandName}</span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close drawer"
            className="flex size-9 items-center justify-center rounded-full border border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* 2-Column Service Pill Grid */}
          <div>
            <p className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              Explore Services
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[...PRIMARY_LINKS, ...MORE_ITEMS.slice(0, 3)].map((item) => {
                const Icon = item.icon;
                const label = 'label' in item ? item.label : item.title;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2 rounded-[14px] border border-border/60 bg-muted/40 px-3 py-2.5 text-[13px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10"
                  >
                    <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Stacked Action CTAs */}
          <div className="space-y-2">
            <Link
              href={dashboardHref}
              prefetch={false}
              onClick={() => setDrawerOpen(false)}
              className="flex h-11 w-full items-center justify-center rounded-[14px] bg-brand-gradient text-sm font-bold text-white shadow-glow-brand"
            >
              {user ? t('dashboard') : t('get_started')}
            </Link>

            {!user ? (
              <Link
                href="/user/login"
                prefetch={false}
                onClick={() => setDrawerOpen(false)}
                className="flex h-11 w-full items-center justify-center rounded-[14px] border border-primary/30 bg-primary/10 text-sm font-bold text-primary"
              >
                {t('sign_in')}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  if (auth) void performLogout(auth, '/');
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-border bg-background text-sm font-semibold text-foreground"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Log out
              </button>
            )}
          </div>

          {/* Help & Utility Links */}
          <div>
            <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              Support & Company
            </p>
            <nav className="flex flex-col gap-1">
              {MORE_ITEMS.slice(3).map((link) => {
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    prefetch={false}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent"
                  >
                    <Icon className="size-4 text-primary" aria-hidden="true" />
                    <span>{link.title}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border/60 px-5 py-3.5">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Language
          </span>
          <div className="flex items-center gap-1">
            {(['en', 'fr'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLanguage(l)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-extrabold uppercase transition-colors',
                  language === l
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent',
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </>
  );
}

export default PublicNav;