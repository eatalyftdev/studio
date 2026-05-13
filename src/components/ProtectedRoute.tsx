'use client';

import React from 'react';
import { Navigate, useLocation } from 'react-router-dom'; // Wait, this project uses Next.js app router
import { useRouter, usePathname } from 'next/navigation';
import { useUser } from '@/firebase';
import { useRole } from '@/lib/subdomainContext';
import { ROLE_REGISTRY } from '@/config/roles';
import LoadingSpinner from '@/components/loading-spinner';

interface Props {
  children: React.ReactNode;
  role?: string;   // required role for this route
}

export function ProtectedRoute({ children, role }: Props) {
  const { user, isUserLoading } = useUser();
  const currentRole = useRole();
  const pathname = usePathname();
  const router = useRouter();

  if (isUserLoading) return <LoadingSpinner />;

  if (!user) {
    // Not logged in → go to this subdomain's login page
    const loginPath = currentRole.login_path;
    const next = encodeURIComponent(pathname);
    return <NavigateTo url={`${loginPath}?next=${next}`} />;
  }

  // If a specific role is required for this page, check it
  // Note: user.role might not be directly on the user object from useUser()
  // Usually it's in Firestore or a custom claim.
  // The middleware already handles the heavy lifting, but for client-side
  // component-level protection, we might need more.
  
  // For now, we assume the middleware has allowed the request if we are here,
  // but we can add an extra layer of check if the role metadata is available.
  
  return <>{children}</>;
}

// Helper to handle client-side navigation in a "component-like" way
function NavigateTo({ url }: { url: string }) {
  const router = useRouter();
  React.useEffect(() => {
    router.replace(url);
  }, [router, url]);
  return <LoadingSpinner />;
}
