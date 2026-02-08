
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    QrCode, 
    ShieldCheck, 
    User, 
    Sparkles,
    CheckCircle2,
    Info,
    History
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import Link from 'next/link';

export default function PassengerScanHubPage() {
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();

    useEffect(() => {
        if (!isUserLoading && !user) router.push('/login');
    }, [user, isUserLoading, router]);

    if (isUserLoading || !user) return <LoadingSpinner />;

    // Construct a Global Identity Payload for Merchant/Agency scanning
    const identityPayload = JSON.stringify({
        v: '1.0',
        uid: user.uid,
        name: user.displayName,
        type: 'passenger_identity',
        ts: Date.now()
    });

    const getInitials = (displayName: string | null) => {
        if (!displayName) return 'U';
        const names = displayName.split(' ');
        return `${names[0]?.[0] ?? ''}${names[names.length - 1]?.[0] ?? ''}`.toUpperCase();
    };

    return (
        <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-700 pb-32">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 pt-12 pb-4">
                <div className="flex items-center justify-between">
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <h1 className="text-sm font-black uppercase tracking-[0.3em]">Horizon ID</h1>
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" asChild>
                        <Link href="/profile/history"><History size={20} /></Link>
                    </Button>
                </div>
            </header>

            <main className="flex-1 p-6 flex flex-col items-center justify-center space-y-10">
                <section className="text-center space-y-2">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest mb-2">
                        <ShieldCheck size={12} /> Verified Identity
                    </div>
                    <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Your Global <br/> <span className="text-primary">Eatalyft Node</span></h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest opacity-60">Present this QR to any Hub Terminal</p>
                </section>

                <div className="bg-card rounded-[3rem] p-1 shadow-2xl border border-border/50 relative group overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-40"></div>
                    
                    <div className="p-10 flex flex-col items-center justify-center bg-white dark:bg-[#1c2434] rounded-[2.8rem]">
                        <div className="w-64 h-64 bg-white p-4 rounded-[2rem] shadow-inner border border-slate-100 mb-8 relative group">
                            <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-[2rem]"></div>
                            <img 
                                alt="Identity QR" 
                                className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal" 
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(identityPayload)}&color=ec1313&bgcolor=ffffff`}
                            />
                        </div>
                        
                        <div className="flex items-center gap-4">
                            <Avatar className="size-12 border-2 border-primary/20 shadow-lg">
                                <AvatarImage src={user.photoURL || ''} />
                                <AvatarFallback className="font-black bg-secondary text-primary">{getInitials(user.displayName)}</AvatarFallback>
                            </Avatar>
                            <div className="text-left">
                                <p className="font-black text-sm uppercase tracking-tighter text-foreground leading-none">{user.displayName || 'Horizon User'}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">ID: {user.uid.substring(0,12).toUpperCase()}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <section className="w-full space-y-4">
                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 flex items-start gap-4 group hover:border-primary/30 transition-all cursor-pointer">
                        <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary shrink-0 transition-transform group-hover:scale-110">
                            <Sparkles size={20} />
                        </div>
                        <div className="space-y-1">
                            <h4 className="text-sm font-black uppercase tracking-tighter text-foreground">Boarding Active?</h4>
                            <p className="text-[10px] text-muted-foreground leading-relaxed font-medium uppercase tracking-widest opacity-60">
                                If you have an active bus mission, present your specific boarding pass from the history log.
                            </p>
                        </div>
                    </div>
                </section>

                <div className="pt-4 flex items-center justify-center gap-3 opacity-20">
                    <CheckCircle2 size={14} />
                    <span className="text-[9px] font-black uppercase tracking-[0.4em]">Node Cluster Sync active</span>
                </div>
            </main>

            <BottomNav />
        </div>
    );
}
