'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import AgencySidebar from '@/components/agency/agency-sidebar';

export default function AgencyLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/signup/agency/login');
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
                    setIsAuthorized(false);
                    router.replace('/unauthorized');
                }
            } catch (error) {
                console.error('[Agency] Auth check failed:', error);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkAgencyRole();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isCheckingRole) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#0a0f1e]">
                <LoadingSpinner />
            </div>
        );
    }

    if (!isAuthorized) return null;

    return (
        <div className="flex h-screen w-full bg-[#0a0f1e] text-white overflow-hidden">
            <AgencySidebar />
            <main className="flex-1 overflow-y-auto">
                {children}
            </main>
        </div>
    );
}
