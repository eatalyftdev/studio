'use client';

import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  Bus,
  ChevronDown,
  Gamepad2,
  Gift,
  Globe,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plane,
  Send,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { performLogout } from '@/lib/logout';
import { useTranslation } from '@/lib/i18n';
import { CurrencyToggle } from '@/components/marketing/currency-toggle';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BrandMark } from '@/components/marketing/brand-mark';

const megaItems = [
  { href: '/payments', icon: Send, title: 'mm_send', desc: 'mm_send_desc' },
  { href: '/gift-cards', icon: Gift, title: 'mm_giftcards', desc: 'mm_giftcards_desc' },
  { href: '/esim', icon: Wifi, title: 'mm_esim', desc: 'mm_esim_desc' },
  { href: '/travel', icon: Plane, title: 'mm_flights', desc: 'mm_flights_desc' },
  { href: '/bus', icon: Bus, title: 'mm_buses', desc: 'mm_buses_desc' },
  { href: '/realty', icon: Home, title: 'mm_homes', desc: 'mm_homes_desc' },
  { href: '/games', icon: Gamepad2, title: 'mm_games', desc: 'mm_games_desc' },
  { href: '/parcel', icon: Package, title: 'mm_delivery', desc: 'mm_delivery_desc' },
] as const;

const topLinks = [
  { href: '/', label: 'nav_home' },
  { href: '/offers', label: 'nav_offers' },
  { href: '/#how', label: 'nav_how' },
  { href: '/about', label: 'nav_about' },
] as const;

const navItemClass =
  'inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background';

