'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';

/**
 * Station self-registration is disabled.
 * Station accounts are created exclusively by agency managers.
 */
export default function StationSignupRedirect() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/station/login');
    }, [router]);

    return <LoadingSpinner />;
}
