'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser } from '@/firebase';
import { usePathname, useRouter } from 'next/navigation';
import { VendorBottomNav } from '@/components/vendor/vendor-bottom-nav';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const [activeTab, setActiveTab] = useState('Analytics');

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/signup';

    useEffect(() => {
        if (isAuthPage) return;

        if (!isUserLoading && !user) {
            router.replace('/vendor/login');
        }
    }, [user, isUserLoading, router, isAuthPage]);
    
    // Determine active tab based on pathname
    useEffect(() => {
        if (pathname === '/vendor/profile') {
            setActiveTab('Profile');
        } else if (pathname === '/vendor/dashboard') {
            // Keep the last active tab for the dashboard or default to Analytics
            if (!['Analytics', 'Orders', 'Menu', 'Reviews'].includes(activeTab)) {
                 setActiveTab('Analytics');
            }
        }
    }, [pathname, activeTab]);

    if (isAuthPage) {
        return <main>{children}</main>;
    }

    if (isUserLoading || !user) {
        return <LoadingSpinner />;
    }

    // Pass activeTab and setActiveTab to children if they are the dashboard
    const childrenWithProps = React.Children.map(children, child => {
        if (React.isValidElement(child) && pathname === '/vendor/dashboard') {
            return React.cloneElement(child, { activeTab, setActiveTab } as any);
        }
        return child;
    });

    return (
        <main>
            {childrenWithProps}
            <VendorBottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
        </main>
    );
}
