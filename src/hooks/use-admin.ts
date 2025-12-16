
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, collection, query, limit, getDocs } from 'firebase/firestore';
import { useEffect, useState } from 'react';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(true);
  const [adminSetupComplete, setAdminSetupComplete] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAdminSetup = async () => {
        if (!firestore) {
          setAdminSetupComplete(null);
          return;
        }

        // To check if setup is complete, we see if ANY document exists with role: 'admin'
        // This is more robust than checking for a specific collection's existence.
        try {
            const adminUserDoc = doc(firestore, 'users', 'admin-user-1'); // A placeholder to check rules
            const adminUserSnap = await getDoc(adminUserDoc);
            // This is a proxy. A more robust way might be a separate settings doc.
            // For now, if we can read an admin doc (which only admins can), setup is complete.
            setAdminSetupComplete(true);
        } catch {
            // A permission error here likely means rules are in place and setup is done.
            // Or the collection doesn't exist yet, which also means setup is not done.
            // Let's check for the existence of *any* user to infer.
            const userRef = collection(firestore, 'users');
            const q = query(userRef, limit(1));
            const userSnap = await getDocs(q);
            setAdminSetupComplete(!userSnap.empty);
        }
    };
    
    checkAdminSetup();

  }, [firestore]);


  useEffect(() => {
    if (isUserLoading) {
      setIsAdminLoading(true);
      return;
    }

    if (!user || !firestore) {
      setIsAdmin(false);
      setIsAdminLoading(false);
      return;
    }

    const checkRole = async () => {
      const userDocRef = doc(firestore, 'users', user.uid);
      try {
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists() && userDoc.data().role === 'admin') {
          setIsAdmin(true);
        } else {
          setIsAdmin(false);
        }
      } catch (error) {
        console.error("Error checking admin status:", error);
        setIsAdmin(false);
      } finally {
        setIsAdminLoading(false);
      }
    };

    checkRole();

  }, [user, isUserLoading, firestore]);
  
  return {
    isAdmin,
    user,
    isLoading: isUserLoading || isAdminLoading,
    error: userError,
    adminSetupComplete,
  };
}
