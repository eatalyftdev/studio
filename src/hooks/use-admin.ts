'use client';

import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(true);

  const adminRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `admins/${user.uid}`);
  }, [firestore, user]);

  const { data: adminDoc, isLoading: isDocLoading } = useDoc(adminRef);

  useEffect(() => {
    if (isUserLoading || isDocLoading) {
      setIsAdminLoading(true);
      return;
    }

    if (user && adminDoc) {
      setIsAdmin(true);
    } else {
      // Also ensure the hardcoded email works as a fallback during transition
      // or if the DB doc hasn't been created yet.
      setIsAdmin(user?.email === 'admin@eatalyft.cm');
    }
    setIsAdminLoading(false);

  }, [user, adminDoc, isUserLoading, isDocLoading]);
  
  // Final check: is the user the hardcoded superuser? This is a fallback.
  const isSuperAdmin = !isUserLoading && user?.email === 'admin@eatalyft.cm';


  return {
    isAdmin: isAdmin || isSuperAdmin,
    user,
    isLoading: isUserLoading || isAdminLoading,
    error: userError,
  };
}
