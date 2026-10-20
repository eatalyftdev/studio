'use client';

/**
 * Vendor layout — guard + forced-theme behavior preserved verbatim.
 * The kitchen Live toggle survives as the shell's center action (mobile)
 * and a sidebar footer card (desktop).
 */
import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { Zap } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { vendorPanel } from '@/components/shell/panel-config';
import { MotionButton } from '@/components/ui/motion-button';

export default function VendorLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isVendor, setIsVendor] = useState(false);

    const isAuthPage = pathname === '/vendor/login' || pathname === '/vendor/signup';

    useEffect(() => {
        if (isAuthPage) return;
        const theme = localStorage.getItem('theme') || 'dark';
        if (theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    }, [isAuthPage]);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/vendor/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkVendorRole = async () => {
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
                return;
            }
            const vendorDocRef = doc(firestore, 'vendors', user.uid);
            try {
                const vendorDoc = await getDoc(vendorDocRef);
                if (vendorDoc.exists()) {
                    setIsVendor(true);
                } else {
                    if (!isAuthPage) {
                        notFound();
                    }
                }
            } catch (error) {
                if (!isAuthPage) notFound();
            } finally {
                setIsCheckingRole(false);
            }
        };

        checkVendorRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname]);


    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);
    const { data: vendor } = useDoc<{ isOpen?: boolean }>(vendorRef);

    const toggleLive = async () => {
        if (!vendorRef) return;
        const newStatus = !vendor?.isOpen;
        try {
            await updateDoc(vendorRef, { isOpen: newStatus });
            toast({
                title: newStatus ? "Kitchen Live ⚡" : "Terminal Offline",
                description: newStatus ? "Broadcasting your kitchen node to the grid." : "Missions paused."
            });
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Sync Error', description: e instanceof Error ? e.message : String(e) });
        }
    };

    if (isAuthPage) {
        return <main className="bg-background min-h-dvh">{children}</main>;
    }

    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthPage && !isVendor) {
        return notFound();
    }

    const isOpen = vendor?.isOpen === true;
    const name = user?.displayName || user?.email || 'Vendor';
    const logout = () => {
        if (auth) performLogout(auth, '/vendor/login');
    };

    return (
        <PanelShell
            config={vendorPanel}
            profile={{
                name,
                role: 'Vendor',
                avatarUrl: user?.photoURL || undefined,
                links: [{ href: '/vendor/profile', label: 'Config' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name, role: 'Vendor', avatarUrl: user?.photoURL || undefined, onLogout: logout }}
            centerAction={{ label: 'Live', activeLabel: 'Broadcasting', icon: Zap, active: isOpen, onToggle: () => { toggleLive().catch(() => {}); } }}
            footerCard={
                <MotionButton
                    variant={isOpen ? 'success' : 'secondary'}
                    size="sm"
                    onClick={() => { toggleLive().catch(() => {}); }}
                    className="mb-2 w-full"
                >
                    <Zap className="size-4" aria-hidden="true" />
                    {isOpen ? 'Kitchen Live' : 'Go Live'}
                </MotionButton>
            }
            showCurrency
        >
            {children}
        </PanelShell>
    );
}
