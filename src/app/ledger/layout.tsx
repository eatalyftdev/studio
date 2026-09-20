'use client';

/**
 * Ledger layout — guard preserved verbatim, chrome unified on PanelShell.
 * Auth pages keep their dark `#0D1611` wrapper.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useRouter, usePathname, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { resolveUserRole } from '@/lib/resolve-user-role';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { ledgerPanel } from '@/components/shell/panel-config';

/**
 * @fileOverview Universal Accounting Authorization Guard & Layout.
 * Synchronizes session data with the accountant role node.
 */
export default function LedgerLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();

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
                const role = await resolveUserRole(user, firestore);
                if (['accountant', 'admin', 'super_admin'].includes(role)) {
                    setIsAuthorized(true);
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

    const name = user?.displayName || user?.email || 'Ledger';
    const logout = () => {
        if (auth) performLogout(auth, '/ledger/login');
    };

    return (
        <PanelShell
            config={ledgerPanel}
            profile={{
                name,
                role: 'Accountant',
                avatarUrl: user?.photoURL || undefined,
                links: [],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: 'Accountant', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
            showCurrency
        >
            {children}
        </PanelShell>
    );
}
