'use client';

/**
 * Hotel layout — guard preserved verbatim, chrome unified on PanelShell.
 * Per-page HotelNav (with Live toggle) is preserved; shell renders no tab bar.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useRouter, usePathname, notFound } from 'next/navigation';
import { resolveUserRole } from '@/lib/resolve-user-role';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { hotelPanel } from '@/components/shell/panel-config';
import HotelNav from '@/components/hotel/hotel-nav';

/**
 * @fileOverview Universal Hospitality Authorization & Layout Core.
 * Synchronizes session data with the hotel_manager role and provides
 * a high-fidelity navigation system for both mobile and web.
 */
export default function HotelLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();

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
                const role = await resolveUserRole(user, firestore);
                if (['hotel', 'hotel_manager', 'admin', 'super_admin'].includes(role)) {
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

    const name = user?.displayName || user?.email || 'Hotel';
    const logout = () => {
        if (auth) performLogout(auth, '/hotel/login');
    };

    return (
        <PanelShell
            config={hotelPanel}
            profile={{
                name,
                role: 'Hotel Manager',
                avatarUrl: user?.photoURL || undefined,
                links: [{ href: '/hotel/profile', label: 'Config' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: 'Hotel Manager', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
            showCurrency
        >
            {children}
            <HotelNav />
        </PanelShell>
    );
}
