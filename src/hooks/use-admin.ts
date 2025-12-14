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
        if (!firestore) {
          // Firestore not ready, wait for it.
          setAdminSetupComplete(null);
          return;
        }

        const adminsCollection = collection(firestore, 'admins');
        const q = query(adminsCollection, limit(1));

        getDocs(q)
          .then(querySnapshot => {
            setAdminSetupComplete(!querySnapshot.empty);
          })
          .catch((error: any) => {
            // A permission error here is expected if rules are strict.
            // We can infer that if we can't list, there must be rules, 
            // so setup is likely complete. We'll default to true
            // to prevent showing the setup page unnecessarily.
            // The public rule `allow list: if true;` on /admins makes this safer.
            console.warn("Could not check for admin accounts. Assuming setup is complete.", error.message);
            setAdminSetupComplete(true);
          });
    };
    checkAdminSetup();
  }, [firestore, user]);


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
