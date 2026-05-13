'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';

/**
 * Ledger/Accountant registration is disabled.
 * Accounts are created exclusively by Super Admins.
 */
export default function LedgerSignupRedirect() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/ledger/login');
    }, [router]);

    return <LoadingSpinner />;
}
