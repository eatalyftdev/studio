
'use client';

import React, { ReactNode, useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { usePathname, useRouter } from 'next/navigation';
import { doc } from 'firebase/firestore';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/signup';

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const { data: vendorDoc, isLoading: isVendorDocLoading } = useDoc(vendorRef);

    useEffect(() => {
        if (isUserLoading || isVendorDocLoading) {
            return;
        }

        if (isAuthPage) {
            // If on an auth page but already a logged-in vendor, redirect to dashboard
            if (user && vendorDoc) {
                router.replace('/vendor/dashboard');
            }
            return;
        }

        // If not on an auth page, user must be logged in and be a vendor
        if (!user) {
            router.replace('/vendor/login');
        } else if (!vendorDoc) {
            // Logged in, but not a vendor. Redirect to user dashboard.
            router.replace('/dashboard');
        }

    }, [user, isUserLoading, vendorDoc, isVendorDocLoading, router, pathname, isAuthPage]);
    
    // If we're on an auth page, just render the content. The useEffect handles redirection.
    if (isAuthPage) {
        return <main>{children}</main>;
    }

    // For protected pages, show a loader until all checks are complete
    if (isUserLoading || isVendorDocLoading || !user || !vendorDoc) {
        return <LoadingSpinner />;
    }

    // If all checks pass, render the protected page
    return (
        <main>
            {children}
        </main>
    );
}
