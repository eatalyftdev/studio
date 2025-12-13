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
        const isLoading = isUserLoading || isVendorDocLoading;
        if (isLoading) {
            return;
        }

        // If user is logged in and is a vendor
        if (user && vendorDoc) {
            // and they are on an auth page, send them to the dashboard.
            if (isAuthPage) {
                router.replace('/vendor/dashboard');
            }
            // Otherwise, they are on a protected vendor page, so we let them stay.
            return;
        }

        // If user is logged in but NOT a vendor
        if (user && !vendorDoc) {
             // If they are trying to access a non-auth vendor page, redirect them away.
            if (!isAuthPage) {
                 router.replace('/dashboard');
            }
            // If they are on an auth page, let them see it (e.g. they might be trying to log in as a vendor)
            return;
        }
        
        // If no user is logged in and they are trying to access a protected page
        if (!user && !isAuthPage) {
            router.replace('/vendor/login');
        }

    }, [user, vendorDoc, isUserLoading, isVendorDocLoading, isAuthPage, router, pathname]);
    
    // Show a loader for protected pages while we check auth.
    if (!isAuthPage && (isUserLoading || isVendorDocLoading)) {
        return <LoadingSpinner />;
    }

    // Render the children (the page)
    return <main>{children}</main>;
}
