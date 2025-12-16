
'use client';

import { useUser, useFirestore } from '@/firebase';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(true);
  const [adminSetupComplete, setAdminSetupComplete] = useState<boolean | null>(null);

  useEffect(() => {
    // This effect determines if the initial admin setup has been done by checking if the /admins collection is empty.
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
          .catch(() => {
            // A permission error for a non-admin is expected. 
            // In this case, we can assume setup IS complete, as a non-admin shouldn't see the setup page anyway.
            setAdminSetupComplete(true);
          });
    };
    
    // Only run this check if we haven't determined admin status yet.
    if (adminSetupComplete === null) {
        checkAdminSetup();
    }
  }, [firestore, adminSetupComplete]);


  useEffect(() => {
    // This effect determines if the *current* user is an admin by checking custom claims.
    if (isUserLoading) {
      setIsAdminLoading(true);
      return;
    }

    if (!user) {
      setIsAdmin(false);
      setIsAdminLoading(false);
      return;
    }

    // Force refresh the token to get the latest custom claims.
    user.getIdTokenResult(true).then((idTokenResult) => {
      // The `admin` property is set by a Cloud Function when an admin doc is created.
      const isAdminClaim = !!idTokenResult.claims.admin;
      setIsAdmin(isAdminClaim);
      setIsAdminLoading(false);
    }).catch(() => {
        // If there's an error getting the token, assume not an admin.
        setIsAdmin(false);
        setIsAdminLoading(false);
    });

  }, [user, isUserLoading]);
  
  return {
    isAdmin,
    user,
    isLoading: isUserLoading || isAdminLoading || adminSetupComplete === null,
    error: userError,
    adminSetupComplete,
  };
}
