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

    const isAuthPage = pathname === '/hotel/login' || pathname === '/hotel/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/hotel/login');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'hotel' || role === 'hotel_manager' || role === 'admin' || role === 'super_admin') {
                        setIsAuthorized(true);
                        setIsCheckingRole(false);
                        return;
                    }
                }

                const hotelSnap = await getDoc(doc(firestore, 'hotels', user.uid));
                if (hotelSnap.exists()) {
                    setIsAuthorized(true);
                } else {
                    if (!isAuthPage) router.replace('/unauthorized');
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

    if (isAuthPage) return <main className="min-h-screen bg-background">{children}</main>;

    if (!isAuthorized) return null;

    return (
        <SidebarProvider>
            {!isMobile && <HotelSidebar />}
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col p-4 md:p-6 lg:p-8">
                    {children}
                </div>
                {isMobile && <HotelNav />}
            </SidebarInset>
        </SidebarProvider>
    );
}

