
'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';

export default function HotelLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/login/hotel');
            setIsCheckingRole(false);
            return;
        }

        const checkRole = async () => {
            if (!firestore) return;
            try {
                const userSnap = await getDoc(doc(firestore, 'users', user.uid));
                if (userSnap.exists() && userSnap.data().role === 'hotel_manager') {
                    setIsAuthorized(true);
                } else {
                    const hotelSnap = await getDoc(doc(firestore, 'hotels', user.uid));
                    setIsAuthorized(hotelSnap.exists());
                }
            } catch (e) {
                setIsAuthorized(false);
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkRole();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;
    if (!isAuthorized) return notFound();

    return <div className="min-h-screen bg-background font-display">{children}</div>;
}
