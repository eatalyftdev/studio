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
    // This check is now secondary. The primary check will be the email list.
    return doc(firestore, `admins/${user.uid}`);
  }, [firestore, user]);

  const { data: adminDoc, isLoading: isDocLoading } = useDoc(adminRef);

  useEffect(() => {
    // Check if any admin user exists to determine if setup is complete
    const checkAdminSetup = () => {
        if (!firestore) {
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
            console.warn("Could not check for admin accounts. Assuming setup is complete.", error.message);
            setAdminSetupComplete(true);
          });
    };
    checkAdminSetup();
  }, [firestore]);


  useEffect(() => {
    if (isUserLoading) {
      setIsAdminLoading(true);
      return;
    }

    if (user && user.email && ADMIN_EMAILS.includes(user.email)) {
      setIsAdmin(true);
    } else {
      setIsAdmin(false);
    }
    setIsAdminLoading(false);

  }, [user, isUserLoading]);
  
  return {
    isAdmin,
    user,
    isLoading: isUserLoading || isAdminLoading || adminSetupComplete === null,
    error: userError,
    adminSetupComplete,
  };
}
