'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import DispatchSidebar from '@/components/dispatch/dispatch-sidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

/**
 * @fileOverview Dispatch Authorization Guard & Layout.
 * Synchronizes session data with role-based access nodes for Dispatch personnel.
 */
export default function DispatchLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/admin/dispatch/login');
            setIsCheckingRole(false);
            return;
        }

        const checkDispatchRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            
            try {
                const userDocRef = doc(firestore, 'users', user.uid);
                const userSnap = await getDoc(userDocRef);
                
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    if (role === 'dispatch' || role === 'admin' || role === 'super_admin') {
                        setIsAuthorized(true);
                    }
                }
            } catch (error) {
                console.error("[Authorization Hub] Audit failure:", error);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkDispatchRole();

    }, [user, isUserLoading, firestore, router]);


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthorized) {
        return notFound();
    }

    return (
        <SidebarProvider>
            <div className="flex h-screen w-full bg-background text-foreground font-display transition-colors duration-700 overflow-hidden">
                <DispatchSidebar />
                <div className="flex-1 flex flex-col min-w-0 relative">
                    {children}
                </div>
            </div>
        </SidebarProvider>
    );
}
