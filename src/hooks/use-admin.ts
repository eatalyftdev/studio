'use client';

import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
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
    const checkAdminSetup = async () => {
        if (!firestore) return;
        try {
            const adminsCollection = collection(firestore, 'admins');
            const q = query(adminsCollection, limit(1));
            const querySnapshot = await getDocs(q);
            setAdminSetupComplete(!querySnapshot.empty);
        } catch (error) {
            console.error("Error checking admin setup:", error);
            setAdminSetupComplete(false); // Assume setup not complete on error
        }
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
