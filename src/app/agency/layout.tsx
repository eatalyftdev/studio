'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import AgencySidebar from '@/components/agency/agency-sidebar';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { usePathname } from 'next/navigation';

export default function AgencyLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/agency/login' || pathname === '/agency/register';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/agency/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkAgencyRole = async () => {
            if (!firestore) return;

            try {
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'agency_manager' || role === 'sub_agent' || role === 'agency') {
                        setIsAuthorized(true);
                        setIsCheckingRole(false);
                        return;
                    }
                }

                const agencySnap = await getDoc(doc(firestore, 'agencies', user.uid));
                if (agencySnap.exists()) {
                    setIsAuthorized(true);
                } else {
                    if (!isAuthPage) {
                        setIsAuthorized(false);
                        router.replace('/unauthorized');
                    }
                }
            } catch (error) {
                console.error('[Agency] Auth check failed:', error);
                if (!isAuthPage) setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkAgencyRole();
    }, [user, isUserLoading, firestore, router, isAuthPage]);

    if (isUserLoading || isCheckingRole) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-background">
                <LoadingSpinner />
            </div>
        );
    }

    if (isAuthPage) {
        return <main className="bg-background min-h-dvh">{children}</main>;
    }

    if (!isAuthorized) return null;

    return (
        <SidebarProvider>
            <AgencySidebar />
            <SidebarInset className="bg-background">
                <div className="w-full flex-1 flex flex-col p-4 md:p-6 lg:p-8">
                    {children}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}


