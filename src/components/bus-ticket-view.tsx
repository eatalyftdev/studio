'use client';

import React, { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Download, Share, Bus, QrCode, Info, CheckCircle2, Ticket, Clock, AlertTriangle, Building2, MapPin, CreditCard } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface BusTicketViewProps {
    data: {
        id: string;
        date: Date;
        status: string;
        customer: { name: string };
        from: string;
        to: string;
        busNumber?: string;
        busClass?: string;
        seatNumber?: string;
        price: number;
        logoUrl?: string;
        provider?: { name: string };
        agencyId?: string;
        stationId?: string;
        stationName?: string;
        stationLocation?: string;
        tripId?: string;
        paymentStatus?: string;
    };
    onBack: () => void;
}

const getCityCode = (city: string) => {
    if (!city) return '???';
    const c = city.toLowerCase();
    if (c.includes('douala')) return 'DLA';
    if (c.includes('yaoundé') || c.includes('yaounde')) return 'YDE';
    if (c.includes('bafoussam')) return 'BAF';
    if (c.includes('kribi')) return 'KRI';
    if (c.includes('bamenda')) return 'BDA';
    if (c.includes('limbe')) return 'LMB';
    return city.substring(0, 3).toUpperCase();
};

const getStatusConfig = (status: string) => {
    const s = (status || 'scheduled').toLowerCase();
    if (s === 'completed') return { label: 'Mission Completed', color: 'text-green-500 bg-green-500/10 border-green-500/20', icon: CheckCircle2 };
    if (s === 'cancelled') return { label: 'Mission Cancelled', color: 'text-destructive bg-destructive/10 border-destructive/20', icon: AlertTriangle };
    if (s === 'boarding') return { label: 'Boarding Active', color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: Clock, pulse: true };
    return { label: 'Scheduled', color: 'text-blue-500 bg-blue-500/10 border-blue-500/20', icon: Clock };
};

