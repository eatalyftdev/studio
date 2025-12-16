
'use client';

import { useUser, useFirestore } from '@/firebase';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// Hardcoded list of admin emails for client-side check.
// In a real app, this might be managed elsewhere, but it's a simple and secure approach
// for a small, known set of administrators.
const ADMIN_EMAILS = ['admin@eatalyft.cm'];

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
            // If it fails, we assume setup IS complete because a non-admin shouldn't see the setup page anyway.
            setAdminSetupComplete(true);
          });
    };
    
    // Only run this check if we haven't determined admin status yet.
    if (adminSetupComplete === null) {
        checkAdminSetup();
    }
  }, [firestore, adminSetupComplete]);


  useEffect(() => {
    // This effect determines if the *current* user is an admin by checking their email.
    // This is much faster and avoids Firestore permission errors for regular users.
    if (isUserLoading) {
      setIsAdminLoading(true);
      return;
    }

    if (!user || !user.email) {
      setIsAdmin(false);
      setIsAdminLoading(false);
      return;
    }

    // The most secure method would be using custom claims, but for simplicity
    // and to avoid needing Cloud Functions for this specific fix, we'll check against a known email list.
    const isAdminUser = ADMIN_EMAILS.includes(user.email);
    setIsAdmin(isAdminUser);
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
