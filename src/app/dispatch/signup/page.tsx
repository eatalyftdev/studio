'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';

/**
 * Dispatch self-registration is disabled.
 * Dispatch accounts are created exclusively by administrators via the Admin Panel.
 * Redirect to the dispatch login page.
 */
export default function DispatchSignupRedirect() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/dispatch/login');
    }, [router]);

    return <LoadingSpinner />;
}


