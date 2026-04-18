'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useAuth } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    ArrowLeft, QrCode, ShieldCheck, User, MapPin, Bus, AlertTriangle,
    CheckCircle2, X, Ticket, LayoutGrid, RefreshCw, Clock, Zap,
    UserCheck, XCircle
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import AgencyNav from '@/components/agency/agency-nav';

type ScannedTicket = {
    id: string;
    customerName: string;
    from: string;
    to: string;
    seatNumber: string;
    busId?: string;
    busClass?: string;
    status: string;
    checkedIn?: boolean;
    checkedInAt?: any;
    departureDate?: any;
    tripId?: string;
    agencyId?: string;
    paymentStatus?: string;
};

export default function TicketScannerPage() {
    const router = useRouter();
    const firestore = useFirestore();
    const { user } = useUser();
    const auth = useAuth();
    const { toast } = useToast();

    const [scannedTicket, setScannedTicket] = useState<ScannedTicket | null>(null);
    const [scanState, setScanState] = useState<'idle' | 'scanning' | 'found' | 'error' | 'duplicate' | 'invalid'>('idle');
    const [isLoading, setIsLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [manualId, setManualId] = useState('');
    const [isCheckingIn, setIsCheckingIn] = useState(false);

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const rafRef = useRef<number | null>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);

    const stopCamera = useCallback(() => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
    }, []);

    const verifyTicket = useCallback(async (ticketId: string) => {
        if (!firestore || isLoading) return;
        stopCamera();
        setIsLoading(true);
        setErrorMsg(null);
        try {
            const ticketRef = doc(firestore, 'bus', ticketId);
            const snap = await getDoc(ticketRef);

            if (!snap.exists()) {
                setScanState('invalid');
                setErrorMsg('Ticket not found in system. This may be a counterfeit.');
                return;
            }

            const data = { id: snap.id, ...snap.data() } as ScannedTicket;

            if (data.checkedIn) {
                setScannedTicket(data);
                setScanState('duplicate');
                return;
            }

            if (data.status === 'cancelled' || data.status === 'refunded') {
                setScannedTicket(data);
                setScanState('error');
                setErrorMsg(`Ticket is ${data.status}. Entry denied.`);
                return;
            }

            setScannedTicket(data);
            setScanState('found');
        } catch (err: any) {
            setScanState('error');
            setErrorMsg(err.message);
        } finally {
            setIsLoading(false);
        }
    }, [firestore, isLoading, stopCamera]);

    const scanFrame = useCallback(async () => {
        if (!videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState !== video.HAVE_ENOUGH_DATA) {
            rafRef.current = requestAnimationFrame(scanFrame);
            return;
        }
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

        try {
            const jsQR = (await import('jsqr')).default;
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
            });
            if (code?.data) {
                await verifyTicket(code.data.trim());
                return;
            }
        } catch {}

        rafRef.current = requestAnimationFrame(scanFrame);
    }, [verifyTicket]);

    const startCamera = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play();
            }
            setHasCameraPermission(true);
            rafRef.current = requestAnimationFrame(scanFrame);
        } catch {
            setHasCameraPermission(false);
        }
    }, [scanFrame]);

    useEffect(() => {
        setScanState('scanning');
        startCamera();
        return () => stopCamera();
    }, []);

    const handleCheckIn = async () => {
        if (!scannedTicket || !user || !auth?.currentUser) return;
        setIsCheckingIn(true);
        try {
            const idToken = await auth.currentUser.getIdToken();
            const res = await fetch('/api/agency/validate-ticket', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`,
                },
                body: JSON.stringify({ ticketId: scannedTicket.id }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                if (res.status === 400 && data.error === 'Already used') {
                    setScanState('duplicate');
                    toast({ variant: 'destructive', title: 'Already Used', description: 'This ticket has already been scanned.' });
                } else {
                    toast({ variant: 'destructive', title: 'Check-in Denied', description: data.error || 'Validation failed.' });
                }
                return;
            }
            setScannedTicket(prev => prev ? { ...prev, checkedIn: true } : null);
            toast({ title: 'Passenger Boarded', description: `${scannedTicket.customerName} — Seat ${scannedTicket.seatNumber}` });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Check-in Failed', description: err.message });
        } finally {
            setIsCheckingIn(false);
        }
    };

    const handleReset = () => {
        setScannedTicket(null);
        setScanState('scanning');
        setErrorMsg(null);
        setManualId('');
        startCamera();
    };

    return (
        <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Validation Terminal</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Ticket Scanner</h1>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className={cn("size-2.5 rounded-full", scanState === 'scanning' ? "bg-emerald-500 animate-pulse" : "bg-amber-500")} />
                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                        {scanState === 'scanning' ? 'Live' : 'Paused'}
                    </span>
                </div>
            </header>

            <main className="flex-1 p-6 space-y-6 max-w-lg mx-auto w-full pb-32">
                {(scanState === 'scanning' || scanState === 'idle') && (
                    <div className="space-y-4">
                        <div className="relative aspect-square w-full max-w-sm mx-auto rounded-[2.5rem] overflow-hidden bg-black border border-border/50 shadow-2xl">
                            <video
                                ref={videoRef}
                                className="w-full h-full object-cover"
                                muted
                                playsInline
                            />
                            <canvas ref={canvasRef} className="hidden" />
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="relative size-52">
                                    <div className="absolute inset-0 border border-white/10 rounded-2xl" />
                                    <div className="absolute top-0 left-0 w-10 h-10 border-t-[3px] border-l-[3px] border-primary rounded-tl-2xl" />
                                    <div className="absolute top-0 right-0 w-10 h-10 border-t-[3px] border-r-[3px] border-primary rounded-tr-2xl" />
                                    <div className="absolute bottom-0 left-0 w-10 h-10 border-b-[3px] border-l-[3px] border-primary rounded-bl-2xl" />
                                    <div className="absolute bottom-0 right-0 w-10 h-10 border-b-[3px] border-r-[3px] border-primary rounded-br-2xl" />
                                    <div
                                        className="absolute left-2 right-2 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent"
                                        style={{ animation: 'scanLine 2s ease-in-out infinite', top: '10%' }}
                                    />
                                </div>
                            </div>
                            {hasCameraPermission === false && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/90 p-6 text-center">
                                    <AlertTriangle size={32} className="text-amber-500" />
                                    <p className="text-white font-black text-sm uppercase tracking-tighter">Camera Access Denied</p>
                                    <p className="text-white/60 text-[10px] font-bold uppercase tracking-widest">Enable camera in browser settings</p>
                                </div>
                            )}
                        </div>

                        <p className="text-center text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">
                            Point camera at passenger QR code
                        </p>

                        <div className="relative flex items-center gap-3">
                            <div className="flex-1 h-px bg-border/40" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">or manual entry</span>
                            <div className="flex-1 h-px bg-border/40" />
                        </div>

                        <div className="flex gap-3">
                            <Input
                                className="flex-1 h-14 rounded-2xl bg-secondary/30 border-border/50 font-bold text-sm"
                                placeholder="Paste or type Ticket ID…"
                                value={manualId}
                                onChange={e => setManualId(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter' && manualId.trim()) verifyTicket(manualId.trim()); }}
                            />
                            <Button
                                className="h-14 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"
                                onClick={() => { if (manualId.trim()) verifyTicket(manualId.trim()); }}
                                disabled={!manualId.trim() || isLoading}
                            >
                                {isLoading ? <RefreshCw size={16} className="animate-spin" /> : 'Verify'}
                            </Button>
                        </div>
                    </div>
                )}

                {isLoading && (
                    <div className="py-20 flex flex-col items-center gap-4">
                        <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center animate-pulse">
                            <Zap size={28} className="text-primary" />
                        </div>
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Verifying with national registry…</p>
                    </div>
                )}

                {(scanState === 'found' || scanState === 'duplicate') && scannedTicket && !isLoading && (
                    <div className={cn(
                        "rounded-[2.5rem] border p-6 space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500",
                        scanState === 'duplicate' ? "border-amber-500/30 bg-amber-500/5" :
                        scannedTicket.checkedIn ? "border-emerald-500/30 bg-emerald-500/5" :
                        "border-blue-500/30 bg-blue-500/5"
                    )}>
                        <div className="flex items-start gap-4">
                            <div className={cn(
                                "size-14 rounded-2xl flex items-center justify-center shrink-0",
                                scanState === 'duplicate' ? "bg-amber-500/20" :
                                scannedTicket.checkedIn ? "bg-emerald-500/20" : "bg-blue-500/20"
                            )}>
                                {scanState === 'duplicate' ? <AlertTriangle size={24} className="text-amber-500" /> :
                                    scannedTicket.checkedIn ? <UserCheck size={24} className="text-emerald-500" /> :
                                    <Ticket size={24} className="text-blue-500" />}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-black text-lg uppercase tracking-tighter truncate">{scannedTicket.customerName}</p>
                                {scanState === 'duplicate' ? (
                                    <Badge className="bg-amber-500/20 text-amber-600 border-amber-500/30 font-black text-[8px] uppercase mt-1">Already Scanned</Badge>
                                ) : scannedTicket.checkedIn ? (
                                    <Badge className="bg-emerald-500/20 text-emerald-600 border-emerald-500/30 font-black text-[8px] uppercase mt-1">Boarded</Badge>
                                ) : (
                                    <Badge className="bg-blue-500/20 text-blue-600 border-blue-500/30 font-black text-[8px] uppercase mt-1">Valid · Ready to Board</Badge>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            {[
                                { label: 'From', value: scannedTicket.from },
                                { label: 'To', value: scannedTicket.to },
                                { label: 'Seat', value: scannedTicket.seatNumber },
                                { label: 'Class', value: scannedTicket.busClass || 'Standard' },
                            ].map(({ label, value }) => (
                                <div key={label} className="p-4 rounded-2xl bg-background/60 border border-border/30">
                                    <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mb-1">{label}</p>
                                    <p className="font-black text-sm uppercase tracking-tight">{value}</p>
                                </div>
                            ))}
                        </div>

                        {scannedTicket.departureDate && (
                            <div className="flex items-center gap-3 p-4 rounded-2xl bg-background/60 border border-border/30">
                                <Clock size={14} className="text-muted-foreground shrink-0" />
                                <div>
                                    <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">Departure</p>
                                    <p className="font-black text-sm">
                                        {scannedTicket.departureDate?.toDate
                                            ? format(scannedTicket.departureDate.toDate(), 'PPP · p')
                                            : String(scannedTicket.departureDate)}
                                    </p>
                                </div>
                            </div>
                        )}

                        {scanState === 'duplicate' && (
                            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                                <p className="text-[9px] font-black uppercase tracking-widest text-amber-600">
                                    ⚠ Duplicate scan detected — passenger already boarded
                                </p>
                                {scannedTicket.checkedInAt?.toDate && (
                                    <p className="text-[9px] font-bold text-amber-500/80 mt-1 uppercase tracking-wider">
                                        Scanned at {format(scannedTicket.checkedInAt.toDate(), 'p · PP')}
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="flex gap-3 pt-1">
                            {!scannedTicket.checkedIn && scanState !== 'duplicate' && (
                                <Button
                                    className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] bg-emerald-500 hover:bg-emerald-600 text-white shadow-xl shadow-emerald-500/30 gap-2"
                                    onClick={handleCheckIn}
                                    disabled={isCheckingIn}
                                >
                                    <UserCheck size={16} />
                                    {isCheckingIn ? 'Processing…' : 'Board Passenger'}
                                </Button>
                            )}
                            <Button
                                variant="outline"
                                className={cn(
                                    "h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2",
                                    (!scannedTicket.checkedIn && scanState !== 'duplicate') ? "px-5" : "flex-1"
                                )}
                                onClick={handleReset}
                            >
                                <RefreshCw size={16} /> Next
                            </Button>
                        </div>
                    </div>
                )}

                {(scanState === 'invalid' || (scanState === 'error' && !isLoading)) && (
                    <div className="rounded-[2.5rem] border border-destructive/30 bg-destructive/5 p-6 space-y-4 animate-in fade-in duration-500">
                        <div className="flex items-center gap-4">
                            <div className="size-14 rounded-2xl bg-destructive/20 flex items-center justify-center shrink-0">
                                <XCircle size={28} className="text-destructive" />
                            </div>
                            <div>
                                <p className="font-black text-sm uppercase tracking-tighter text-destructive">
                                    {scanState === 'invalid' ? 'Invalid Ticket' : 'Verification Failed'}
                                </p>
                                <p className="text-[10px] font-bold text-muted-foreground mt-0.5 uppercase tracking-wider leading-relaxed">
                                    {errorMsg}
                                </p>
                            </div>
                        </div>
                        <Button
                            variant="outline"
                            className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] border-destructive/20 gap-2"
                            onClick={handleReset}
                        >
                            <RefreshCw size={16} /> Try Again
                        </Button>
                    </div>
                )}
            </main>

            <AgencyNav />

            <style jsx global>{`
                @keyframes scanLine {
                    0%, 100% { top: 10%; opacity: 0.8; }
                    50% { top: 85%; opacity: 1; }
                }
            `}</style>
        </div>
    );
}
