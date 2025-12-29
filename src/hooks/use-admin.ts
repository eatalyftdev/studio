
'use client';

import { useUser } from '@/firebase';
import { useEffect, useState } from 'react';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSetupComplete, setAdminSetupComplete] = useState(true); // Assume setup is complete with hardcoded UID
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);

  useEffect(() => {
    if (isUserLoading) {
      return;
    }

    // The check is now synchronous and doesn't require async operations.
    setIsCheckingAdmin(true);
    
    if (user && user.uid === SUPER_ADMIN_UID) {
      setIsAdmin(true);
    } else {
      setIsAdmin(false);
    }
    
    // With a hardcoded UID, we consider setup "complete".
    // This can be changed later if the setup flow is re-enabled.
    setAdminSetupComplete(true);
    
    setIsCheckingAdmin(false);

  }, [user, isUserLoading]);

  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: isUserLoading || isCheckingAdmin,
    error: userError,
  };
}
