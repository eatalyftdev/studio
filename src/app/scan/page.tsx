'use client';

/**
 * @fileOverview Redefined Horizon Identity & Scanner Hub.
 * Optimized for on-demand camera access. Features personal ID broadcasting
 * and a high-fidelity optical terminal for scanning mission manifests.
 */

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    ArrowLeft, 
    QrCode, 
    ShieldCheck, 
    Activity,
    History,
    Camera,
    X,
    Maximize,
    ShieldAlert,
    Zap,
    Sparkles,
    Loader2,
    ChevronRight
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

export default function PassengerScanHubPage() {
    const router = useRouter();
    const pathname = usePathname();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    // Scanner State
    const [isScanning, setIsScanning] = useState(false);
    const [hasCameraPermission, setHasCameraPermission] = useState(false);
    const [isInitializing, setIsInitializing] = useState(false);
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (!isUserLoading && !user) router.replace('/login?next=' + encodeURIComponent(pathname));
    }, [user, isUserLoading, router]);

    const handleOpenScanner = async () => {
        setIsInitializing(true);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { facingMode: 'environment' } 
            });
            setHasCameraPermission(true);
            setIsScanning(true);
            
            // Wait for next tick to ensure video element is rendered
            setTimeout(() => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            }, 100);
        } catch (error) {
            console.error('Camera access rejected:', error);
            toast({
                variant: 'destructive',
                title: 'Optical Node Offline',
                description: 'Please enable camera permissions in your browser settings to scan mission codes.',
            });
        } finally {
            setIsInitializing(false);
        }
    };

    const handleCloseScanner = () => {
        if (videoRef.current?.srcObject) {
            const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
            tracks.forEach(track => track.stop());
        }
        setIsScanning(false);
    };

    const handleSimulateScan = () => {
        toast({
            variant: 'destructive',
            title: 'Protocol Rejection',
            description: 'The code is invalid. Please contact the Eatalyft administration terminal.',
        });
    };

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
        <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 pb-32 overflow-hidden">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 pt-12 pb-4">
                <div className="flex items-center justify-between">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-95 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col items-center">
                        <h1 className="text-sm font-black uppercase tracking-[0.3em]">
                            {isScanning ? 'Scanner Node' : 'Horizon ID'}
                        </h1>
                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                            {isScanning ? 'Optical Terminal Active' : 'Identity Hub'}
                        </p>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" asChild>
                        <Link href="/profile/history"><History size={20} /></Link>
                    </Button>
                </div>
            </header>

            <main className="flex-1 p-6 flex flex-col items-center justify-center space-y-10 overflow-y-auto no-scrollbar">
                
                {!isScanning ? (
                    <div className="w-full space-y-10 animate-in zoom-in-95 duration-700">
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
                                <div className="w-64 h-64 bg-white p-4 rounded-[2rem] shadow-inner border border-slate-100 mb-8 relative group flex items-center justify-center">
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

                        <div className="flex flex-col gap-4">
                            <Button 
                                onClick={handleOpenScanner}
                                disabled={isInitializing}
                                className="w-full h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-xs shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group relative overflow-hidden"
                            >
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <div className="flex items-center gap-3 relative z-10">
                                    {isInitializing ? <Loader2 className="animate-spin size-5" /> : <Camera size={20} />}
                                    <span>{isInitializing ? 'INITIALIZING...' : 'OPEN SCANNER'}</span>
                                </div>
                                <ChevronRight size={20} className="relative z-10 group-hover:translate-x-1 transition-transform" />
                            </Button>
                            
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest text-center opacity-40">
                                Powered by Optical Sync Protocol v2.0
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="w-full space-y-8 animate-in slide-in-from-bottom-10 duration-700">
                        <div className="relative aspect-square w-full rounded-[3rem] overflow-hidden border-4 border-primary/20 shadow-2xl bg-black">
                            <video ref={videoRef} className="w-full h-full object-cover grayscale opacity-60" autoPlay muted playsInline />
                            <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none"></div>
                            
                            {/* Scanning Animation UI */}
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 size-64 border-2 border-primary/50 rounded-3xl overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1 bg-primary shadow-[0_0_15px_rgba(242,13,13,0.8)] animate-[scan_2s_ease-in-out_infinite]"></div>
                            </div>

                            <button 
                                onClick={handleCloseScanner}
                                className="absolute top-6 right-6 size-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white hover:bg-primary transition-all active:scale-90"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="bg-secondary/30 rounded-[2.5rem] p-8 border border-border/50 text-center space-y-6">
                            <div className="size-14 rounded-2xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                                <Zap size={28} className="animate-pulse" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-xl font-black uppercase tracking-tighter">Optical Authority</h3>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest leading-relaxed">
                                    Place the QR code within the frame to synchronize the manifest.
                                </p>
                            </div>
                            <Button 
                                variant="outline" 
                                onClick={handleSimulateScan}
                                className="w-full h-14 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary/5"
                            >
                                Simulate Validation
                            </Button>
                        </div>
                    </div>
                )}

                <div className="pt-4 flex items-center justify-center gap-3 opacity-20">
                    <ShieldCheck size={14} className="text-primary" />
                    <span className="text-[9px] font-black uppercase tracking-[0.4em]">Node Cluster Sync active</span>
                </div>
            </main>

            <BottomNav />

            <style jsx global>{`
                @keyframes scan {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(256px); }
                }
            `}</style>
        </div>
    );
}
