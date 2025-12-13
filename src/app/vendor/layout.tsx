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
        if (isAuthPage) return;

        if (!isUserLoading && !user) {
            router.replace('/vendor/login');
        }
    }, [user, isUserLoading, router, isAuthPage]);
    
    if (isAuthPage) {
        return <main>{children}</main>;
    }

    if (isUserLoading || !user) {
        return <LoadingSpinner />;
    }

    return (
        <main>
            {children}
        </main>
    );
}