export default function BusTicketView({ data, onBack }: BusTicketViewProps) {
    const { toast } = useToast();
    
    // Structured QR payload for station-level fraud-proof validation
    const qrPayload = useMemo(() => {
        const payload = {
            v: '2.0',
            bookingId: data.id,
            agencyId: data.agencyId || '',
            stationId: data.stationId || '',
            tripId: data.tripId || '',
            passenger: data.customer.name,
            from: data.from,
            to: data.to,
            seat: data.seatNumber || 'TBD',
            ts: data.date.getTime(),
        };
        return JSON.stringify(payload);
    }, [data]);

    const handleShare = async () => {
        const shareUrl = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({
                    title: 'My Eatalyft Boarding Pass',
                    text: `Boarding pass for ${data.from} to ${data.to}`,
                    url: shareUrl,
                });
            } else {
                await navigator.clipboard.writeText(shareUrl);
                toast({ title: 'Link Copied', description: 'Boarding pass URL secured.' });
            }
        } catch (e) {
            toast({ title: 'Sync Failed' });
        }
    };

    const handleDownload = () => {
        toast({
            title: "Asset Syncing...",
            description: "Preparing high-fidelity manifest for gallery storage."
        });
        setTimeout(() => {
            if (typeof window !== 'undefined') window.print();
        }, 1000);
    };

    const originCode = getCityCode(data.from);
    const destCode = getCityCode(data.to);
    const isVip = data.busClass?.toLowerCase() === 'vip';
    const statusConfig = getStatusConfig(data.status);
    const StatusIcon = statusConfig.icon;

    return (
        <div className="max-w-md mx-auto min-h-screen flex flex-col bg-background font-display animate-in fade-in duration-1000 pb-10">
            <header className="flex items-center justify-between p-4 pt-12 bg-transparent sticky top-0 z-50">
                <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={onBack}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center flex-1">
                    <h1 className="text-sm font-black uppercase tracking-[0.3em]">Mission Ledger</h1>
                    <div className={cn(
                        "flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[8px] font-black uppercase tracking-widest mt-1",
                        statusConfig.color
                    )}>
                        {statusConfig.pulse && <span className="size-1.5 rounded-full bg-current animate-pulse"></span>}
                        <StatusIcon size={10} />
                        {statusConfig.label}
                    </div>
                </div>
                <div className="size-10" />
            </header>

            <main className="flex-1 px-6 py-4">
                <div className="bg-card rounded-[2.5rem] shadow-2xl overflow-hidden ticket-shape relative border border-border/50">
                    {/* QR Code Node - Structured for Agency Verification */}
                    <div className="p-10 flex flex-col items-center justify-center bg-white dark:bg-[#2d1b1b]">
                        <div className="w-52 h-52 bg-white p-3 rounded-3xl shadow-inner border border-slate-100 mb-6 relative group flex items-center justify-center">
                            <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-3xl"></div>
                            <img 
                                alt="Boarding Manifest QR" 
                                className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal" 
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrPayload)}&color=ec1313&bgcolor=ffffff`}
                            />
                            {data.logoUrl && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <Avatar className="size-12 border-2 border-white bg-white shadow-lg">
                                        <AvatarImage src={data.logoUrl} className="object-contain" />
                                        <AvatarFallback className="bg-primary text-white font-black">E</AvatarFallback>
                                    </Avatar>
                                </div>
                            )}
                        </div>
                        <div className="text-center space-y-1">
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.4em]">Eatalyft Verified</p>
                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Scan at Terminal Gate</p>
                        </div>
                    </div>

                    {/* Perforation Node */}
                    <div className="relative px-8">
                        <div className="border-t-2 border-dashed border-border/50 w-full h-0"></div>
                    </div>

                    {/* Mission Details Node */}
                    <div className="p-8 space-y-10">
                        {/* Carrier Info */}
                        <div className="flex items-center gap-4 bg-secondary/30 p-4 rounded-2xl border border-border/50">
                            <Avatar className="size-10 rounded-xl bg-white border border-border/50 shadow-sm p-1">
                                <AvatarImage src={data.logoUrl} className="object-contain" />
                                <AvatarFallback className="bg-secondary text-primary font-black"><Building2 size={18} /></AvatarFallback>
                            </Avatar>
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Authorized Carrier</span>
                                <span className="text-sm font-black uppercase tracking-tighter text-foreground leading-none mt-1">{data.provider?.name || 'Carrier Partner'}</span>
                            </div>
                        </div>

                        {/* Route Nodes */}
                        <div className="flex items-center justify-between px-2">
                            <div className="flex flex-col">
                                <span className="text-4xl font-black tracking-tighter text-foreground leading-none">{originCode}</span>
                                <span className="text-[10px] font-black text-primary uppercase tracking-widest mt-1.5">{data.from.split(' ')[0]}</span>
                            </div>
                            
                            <div className="flex flex-col items-center flex-1 px-6">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary mb-2 shadow-sm">
                                    <Bus size={20} />
                                </div>
                                <div className="h-[2px] w-full bg-secondary relative rounded-full">
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 size-2 bg-primary rounded-full shadow-[0_0_8px_rgba(242,13,13,0.6)]"></div>
                                </div>
                            </div>

                            <div className="flex flex-col items-end">
                                <span className="text-4xl font-black tracking-tighter text-foreground leading-none">{destCode}</span>
                                <span className="text-[10px] font-black text-primary uppercase tracking-widest mt-1.5">{data.to.split(' ')[0]}</span>
                            </div>
                        </div>

                        {/* Station Block — prominent, full width */}
                        {data.stationName && (
                            <div className="flex items-center gap-4 bg-primary/5 border-2 border-primary/30 p-4 rounded-2xl">
                                <div className="size-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                                    <MapPin size={20} className="text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[8px] font-black text-primary uppercase tracking-[0.3em]">Boarding Station</p>
                                    <p className="text-base font-black uppercase tracking-tighter text-foreground leading-none mt-0.5 truncate">{data.stationName}</p>
                                    {data.stationLocation && (
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 truncate opacity-70">{data.stationLocation}</p>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Intelligence Grid */}
                        <div className="grid grid-cols-2 gap-y-10 gap-x-8 border-t border-border/50 pt-10">
                            <div className="space-y-1">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Departure Date</p>
                                <p className="text-sm font-black uppercase tracking-tight">{format(data.date, 'MMM dd, yyyy')}</p>
                            </div>
                            <div className="space-y-1 text-right">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Scheduled Time</p>
                                <p className="text-sm font-black uppercase tracking-tight">{format(data.date, 'p')}</p>
                            </div>
                            
                            <div className="space-y-1 pt-2">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Service Class</p>
                                <div className="flex items-center gap-2">
                                    <p className="text-sm font-black uppercase tracking-tight">{isVip ? 'VIP Luxury' : 'Classic Node'}</p>
                                    {isVip && <Badge className="bg-amber-500 text-white font-black text-[8px] h-4 px-1.5 border-none">VIP</Badge>}
                                </div>
                            </div>
                            <div className="space-y-1 text-right pt-2">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Assigned Seat</p>
                                <p className="text-primary text-xl font-black tracking-tighter">{data.seatNumber || 'TBD'}</p>
                            </div>

                            <div className="space-y-1 pt-2">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Passenger</p>
                                <p className="text-sm font-black uppercase tracking-tight truncate max-w-[140px]">{data.customer.name}</p>
                            </div>
                            <div className="space-y-1 text-right pt-2">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Payment</p>
                                <p className={cn("text-sm font-black uppercase tracking-tight",
                                    data.paymentStatus === 'paid' || data.paymentStatus === 'confirmed' ? "text-emerald-500" : "text-amber-500"
                                )}>
                                    {data.paymentStatus === 'paid' || data.paymentStatus === 'confirmed' ? 'PAID' : (data.paymentStatus || 'PENDING').toUpperCase()}
                                </p>
                            </div>

                            <div className="col-span-2 pt-2 border-t border-border/10">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Booking Ref</p>
                                <p className="text-[10px] font-mono font-black text-foreground/60 uppercase mt-0.5">{data.id.toUpperCase()}</p>
                            </div>
                        </div>
                    </div>

                    {/* Verified Footnote */}
                    <div className="bg-secondary/30 p-5 flex justify-center items-center gap-3 border-t border-border/50">
                        <CheckCircle2 className="text-primary size-4" />
                        <span className="text-[9px] font-black text-muted-foreground tracking-[0.3em] uppercase opacity-60">Eatalyft Certified Pass</span>
                    </div>
                </div>
            </main>

            <footer className="p-6 space-y-4 print:hidden">
                <Button 
                    onClick={handleDownload}
                    className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-xl shadow-primary/20 transition-all active:scale-[0.98] group"
                >
                    <Download className="mr-2 group-hover:translate-y-0.5 transition-transform" />
                    SECURE TO GALLERY
                </Button>
                <Button 
                    variant="outline"
                    onClick={handleShare}
                    className="w-full h-16 rounded-2xl border-border bg-transparent hover:bg-secondary text-foreground font-black uppercase tracking-widest text-[10px] shadow-sm transition-all"
                >
                    <Share className="size-4 mr-2" />
                    BROADCAST TICKET
                </Button>
            </footer>
        </div>
    );
}
