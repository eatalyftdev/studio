
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, collection, getDocs, limit, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// Hardcoded list of admin emails. This is more secure than querying the 'admins' collection.
const ADMIN_EMAILS = ['admin@eatalyft.cm', 'admin@admin.com'];

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(true);
  const [adminSetupComplete, setAdminSetupComplete] = useState<boolean | null>(null);

  useEffect(() => {
    // This effect determines if the initial admin setup has been done.
    const checkAdminSetup = () => {
        if (!firestore) {
          setAdminSetupComplete(null);
          return;
        }

        const adminsCollection = collection(firestore, 'admins');
        const q = query(adminsCollection, limit(1));
        
        getDocs(q)
          .then(querySnapshot => {
            // If the query returns any documents, setup is complete.
            setAdminSetupComplete(!querySnapshot.empty);
          })
          .catch((error: any) => {
            // On permission error, we assume setup is complete to prevent setup page access.
            console.warn("Could not check for admin accounts. Assuming setup is complete.", error.message);
            setAdminSetupComplete(true);
          });
    };
    checkAdminSetup();
  }, [firestore]);


  useEffect(() => {
    // This effect determines if the *current* user is an admin.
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
