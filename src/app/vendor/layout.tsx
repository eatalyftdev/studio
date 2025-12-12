'use client';

import React, { ReactNode } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();

    if (isUserLoading) {
        return <LoadingSpinner />;
    }

    if (!user) {
        router.replace('/vendor/login');
        return <LoadingSpinner />;
    }

    return <main>{children}</main>;
}
