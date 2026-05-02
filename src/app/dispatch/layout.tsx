'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import DispatchSidebar from '@/components/dispatch/dispatch-sidebar';
import DispatchNav from '@/components/dispatch/dispatch-nav';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';

/**
 * @fileOverview Dispatch Authorization Guard & Layout.
 * Synchronizes session data with role-based access nodes for Dispatch personnel.
 * Adapts between Sidebar (Desktop) and Floating Nav (Mobile).
 */
export default function DispatchLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const isMobile = useIsMobile();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        if (theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    }, []);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/admin/dispatch/login');
            setIsCheckingRole(false);
            return;
        }

        const checkDispatchRole = async () => {
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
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
            <div className={cn("flex h-screen w-full text-foreground font-display transition-colors duration-700 overflow-hidden", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
                {!isMobile && <DispatchSidebar />}
                <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
                    <main className="flex-1 overflow-hidden relative">
                        {children}
                    </main>
                    {isMobile && <DispatchNav />}
                </div>
            </div>
        </SidebarProvider>
    );
}
