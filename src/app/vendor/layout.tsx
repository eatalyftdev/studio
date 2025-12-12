'use client';

import React, { ReactNode, useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser } from '@/firebase';
import { usePathname, useRouter } from 'next/navigation';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/signup';

    useEffect(() => {
        // If we are on an auth page, don't run the redirect logic
        if (isAuthPage) return;

        // This effect will run after the component renders for non-auth pages
        if (!isUserLoading && !user) {
            router.replace('/vendor/login');
        }
    }, [user, isUserLoading, router, isAuthPage]);
    
    // If it's an auth page, render the children immediately
    if (isAuthPage) {
        return <main>{children}</main>;
    }

    if (isUserLoading || !user) {
        // While loading or before the redirect happens, show a spinner for protected pages.
        return <LoadingSpinner />;
    }

    // If the user is loaded and exists, render the main content
    return <main>{children}</main>;
}
