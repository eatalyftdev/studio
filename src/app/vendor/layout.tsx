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
    // Check for both dashboard and profile pages explicitly
    const isVendorAppPage = pathname === '/vendor/dashboard' || pathname === '/vendor/profile';

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const { data: vendorDoc, isLoading: isVendorDocLoading } = useDoc(vendorRef);

    useEffect(() => {
        if (isUserLoading || isVendorDocLoading) {
            return;
        }

        // If on an auth page, handle redirection
        if (isAuthPage) {
            if (user && vendorDoc) {
                router.replace('/vendor/dashboard');
            }
            return;
        }
        
        // For all other pages, ensure user is a logged-in vendor
        if (!user) {
            router.replace('/vendor/login');
        } else if (!vendorDoc) {
            // User is logged in but not a vendor.
            router.replace('/dashboard');
        }

    }, [user, isUserLoading, vendorDoc, isVendorDocLoading, router, pathname, isAuthPage, isVendorAppPage]);
    
    // Allow auth pages to render immediately while checks are happening or if logged out
    if (isAuthPage) {
        return <main>{children}</main>;
    }

    // For protected pages, show a loader until all checks pass
    if (isUserLoading || isVendorDocLoading || !user || !vendorDoc) {
        return <LoadingSpinner />;
    }

    // All checks passed, render the protected vendor page
    return (
        <main>
            {children}
        </main>
    );
}
