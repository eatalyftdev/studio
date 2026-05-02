'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import CreatorsSidebar from '@/components/creators/creators-sidebar';

export default function CreatorsLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    const isAuthPage = pathname === '/creators' || pathname === '/creators/login';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/creators/login');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const snap = await getDoc(doc(firestore, 'users', user.uid));
                if (snap.exists()) {
                    const role = snap.data().role;
                    if (role === 'creator' || role === 'influencer') {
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

    if (isUserLoading || isCheckingRole) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#0f0a1e]">
                <LoadingSpinner />
            </div>
        );
    }

    if (isAuthPage || !isAuthorized) {
        return <>{children}</>;
    }

    return (
        <div className="flex h-screen w-full bg-[#0f0a1e] text-white overflow-hidden">
            <CreatorsSidebar />
            <main className="flex-1 overflow-y-auto">
                {children}
            </main>
        </div>
    );
}
