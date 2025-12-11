'use client';

import { useUser, useDoc, useFirestore, useMemoFirebase, errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, collection, getDocs, limit, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';

const ADMIN_EMAILS = ['admin@admin.com', 'admin@eatalyft.cm'];

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(true);
  const [adminSetupComplete, setAdminSetupComplete] = useState<boolean | null>(null);

  const adminRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `admins/${user.uid}`);
  }, [firestore, user]);

  const { data: adminDoc, isLoading: isDocLoading } = useDoc(adminRef);

  useEffect(() => {
    // Check if any admin user exists to determine if setup is complete
    const checkAdminSetup = () => {
        if (!firestore) return;

        const adminsCollection = collection(firestore, 'admins');
        const q = query(adminsCollection, limit(1));

        getDocs(q)
          .then(querySnapshot => {
            setAdminSetupComplete(!querySnapshot.empty);
          })
          .catch((error: any) => {
            // This is the standardized error handling pattern.
            const permissionError = new FirestorePermissionError({
                path: 'admins',
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
            
            // Fallback: If we can't check for admins (due to permissions),
            // assume setup is not complete to allow access to the setup page.
            setAdminSetupComplete(false);
          });
    };
    checkAdminSetup();
  }, [firestore]);


  useEffect(() => {
    if (isUserLoading || isDocLoading) {
      setIsAdminLoading(true);
      return;
    }

    if (user && (adminDoc || (user.email && ADMIN_EMAILS.includes(user.email)))) {
      setIsAdmin(true);
    } else {
      setIsAdmin(false);
    }
    setIsAdminLoading(false);

  }, [user, adminDoc, isUserLoading, isDocLoading]);
  
  return {
    isAdmin,
    user,
    isLoading: isUserLoading || isAdminLoading || adminSetupComplete === null,
    error: userError,
    adminSetupComplete,
  };
}
