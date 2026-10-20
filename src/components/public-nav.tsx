'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, LogOut, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { getDashboardForRole } from '@/lib/role-routes';
import { BrandMark } from '@/components/marketing/brand-mark';
import { AnimatedHamburger, MobileNavDrawer } from '@/components/nav';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * PublicNav — the single navigation bar for every public (marketing, legal,
 * services, discovery) page. Role/panel pages keep PanelShell and app pages
 * keep BottomNav; this component must never be mounted on those.
 *
 * One obvious next step: the brand sits left, the primary action sits right,
 * and every secondary destination lives behind one menu control. On phones
 * the link row disappears entirely; on desktop only the core services stay
 * inline and the rest move into the same drawer.
 */

const navigationLinks = [
  { href: '/', label: 'Home', primary: false },
  { href: '/services', label: 'Services', primary: true },
  { href: '/listings', label: 'Listings', primary: true },
  { href: '/hotels', label: 'Book hotels', primary: true },
  { href: '/payments', label: 'Payments', primary: false },
  { href: '/about', label: 'About', primary: false },
] as const;

const secondaryLinks = [
  { href: '/faq', label: 'Help Center' },
  { href: '/contact', label: 'Contact us' },
  { href: '/status', label: 'System status' },
] as const;

const desktopLinks = navigationLinks.filter((link) => link.primary);

const linkClass =
  'rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2';

function PrimaryAction({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useUser();
  const { t } = useTranslation();
  const href = user ? getDashboardForRole(user.role) : '/user/signup';

  return (
    <Button
      asChild
      variant="primary"
      className="h-11 min-h-[44px] shrink-0 rounded-xl px-4 text-sm font-bold shadow-glow-brand sm:px-5"
    >
      <Link
        href={href}
        prefetch={false}
        onClick={onNavigate}
        className="whitespace-nowrap"
      >
        {user ? t('dashboard') : t('get_started')}
        <ArrowRight className="hidden size-4 sm:block" aria-hidden="true" />
      </Link>
    </Button>
  );
}

export function PublicNav() {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const pathname = usePathname();
  const { language, setLanguage, t } = useTranslation();
  const { user } = useUser();
  const auth = useAuth();

  React.useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <header
        data-public-nav="desktop"
        className="sticky top-0 z-50 hidden w-full border-b border-border bg-background/85 backdrop-blur-xl lg:block"
        style={{
          paddingTop: 'var(--safe-top)',
          paddingLeft: 'var(--safe-left)',
          paddingRight: 'var(--safe-right)',
        }}
      >
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-3 sm:px-6 lg:px-8">
          <BrandMark />

          <nav
            aria-label="Primary"
            className="flex flex-1 items-center justify-center gap-6"
          >
            {desktopLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                prefetch={false}
                aria-current={pathname === link.href ? 'page' : undefined}
                className={cn(
                  linkClass,
                  pathname === link.href && 'text-foreground',
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <AnimatedHamburger
              open={menuOpen}
              onOpenChange={setMenuOpen}
              openLabel="Open menu"
              closeLabel="Close menu"
              className="size-10 border-transparent bg-transparent text-foreground hover:bg-accent"
            />
            <PrimaryAction />
          </div>
        </div>
      </header>

      <div
        data-public-nav="mobile"
        className="sticky top-0 z-50 px-3 pt-[calc(var(--safe-top)+0.5rem)] lg:hidden"
      >
        <header className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-2 rounded-2xl border border-border/60 bg-background/85 px-3 shadow-lg backdrop-blur-xl">
          <div className="min-w-0 flex-1">
            <BrandMark />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <AnimatedHamburger
              open={menuOpen}
              onOpenChange={setMenuOpen}
              openLabel="Open menu"
              closeLabel="Close menu"
              className="size-10 border-transparent bg-transparent text-foreground hover:bg-accent"
            />
            <PrimaryAction />
          </div>
        </header>
      </div>

      <MobileNavDrawer
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title="Site menu"
        description="EataLyft site navigation"
        side="right"
        widthClass="w-[min(380px,92vw)]"
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <span className="text-sm font-bold tracking-wide text-foreground">
              Menu
            </span>
            <button
              type="button"
              onClick={closeMenu}
              aria-label="Close menu"
              className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <nav aria-label="Site navigation" className="flex flex-col gap-1">
              {navigationLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch={false}
                  onClick={closeMenu}
                  aria-current={pathname === link.href ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[44px] items-center rounded-xl px-4 py-3 text-base font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
                    pathname === link.href && 'bg-accent text-accent-foreground',
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="my-3 h-px bg-border/60" aria-hidden="true" />

            <nav aria-label="Support" className="flex flex-col gap-1">
              {secondaryLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  className="flex min-h-[44px] items-center rounded-xl px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="space-y-3 border-t border-border/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Language
              </span>
              <div className="flex items-center gap-1" role="group" aria-label="Language">
                {(['en', 'fr'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLanguage(l)}
                    aria-pressed={language === l}
                    className={cn(
                      'flex min-h-[40px] min-w-[44px] items-center justify-center rounded-xl px-3 text-sm font-bold uppercase transition-colors',
                      language === l
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  if (auth) void performLogout(auth, '/');
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Log out
              </button>
            ) : (
              <Link
                href="/user/login"
                prefetch={false}
                onClick={closeMenu}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
              >
                {t('sign_in')}
              </Link>
            )}
          </div>
        </div>
      </MobileNavDrawer>
    </>
  );
}

export default PublicNav;
