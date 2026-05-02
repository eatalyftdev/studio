'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';

const REDIRECT_MAP: Record<string, string> = {
    '/influencer/dashboard': '/creators/dashboard',
    '/influencer/insights':  '/creators/growth',
    '/influencer/wallet':    '/creators/earnings',
    '/influencer/profile':   '/creators/profile',
};

export default function InfluencerLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        const target = REDIRECT_MAP[pathname] || '/creators/dashboard';
        router.replace(target);
    }, [pathname, router]);

    return null;
}
