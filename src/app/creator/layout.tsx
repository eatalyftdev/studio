'use client';

/**
 * Creator layout — guard + theme provider preserved verbatim,
 * chrome unified on PanelShell.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { CreatorThemeProvider } from '@/components/creator/theme-context';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { creatorPanel } from '@/components/shell/panel-config';

const AUTH_PAGES = ['/creator', '/creator/login', '/creator/signup'];

export default function CreatorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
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

    if (isAuthPage) {
        return <CreatorThemeProvider><main className="bg-background min-h-dvh">{children}</main></CreatorThemeProvider>;
    }

    if (isUserLoading || isCheckingRole) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-background">
                <LoadingSpinner />
            </div>
        );
    }

    if (!isAuthorized) return null;

    const name = user?.displayName || user?.email || 'Creator';
    const roleLabel = userRole === 'influencer' ? 'Influencer' : 'Creator';
    const logout = () => {
        if (auth) performLogout(auth, '/creator/login');
    };

    return (
        <CreatorThemeProvider>
            <PanelShell
                config={creatorPanel}
                profile={{
                    name,
                    role: roleLabel,
                    avatarUrl: user?.photoURL || undefined,
                    links: [{ href: '/creator/profile', label: 'Profile' }],
                    onLogout: logout,
                }}
                sidebarProfile={{ name, role: roleLabel, avatarUrl: user?.photoURL || undefined, onLogout: logout }}
                showCurrency
            >
                {children}
            </PanelShell>
        </CreatorThemeProvider>
    );
}
