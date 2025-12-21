
'use client';

import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { Home, Wallet, Map as MapIcon, Settings, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore } from '@/firebase';
import { ReactNode, useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Head from 'next/head';

const navItems = [
  { href: '/driver/dashboard', label: 'Dashboard', icon: Home },
  { href: '/driver/map', label: 'Map', icon: MapIcon },
  { href: '/driver/request', label: 'Request', icon: 'add', isCentral: true },
  { href: '/driver/wallet', label: 'Wallet', icon: Wallet },
  { href: '/driver/settings', label: 'Settings', icon: Settings },
];

export default function DriverLayout({
  children,
}: {
  children: ReactNode;
}) {
    const pathname = usePathname();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isDriver, setIsDriver] = useState(false);

    const isAuthPage = pathname === '/driver/login' || pathname === '/signup/driver' || pathname === '/signup/driver/register';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            // If user is not logged in and not on an auth page, redirect to driver login.
            if (!isAuthPage) {
                router.replace('/driver/login');
            }
            setIsCheckingRole(false);
            return;
        }

        // If user is logged in, check their role.
        const checkDriverRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            const driverDocRef = doc(firestore, 'drivers', user.uid);
            try {
                const driverDoc = await getDoc(driverDocRef);
                if (driverDoc.exists()) {
                    setIsDriver(true);
                    // If they are a driver and on an auth page, redirect to dashboard.
                    if (isAuthPage) {
                        router.replace('/driver/dashboard');
                    }
                } else {
                    setIsDriver(false);
                    // If they are NOT a driver and trying to access a protected page, show notFound.
                    if (!isAuthPage) {
                       notFound();
                    }
                }
            } catch (error) {
                console.error("Error checking driver role:", error);
                // In case of error, deny access to protected pages.
                if (!isAuthPage) {
                    notFound();
                }
            } finally {
                setIsCheckingRole(false);
            }
        };
        
        checkDriverRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname]);

    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }
    
    // This final check ensures non-drivers can't see driver pages,
    // while still allowing auth pages to render for everyone.
    if (!isAuthPage && !isDriver) {
        return notFound();
    }
    
    const showNav = !isAuthPage && pathname !== '/driver/map';

  return (
    <>
      <Head>
        <link rel="manifest" href="/driver-manifest.json" />
        <meta name="theme-color" content="#1a0c0c" />
      </Head>
      <div className="max-w-md mx-auto bg-background-dark">
        <main>{children}</main>
        {showNav && (
          <div className="fixed bottom-0 w-full max-w-md bg-background-dark/95 backdrop-blur-lg border-t border-surface-highlight/30 z-50">
              <div className="flex justify-around items-center h-[70px] px-2">
                  {navItems.map((item) => {
                      const isActive = item.href === pathname;
                      if (item.isCentral) {
                          return (
                              <div key={item.label} className="relative -top-5">
                                  <button className="size-14 rounded-full bg-primary flex items-center justify-center shadow-[0_4px_14px_rgba(242,13,13,0.5)] border-4 border-background-dark">
                                      <span className="material-symbols-outlined text-white text-3xl">add</span>
                                  </button>
                              </div>
                          )
                      }

                      return (
                          <Link key={item.label} href={item.href} className={cn("flex flex-col items-center justify-center gap-1 w-full h-full", isActive ? "text-primary" : "text-white/40 hover:text-white transition")}>
                              <item.icon className={cn("h-6 w-6", isActive && "fill-current")} />
                              <span className="text-[10px] font-bold">{item.label}</span>
                          </Link>
                      )
                  })}
              </div>
          </div>
        )}
      </div>
    </>
  );
}
