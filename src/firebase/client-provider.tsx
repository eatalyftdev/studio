'use client';

import React, { useMemo, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { FirebaseProvider } from '@/firebase/provider';
import { initializeFirebase } from '@/firebase';

const PermissionGate = dynamic(() => import('@/components/PermissionGate'), { ssr: false });

interface FirebaseClientProviderProps {
  children: ReactNode;
}

export function FirebaseClientProvider({ children }: FirebaseClientProviderProps) {
  const { firestore } = useMemo(() => {
    try {
      return initializeFirebase();
    } catch {
      return { firestore: null, firebaseApp: null };
    }
  }, []);

  return (
    <FirebaseProvider firestore={firestore}>
      <PermissionGate>
        {children}
      </PermissionGate>
    </FirebaseProvider>
  );
}
