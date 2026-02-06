
'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';

export default function AgencyLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAgency, setIsAgency] = useState(false);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/signup/agency/login');
            setIsCheckingRole(false);
            return;
        }

        const checkAgencyRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            const userDocRef = doc(firestore, 'users', user.uid);
            try {
                const userDoc = await getDoc(userDocRef);
                if (userDoc.exists() && userDoc.data().role === 'agency_manager') {
                    setIsAgency(true);
                } else {
                    notFound();
                }
            } catch (error) {
                console.error("Error checking agency role:", error);
                notFound();
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkAgencyRole();

    }, [user, isUserLoading, firestore, router, pathname]);


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAgency) {
        return notFound();
    }

    return (
        <div className="min-h-screen bg-background text-foreground font-display">
            {children}
        </div>
    );
}
