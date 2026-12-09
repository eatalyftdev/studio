'use client';

import React, { ReactNode, useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { resolveUserRole } from '@/lib/resolve-user-role';
import { performLogout } from '@/lib/logout';
import { PanelShell } from '@/components/shell/PanelShell';
import { agentPanel } from '@/components/shell/panel-config';
import { Zap } from 'lucide-react';

export default function AgentLayout({ children }: { children: ReactNode }) {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const router = useRouter();
    const firestore = useFirestore();
    const [isChecking, setIsChecking] = useState(true);
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [agentProfile, setAgentProfile] = useState<{ firstName?: string; lastName?: string; avatarUrl?: string; isOnline?: boolean } | null>(null);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            router.replace('/agent/login');
            setIsChecking(false);
            return;
        }

        const check = async () => {
            if (!firestore) return;
            try {
                const role = await resolveUserRole(user, firestore);
                if (role === 'agent' || role === 'delivery_agent') {
                    const [agentSnap, userSnap] = await Promise.all([
                        getDoc(doc(firestore, 'delivery_agents', user.uid)).catch(() => null),
                        getDoc(doc(firestore, 'agents', user.uid)).catch(() => null),
                    ]);
                    const data = (agentSnap?.exists() ? agentSnap.data() : userSnap?.exists() ? userSnap.data() : {}) as Record<string, unknown>;
                    setAgentProfile({
                        firstName: typeof data.firstName === 'string' && data.firstName.trim() ? data.firstName.trim() : undefined,
                        lastName: typeof data.lastName === 'string' && data.lastName.trim() ? data.lastName.trim() : undefined,
                        avatarUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
                        isOnline: data.isOnline === true,
                    });
                    const approved = data.accountStatus === 'active';
                    if (!approved) {
                        router.replace('/agent/pending');
                        setIsAuthorized(false);
                    } else {
                        setIsAuthorized(true);
                    }
                    setIsChecking(false);
                    return;
                }
                // Not an agent — redirect to appropriate portal
                if (role === 'driver') {
                    router.replace('/driver/dashboard');
                } else {
                    router.replace('/agent/login');
                }
                setIsAuthorized(false);
            } catch {
                setIsAuthorized(false);
                router.replace('/agent/login');
            } finally {
                setIsChecking(false);
            }
        };

        check();
    }, [user, isUserLoading, firestore, router]);

    const handleToggleStatus = async () => {
        if (!firestore || !user || !agentProfile) return;
        const newStatus = !agentProfile.isOnline;
        try {
            await updateDoc(doc(firestore, 'delivery_agents', user.uid), {
                isOnline: newStatus,
                availability: newStatus ? 'available' : 'offline',
                lastSeen: serverTimestamp()
            });
            // Also update agents collection if it exists
            await updateDoc(doc(firestore, 'agents', user.uid), {
                isOnline: newStatus,
                availability: newStatus ? 'available' : 'offline',
                lastSeen: serverTimestamp()
            }).catch(() => {});
            
            setAgentProfile(prev => prev ? { ...prev, isOnline: newStatus } : null);
        } catch (e: any) {
            console.error('Sync Error', e.message);
        }
    };

    if (isUserLoading || isChecking) return <LoadingSpinner />;
    if (!isAuthorized) return null;

    const fullName = [agentProfile?.firstName, agentProfile?.lastName].filter(Boolean).join(' ') || user?.displayName || user?.email || 'Agent';
    const roleLabel = 'Delivery Agent';
    const avatarUrl = agentProfile?.avatarUrl || user?.photoURL || undefined;
    const logout = () => {
        if (auth) void performLogout(auth, '/agent/login');
    };

    return (
        <PanelShell
            config={agentPanel}
            showCurrency
            profile={{
                name: fullName,
                role: roleLabel,
                avatarUrl,
                links: [{ href: '/agent/profile', label: 'Profile' }],
                onLogout: logout,
            }}
            sidebarProfile={{ name: fullName, role: roleLabel, avatarUrl, onLogout: logout }}
            centerAction={{
                label: agentProfile?.isOnline ? 'Broadcasting' : 'Go Online',
                activeLabel: agentProfile?.isOnline ? 'Going Offline' : 'Broadcasting',
                icon: Zap,
                active: agentProfile?.isOnline || false,
                onToggle: handleToggleStatus,
            }}
        >
            {children}
        </PanelShell>
    );
}
