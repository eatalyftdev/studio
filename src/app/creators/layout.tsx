'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import PortalSidebar from '@/components/creators/portal-sidebar';
import PortalMobileNav from '@/components/creators/portal-mobile-nav';
import { CreatorThemeProvider } from '@/components/creators/theme-context';

const AUTH_PAGES = ['/creators', '/creators/login'];

export default function CreatorsLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [userRole, setUserRole] = useState<string>('creator');

    const isAuthPage = AUTH_PAGES.includes(pathname);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            setIsCheckingRole(false);
            if (!isAuthPage) router.replace('/creators/login');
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
                router.replace('/creators/login');
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router, isAuthPage]);

    if (isAuthPage) {
        return <CreatorThemeProvider>{children}</CreatorThemeProvider>;
    }

    if (isUserLoading || isCheckingRole) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#070707]">
                <LoadingSpinner />
            </div>
        );
    }

    if (!isAuthorized) return null;

    return (
        <CreatorThemeProvider>
            <div className="flex h-screen w-full bg-[#070707] text-white overflow-hidden">
                <PortalSidebar userRole={userRole} />
                <main className="flex-1 overflow-y-auto overflow-x-hidden relative">
                    {children}
                </main>
                <PortalMobileNav />
            </div>
        </CreatorThemeProvider>
    );
}
