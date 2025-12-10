'use client';

import { useUser } from '@/firebase';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();

  const isAdmin = !isUserLoading && user?.email === 'admin@admin.com';

  return {
    isAdmin,
    user,
    isLoading: isUserLoading,
    error: userError,
  };
}
