'use client';

/**
 * Station layout — guard preserved verbatim, chrome unified on PanelShell.
 * Mobile nav is the shared RoleDock rendered by the shell.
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
    const [stationProfile, setStationProfile] = useState<{ name?: string; stationName?: string; avatarUrl?: string } | null>(null);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/station/login');
            setIsChecking(false);
            return;
        }

        const check = async () => {
            if (!firestore) return;
            try {
                const role = await resolveUserRole(user, firestore);
                if (role === 'sub_agent') {
                    const [subSnap, userSnap] = await Promise.all([
                        getDoc(doc(firestore, 'sub_agents', user.uid)).catch(() => null),
                        getDoc(doc(firestore, 'users', user.uid)).catch(() => null),
                    ]);
                    const data = (subSnap?.exists() ? subSnap.data() : userSnap?.exists() ? userSnap.data() : {}) as Record<string, unknown>;
                    setStationProfile({
                        name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : undefined,
                        stationName: typeof data.stationName === 'string' && data.stationName.trim() ? data.stationName.trim() : undefined,
                        avatarUrl: typeof data.photoURL === 'string' ? data.photoURL : typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
                    });
                    setIsAuthorized(true);
                    setIsChecking(false);
                    return;
                }
                // Not a sub_agent — redirect to appropriate portal
                if (role === 'agency_manager') {
                    router.replace('/agency/dashboard');
                } else {
                    router.replace('/station/login');
                }
                setIsAuthorized(false);
            } catch {
                setIsAuthorized(false);
                router.replace('/station/login');
            } finally {
                setIsChecking(false);
            }
        };

        check();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isChecking) return <LoadingSpinner />;
    if (!isAuthorized) return null;

    const name = stationProfile?.name || user?.displayName || user?.email || 'Station Operator';
    const roleLabel = stationProfile?.stationName ? `${stationProfile.stationName} · Station` : 'Station Operator';
    const avatarUrl = stationProfile?.avatarUrl || user?.photoURL || undefined;
    const logout = () => {
        if (auth) void performLogout(auth, '/station/login');
    };

    return (
        <PanelShell
            config={stationPanel}
            showCurrency
            profile={{
                name,
                role: roleLabel,
                avatarUrl,
                links: [{ href: '/station/profile', label: 'Profile' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: roleLabel, avatarUrl, onLogout: logout }}
        >
            {children}
        </PanelShell>
    );
}
