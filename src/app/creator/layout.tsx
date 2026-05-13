'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import PortalSidebar from '@/components/creator/portal-sidebar';
import PortalMobileNav from '@/components/creator/portal-mobile-nav';
import { CreatorThemeProvider } from '@/components/creator/theme-context';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';

const AUTH_PAGES = ['/creator', '/creator/login', '/creator/register'];

export default function CreatorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [userRole, setUserRole] = useState<string>('creator');

    const isAuthPage = AUTH_PAGES.some(p => pathname === p || pathname.startsWith(p + '/')) && !pathname.includes('/dashboard'); 
    // Simplified auth page check: if it's in AUTH_PAGES and not a subpage of dashboard

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            setIsCheckingRole(false);
            if (!isAuthPage) router.replace('/creator/login');
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const snap = await getDoc(doc(firestore, 'users', user.uid));
                if (snap.exists()) {
                    const role = snap.data().role;
                    if (role === 'creator' || role === 'influencer') {
                        setUserRole(role);
                        setIsAuthorized(true);
                        setIsCheckingRole(false);
                        return;
                    }
                }
                router.replace('/unauthorized');
            } catch {
                router.replace('/creator/login');
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router, isAuthPage]);

    if (isUserLoading || isCheckingRole) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-background">
                <LoadingSpinner />
            </div>
        );
    }

    if (isAuthPage) {
        return <CreatorThemeProvider><main className="bg-background min-h-dvh">{children}</main></CreatorThemeProvider>;
    }

    if (!isAuthorized) return null;

    return (
        <CreatorThemeProvider>
            <SidebarProvider>
                <PortalSidebar userRole={userRole} />
                <SidebarInset className="bg-background">
                    <div className="w-full flex-1 flex flex-col relative overflow-hidden">
                        {children}
                        <PortalMobileNav />
                    </div>
                </SidebarInset>
            </SidebarProvider>
        </CreatorThemeProvider>
    );
}

