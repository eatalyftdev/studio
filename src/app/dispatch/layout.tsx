'use client';

/**
 * Dispatch layout — guard preserved verbatim, chrome unified on PanelShell.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { performLogout } from '@/lib/logout';
import { usePathname } from 'next/navigation';
import { PanelShell } from '@/components/shell/PanelShell';
import { dispatchPanel } from '@/components/shell/panel-config';

export default function DispatchLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/dispatch/login' || pathname === '/dispatch/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/dispatch/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkDispatchRole = async () => {
            if (!firestore) return;

            try {
                const userDocRef = doc(firestore, 'users', user.uid);
                const userSnap = await getDoc(userDocRef);

                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'dispatch' || role === 'admin' || role === 'super_admin' || role === 'dispatcher') {
                        setIsAuthorized(true);
                    } else {
                        if (!isAuthPage) router.replace('/unauthorized');
                    }
                } else {
                    if (!isAuthPage) router.replace('/unauthorized');
                }
            } catch (error) {
                console.error("[Authorization Hub] Audit failure:", error);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkDispatchRole();

    }, [user, isUserLoading, firestore, router, isAuthPage]);


    if (isAuthPage) {
        return <main className="bg-background min-h-dvh">{children}</main>;
    }

    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthorized) {
        return null;
    }

    const name = user?.displayName || user?.email || 'Dispatch';
    const logout = () => {
        if (auth) performLogout(auth, '/dispatch/login');
    };

    return (
        <PanelShell
            config={dispatchPanel}
            profile={{
                name,
                role: 'Dispatcher',
                avatarUrl: user?.photoURL || undefined,
                links: [{ href: '/dispatch/settings', label: 'Profile Config' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: 'Dispatcher', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
        >
            {children}
        </PanelShell>
    );
}
