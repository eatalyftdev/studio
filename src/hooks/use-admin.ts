'use client';

import { useUser } from '@/firebase';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();

  const isAdmin = !isUserLoading && user?.email === 'admin@eatalyft.cm';

  return {
    isAdmin,
    user,
    isLoading: isUserLoading,
    error: userError,
  };
}
