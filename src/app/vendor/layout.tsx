'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { SidebarProvider } from '@/components/ui/sidebar';
import VendorSidebar from '@/components/vendor/vendor-sidebar';
import { SidebarInset } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import VendorNav from '@/components/vendor/vendor-nav';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isVendor, setIsVendor] = useState(false);
    const isMobile = useIsMobile();

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/register';

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        if (theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    }, []);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/vendor/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkVendorRole = async () => {
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
                return;
            }
            const vendorDocRef = doc(firestore, 'vendors', user.uid);
            try {
                const vendorDoc = await getDoc(vendorDocRef);
                if (vendorDoc.exists()) {
                    setIsVendor(true);
                } else {
                    if (!isAuthPage) {
                       notFound();
                    }
                }
            } catch (error) {
                if (!isAuthPage) notFound();
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkVendorRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname]);


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthPage && !isVendor) {
        return notFound();
    }
    
    if (isAuthPage) {
        return <main className="bg-background min-h-dvh">{children}</main>;
    }
    
    if (isMobile) {
        return (
            <main className="flex flex-col min-h-dvh bg-background">
                <div className="flex-1 overflow-y-auto">
                  {children}
                </div>
                <VendorNav />
            </main>
        )
    }

    return (
        <SidebarProvider>
            <VendorSidebar />
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col p-4 md:p-6 lg:p-8">
                  {children}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

