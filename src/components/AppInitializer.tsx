'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import MaintenancePage from '@/app/maintenance/page';
import LoadingSpinner from '@/components/loading-spinner';

function PwaRedirect() {
  const { user, isUserLoading } = useUser();
  const { isAdmin } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches) {
        const handleRedirect = async () => {
            if (!isUserLoading && user && pathname === '/') {
                if (!firestore) return;

                if (isAdmin) {
                    router.replace('/admin/dashboard');
                    return;
                }
                
                const agentDoc = await getDoc(doc(firestore, 'agents', user.uid));
                if (agentDoc.exists()) {
                    router.replace('/agent/dashboard');
                    return;
                }
                const driverDoc = await getDoc(doc(firestore, 'drivers', user.uid));
                if (driverDoc.exists()) {
                    router.replace('/driver/dashboard');
                    return;
                }
                const vendorDoc = await getDoc(doc(firestore, 'vendors', user.uid));
                if (vendorDoc.exists()) {
                    router.replace('/vendor/dashboard');
                    return;
                }
                router.replace('/dashboard');
            }
        };
        handleRedirect();
    }
  }, [user, isUserLoading, router, pathname, firestore, isAdmin]);

  return null;
}

export default function AppInitializer({ children }: { children: React.ReactNode }) {
  const firestore = useFirestore();
  const { isAdmin } = useAdmin();
  
  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/maintenance', 'main');
  }, [firestore]);

  const { data: settings, isLoading } = useDoc(settingsRef);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (settings?.enabled && !isAdmin) {
     return <MaintenancePage />;
  }
  
  return (
    <>
      <PwaRedirect />
      {children}
    </>
  );
}
