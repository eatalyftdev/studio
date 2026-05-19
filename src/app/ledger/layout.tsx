
'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter, usePathname, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import LedgerSidebar from '@/components/ledger/ledger-sidebar';
import LedgerNav from '@/components/ledger/ledger-nav';
import { useIsMobile } from '@/hooks/use-mobile';

/**
 * @fileOverview Universal Accounting Authorization Guard & Layout.
 * Synchronizes session data with the accountant role node.
 */
export default function LedgerLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const isMobile = useIsMobile();
    
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/ledger/login' || pathname === '/ledger/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/ledger/login');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'accountant' || role === 'admin' || role === 'super_admin') {
                        setIsAuthorized(true);
                    } else {
                        if (!isAuthPage) router.replace('/unauthorized');
                    }
                } else {
                    if (!isAuthPage) router.replace('/unauthorized');
                }
            } catch (e) {
                console.error("[Accounting Guard] Audit failure:", e);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router, isAuthPage]);

    if (isAuthPage) return <div style={{ minHeight: '100vh', background: '#0D1611' }}>{children}</div>;

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;

    if (!isAuthorized) return null;

    return (
        <SidebarProvider>
            {!isMobile && <LedgerSidebar />}
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col p-4 md:p-6 lg:p-8">
                    {children}
                </div>
                {isMobile && <LedgerNav />}
            </SidebarInset>
        </SidebarProvider>
    );
}

