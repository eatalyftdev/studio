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
    CheckCircle2, X, Ticket, RefreshCw, Clock, Zap, UserCheck, XCircle
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import StationNav from '@/components/station/station-nav';

type ScannedTicket = {
    id: string; customerName: string; from: string; to: string;
    seatNumber: string; busId?: string; busClass?: string; status: string;
    checkedIn?: boolean; checkedInAt?: any; departureDate?: any;
    tripId?: string; agencyId?: string; stationId?: string; paymentStatus?: string;
};

/** Parse a QR code string — supports v2 JSON payload or legacy raw ticketId. */
function parseQrData(raw: string): { ticketId: string; qrPayload: string } {
    const trimmed = raw.trim();
    try {
        const parsed = JSON.parse(trimmed);
        const bookingId = parsed.bookingId || parsed.id || '';
        if (bookingId) {
            return { ticketId: bookingId, qrPayload: trimmed };
        }
    } catch { /* not JSON */ }
    return { ticketId: trimmed, qrPayload: trimmed };
}

export default function StationScanPage() {
    const router = useRouter();
    const firestore = useFirestore();
    const auth = useAuth();
    const { user } = useUser();
    const { toast } = useToast();

    const [scannedTicket, setScannedTicket] = useState<ScannedTicket | null>(null);
    const [scanState, setScanState] = useState<'idle' | 'scanning' | 'found' | 'error' | 'duplicate' | 'invalid' | 'wrong_station'>('idle');
    const [isLoading, setIsLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [manualId, setManualId] = useState('');
    const [isCheckingIn, setIsCheckingIn] = useState(false);
    const [scannerStationId, setScannerStationId] = useState<string | null>(null);
    const [scannerStationName, setScannerStationName] = useState<string>('');

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const rafRef = useRef<number | null>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);

    // Load scanner's station info from their profile
    useEffect(() => {
        if (!user || !firestore) return;
        (async () => {
            try {
                const snap = await getDoc(doc(firestore, 'users', user.uid));
                if (snap.exists()) {
                    const d = snap.data();
                    setScannerStationId(d.stationId || d.managedStationId || null);
                    setScannerStationName(d.stationName || '');
                }
            } catch { /* non-fatal */ }
        })();
    }, [user, firestore]);

    const stopCamera = useCallback(() => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
    }, []);

    const verifyTicket = useCallback(async (rawInput: string) => {
        if (!firestore || isLoading) return;
        stopCamera();
        setIsLoading(true);
        setErrorMsg(null);

        const { ticketId, qrPayload } = parseQrData(rawInput);

        try {
            const snap = await getDoc(doc(firestore, 'bus', ticketId));
            if (!snap.exists()) {
                setScanState('invalid');
                setErrorMsg('Ticket not found. This may be a counterfeit.');
                return;
            }
            const data = { ...(snap.data() as Omit<ScannedTicket, 'id'>), id: snap.id };

            // Client-side station check (fast feedback, also enforced server-side)
            if (data.stationId && scannerStationId && data.stationId !== scannerStationId) {
                setScannedTicket(data);
                setScanState('wrong_station');
                setErrorMsg(`This ticket is for a different station (${data.stationId}). Entry denied.`);
                return;
            }

            if (data.checkedIn) { setScannedTicket(data); setScanState('duplicate'); return; }
            if (data.status === 'cancelled' || data.status === 'refunded') {
                setScannedTicket(data); setScanState('error');
                setErrorMsg(`Ticket is ${data.status}. Entry denied.`); return;
            }
            setScannedTicket(data); setScanState('found');
        } catch (err: any) {
            setScanState('error'); setErrorMsg(err.message);
        } finally {
            setIsLoading(false);
        }
    }, [firestore, isLoading, stopCamera, scannerStationId]);

    const scanFrame = useCallback(async () => {
        if (!videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState !== video.HAVE_ENOUGH_DATA) {
            rafRef.current = requestAnimationFrame(scanFrame); return;
        }
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        try {
            const jsQR = (await import('jsqr')).default;
            const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
            if (code?.data) { await verifyTicket(code.data); return; }
        } catch {}
        rafRef.current = requestAnimationFrame(scanFrame);
    }, [verifyTicket]);

    const startCamera = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            streamRef.current = stream;
            if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
            setHasCameraPermission(true);
            rafRef.current = requestAnimationFrame(scanFrame);
        } catch { setHasCameraPermission(false); }
    }, [scanFrame]);

    useEffect(() => { setScanState('scanning'); startCamera(); return () => stopCamera(); }, []);

    const handleCheckIn = async () => {
        if (!scannedTicket || !user || !auth?.currentUser) return;
        setIsCheckingIn(true);
        try {
            const idToken = await auth.currentUser.getIdToken();
            const res = await fetch('/api/agency/validate-ticket', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                // Send full structured QR payload for server-side station validation
                body: JSON.stringify({ ticketId: scannedTicket.id }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                if (res.status === 400 && data.error === 'Already used') {
                    setScanState('duplicate');
                    toast({ variant: 'destructive', title: 'Already Used', description: 'This ticket was already scanned.' });
                } else if (res.status === 403) {
                    setScanState('wrong_station');
                    toast({ variant: 'destructive', title: 'Wrong Station', description: data.error || 'This ticket is not for this station.' });
                } else {
                    toast({ variant: 'destructive', title: 'Denied', description: data.error || 'Validation failed.' });
                }
                return;
            }
            setScannedTicket(prev => prev ? { ...prev, checkedIn: true } : null);
            setScanState('found');
            toast({ title: 'Passenger Boarded', description: `${scannedTicket.customerName} — Seat ${scannedTicket.seatNumber}` });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Check-in Failed', description: err.message });
        } finally {
            setIsCheckingIn(false);
        }
    };

    const handleReset = () => {
        setScannedTicket(null); setScanState('scanning');
        setErrorMsg(null); setManualId(''); startCamera();
    };

    const isSuccess = scanState === 'found' && scannedTicket?.checkedIn;

    return (
        <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Validation Terminal</span>
                    <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Ticket Scanner</h1>
                </div>
                {scannerStationName && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/20">
                        <MapPin size={10} className="text-primary" />
                        <span className="text-[9px] font-black text-primary uppercase tracking-widest truncate max-w-[100px]">{scannerStationName}</span>
                    </div>
                )}
            </header>

            <div className="flex-1 relative pb-32">
                {(scanState === 'scanning' || scanState === 'idle') && (
                    <div className="p-6 space-y-6 max-w-lg mx-auto">
                        <div className="relative bg-black rounded-[2rem] overflow-hidden aspect-square shadow-2xl">
                            <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
                            <canvas ref={canvasRef} className="hidden" />
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="size-48 border-4 border-white/60 rounded-[2rem] relative">
                                    {['-top-1 -left-1', '-top-1 -right-1', '-bottom-1 -left-1', '-bottom-1 -right-1'].map((pos, i) => (
                                        <div key={i} className={cn("absolute size-8 border-white rounded-lg", pos,
                                            i < 2 ? "border-t-4" : "border-b-4",
                                            i % 2 === 0 ? "border-l-4" : "border-r-4"
                                        )} />
                                    ))}
                                </div>
                            </div>
                            {isLoading && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                    <div className="size-10 border-4 border-white border-t-transparent rounded-full animate-spin" />
                                </div>
                            )}
                            {hasCameraPermission === false && (
                                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-4 p-6 text-white text-center">
                                    <AlertTriangle size={48} className="text-amber-400" />
                                    <p className="font-black uppercase tracking-tighter">Camera access required</p>
                                    <p className="text-sm text-white/60">Enable camera permission in your browser settings.</p>
                                </div>
                            )}
                        </div>

                        <div className="space-y-3">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest text-center">Or enter manually</p>
                            <div className="flex gap-3">
                                <Input
                                    className="flex-1 h-12 rounded-2xl bg-secondary/30 border-border/50 font-bold text-sm"
                                    placeholder="Booking ID…"
                                    value={manualId}
                                    onChange={e => setManualId(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && manualId.trim() && verifyTicket(manualId.trim())}
                                />
                                <Button onClick={() => verifyTicket(manualId.trim())} disabled={!manualId.trim() || isLoading}
                                    className="h-12 px-5 rounded-2xl font-black uppercase tracking-widest text-[10px]">
                                    <Zap size={16} />
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {(scanState !== 'scanning' && scanState !== 'idle') && (
                    <div className="p-6 max-w-lg mx-auto space-y-4">
                        <div className={cn("rounded-[2rem] border p-6",
                            isSuccess ? "border-emerald-500/30 bg-emerald-500/5" :
                            scanState === 'found' ? "border-blue-500/30 bg-blue-500/5" :
                            scanState === 'duplicate' ? "border-amber-500/30 bg-amber-500/5" :
                            scanState === 'wrong_station' ? "border-orange-500/30 bg-orange-500/5" :
                            "border-red-500/30 bg-red-500/5"
                        )}>
                            <div className="flex items-center gap-4 mb-5">
                                <div className={cn("size-14 rounded-2xl flex items-center justify-center",
                                    isSuccess ? "bg-emerald-500/20" :
                                    scanState === 'found' ? "bg-blue-500/20" :
                                    scanState === 'duplicate' ? "bg-amber-500/20" :
                                    scanState === 'wrong_station' ? "bg-orange-500/20" :
                                    "bg-red-500/20"
                                )}>
                                    {isSuccess ? <CheckCircle2 size={24} className="text-emerald-500" /> :
                                     scanState === 'found' ? <Ticket size={24} className="text-blue-500" /> :
                                     scanState === 'duplicate' ? <UserCheck size={24} className="text-amber-500" /> :
                                     scanState === 'wrong_station' ? <AlertTriangle size={24} className="text-orange-500" /> :
                                     <XCircle size={24} className="text-red-500" />}
                                </div>
                                <div>
                                    <p className="font-black text-lg uppercase tracking-tighter">
                                        {isSuccess ? 'Boarded!' :
                                         scanState === 'found' ? 'Valid Ticket' :
                                         scanState === 'duplicate' ? 'Already Scanned' :
                                         scanState === 'wrong_station' ? 'Wrong Station' :
                                         'Invalid'}
                                    </p>
                                    {errorMsg && <p className="text-[10px] font-bold text-muted-foreground mt-0.5">{errorMsg}</p>}
                                </div>
                            </div>

                            {scannedTicket && (
                                <div className="space-y-3 mb-5">
                                    {[
                                        { label: 'Passenger', value: scannedTicket.customerName, icon: User },
                                        { label: 'Route', value: `${scannedTicket.from} → ${scannedTicket.to}`, icon: MapPin },
                                        { label: 'Seat', value: scannedTicket.seatNumber, icon: Bus },
                                        { label: 'Class', value: scannedTicket.busClass?.toUpperCase() || '—', icon: ShieldCheck },
                                    ].filter(r => r.value).map(row => (
                                        <div key={row.label} className="flex items-center gap-3">
                                            <row.icon size={14} className="text-muted-foreground shrink-0" />
                                            <div>
                                                <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">{row.label}</p>
                                                <p className="font-black text-sm uppercase tracking-tighter">{row.value}</p>
                                            </div>
                                        </div>
                                    ))}
                                    {scannedTicket.checkedIn && scannedTicket.checkedInAt?.toDate && (
                                        <p className="text-[9px] font-bold text-muted-foreground flex items-center gap-2">
                                            <Clock size={10} /> Scanned at {format(scannedTicket.checkedInAt.toDate(), 'p · PP')}
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex gap-3">
                                <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2" onClick={handleReset}>
                                    <RefreshCw size={14} /> Scan Next
                                </Button>
                                {scanState === 'found' && !scannedTicket?.checkedIn && (
                                    <Button className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20" onClick={handleCheckIn} disabled={isCheckingIn}>
                                        <CheckCircle2 size={14} />
                                        {isCheckingIn ? 'Checking in…' : 'Check In'}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
            <StationNav />
        </div>
    );
}
