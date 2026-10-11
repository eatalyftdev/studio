'use client';

/**
 * Realtor layout — guard preserved verbatim, chrome unified on PanelShell.
 * Guard: signed-in + `realtors/{uid}` doc, status active (else /realtor/pending).
 */
import type { ReactNode } from 'react';
import { useState, useEffect } from 'react';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc } from 'firebase/firestore';
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { realtorPanel } from '@/components/shell/panel-config';

export default function RealtorLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const [checking, setChecking] = useState(true);
  const [isRealtor, setIsRealtor] = useState(false);

  const isAuthPage = pathname === '/realtor/login';
  const isPendingPage = pathname === '/realtor/pending';
  const isLanding = pathname === '/realtor';

  const realtorRef = useMemoFirebase(
    () => (user && firestore ? doc(firestore, 'realtors', user.uid) : null),
    [user, firestore],
  );
  const { data: realtor } = useDoc<Record<string, unknown>>(realtorRef);

  useEffect(() => {
    if (isUserLoading) return;
    if (isAuthPage || isLanding) {
      setChecking(false);
      if (user && isAuthPage) router.replace('/realtor/dashboard');
      return;
    }
    if (!user) {
      router.replace('/realtor/login');
      setChecking(false);
      return;
    }
    if (!firestore) return; // re-run when initialised
    if (realtor === undefined) return; // doc still loading
    if (!realtor) {
      setIsRealtor(false);
      setChecking(false);
      return;
    }
    setIsRealtor(true);
    const status = String((realtor as Record<string, unknown>).status ?? 'active');
    if (status !== 'active' && !isPendingPage) router.replace('/realtor/pending');
    if (status === 'active' && isPendingPage) router.replace('/realtor/dashboard');
    setChecking(false);
  }, [user, isUserLoading, firestore, realtor, router, isAuthPage, isLanding, isPendingPage]);

  if (isAuthPage || isPendingPage || isLanding) {
    return <main>{children}</main>;
  }
  if (isUserLoading || checking) return <LoadingSpinner />;
  if (!isRealtor) return notFound();

  const name =
    (realtor as Record<string, unknown> | null)?.displayName as string | undefined;
  const displayName = name || user?.displayName || user?.email || 'Realtor';
  const logout = () => {
    if (auth) performLogout(auth, '/realtor/login');
  };

  return (
    <PanelShell
      config={realtorPanel}
      profile={{
        name: displayName,
        role: 'Realtor',
        avatarUrl: user?.photoURL || undefined,
        links: [{ href: '/realtor/profile', label: 'Profile' }],
        onLogout: logout,
      }}
      sidebarProfile={{ name: displayName, role: 'Realtor', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
    >
      {children}
    </PanelShell>
  );
}
