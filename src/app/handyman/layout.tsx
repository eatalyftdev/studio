'use client';

/**
 * Handyman layout — guard preserved verbatim, chrome unified on PanelShell.
 * Per-page HandymanNav (with Mission toggle) is preserved; shell renders no tab bar.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { resolveUserRole } from '@/lib/resolve-user-role';
import { performLogout } from '@/lib/logout';
import LoadingSpinner from '@/components/loading-spinner';
import { PanelShell } from '@/components/shell/PanelShell';
import { handymanPanel } from '@/components/shell/panel-config';

export default function HandymanLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/handyman/login' || pathname === '/handyman/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/handyman/login');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const role = await resolveUserRole(user, firestore);
                if (['handyman', 'admin', 'super_admin'].includes(role)) {
                    setIsAuthorized(true);
                } else {
                    if (!isAuthPage) router.replace('/unauthorized');
                }
            } catch (e) {
                console.error("[Handyman Guard] Audit failure:", e);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router, isAuthPage]);

    if (isAuthPage) return <main className="min-h-screen bg-background">{children}</main>;

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;

    if (!isAuthorized) return null;

    const name = user?.displayName || user?.email || 'FixHub Pro';
    const logout = () => {
        if (auth) performLogout(auth, '/handyman/login');
    };

    return (
        <PanelShell
            config={handymanPanel}
            profile={{
                name,
                role: 'FixHub Pro',
                avatarUrl: user?.photoURL || undefined,
                links: [{ href: '/handyman/profile', label: 'Identity' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: 'FixHub Pro', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
        >
            {children}
        </PanelShell>
    );
}
