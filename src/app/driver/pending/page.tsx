'use client';

/**
 * @fileOverview Lyft Pilot Pending Approval Terminal.
 * Displays verification status and restricts access until administrative audit is complete.
 */

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { ShieldCheck, Clock, Activity, LogOut, ArrowRight, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import { signOut } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';

export default function PilotPendingPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();

    const driverRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'drivers', user.uid);
    }, [user, firestore]);

    const { data: driver, isLoading: isDriverLoading } = useDoc<any>(driverRef);

    const handleLogout = async () => {
        await signOut(firebaseAuth);
        await fetch('/api/auth/session', { method: 'DELETE' });
        router.replace('/driver/login');
    };

    const [isDark, setIsDark] = useState(true);
    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    if (isUserLoading || isDriverLoading) return <LoadingSpinner />;

    return (
        <div className={cn("flex h-screen flex-col text-foreground font-display items-center justify-center p-6 text-center animate-in fade-in duration-1000", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <div className="max-w-sm w-full space-y-10">
                <div className="relative">
                    <div className="absolute inset-0 bg-primary/20 rounded-[3rem] blur-3xl animate-pulse"></div>
                    <div className="relative size-28 rounded-[2.2rem] bg-card border-4 border-primary/20 flex items-center justify-center text-primary shadow-2xl mx-auto rotate-3">
                        <ShieldAlert size={56} />
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center justify-center gap-2">
                        <Clock className="text-orange-500 size-4 animate-spin-slow" />
                        <span className="text-[10px] font-black text-orange-500 uppercase tracking-[0.3em]">Audit in Progress</span>
                    </div>
                    <h1 className="text-4xl font-black uppercase tracking-tighter leading-tight">Awaiting <br/> Authorization</h1>
                    <p className="text-xs text-muted-foreground font-medium leading-relaxed uppercase tracking-widest opacity-60">
                        Welcome to the fleet, {user?.displayName?.split(' ')[0]}. Your pilot node is currently undergoing a mandatory administrative audit.
                    </p>
                </div>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                    <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Protocol Verification</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            We verify all IDs and licenses to maintain ecosystem integrity. This usually takes 12-24 hours.
                        </p>
                    </div>
                </div>

                <div className="flex flex-col gap-4">
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] bg-primary/5 border-primary/20 text-primary uppercase tracking-[0.2em] mx-auto">
                        <Activity size={14} className="mr-2 animate-pulse" /> Cluster Sync Active
                    </Badge>
                    <Button variant="ghost" onClick={handleLogout} className="h-14 rounded-2xl font-black uppercase tracking-widest text-destructive hover:bg-destructive/10 text-[10px]">
                        <LogOut size={18} className="mr-2" /> Disconnect Session
                    </Button>
                </div>
            </div>

            <footer className="fixed bottom-10 left-0 right-0 text-center opacity-20">
                <p className="text-[10px] font-black uppercase tracking-[0.5em]">Horizon Fleet Logic AM-04</p>
            </footer>
        </div>
    );
}
