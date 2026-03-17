'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';

/**
 * @fileOverview Agency Authorization Guard.
 * Synchronizes session data with role-based access nodes.
 */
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
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
                return;
            }
            
            try {
                // 1. Primary Authorization Node: Check 'users' collection for assigned role
                const userDocRef = doc(firestore, 'users', user.uid);
                const userSnap = await getDoc(userDocRef);
                
                if (userSnap.exists()) {
                    const role = userSnap.data().role;
                    // Allow primary agency managers and their designated branch sub-agents
                    if (role === 'agency_manager' || role === 'sub_agent') {
                        setIsAuthorized(true);
                        setIsCheckingRole(false);
                        return;
                    }
                }

                // 2. Secondary Authorization Node: Check direct 'agencies' collection entry
                const agencySnap = await getDoc(doc(firestore, 'agencies', user.uid));
                if (agencySnap.exists()) {
                    setIsAuthorized(true);
                } else {
                    // Unauthorized: User node exists but lacks agency clearance
                    setIsAuthorized(false);
                }
            } catch (error) {
                console.error("[Authorization Hub] Audit failure:", error);
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkAgencyRole();

    }, [user, isUserLoading, firestore, router]);


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthorized) {
        return notFound();
    }

    return (
        <div className="min-h-screen bg-background text-foreground font-display transition-colors duration-700">
            {children}
        </div>
    );
}
