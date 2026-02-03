"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet";
import { Menu, User as UserIcon, LogOut, Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUser, useAuth, useFirestore } from "@/firebase";
import { signOut } from "firebase/auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useTranslation } from "@/lib/i18n.tsx";
import { doc, getDoc } from "firebase/firestore";

const navLinks = [
  { href: "/#home", label: "nav_home" },
  { href: "/#services", label: "nav_services" },
  { href: "/#restaurants", label: "nav_restaurants" },
  { href: "/#offers", label: "nav_offers" },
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
    <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full">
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
    <Button variant="ghost" size="icon" onClick={toggleLanguage} className="w-auto px-2 rounded-full">
      <span className="text-sm font-semibold">{language === 'en' ? 'EN' : 'FR'}</span>
      <span className="sr-only">Toggle language</span>
    </Button>
  );
}


export default function Header() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const [isClient, setIsClient] = useState(false);
  const { t } = useTranslation();
  const [dashboardUrl, setDashboardUrl] = useState<string | null>(null);

  useEffect(() => {
    setIsClient(true);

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
                    default:
                        setDashboardUrl('/dashboard');
                }
            } else {
                 setDashboardUrl('/dashboard');
            }
        } catch (error) {
            console.error("Error checking user role:", error);
            setDashboardUrl('/dashboard');
        }
    };

    if (!isUserLoading) {
        checkUserRole();
    }
  }, [user, isUserLoading, firestore]);


  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      setDashboardUrl('/login');
    }
  };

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
        "sticky top-0 z-50 w-full transition-all duration-300",
        isScrolled ? "bg-background/80 backdrop-blur-sm shadow-md" : "bg-transparent"
      )}
    >
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-6">
        <Link href="/#home" className="flex items-center gap-2 group" prefetch={false}>
          <span className="text-2xl font-bold font-headline text-foreground transition-colors duration-300 group-hover:text-primary">
            Eatalyft
          </span>
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium transition-colors hover:text-primary relative group"
              prefetch={false}
            >
              {t(link.label)}
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-primary transition-all duration-300 group-hover:w-full"></span>
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
           <ThemeToggleButton />
           <LanguageToggleButton />
          {isUserLoading ? null : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-10 w-10 rounded-full">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                    <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{user.displayName || 'User'}</p>
                    <p className="text-xs leading-none text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild disabled={!dashboardUrl}>
                  <Link href={dashboardUrl || '#'}>
                    <UserIcon className="mr-2 h-4 w-4" />
                    <span>{t('dashboard')}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>{t('logout')}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" asChild>
                <Link href="/login">{t('login')}</Link>
              </Button>
              <Button asChild>
                <Link href="/signup">{t('signup')}</Link>
              </Button>
            </>
          )}
        </div>
        {isClient && (
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="md:hidden">
                <Menu className="h-6 w-6" />
                <span className="sr-only">Toggle navigation menu</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="right">
                <SheetHeader className="sr-only">
                  <SheetTitle>Mobile Menu</SheetTitle>
                  <SheetDescription>
                    Navigate through the Eatalyft website.
                  </SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-6 p-6 h-full">
                <Link
                    href="/#home"
                    className="flex items-center gap-2"
                    prefetch={false}
                    onClick={() => setMobileMenuOpen(false)}
                >
                    <span className="text-2xl font-bold font-headline">
                    Eatalyft
                    </span>
                </Link>
                <nav className="flex flex-col gap-4">
                    {navLinks.map((link) => (
                    <Link
                        key={link.href}
                        href={link.href}
                        className="text-lg font-medium transition-colors hover:text-primary"
                        onClick={() => setMobileMenuOpen(false)}
                        prefetch={false}
                    >
                        {t(link.label)}
                    </Link>
                    ))}
                </nav>
                <div className="flex flex-col gap-4 border-t pt-6 mt-auto">
                        {user ? (
                        <>
                            <Button variant="outline" asChild onClick={() => setMobileMenuOpen(false)} disabled={!dashboardUrl}>
                                <Link href={dashboardUrl || '#'}>{t('go_to_dashboard')}</Link>
                            </Button>
                            <Button variant="destructive" onClick={() => { handleLogout(); setMobileMenuOpen(false); }}>
                                <LogOut className="mr-2 h-4 w-4" />
                                {t('logout')}
                            </Button>
                        </>
                        ) : (
                        <>
                            <Button variant="outline" asChild onClick={() => setMobileMenuOpen(false)}>
                                <Link href="/login">{t('login')}</Link>
                            </Button>
                            <Button asChild onClick={() => setMobileMenuOpen(false)}>
                                <Link href="/signup">{t('signup')}</Link>
                            </Button>
                        </>
                        )}
                    <div className="flex items-center justify-between mt-4">
                        <span className="text-sm font-medium">Appearance</span>
                        <ThemeToggleButton />
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Language</span>
                        <LanguageToggleButton />
                    </div>
                </div>
                </div>
            </SheetContent>
            </Sheet>
        )}
      </div>
    </header>
  );
}