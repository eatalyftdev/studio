
'use client';

import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { Home, Wallet, History, Settings, QrCode } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { ReactNode, useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

const navItems = [
  { href: '/driver/dashboard', label: 'Home', icon: Home },
  { href: '/driver/wallet', label: 'Wallet', icon: Wallet },
  { href: '/driver/scan', label: 'Scan', icon: QrCode, isCentral: true },
  { href: '/driver/history', label: 'History', icon: History },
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
            if (!isAuthPage) {
                router.replace('/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkDriverRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            const driverDocRef = doc(firestore, 'drivers', user.uid);
            const driverDoc = await getDoc(driverDocRef);
            if (driverDoc.exists()) {
                setIsDriver(true);
            } else {
                 if (!isAuthPage) {
                   notFound();
                }
            }
            setIsCheckingRole(false);
        };
        checkDriverRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname]);

    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthPage && !isDriver) {
        return notFound();
    }
    
    // Only show nav on the main dashboard page for this design
    const showNav = pathname === '/driver/dashboard';

  return (
    <div>
      <main>{children}</main>
       {showNav && (
        <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background-dark/95 backdrop-blur-lg border-t border-white/5 max-w-md mx-auto">
            <div className="flex items-center justify-around h-20 pb-2">
            {navItems.map((item) => {
                const isActive = item.href === pathname;
                
                if (item.isCentral) {
                    return (
                        <Link key={item.label} href={item.href} className="-mt-8">
                             <div className="flex items-center justify-center size-14 rounded-full bg-primary text-white shadow-lg shadow-primary/40 hover:scale-105 transition-transform">
                                <item.icon className="text-[28px]" />
                             </div>
                        </Link>
                    )
                }

                return (
                    <Link key={item.label} href={item.href} className={cn("flex flex-col items-center justify-center gap-1 w-16 group transition-colors", isActive ? "text-primary" : "text-white/40 hover:text-white")}>
                        <item.icon className={cn("transition-transform group-hover:scale-110", isActive && "fill-current")} />
                        <span className="text-[10px] font-medium">{item.label}</span>
                    </Link>
                );
            })}
            </div>
        </nav>
      )}
    </div>
  );
}
