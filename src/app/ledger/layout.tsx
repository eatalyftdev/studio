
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

    const isAuthPage = pathname === '/ledger/account/login';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/ledger/account/login');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
                return;
            }
            try {
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'accountant' || role === 'admin' || role === 'super_admin') {
                        setIsAuthorized(true);
                    }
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

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;
    if (!isAuthPage && !isAuthorized) return notFound();

    if (isAuthPage) return <main className="min-h-screen bg-background">{children}</main>;

    return (
        <SidebarProvider>
            <div className="flex min-h-screen w-full bg-background font-display transition-colors duration-700">
                {!isMobile && <LedgerSidebar />}
                <SidebarInset className="flex flex-col flex-1 min-w-0 overflow-hidden">
                    <main className="flex-1 flex flex-col overflow-y-auto no-scrollbar">
                        {children}
                    </main>
                    {isMobile && <LedgerNav />}
                </SidebarInset>
            </div>
        </SidebarProvider>
    );
}
