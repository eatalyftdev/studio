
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
    const [isAuthorized, setIsAuthorized] = useState(false);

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
                if (userDoc.exists()) {
                    const role = userDoc.data().role;
                    // Allow both primary managers and sub-agents (branch managers)
                    if (role === 'agency_manager' || role === 'sub_agent') {
                        setIsAuthorized(true);
                    } else {
                        // Fallback check if user is the document ID of an agency
                        const agencySnap = await getDoc(doc(firestore, 'agencies', user.uid));
                        if (agencySnap.exists()) {
                            setIsAuthorized(true);
                        } else {
                            notFound();
                        }
                    }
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

    if (!isAuthorized) {
        return notFound();
    }

    return (
        <div className="min-h-screen bg-background text-foreground font-display">
            {children}
        </div>
    );
}
