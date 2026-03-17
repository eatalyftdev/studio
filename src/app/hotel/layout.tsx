'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useRouter, usePathname, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import HotelSidebar from '@/components/hotel/hotel-sidebar';
import HotelNav from '@/components/hotel/hotel-nav';
import { useIsMobile } from '@/hooks/use-mobile';

/**
 * @fileOverview Universal Hospitality Authorization & Layout Core.
 * Synchronizes session data with the hotel_manager role and provides
 * a high-fidelity navigation system for both mobile and web.
 */
export default function HotelLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const isMobile = useIsMobile();
    
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/login/hotel' || pathname === '/signup/hotel';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/login/hotel');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
                return;
            }
            try {
                // Primary Auth Node: Check role attribute in users collection
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists() && userSnap.data().role === 'hotel_manager') {
                    setIsAuthorized(true);
                } else {
                    // Secondary Auth Node: Check hotels collection for direct entry
                    const hotelSnap = await getDoc(doc(firestore, 'hotels', user.uid));
                    setIsAuthorized(hotelSnap.exists());
                }
            } catch (e) {
                console.error("[Hospitality Guard] Audit failure:", e);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router, isAuthPage]);

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;
    if (!isAuthPage && !isAuthorized) return notFound();

    if (isAuthPage) return <main>{children}</main>;

    return (
        <SidebarProvider>
            <div className="flex min-h-screen w-full bg-background font-display transition-colors duration-700">
                {!isMobile && <HotelSidebar />}
                <SidebarInset className="flex flex-col flex-1 min-w-0">
                    <main className="flex-1 flex flex-col">
                        {children}
                    </main>
                    {isMobile && <HotelNav />}
                </SidebarInset>
            </div>
        </SidebarProvider>
    );
}
