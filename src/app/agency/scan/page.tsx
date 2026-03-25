'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    ArrowLeft, 
    QrCode, 
    ShieldCheck, 
    User, 
    MapPin, 
    Bus, 
    AlertTriangle, 
    CheckCircle2, 
    Maximize,
    X,
    Ticket,
    LayoutGrid
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type ScannedTicket = {
    id: string;
    customerName: string;
    from: string;
    to: string;
    seatNumber: string;
    busId: string;
    busClass: string;
    status: string;
    departureDate: any;
};

export default function TicketScannerPage() {
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [scannedData, setScannedData] = useState<ScannedTicket | null>(null);
    const [isScanning, setIsScanning] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState(false);

    useEffect(() => {
        const getCameraPermission = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                setHasCameraPermission(true);
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            } catch (error) {
                console.error('Error accessing camera:', error);
                setHasCameraPermission(false);
                toast({
                    variant: 'destructive',
                    title: 'Camera Access Denied',
                    description: 'Please enable camera permissions to verify boarding passes.',
                });
            }
        };

        getCameraPermission();
        return () => {
            if (videoRef.current?.srcObject) {
                (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
            }
        };
    }, [toast]);

    const handleVerifyTicket = async (ticketId: string) => {
        if (!firestore) return;
        setIsLoading(true);
        setError(null);

        try {
            const ticketRef = doc(firestore, 'bus', ticketId);
            const ticketSnap = await getDoc(ticketRef);

            if (ticketSnap.exists()) {
                const data = { id: ticketSnap.id, ...ticketSnap.data() } as ScannedTicket;
                setScannedData(data);
                setIsScanning(false);
                toast({ title: "Manifest Synchronized", description: "Voucher intelligence retrieved successfully." });
            } else {
                throw new Error("Voucher not found in ecosystem registry.");
            }
        } catch (err: any) {
            setError(err.message);
            toast({ variant: 'destructive', title: "Verification Error", description: err.message });
        } finally {
            setIsLoading(false);
        }
    };

    // Manual Simulation for Demo (or if scanner fails)
    const [manualId, setManualId] = useState('');

    return (
        <div className="min-h-screen bg-background text-foreground font-display flex flex-col animate-in fade-in duration-700">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Gate Protocol</span>
                    <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Ticket Scanner</h1>
                </div>
                <div className="size-11"></div>
            </header>

            <main className="flex-1 max-w-md mx-auto w-full p-6 space-y-10 pb-32">
                
                {isScanning ? (
                    <section className="space-y-8">
                        <div className="relative aspect-square w-full rounded-[3rem] overflow-hidden border-4 border-primary/20 shadow-2xl bg-black">
                            <video ref={videoRef} className="w-full h-full object-cover grayscale opacity-60" autoPlay muted playsInline />
                            <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none"></div>
                            
                            {/* Scanning Animation */}
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 size-64 border-2 border-primary/50 rounded-3xl">
                                <div className="absolute top-0 left-0 w-full h-1 bg-primary shadow-[0_0_15px_rgba(242,13,13,0.8)] animate-[scan_2s_ease-in-out_infinite]"></div>
                            </div>

                            {!hasCameraPermission && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-background/90">
                                    <AlertTriangle className="size-12 text-destructive mb-4" />
                                    <h3 className="text-lg font-black uppercase tracking-tighter">Optical Node Offline</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-2">Grant camera permission to activate the scanner.</p>
                                </div>
                            )}
                        </div>

                        <div className="space-y-4">
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] text-center">Manual Entry Backup</p>
                            <div className="flex gap-3">
                                <Input 
                                    className="h-14 rounded-2xl bg-secondary/50 border-none font-mono text-xs uppercase tracking-widest pl-6" 
                                    placeholder="ENTER TICKET ID"
                                    value={manualId}
                                    onChange={(e) => setManualId(e.target.value.toUpperCase())}
                                />
                                <Button 
                                    className="h-14 px-6 rounded-2xl shadow-lg shadow-primary/20"
                                    disabled={!manualId || isLoading}
                                    onClick={() => handleVerifyTicket(manualId)}
                                >
                                    Verify
                                </Button>
                            </div>
                        </div>
                    </section>
                ) : (
                    <section className="space-y-8 animate-in zoom-in-95 duration-500">
                        {scannedData && (
                            <div className="bg-card rounded-[2.5rem] border border-border/50 shadow-2xl overflow-hidden relative group">
                                <div className="absolute top-0 left-0 w-full h-1.5 bg-green-500"></div>
                                
                                <div className="p-8 space-y-8">
                                    <div className="flex justify-between items-start">
                                        <div className="size-16 rounded-[1.5rem] bg-green-500/10 flex items-center justify-center text-green-600 shadow-sm border border-green-500/20">
                                            <ShieldCheck size={32} strokeWidth={2.5} />
                                        </div>
                                        <div className="text-right">
                                            <Badge className="bg-green-500 text-white border-none font-black text-[9px] uppercase tracking-[0.2em] px-3 py-1">Verified Node</Badge>
                                            <p className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest mt-2">Ref: #{scannedData.id.substring(0,8)}</p>
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Passenger Identity</span>
                                        <h2 className="text-3xl font-black uppercase tracking-tighter leading-none">{scannedData.customerName}</h2>
                                    </div>

                                    <div className="grid grid-cols-2 gap-6 pt-2">
                                        <div className="space-y-4">
                                            <div className="flex items-start gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground shrink-0"><Bus size={16}/></div>
                                                <div>
                                                    <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Route Node</span>
                                                    <p className="text-xs font-bold uppercase tracking-tighter truncate">{scannedData.from} ➞ {scannedData.to}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-start gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground shrink-0"><LayoutGrid size={16}/></div>
                                                <div>
                                                    <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Assigned Seat</span>
                                                    <p className="text-lg font-black text-primary leading-none mt-0.5">{scannedData.seatNumber}</p>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-4 text-right flex flex-col items-end">
                                            <div className="space-y-1">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Departure</span>
                                                <p className="text-xs font-bold uppercase">{scannedData.departureDate ? format(scannedData.departureDate.toDate(), 'p') : 'TBD'}</p>
                                            </div>
                                            <div className="space-y-1">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Class</span>
                                                <Badge variant="outline" className="text-[8px] h-5 font-black uppercase border-primary/20 text-primary">{scannedData.busClass}</Badge>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-6 border-t border-border/10 flex items-center justify-center gap-3 opacity-40">
                                        <CheckCircle2 size={14} className="text-green-500" />
                                        <span className="text-[9px] font-black uppercase tracking-[0.3em]">Manifest Synchronized</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <Button 
                            className="w-full h-16 bg-secondary hover:bg-secondary/80 text-foreground font-black rounded-2xl text-xs uppercase tracking-widest gap-3 shadow-sm transition-all"
                            onClick={() => { setIsScanning(true); setScannedData(null); }}
                        >
                            <QrCode size={18} /> Re-activate Terminal
                        </Button>
                    </section>
                )}

                {error && (
                    <div className="p-6 rounded-[2rem] bg-destructive/10 border border-destructive/20 flex items-center gap-4 text-destructive animate-in fade-in slide-in-from-top-2 duration-500">
                        <X className="size-6 shrink-0" />
                        <div className="space-y-1">
                            <p className="text-xs font-black uppercase tracking-widest">Verification Failure</p>
                            <p className="text-[10px] font-bold opacity-80 uppercase tracking-tighter leading-tight">{error}</p>
                        </div>
                    </div>
                )}

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                    <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border/50 text-muted-foreground">
                        <Maximize className="size-6" />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest">Optical Node AM-04</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Real-time manifest verification node active. Synchronized with the Eatalyft national fleet cluster.
                        </p>
                    </div>
                </div>
            </main>

            <style jsx global>{`
                @keyframes scan {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(256px); }
                }
            `}</style>
        </div>
    );
}
