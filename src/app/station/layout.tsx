'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { resolveUserRole } from '@/lib/resolve-user-role';

export default function StationLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const [isChecking, setIsChecking] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/signup/station/login');
            setIsChecking(false);
            return;
        }

        const check = async () => {
            if (!firestore) return;
            try {
                const role = await resolveUserRole(user, firestore);
                if (role === 'sub_agent') {
                    setIsAuthorized(true);
                    setIsChecking(false);
                    return;
                }
                // Not a sub_agent — redirect to appropriate portal
                if (role === 'agency_manager') {
                    router.replace('/agency/dashboard');
                } else {
                    router.replace('/signup/station/login');
                }
                setIsAuthorized(false);
            } catch {
                setIsAuthorized(false);
                router.replace('/signup/station/login');
            } finally {
                setIsChecking(false);
            }
        };

        check();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isChecking) return <LoadingSpinner />;
    if (!isAuthorized) return null;

    return (
        <div className="min-h-dvh bg-background text-foreground font-display transition-colors duration-700">
            {children}
        </div>
    );
}
