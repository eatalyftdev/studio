'use client';

/**
 * @fileOverview Influencer Protocol Layout & Auth Guard.
 * Synchronizes session data with the influencer role node.
 * Integrated with the ergonomic mobile navigation terminal.
 */

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import InfluencerNav from '@/components/influencer/influencer-nav';

export default function InfluencerLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [isChecking, setIsChecking] = useState(true);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/login');
            setIsChecking(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists() && userSnap.data().role === 'influencer') {
                    setIsAuthorized(true);
                }
            } catch (e) {
                console.error("[Influencer Guard] Audit failure:", e);
            } finally {
                setIsChecking(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isChecking) return <LoadingSpinner />;
    if (!isAuthorized) return notFound();

    return (
        <div className="min-h-screen bg-background text-foreground font-display flex flex-col transition-colors duration-700">
            <main className="flex-1 flex flex-col relative overflow-x-hidden">
                {children}
            </main>
            <InfluencerNav />
        </div>
    );
}
