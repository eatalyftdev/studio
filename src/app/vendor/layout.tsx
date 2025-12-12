'use client';

import React, { ReactNode, useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();

    useEffect(() => {
        // This effect will run after the component renders
        if (!isUserLoading && !user) {
            router.replace('/vendor/login');
        }
    }, [user, isUserLoading, router]);

    if (isUserLoading || !user) {
        // While loading or before the redirect happens, show a spinner.
        // This prevents rendering the children for a brief moment before redirecting.
        return <LoadingSpinner />;
    }

    // If the user is loaded and exists, render the main content
    return <main>{children}</main>;
}
