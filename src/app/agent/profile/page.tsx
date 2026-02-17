'use client';

/**
 * @fileOverview Redefined LyftCare Professional Terminal.
 * Featuring the EataSync S3 media protocol for high-fidelity profile management.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, serverTimestamp, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { signOut, updateProfile } from 'firebase/auth';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { 
    Bell, 
    Settings, 
    Star, 
    Wallet, 
    Package2, 
    CheckCircle, 
    Power, 
    Receipt, 
    Bike, 
    Ship, 
    Truck, 
    ChevronRight,
    Camera,
    Loader2,
    UploadCloud,
    ShieldCheck,
    FileText,
    Activity,
    LogOut,
    Sun,
    Moon,
    Award,
    CheckCircle2,
    MapPin,
    Shield
} from 'lucide-react';
import { format, isToday } from 'date-fns';
import { Order } from '@/lib/types';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import Image from 'next/image';

const TransactionRow = ({ tx }: { tx: Order }) => {
    return (
        <div className="group flex flex-col gap-3 bg-card border border-border/50 rounded-xl p-4 active:scale-[0.98] transition-transform">
            <div className="flex justify-between items-start">
                <div className="flex gap-3">
                    <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 text-primary">
                        <Receipt size={20} />
                    </div>
                    <div>
                        <h4 className="font-bold text-base leading-tight capitalize">{tx.orderType} Delivery</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">Order #{tx.id.substring(0, 6)} • {tx.createdAt ? format(tx.createdAt.toDate(), 'p') : ''}</p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="font-bold text-primary text-lg leading-tight">+₣ {tx.totalAmount.toFixed(2)}</p>
                    <span className={cn(
                        "inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full mt-1",
                        tx.status === 'delivered' ? 'bg-green-500/10 text-green-500' : 'bg-destructive/10 text-destructive'
                    )}>
                        {tx.status}
                    </span>
                </div>
            </div>
        </div>
    );
};

const VehicleIcon = ({ type }: { type: string }) => {
    switch (type) {
        case 'bike': return <Bike className="size-4"/>;
        case 'truck': return <Truck className="size-4"/>;
        case 'van': return <Ship className="size-4"/>; 
        default: return <Bike className="size-4"/>;
    }
}

type AgentProfile = {
    id: string;
    firstName: string;
    lastName: string;
    isOnline: boolean;
    availability: 'available' | 'busy' | 'offline';
    rating: number;
    isVerified: boolean;
    photoUrl?: string;
    documents?: string[];
    vehicleDetails: {
        type: string;
        model: string;
        licensePlate: string;
    };
    createdAt: {
        toDate: () => Date;
    };
};

const StatNode = ({ label, value, color, icon: Icon }: { label: string, value: string, color?: string, icon?: any }) => (
    <div className="flex flex-col items-center justify-center p-4 rounded-3xl bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all overflow-hidden relative">
        {Icon && <Icon size={14} className={cn("mb-2 opacity-40", color)} />}
        <p className={cn("text-lg font-black tracking-tighter leading-none relative z-10", color || "text-foreground")}>{value}</p>
        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mt-1.5 opacity-60 relative z-10">{label}</p>
        <div className="absolute -right-4 -bottom-4 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

export default function AgentProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const auth = useAuth();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const { activities } = useUserNotifications(user?.uid);
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        const stored = localStorage.getItem('user_last_read_notif') || '0';
        setLastReadTimestamp(parseInt(stored));
    }, []);

    const toggleTheme = () => {
        const newTheme = !isDark;
        setIsDark(newTheme);
        localStorage.setItem('theme', newTheme ? 'dark' : 'light');
        if (newTheme) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const hasUnread = useMemo(() => {
        return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
    }, [activities, lastReadTimestamp]);

    const agentRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agents', user.uid);
    }, [user, firestore]);
    
    const foodOrdersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'food_orders'), where('agentId', '==', user.uid), where('status', '==', 'delivered'), orderBy('orderDate', 'desc'), limit(10));
    }, [user, firestore]);

     const parcelOrdersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'parcels'), where('agentId', '==', user.uid), where('status', '==', 'delivered'), orderBy('createdAt', 'desc'), limit(10));
    }, [user, firestore]);

    const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentRef);
    const { data: foodOrders, isLoading: areFoodOrdersLoading } = useCollection<Order>(foodOrdersQuery);
    const { data: parcelOrders, isLoading: areParcelOrdersLoading } = useCollection<Order>(parcelOrdersQuery);

     const { totalEarnings, totalTrips, missionLog } = useMemo(() => {
        const completedFoodOrders = foodOrders?.filter(o => o.id !== '_init') || [];
        const completedParcelOrders = parcelOrders?.filter(p => p.id !== '_init') || [];

        const foodEarnings = completedFoodOrders.reduce((acc, order) => acc + order.totalAmount, 0);
        const parcelEarnings = completedParcelOrders.reduce((acc, parcel) => acc + (parcel as any).price, 0);

        const allCompletedJobs = [
            ...completedFoodOrders.map(o => ({ ...o, orderType: 'food' as const })),
            ...completedParcelOrders.map(p => ({...p, totalAmount: (p as any).price, orderId: p.id, orderType: 'parcel' as const, createdAt: (p as any).createdAt }))
        ];

        const sortedMissions = allCompletedJobs.sort((a, b) => (b.createdAt?.toDate()?.getTime() || 0) - (a.createdAt?.toDate()?.getTime() || 0));

        return {
            totalEarnings: foodEarnings + parcelEarnings,
            totalTrips: allCompletedJobs.length,
            missionLog: sortedMissions.slice(0, 3)
        };
    }, [foodOrders, parcelOrders]);

    const handleStatusChange = (isOnline: boolean) => {
        if (!agentRef) return;
        const availability = isOnline ? 'available' : 'offline';
        updateDoc(agentRef, { isOnline, availability, lastSeen: serverTimestamp() })
            .then(() => toast({ title: `Status: ${availability.toUpperCase()}` }))
            .catch(e => toast({ variant: 'destructive', title: 'Sync Error', description: e.message }));
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !agentRef || !user) return;

        const result = await uploadFile(file, 'agents');
        if (result) {
            await updateDoc(agentRef, {
                photoUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            const userRef = doc(firestore!, 'users', user.uid);
            await updateDoc(userRef, { photoURL: result.publicUrl });
            await updateProfile(user, { photoURL: result.publicUrl });
            toast({ title: "Avatar Synchronized" });
        }
    };

    const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !agentRef) return;

        const result = await uploadFile(file, 'agents');
        if (result) {
            await updateDoc(agentRef, {
                documents: arrayUnion(result.publicUrl),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Document Synchronized", description: "Node verification manifest updated." });
        }
    };
    
    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/agent/login');
        }
    };

    if (isUserLoading || isAgentLoading || areFoodOrdersLoading || areParcelOrdersLoading) {
        return <LoadingSpinner />;
    }

    if (!agent) {
        return <div className="text-center p-20 uppercase font-black opacity-20">Pilot Node Offline</div>;
    }

    return (
        <div className="relative flex min-h-screen w-full flex-col bg-background text-foreground font-display antialiased transition-colors duration-700">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md px-6 py-4 flex items-center justify-between border-b border-border/50">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Pilot Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Administrative Profile</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50">
                        <Link href="/notifications">
                            <Bell size={20} />
                            {hasUnread && (
                                <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full border-2 border-background animate-pulse shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>
                            )}
                        </Link>
                    </Button>
                </div>
            </header>
            
            <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className="border-none shadow-2xl bg-card overflow-hidden rounded-[3rem] relative group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative group/avatar cursor-pointer">
                                    <input type="file" className="sr-only" id="agent-photo-sync" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                                    <Label htmlFor="agent-photo-sync" className="cursor-pointer">
                                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse opacity-40"></div>
                                        <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.5rem]">
                                            <AvatarImage src={agent.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black text-4xl bg-secondary text-primary">{agent.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 z-20 border-4 border-background size-10" />}
                                        <div className="absolute bottom-2 right-2 bg-primary text-white rounded-xl size-10 shadow-xl border-4 border-background flex items-center justify-center z-30 hover:scale-110 transition-transform">
                                            {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                        </div>
                                    </Label>
                                </div>
                                
                                <div className="mt-8 space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{agent.firstName} {agent.lastName}</h3>
                                    <div className="flex items-center justify-center gap-3">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 h-6">
                                            Elite Logistics Partner
                                        </Badge>
                                        <div className="flex items-center gap-1 text-amber-500">
                                            <Star size={12} className="fill-current" />
                                            <span className="text-xs font-black">{agent.rating?.toFixed(1) || '5.0'}</span>
                                        </div>
                                    </div>
                                    <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest opacity-60">Member since {agent.createdAt ? format(agent.createdAt.toDate(), 'yyyy') : '2024'}</p>
                                </div>

                                <div className="w-full h-px bg-border/50 my-10"></div>

                                <div className="w-full space-y-4">
                                    <div className="flex items-center gap-4 bg-secondary/30 p-4 rounded-2xl border border-border/50">
                                        <div className="text-white flex items-center justify-center rounded-xl bg-primary shrink-0 size-10 shadow-lg shadow-primary/20">
                                            <Power size={20} />
                                        </div>
                                        <div className="flex flex-col items-start flex-1">
                                            <p className="text-sm font-black uppercase tracking-tighter leading-none">Grid Presence</p>
                                            <p className={cn("text-[9px] font-bold mt-1 uppercase", agent.isOnline ? 'text-primary' : 'text-muted-foreground')}>{agent.isOnline ? 'BROADCASTING ACTIVE' : 'GRID PASSIVE'}</p>
                                        </div>
                                        <Switch checked={agent.isOnline} onCheckedChange={handleStatusChange} />
                                    </div>
                                </div>

                                <div className="w-full flex flex-col gap-4 mt-10">
                                    <Button asChild variant="outline" className="w-full h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2">
                                        <Link href="/agent/wallet"><Wallet className="size-4" /> Audit Ledger</Link>
                                    </Button>
                                    <Button onClick={handleLogout} variant="ghost" className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-destructive hover:bg-destructive/10 text-[10px]">
                                        <LogOut size={16} className="mr-2" /> Disconnect Session
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </aside>

                    <div className="lg:col-span-8 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                        
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Operational Performance</h3>
                                <Activity size={14} className="text-primary animate-pulse" />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                                <div className="p-6 rounded-[2rem] bg-card border border-border/50 flex flex-col gap-2 group hover:border-primary/30 transition-all">
                                    <div className="flex items-center justify-between">
                                        <Wallet className="size-4 text-primary" />
                                        <Badge className="bg-green-500/10 text-green-500 border-none text-[8px] font-black">+12%</Badge>
                                    </div>
                                    <p className="text-2xl font-black tracking-tighter">₣{totalEarnings.toLocaleString()}</p>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Total Yield</p>
                                </div>
                                <div className="p-6 rounded-[2rem] bg-card border border-border/50 flex flex-col gap-2 group hover:border-primary/30 transition-all">
                                    <div className="flex items-center justify-between">
                                        <Package2 className="size-4 text-primary" />
                                        <ShieldCheck className="size-3 text-primary opacity-40" />
                                    </div>
                                    <p className="text-2xl font-black tracking-tighter">{totalTrips}</p>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Mission Log</p>
                                </div>
                                <div className="p-6 rounded-[2rem] bg-primary text-white shadow-xl shadow-primary/20 flex flex-col gap-2 group relative overflow-hidden">
                                    <div className="flex items-center justify-between relative z-10">
                                        <Activity size={16} />
                                        <Badge className="bg-white/20 text-white border-none text-[8px] uppercase font-black">ELITE</Badge>
                                    </div>
                                    <p className="text-2xl font-black tracking-tighter relative z-10">98%</p>
                                    <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 relative z-10">Success Rate</p>
                                    <Zap className="absolute -right-4 -bottom-4 size-20 opacity-10 rotate-12 transition-transform group-hover:rotate-0 duration-700" />
                                </div>
                            </div>
                        </section>

                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Documentation manifest</h3>
                                <Badge variant="outline" className="h-5 px-3 border-primary/20 text-primary text-[8px] font-black uppercase">Secure Sync Node</Badge>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                <Label className="aspect-square rounded-[2rem] border-2 border-dashed border-border hover:border-primary/30 bg-secondary/30 flex flex-col items-center justify-center gap-3 cursor-pointer group transition-all duration-700 overflow-hidden relative">
                                    <input type="file" className="sr-only" onChange={handleDocUpload} accept="image/*,application/pdf" disabled={isUploading} />
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-all duration-700">
                                        {isUploading ? <Loader2 className="animate-spin" /> : <UploadCloud size={24} />}
                                    </div>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground text-center px-4 leading-relaxed group-hover:text-primary">Initialize Proof</span>
                                    <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </Label>
                                
                                {agent.documents?.map((docUrl, i) => (
                                    <div key={i} className="aspect-square rounded-[2rem] bg-card border border-border/50 flex flex-col items-center justify-center gap-3 p-4 relative group overflow-hidden shadow-sm hover:border-primary/30 transition-all duration-700">
                                        <Image src={docUrl} alt="Document Node" fill className="object-cover opacity-20 group-hover:opacity-100 transition-all duration-1000 group-hover:scale-110" />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                                            <ShieldCheck size={24} className="text-white" />
                                            <span className="text-[8px] font-black text-white uppercase tracking-widest">Verified</span>
                                        </div>
                                        <div className="relative z-10 flex flex-col items-center gap-2">
                                            <FileText size={24} className="text-primary group-hover:opacity-0 transition-opacity" />
                                            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground group-hover:opacity-0 transition-opacity">Node AM-04-ID</span>
                                        </div>
                                    </div>
                                ))}
                                
                                {(!agent.documents || agent.documents.length < 3) && Array.from({length: 3 - (agent.documents?.length || 0)}).map((_, i) => (
                                    <div key={`empty-${i}`} className="aspect-square rounded-[2rem] bg-secondary/20 border border-border/50 flex flex-col items-center justify-center gap-3 p-4 opacity-20 grayscale">
                                        <div className="size-10 rounded-xl bg-background flex items-center justify-center">
                                            <Shield size={20} />
                                        </div>
                                        <span className="text-[8px] font-black uppercase tracking-widest text-center leading-relaxed">Awaiting <br/> Manifest</span>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Asset Intelligence</h3>
                            <div className="p-8 rounded-[3rem] bg-card border border-border/50 shadow-sm relative overflow-hidden group">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-10 relative z-10">
                                    <div className="flex items-center gap-5">
                                        <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-inner">
                                            <VehicleIcon type={agent.vehicleDetails.type} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Fleet Model</span>
                                            <span className="text-base font-black uppercase tracking-tighter">{agent.vehicleDetails.model}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-5">
                                        <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-inner">
                                            <ShieldCheck size={24} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Digital Plate</span>
                                            <span className="text-base font-black uppercase tracking-tighter font-mono">{agent.vehicleDetails.licensePlate}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-1000"></div>
                            </div>
                        </section>

                        <div className="p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                            <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                                <ShieldCheck size={32} />
                            </div>
                            <div className="space-y-2">
                                <h4 className="text-lg font-black uppercase tracking-tighter">Security Protocol Active</h4>
                                <p className="text-[10px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    Your profile is synchronized with the Horizon national logistics grid. Every mission is protected by end-to-end encrypted node AM-04.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
