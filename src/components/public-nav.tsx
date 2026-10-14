'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import {
  Bell,
  Info,
  HelpCircle,
  FileText,
  Users,
  Settings,
  LayoutDashboard,
  User as UserIcon,
  LogOut,
  Activity,
} from 'lucide-react';
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { getDashboardForRole } from '@/lib/role-routes';
import { BrandMark } from '@/components/marketing/brand-mark';
import { AnimatedHamburger, MobileNavDrawer } from '@/components/nav';
import { useTranslation } from '@/lib/i18n';

/**
 * PublicNav — the single navigation bar for every public (marketing, legal,
 * services, discovery) page. Role/panel pages keep PanelShell and app pages
 * keep BottomNav; this component must never be mounted on those.
 *
 * Responsive by design: one fluid header that fits any ratio — the menu
 * collapses into an animated popover trigger below `md`, the link row shows
 * above it, and the utility cluster sheds decorative items on the narrowest
 * screens so nothing overflows at 320px.
 */

const navigationLinks = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Services' },
  { href: '/listings', label: 'Listings' },
    { href: '/hotels', label: 'Book hotels' },
  { href: '/payments', label: 'Payments' },
  { href: '/about', label: 'About' },
];

const linkClass =
  'text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 rounded-md';

// Custom InfoMenu Component
function InfoMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Information">
          <Info className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Information</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/faq">
            <HelpCircle className="mr-2 h-4 w-4" />
            Help Center
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/about">
            <FileText className="mr-2 h-4 w-4" />
            Documentation
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/contact">
            <Users className="mr-2 h-4 w-4" />
            Contact us
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/status">
            <Activity className="mr-2 h-4 w-4" />
            System Status
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Custom NotificationMenu Component
function NotificationMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8 relative" aria-label="Notifications">
          <Bell className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between">
          Notifications
          <Badge variant="secondary" className="ml-2">New</Badge>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="flex-col items-start p-3" asChild>
          <Link href="/user/notifications" prefetch={false} className="flex w-full flex-col items-start">
            <span className="font-medium">Welcome to EataLyft</span>
            <span className="text-sm text-muted-foreground mt-1">
              Get started with our quick tour guide
            </span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="justify-center text-center" asChild>
          <Link href="/user/notifications" prefetch={false}>View all notifications</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function getInitials(name?: string | null) {
  return (name || 'U')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

// Custom UserMenu Component
function UserMenu() {
  const { user } = useUser();
  const auth = useAuth();

  if (!user) {
    return (
      <Button asChild size="sm" className="h-8 rounded-full px-4">
        <Link href="/user/login">Sign in</Link>
      </Button>
    );
  }

  const dashboardUrl = getDashboardForRole(user.role);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8 rounded-full" aria-label="Account menu">
          <div className="h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-medium">
            {getInitials(user.displayName)}
          </div>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>My Account</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={dashboardUrl}>
            <LayoutDashboard className="mr-2 h-4 w-4" />
            Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserIcon className="mr-2 h-4 w-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <Settings className="mr-2 h-4 w-4" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => auth && performLogout(auth, '/')}>
          <LogOut className="mr-2 h-4 w-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PublicNav() {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const pathname = usePathname();
  const { language, setLanguage } = useTranslation();

  // The drawer closes on route change, Escape and outside tap (the drawer
  // itself handles Escape + outside tap; this covers client-side routing).
  React.useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <>
      {/* ≥1024px: the CURRENT desktop bar, unchanged. */}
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
          {/* Left side */}
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
            {/* Brand + main nav */}
            <div className="flex min-w-0 items-center gap-8">
              <BrandMark />
              <nav aria-label="Primary" className="flex items-center gap-6">
                {navigationLinks.map((link) => (
                  // prefetch={false}: some entries (/hotels) are protected app
                  // routes. A logged-out hover must not fire an RSC prefetch that
                  // the middleware answers with a bare 401 — see middleware's
                  // prefetch guard and tests/prefetch-guards.test.ts.
                  <Link key={link.href} href={link.href} prefetch={false} className={linkClass}>
                    {link.label}
                  </Link>
                ))}
              </nav>
            </div>
          </div>

          {/* Right side */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div className="hidden items-center gap-1 sm:flex">
              <InfoMenu />
              <NotificationMenu />
            </div>
            <UserMenu />
          </div>
        </div>
      </header>

      {/* <1024px: detached / floating top bar. Inset from the screen edges,
          rounded, blurred, safe-area padded. Sticky — never locks scroll. */}
      <div
        data-public-nav="mobile"
        className="sticky top-0 z-50 px-3 pt-[calc(var(--safe-top)+0.5rem)] lg:hidden"
      >
        <header className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-2 rounded-2xl border border-border/60 bg-background/85 px-3 shadow-lg backdrop-blur-xl">
          <div className="min-w-0 flex-1">
            <BrandMark />
          </div>
          <AnimatedHamburger
            open={menuOpen}
            onOpenChange={setMenuOpen}
            openLabel="Open menu"
            closeLabel="Close menu"
            className="shrink-0"
          />
        </header>
      </div>

      <MobileNavDrawer
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title="Site menu"
        description="EataLyft site navigation"
        side="right"
        widthClass="w-[min(340px,92vw)]"
      >
        <div className="flex h-full min-h-0 flex-col">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1 overflow-y-auto p-3">
            {navigationLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                prefetch={false}
                onClick={() => setMenuOpen(false)}
                aria-current={pathname === link.href ? 'page' : undefined}
                className="flex min-h-[44px] items-center rounded-xl px-4 py-3 text-base font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 p-4">
            <div className="flex items-center gap-2" role="group" aria-label="Language">
              {(['en', 'fr'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLanguage(l)}
                  aria-pressed={language === l}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl px-3 text-sm font-bold uppercase"
                >
                  {l}
                </button>
              ))}
            </div>
            <Button asChild className="min-h-[44px]">
              <Link href="/user/login" onClick={() => setMenuOpen(false)}>Log in</Link>
            </Button>
          </div>
        </div>
      </MobileNavDrawer>
    </>
  );
}

export default PublicNav;