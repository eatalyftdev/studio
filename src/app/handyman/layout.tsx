'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import HandymanSidebar from '@/components/handyman/handyman-sidebar';
import HandymanNav from '@/components/handyman/handyman-nav';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';

export default function HandymanLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const isMobile = useIsMobile();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/handyman/login' || pathname === '/handyman/register';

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
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'handyman' || role === 'admin' || role === 'super_admin') {
                        setIsAuthorized(true);
                    } else {
                        if (!isAuthPage) router.replace('/unauthorized');
                    }
                } else {
                    const handymanSnap = await getDoc(doc(firestore, 'handymen', user.uid));
                    if (handymanSnap.exists()) {
                        setIsAuthorized(true);
                    } else {
                        if (!isAuthPage) router.replace('/unauthorized');
                    }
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

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;

    if (isAuthPage) return <main className="min-h-screen bg-background">{children}</main>;

    if (!isAuthorized) return null;

    return (
        <SidebarProvider>
            {!isMobile && <HandymanSidebar />}
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col relative overflow-hidden">
                    <main className="flex-1 overflow-hidden relative">
                        {children}
                    </main>
                    {isMobile && <HandymanNav />}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

