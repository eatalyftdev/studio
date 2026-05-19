'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import DispatchSidebar from '@/components/dispatch/dispatch-sidebar';
import DispatchNav from '@/components/dispatch/dispatch-nav';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePathname } from 'next/navigation';

export default function DispatchLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const isMobile = useIsMobile();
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


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (isAuthPage) {
        return <main className="bg-background min-h-dvh">{children}</main>;
    }

    if (!isAuthorized) {
        return null;
    }

    return (
        <SidebarProvider>
            {!isMobile && <DispatchSidebar />}
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col relative overflow-hidden">
                    <main className="flex-1 overflow-hidden relative p-4 md:p-6 lg:p-8">
                        {children}
                    </main>
                    {isMobile && <DispatchNav />}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

