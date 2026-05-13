// This file is now deprecated. Logic moved to src/app/signup/delivery/page.tsx
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DeprecatedRegisterPage() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/signup/delivery');
    }, [router]);
    return null;
}
