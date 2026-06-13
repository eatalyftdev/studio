'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { resolveUserRole } from '@/lib/resolve-user-role';
import LoadingSpinner from '@/components/loading-spinner';
import NannySidebar from '@/components/nanny/nanny-sidebar';
import NannyNav from '@/components/nanny/nanny-nav';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';

export default function NannyLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const isMobile = useIsMobile();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/nanny/login' || pathname === '/nanny/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/nanny/login');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const role = await resolveUserRole(user, firestore);
                if (['nanny', 'admin', 'super_admin'].includes(role)) {
                    setIsAuthorized(true);
                } else {
                    if (!isAuthPage) router.replace('/unauthorized');
                }
            } catch (e) {
                console.error("[Nanny Guard] Audit failure:", e);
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
            {!isMobile && <NannySidebar />}
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col relative overflow-hidden">
                    <main className="flex-1 overflow-hidden relative">
                        {children}
                    </main>
                    {isMobile && <NannyNav />}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