function getInitials(name?: string | null) {
  return (name || 'U')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function LanguageToggle({ className }: { className?: string }) {
  const { language, setLanguage, t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
      aria-label={t('aria_lang_toggle')}
      title={t('aria_lang_toggle')}
      className={cn(
        'inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-muted/70 px-3 text-xs font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background',
        className,
      )}
    >
      <Globe className="size-4" aria-hidden="true" />
      {language === 'en' ? 'EN' : 'FR'}
    </button>
  );
}

export function SiteNav() {
  const { t } = useTranslation();
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const prefersReducedMotion = useReducedMotion();

  const [isScrolled, setIsScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashboardUrl, setDashboardUrl] = useState('/login');
  const megaAreaRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMegaOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (megaOpen && megaAreaRef.current && !megaAreaRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [megaOpen]);

  useEffect(() => {
    const checkUserRole = async () => {
      if (!user || !firestore) {
        setDashboardUrl('/login');
        return;
      }
      try {
        const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          switch (userData.role) {
            case 'admin':
              setDashboardUrl('/admin/dashboard');
              break;
            case 'agent':
              setDashboardUrl('/agent/dashboard');
              break;
            case 'vendor':
              setDashboardUrl('/vendor/dashboard');
              break;
            case 'driver':
              setDashboardUrl('/driver/dashboard');
              break;
            case 'agency_manager':
            case 'sub_agent':
              setDashboardUrl('/agency/dashboard');
              break;
            case 'hotel_manager':
              setDashboardUrl('/hotel/dashboard');
              break;
            case 'handyman':
              setDashboardUrl('/handyman/dashboard');
              break;
            case 'nanny':
              setDashboardUrl('/nanny/dashboard');
              break;
            case 'dispatch':
            case 'dispatcher':
              setDashboardUrl('/dispatch/dashboard');
              break;
            case 'creator':
            case 'influencer':
              setDashboardUrl('/creator/dashboard');
              break;
            case 'accountant':
              setDashboardUrl('/ledger/dashboard');
              break;
            default:
              setDashboardUrl('/user/dashboard');
          }
        } else {
          setDashboardUrl('/user/dashboard');
        }
      } catch {
        setDashboardUrl('/user/dashboard');
      }
    };

    if (!isUserLoading) checkUserRole();
  }, [user, isUserLoading, firestore]);

  const openMega = () => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setMegaOpen(true);
  };

  const scheduleCloseMega = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setMegaOpen(false), 180);
  };

  const handleLogout = () => {
    if (auth) performLogout(auth, '/');
  };

  const motionProps = prefersReducedMotion
    ? { initial: false, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: -8, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -8, scale: 0.98 },
        transition: { duration: 0.2, ease: 'easeOut' as const },
      };

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full border-b transition-[background-color,border-color,backdrop-filter] duration-300',
        isScrolled
          ? 'border-border/70 bg-background/85 backdrop-blur-xl'
          : 'border-transparent bg-transparent',
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandMark />

        <nav aria-label={t('nav_mega_desc')} className="hidden items-center gap-1 lg:flex">
          <div
            ref={megaAreaRef}
            className="relative"
            onMouseEnter={openMega}
            onMouseLeave={scheduleCloseMega}
          >
            <button
              type="button"
              aria-expanded={megaOpen}
              aria-haspopup="menu"
              aria-controls="site-mega-menu"
              onClick={() => setMegaOpen((v) => !v)}
              className={cn(navItemClass, 'gap-1.5', megaOpen && 'bg-muted/60 text-foreground')}
            >
              <span>{t('nav_mega')}</span>
              <ChevronDown
                className={cn('size-4 transition-transform duration-200', megaOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {megaOpen && (
                <motion.div
                  {...motionProps}
                  id="site-mega-menu"
                  role="menu"
                  aria-label={t('nav_mega')}
                  className="absolute left-1/2 top-full w-[min(880px,calc(100vw-32px))] -translate-x-1/2 rounded-3xl border border-border bg-background/95 p-4 shadow-pop backdrop-blur-xl"
                >
                  <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4">
                    {megaItems.map((item) => (
                      <Link
                        key={item.title}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setMegaOpen(false)}
                        className="group/item flex flex-col gap-2 rounded-2xl p-3 transition-colors duration-200 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand transition-transform duration-200 group-hover/item:scale-105">
                          <item.icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="flex items-center gap-1 text-sm font-semibold text-foreground">
                          {t(item.title)}
                          <ArrowUpRight
                            className="size-3.5 text-brand opacity-0 transition-opacity duration-200 group-hover/item:opacity-100"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="hidden text-xs leading-relaxed text-muted-foreground md:block">
                          {t(item.desc)}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-border/60 px-3 pb-1 pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Sparkles className="size-3.5 text-brand" aria-hidden="true" />
                      {t('nav_mega_desc')}
                    </span>
                    <Button variant="ghost" size="sm" asChild className="h-8 rounded-full px-3 text-sm">
                      <Link href="/services" onClick={() => setMegaOpen(false)}>
                        {t('footer_services')}
                        <ArrowUpRight className="ml-1 size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {topLinks.map((link) => (
            <Link key={link.label} href={link.href} className={navItemClass}>
              {t(link.label)}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <CurrencyToggle />
          <LanguageToggle />
          <ThemeToggle size="sm" />

          <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />

          {isUserLoading ? (
            <div className="h-10 w-32 animate-pulse rounded-full bg-muted" aria-hidden="true" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={user.displayName || 'Account'}
                  className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background"
                >
                  <Avatar className="size-10 ring-2 ring-border">
                    <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                    <AvatarFallback className="bg-brand-soft text-sm font-bold text-brand">
                      {getInitials(user.displayName)}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5">
                <DropdownMenuLabel>
                  <p className="text-sm font-bold leading-none text-foreground">
                    {user.displayName || 'User'}
                  </p>
                  <p className="mt-1 truncate text-xs font-normal text-muted-foreground">
                    {user.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="cursor-pointer rounded-xl py-2.5">
                  <Link href={dashboardUrl || '/user/dashboard'}>
                    <LayoutDashboard className="mr-2 size-4 text-brand" aria-hidden="true" />
                    {t('go_to_dashboard')}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={handleLogout}
                  className="cursor-pointer rounded-xl py-2.5 text-error"
                >
                  <LogOut className="mr-2 size-4" aria-hidden="true" />
                  {t('logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="h-10 rounded-full px-4 text-sm font-semibold">
                <Link href="/user/login">{t('sign_in')}</Link>
              </Button>
              <Button asChild className="h-10 rounded-full px-5 text-sm font-semibold shadow-card">
                <Link href="/user/signup">{t('get_started')}</Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <CurrencyToggle />
          <LanguageToggle />
          <ThemeToggle size="sm" />
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Menu"
                className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-muted/70 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-[min(380px,92vw)] flex-col gap-0 overflow-y-auto p-0"
            >
              <SheetHeader className="flex-row items-center justify-between border-b border-border/70 px-5 py-4">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <SheetDescription className="sr-only">EataLyft navigation</SheetDescription>
                <BrandMark />
                <SheetClose asChild>
                  <button
                    type="button"
                    aria-label="Close menu"
                    className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-muted/70 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </button>
                </SheetClose>
              </SheetHeader>

              <nav aria-label="Mobile" className="flex flex-col gap-1 px-5 py-4">
                {topLinks.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      navItemClass,
                      'h-12 justify-between rounded-2xl px-4 text-base font-semibold hover:bg-muted/60',
                    )}
                  >
                    {t(link.label)}
                    <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Link>
                ))}
              </nav>

              <div className="px-5 pb-4">
                <p className="mb-3 px-1 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {t('nav_mega')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {megaItems.map((item) => (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 rounded-2xl border border-border/70 bg-muted/30 p-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <item.icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-semibold text-foreground">{t(item.title)}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="mt-auto border-t border-border/70 px-5 py-5">
                {user ? (
                  <>
                    <p className="mb-3 text-sm font-bold text-foreground">
                      {user.displayName || 'User'}
                    </p>
                    <div className="flex flex-col gap-2">
                      <Button asChild className="h-12 rounded-2xl text-sm font-semibold shadow-card">
                        <Link href={dashboardUrl || '/user/dashboard'} onClick={() => setMobileOpen(false)}>
                          <LayoutDashboard className="mr-2 size-4" aria-hidden="true" />
                          {t('go_to_dashboard')}
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-12 rounded-2xl text-sm font-semibold text-error hover:text-error"
                        onClick={handleLogout}
                      >
                        <LogOut className="mr-2 size-4" aria-hidden="true" />
                        {t('logout')}
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Button asChild className="h-12 rounded-2xl text-sm font-semibold shadow-card">
                      <Link href="/user/signup" onClick={() => setMobileOpen(false)}>
                        {t('get_started')}
                      </Link>
                    </Button>
                    <Button variant="outline" asChild className="h-12 rounded-2xl text-sm font-semibold">
                      <Link href="/user/login" onClick={() => setMobileOpen(false)}>
                        {t('sign_in')}
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

export default SiteNav;