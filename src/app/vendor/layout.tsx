'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isVendor, setIsVendor] = useState(false);

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            // If not logged in and not on an auth page, redirect to login
            if (!isAuthPage) {
                router.replace('/vendor/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkVendorRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            const vendorDocRef = doc(firestore, 'vendors', user.uid);
            const vendorDoc = await getDoc(vendorDocRef);
            if (vendorDoc.exists()) {
                setIsVendor(true);
            }
            setIsCheckingRole(false);
        };

        checkVendorRole();

    }, [user, isUserLoading, firestore, router, isAuthPage]);


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    // If on a protected page (!isAuthPage) and user is not a vendor, show 404
    if (!isAuthPage && !isVendor) {
        return notFound();
    }
    
    // If on an auth page and user is already a vendor, redirect to dashboard
    if (isAuthPage && isVendor) {
        router.replace('/vendor/dashboard');
        return <LoadingSpinner />; // Show loader while redirecting
    }

    // Render the children (the page)
    return <main>{children}</main>;
}
