"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet";
import { Menu, User as UserIcon, LogOut, Sun, Moon, Globe, Download, Smartphone, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { performLogout } from '@/lib/logout';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useTranslation } from "@/lib/i18n";
import { doc, getDoc } from "firebase/firestore";
import { usePWAInstall } from "@/hooks/use-pwa-install";

const navLinks = [
  { href: "/#home", label: "nav_home" },
  { href: "/#services", label: "nav_services" },
  { href: "/#how", label: "nav_how" },
  { href: "/payments", label: "nav_payments" },
  { href: "/games", label: "nav_games" },
  { href: "/contact", label: "nav_contact" },
];

export function ThemeToggleButton() {
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    const storedTheme = localStorage.getItem('theme') || 'light';
    setTheme(storedTheme);
    if (storedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  return (
    <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full hover:bg-accent hover:text-accent-foreground">
      <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      <span className="sr-only">Toggle theme</span>
    </Button>
  );
}

function LanguageToggleButton() {
  const { language, setLanguage } = useTranslation();

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'fr' : 'en');
  };

  return (
    <Button variant="ghost" size="sm" onClick={toggleLanguage} className="gap-2 rounded-full px-3 hover:bg-accent">
      <Globe className="h-4 w-4" />
      <span className="text-xs font-bold tracking-widest">{language === 'en' ? 'EN' : 'FR'}</span>
      <span className="sr-only">Toggle language</span>
    </Button>
  );
}


