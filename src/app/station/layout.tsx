'use client';

/**
 * Station layout — guard preserved verbatim, chrome unified on PanelShell.
 * Per-page StationNav pill is preserved, so the shell renders no tab bar.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { resolveUserRole } from '@/lib/resolve-user-role';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { stationPanel } from '@/components/shell/panel-config';

export default function StationLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const firestore = useFirestore();
    const [isChecking, setIsChecking] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/signup/station/login');
            setIsChecking(false);
            return;
        }

        const check = async () => {
            if (!firestore) return;
            try {
                const role = await resolveUserRole(user, firestore);
                if (role === 'sub_agent') {
                    setIsAuthorized(true);
                    setIsChecking(false);
                    return;
                }
                // Not a sub_agent — redirect to appropriate portal
                if (role === 'agency_manager') {
                    router.replace('/agency/dashboard');
                } else {
                    router.replace('/signup/station/login');
                }
                setIsAuthorized(false);
            } catch {
                setIsAuthorized(false);
                router.replace('/signup/station/login');
            } finally {
                setIsChecking(false);
            }
        };

        check();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isChecking) return <LoadingSpinner />;
    if (!isAuthorized) return null;

    const name = user?.displayName || user?.email || 'Station';
    const logout = () => {
        if (auth) performLogout(auth, '/signup/station/login');
    };

    return (
        <PanelShell
            config={stationPanel}
            profile={{
                name,
                role: 'Station Operator',
                avatarUrl: user?.photoURL || undefined,
                links: [{ href: '/station/profile', label: 'Profile' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: 'Station Operator', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
        >
            {children}
        </PanelShell>
    );
}
