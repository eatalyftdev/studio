'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';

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
                const snap = await getDoc(doc(firestore, 'users', user.uid));
                if (snap.exists()) {
                    const role = snap.data().role as string;
                    if (role === 'sub_agent') {
                        setIsAuthorized(true);
                        setIsChecking(false);
                        return;
                    }
                }
                // Agency managers accidentally hitting /station — send them home
                setIsAuthorized(false);
            } catch {
                setIsAuthorized(false);
            } finally {
                setIsChecking(false);
            }
        };

        check();
    }, [user, isUserLoading, firestore, router]);

    if (isUserLoading || isChecking) return <LoadingSpinner />;
    if (!isAuthorized) return notFound();

    return (
        <div className="min-h-dvh bg-background text-foreground font-display transition-colors duration-700">
            {children}
        </div>
    );
}
