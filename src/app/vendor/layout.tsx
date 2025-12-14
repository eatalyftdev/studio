'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useFirestore } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { SidebarProvider } from '@/components/ui/sidebar';
import VendorSidebar from '@/components/vendor/vendor-sidebar';
import { SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';


export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isVendor, setIsVendor] = useState(false);

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/signup';

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/vendor/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkVendorRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            const vendorDocRef = doc(firestore, 'vendors', user.uid);
            const vendorDoc = await getDoc(vendorDocRef);
            if (vendorDoc.exists()) {
                setIsVendor(true);
            } else {
                // If not a vendor, redirect to user dashboard
                // but don't show 404 for the auth pages themselves
                if (!isAuthPage) {
                    router.replace('/dashboard');
                }
            }
            setIsCheckingRole(false);
        };

        checkVendorRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname]);


    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    // If on a protected page and not a vendor, show 404
    if (!isAuthPage && !isVendor) {
        return notFound();
    }
    
    // If on an auth page, just render the page without the layout
    if (isAuthPage) {
        return <main>{children}</main>;
    }
    
    // If we reach here, it's a vendor on a protected page. Render the layout.
    return (
        <SidebarProvider>
            <VendorSidebar />
            <SidebarInset>
                {children}
            </SidebarInset>
        </SidebarProvider>
    );
}