export default function Header() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isUserLoading } = useUser();
  const { isInstallable, isStandalone, promptInstall } = usePWAInstall();
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const auth = useAuth();
  const firestore = useFirestore();
  const [isClient, setIsClient] = useState(false);
  const { t } = useTranslation();
  const [dashboardUrl, setDashboardUrl] = useState<string | null>(null);

  const seoConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/seo', 'config');
  }, [firestore]);
  const { data: seoConfig } = useDoc<any>(seoConfigRef);

  useEffect(() => {
    setIsClient(true);
    const ua = navigator.userAgent;
    setIsIOS(/iphone|ipad|ipod/i.test(ua) && !(window as any).MSStream && !(window.navigator as any).standalone);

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
        } catch (error) {
            console.error("Error checking user role:", error);
            setDashboardUrl('/user/dashboard');
        }
    };

    if (!isUserLoading) {
        checkUserRole();
    }
  }, [user, isUserLoading, firestore]);


  const handleLogout = () => { if (auth) performLogout(auth, '/'); };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };


  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 w-full transition-all duration-500",
        isScrolled
          ? "bg-background/80 backdrop-blur-lg border-b border-border shadow-sm"
          : "bg-transparent"
      )}
      style={{
        paddingTop: 'var(--safe-top)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className={cn(
          "flex items-center justify-between gap-3.5 lg:gap-6 transition-all duration-500",
          isScrolled
            ? "rounded-full border border-border/50 bg-background/80 p-2.5 shadow-2xl shadow-primary/10 backdrop-blur-xl"
            : "rounded-full border border-border/30 bg-background/35 p-2.5 backdrop-blur-md"
        )}>
          <Link href="/#home" className="flex min-w-0 shrink-0 items-center gap-2 px-2 group" prefetch={false}>
            {seoConfig?.logoUrl ? (
              <div className="relative h-9 w-28 shrink-0 transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:w-32">
                <Image src={seoConfig.logoUrl} alt={seoConfig?.title || "Eatalyft"} fill className="object-contain object-left" unoptimized />
              </div>
            ) : (
              <span className="text-lg font-semibold tracking-tight text-foreground transition-colors duration-300 group-hover:text-primary sm:text-xl">
                EataLyft
              </span>
            )}
          </Link>

          <nav className="hidden items-center gap-0.5 rounded-full bg-muted/75 p-1 lg:flex" aria-label="Primary navigation">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full px-3 py-2 text-sm font-medium tracking-normal text-muted-foreground transition-colors duration-200 hover:bg-background/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 lg:px-4"
                prefetch={false}
              >
                {t(link.label) === link.label ? link.label : t(link.label)}
              </Link>
            ))}
          </nav>

        <div className="hidden items-center gap-2 lg:flex">
           <div className="flex items-center gap-1 bg-secondary/50 p-1 rounded-full border border-border/50">
             <LanguageToggleButton />
             <div className="w-[1px] h-4 bg-border/50"></div>
             <ThemeToggleButton />
           </div>

          {/* PWA Install Button — visible when installable and not in standalone mode */}
          {isClient && !isStandalone && (isInstallable || isIOS) && (
            <Button
              size="sm"
              onClick={async () => {
                if (isIOS) { setShowIOSGuide(true); return; }
                await promptInstall();
              }}
              className="h-9 px-4 rounded-full font-bold text-xs uppercase tracking-widest bg-primary text-white hover:bg-red-600 shadow-md shadow-primary/20 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </Button>
          )}

          {isUserLoading ? null : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-10 w-10 rounded-full border-2 border-primary/20 p-0.5 overflow-hidden hover:border-primary transition-all">
                  <Avatar className="h-full w-full">
                    <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                    <AvatarFallback className="bg-primary text-white font-bold">{getInitials(user.displayName)}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64 mt-2" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-bold leading-none">{user.displayName || 'User'}</p>
                    <p className="text-xs leading-none text-muted-foreground truncate">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild disabled={!dashboardUrl} className="cursor-pointer">
                  <Link href={dashboardUrl || '#'}>
                    <UserIcon className="mr-2 h-4 w-4" />
                    <span className="font-medium">{t('dashboard')}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />
                  <span className="font-medium">{t('logout')}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" className="font-bold uppercase tracking-widest text-xs h-10 px-5 rounded-full" asChild>
                <Link href="/user/login">{t('login')}</Link>
              </Button>
              <Button className="group relative h-10 overflow-hidden rounded-full px-4 pe-12 text-xs font-bold uppercase tracking-widest shadow-lg shadow-primary/20 transition-all duration-300 hover:pe-4 hover:ps-12" asChild>
                <Link href="/user/signup">
                  <span className="relative z-10">{t('signup')}</span>
                  <span className="absolute right-1 flex h-8 w-8 items-center justify-center rounded-full bg-background text-foreground transition-all duration-300 group-hover:right-[calc(100%-36px)] group-hover:rotate-45">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </Link>
              </Button>
            </div>
          )}
        </div>

        {isClient && (
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="lg:hidden rounded-full border-border/50 bg-background/70 shadow-sm">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle navigation menu</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] border-l border-border/50 bg-background flex flex-col p-0">
                <SheetHeader className="p-6 border-b border-border/10">
                  <SheetTitle className="text-left text-2xl font-semibold tracking-tight text-primary leading-tight">EataLyft</SheetTitle>
                  <SheetDescription className="text-left text-xs font-medium uppercase tracking-widest opacity-60">
                    Core services · Agent fulfillment · XAF payments
                  </SheetDescription>
                </SheetHeader>
                
                <div className="flex-1 overflow-y-auto py-6">
                  <nav className="flex flex-col px-2">
                      {navLinks.map((link) => (
                      <Link
                          key={link.href}
                          href={link.href}
                          className="flex items-center h-14 px-4 rounded-xl text-lg font-bold transition-all hover:bg-accent hover:text-primary active:scale-95"
                          onClick={() => setMobileMenuOpen(false)}
                          prefetch={false}
                      >
                          {t(link.label) === link.label ? link.label : t(link.label)}
                      </Link>
                      ))}
                  </nav>
                </div>

                <div className="p-6 border-t border-border/10 bg-secondary/20 space-y-6">
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-bold uppercase tracking-widest opacity-60">Preferences</span>
                        <div className="flex items-center gap-2">
                          <LanguageToggleButton />
                          <ThemeToggleButton />
                        </div>
                    </div>

                    {/* PWA Install in mobile menu */}
                    {!isStandalone && (isInstallable || isIOS) && (
                      <button
                        onClick={async () => {
                          if (isIOS) { setShowIOSGuide(true); return; }
                          await promptInstall();
                        }}
                        className="w-full h-12 rounded-xl font-bold uppercase tracking-widest text-sm bg-primary text-white flex items-center justify-center gap-2 shadow-lg shadow-primary/20 active:scale-95 transition-transform"
                      >
                        <Download className="w-4 h-4" />
                        Install EataLyft App
                      </button>
                    )}

                    <div className="flex flex-col gap-3">
                        {user ? (
                        <>
                            <Button className="w-full h-12 rounded-xl font-bold uppercase tracking-widest text-sm" asChild onClick={() => setMobileMenuOpen(false)} disabled={!dashboardUrl}>
                                <Link href={dashboardUrl || '#'}>{t('go_to_dashboard')}</Link>
                            </Button>
                            <Button variant="ghost" className="w-full h-12 rounded-xl font-bold uppercase tracking-widest text-sm text-destructive" onClick={() => { handleLogout(); setMobileMenuOpen(false); }}>
                                <LogOut className="mr-2 h-4 w-4" />
                                {t('logout')}
                            </Button>
                        </>
                        ) : (
                        <>
                            <Button variant="outline" className="w-full h-12 rounded-xl font-bold uppercase tracking-widest text-sm" asChild onClick={() => setMobileMenuOpen(false)}>
                                <Link href="/user/login">{t('login')}</Link>
                            </Button>
                            <Button className="w-full h-12 rounded-xl font-bold uppercase tracking-widest text-sm shadow-lg shadow-primary/20" asChild onClick={() => setMobileMenuOpen(false)}>
                                <Link href="/user/signup">{t('signup')}</Link>
                            </Button>
                        </>
                        )}
                    </div>
                </div>
            </SheetContent>
            </Sheet>
        )}
        </div>
      </div>

      {/* iOS Install Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-end justify-center p-4" onClick={() => setShowIOSGuide(false)}>
          <div
            className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-zinc-700/60"
            style={{ animation: 'iosSlideUp 0.3s ease-out' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-zinc-700/60">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-red-500" />
                <h3 className="font-bold text-white text-sm">Add EataLyft to Home Screen</h3>
              </div>
              <button onClick={() => setShowIOSGuide(false)} className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors rounded-full">
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4">
              {[
                { step: 1, icon: '⎋', text: 'Tap the <strong>Share</strong> button at the bottom of Safari' },
                { step: 2, icon: '➕', text: 'Scroll and tap <strong>"Add to Home Screen"</strong>' },
                { step: 3, icon: '✓',  text: 'Tap <strong>"Add"</strong> in the top-right corner' },
              ].map(({ step, icon, text }) => (
                <div key={step} className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-red-600/20 border border-red-600/30 text-red-400 font-bold text-xs flex items-center justify-center">{step}</div>
                  <span className="flex-1 pt-1 text-xs text-zinc-300 leading-relaxed" dangerouslySetInnerHTML={{ __html: text }} />
                  <span className="text-lg">{icon}</span>
                </div>
              ))}
            </div>
            <div className="p-4 pt-0">
              <button onClick={() => setShowIOSGuide(false)} className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl transition-colors text-sm">Got it</button>
            </div>
          </div>
        </div>
      )}
      <style>{`
        @keyframes iosSlideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </header>
  );
}
