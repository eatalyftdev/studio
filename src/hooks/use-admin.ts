
'use client';

import { useUser } from '@/firebase';
import { useEffect, useState } from 'react';

// Hard-coded list of root admin UIDs
const ROOT_ADMIN_UIDS = ["RH3WWddMBzO71Ty7LmcxoP3bzy23"];

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const [isAdmin, setIsAdmin] = useState(false);
  
  // The concept of 'admin setup complete' is no longer needed with this approach.
  // The system is always "setup" as the admin is predefined.
  const adminSetupComplete = true;

  useEffect(() => {
    // As soon as we know the user's state, we can determine if they are an admin.
    if (!isUserLoading && user) {
      setIsAdmin(ROOT_ADMIN_UIDS.includes(user.uid));
    } else {
      setIsAdmin(false);
    }
  }, [user, isUserLoading]);

  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: isUserLoading, // The loading state is now directly tied to the user auth state.
    error: userError,
  };
}
