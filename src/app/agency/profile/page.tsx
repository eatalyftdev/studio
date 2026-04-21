'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore, useAuth, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query, where, updateDoc, getDoc, setDoc, getDocs, orderBy, limit } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { performLogout } from '@/lib/logout';
import { format as dateFnsFormat } from 'date-fns';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Settings, 
    ShieldCheck, 
    ChevronRight, 
    Info, 
    Bus, 
    MapPin, 
    Clock, 
    BarChart3, 
    Edit, 
    LogOut,
    Activity,
    TrendingUp,
    Wallet,
    FileText,
    Camera,
    Loader2,
    Globe,
    Save,
    Sun,
    Moon,
    Mail,
    Phone,
    Truck,
    Ticket,
    History,
    Building2,
    Users,
    ChevronDown,
    ChevronUp
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import PWAInstallCard from '@/components/PWAInstallCard';

const CAMEROON_CITIES = [
    'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua', 
    'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe', 
    'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo'
];

type AgencyProfile = {
    id: string;
    name: string;
    operatingCities: string[];
    isVerified: boolean;
    headOffice: string;
    country: string;
    email: string;
    phoneNumber: string;
    logoUrl?: string;
    officeHubs?: any[];
};

type FleetHubSummary = {
    bus75: number;
    bus65: number;
    bus50: number;
    bus30: number;
    bus18: number;
};

const editProfileSchema = z.object({
    name: z.string().min(2, 'Agency name is required'),
    phoneNumber: z.string().min(9, 'Valid phone number is required'),
    headOffice: z.string().min(5, 'Head office location is required'),
    operatingCities: z.array(z.string()).min(1, 'At least one city required'),
    bus75: z.coerce.number().min(0),
    bus65: z.coerce.number().min(0),
    bus50: z.coerce.number().min(0),
    bus30: z.coerce.number().min(0),
    bus18: z.coerce.number().min(0),
});

type EditProfileValues = z.infer<typeof editProfileSchema>;

const MenuNode = ({ icon: Icon, label, sub, href = "#" }: { icon: any, label: string, sub?: string, href?: string }) => (
    <Link href={href} className="flex items-center gap-5 bg-card border border-border/50 p-5 rounded-[1.5rem] hover:border-primary/30 hover:bg-secondary/50 transition-all duration-500 group relative overflow-hidden">
        <div className="text-primary flex items-center justify-center rounded-2xl bg-primary/10 shrink-0 size-12 shadow-sm transition-transform group-hover:scale-110">
            <Icon size={22} />
        </div>
        <div className="flex-1 min-w-0">
            <p className="text-foreground text-sm font-black uppercase tracking-tighter">{label}</p>
            {sub && <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest opacity-60 mt-0.5">{sub}</p>}
        </div>
        <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-1 group-hover:text-primary" />
        <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </Link>
);

export default function AgencyProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const { isInstallable, isStandalone, promptInstall } = usePWAInstall();

    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);

    // Station office hubs state
    const [stations, setStations] = useState<{ id: string; name: string; location?: string; phoneNumber?: string; managerName?: string }[]>([]);
    const [stationTicketCounts, setStationTicketCounts] = useState<Record<string, number>>({});
    const [stationRevenue, setStationRevenue] = useState<Record<string, number>>({});

    // Audit log state
    const [recentAuditLogs, setRecentAuditLogs] = useState<any[]>([]);
    const [isAuditExpanded, setIsAuditExpanded] = useState(false);

    useEffect(() => {
        if (!user || !firestore) return;
        const resolveId = async () => {
            const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
            if (userDocSnap.exists()) {
                const userData = userDocSnap.data();
                setResolvedAgencyId(userData.role === 'sub_agent' ? userData.managedAgencyId : user.uid);
            } else {
                setResolvedAgencyId(user.uid);
            }
        };
        resolveId();
    }, [user, firestore]);

    // Load stations + ticket volumes + recent audit logs when agencyId is resolved
    useEffect(() => {
        if (!resolvedAgencyId || !firestore) return;
        (async () => {
            try {
                // Load stations
                const stSnap = await getDocs(query(collection(firestore, 'agencies', resolvedAgencyId, 'stations')));
                const stationList = stSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
                setStations(stationList);

                // Load tickets and count by station
                const tSnap = await getDocs(query(collection(firestore, 'bus'), where('agencyId', '==', resolvedAgencyId)));
                const counts: Record<string, number> = {};
                const revenues: Record<string, number> = {};
                tSnap.docs.forEach(d => {
                    const data = d.data();
                    if (data.deleted) return;
                    const sid = data.stationId || 'unknown';
                    counts[sid] = (counts[sid] || 0) + 1;
                    if (data.paymentStatus === 'paid') {
                        revenues[sid] = (revenues[sid] || 0) + Number(data.amount || data.price || 0);
                    }
                });
                setStationTicketCounts(counts);
                setStationRevenue(revenues);

                // Load recent audit logs
                const aSnap = await getDocs(query(
                    collection(firestore, 'ticketAuditLogs'),
                    where('agencyId', '==', resolvedAgencyId),
                    orderBy('timestamp', 'desc'),
                    limit(20)
                ));
                setRecentAuditLogs(aSnap.docs.map(d => ({ id: d.id, ...d.data() })));
            } catch {
                // silent
            }
        })();
    }, [resolvedAgencyId, firestore]);

    const agencyRef = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return doc(firestore, 'agencies', resolvedAgencyId);
    }, [resolvedAgencyId, firestore]);

    const fleetRef = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return doc(firestore, 'fleet', resolvedAgencyId);
    }, [resolvedAgencyId, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);
    const { data: fleetHub, isLoading: isFleetLoading } = useDoc<FleetHubSummary>(fleetRef);

    const form = useForm<EditProfileValues>({
        resolver: zodResolver(editProfileSchema),
        values: {
            name: agency?.name || '',
            phoneNumber: agency?.phoneNumber || '',
            headOffice: agency?.headOffice || '',
            operatingCities: agency?.operatingCities || [],
            bus75: fleetHub?.bus75 || 0,
            bus65: fleetHub?.bus65 || 0,
            bus50: fleetHub?.bus50 || 0,
            bus30: fleetHub?.bus30 || 0,
            bus18: fleetHub?.bus18 || 0,
        }
    });

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !agencyRef) return;
        const result = await uploadFile(file, 'agencies');
        if (result) {
            await updateDoc(agencyRef, { logoUrl: result.publicUrl, updatedAt: serverTimestamp() });
            toast({ title: "Identity Synchronized", description: "Agency brand logo has been updated." });
        }
    };

    const handleSaveProfile = async (data: EditProfileValues) => {
        if (!agencyRef || !fleetRef) return;
        setIsSaving(true);
        try {
            await updateDoc(agencyRef, {
                name: data.name,
                phoneNumber: data.phoneNumber,
                headOffice: data.headOffice,
                operatingCities: data.operatingCities,
                updatedAt: serverTimestamp(),
            });

            await setDoc(fleetRef, {
                bus75: data.bus75,
                bus65: data.bus65,
                bus50: data.bus50,
                bus30: data.bus30,
                bus18: data.bus18,
                updatedAt: serverTimestamp()
            }, { merge: true });

            toast({ title: "Intelligence Synchronized", description: "Agency and Fleet nodes have been updated." });
            setIsEditDialogOpen(false);
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleLogout = () => { if (auth) performLogout(auth, '/signup/agency/login'); };

    if (isUserLoading || isAgencyLoading || isFleetLoading) return <LoadingSpinner />;
    if (!agency) return null;

    const totalFleet = (Number(fleetHub?.bus75) || 0) + 
                     (Number(fleetHub?.bus65) || 0) + 
                     (Number(fleetHub?.bus50) || 0) + 
                     (Number(fleetHub?.bus30) || 0) + 
                     (Number(fleetHub?.bus18) || 0);

    return (
        <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-white font-display">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Partner Node</span>
                        <h1 className="text-lg font-black uppercase tracking-tighter leading-none">Administrative Profile</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-primary text-white shadow-xl shadow-primary/30 active:scale-90 transition-all" onClick={() => setIsEditDialogOpen(true)}>
                        <Edit size={20} />
                    </Button>
                </div>
            </header>

            <main className="max-w-7xl mx-auto p-6 md:p-10 lg:p-12 pb-40">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className="border-none shadow-2xl bg-card overflow-hidden rounded-[3rem] relative group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative group/avatar cursor-pointer">
                                    <input type="file" className="sr-only" id="logo-upload" onChange={handleLogoUpload} accept="image/*" disabled={isUploading} />
                                    <Label htmlFor="logo-upload" className="cursor-pointer">
                                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse opacity-40"></div>
                                        <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.5rem]">
                                            <AvatarImage src={agency.logoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black text-4xl bg-secondary text-primary uppercase">{agency.name[0]}</AvatarFallback>
                                        </Avatar>
                                        {agency.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 z-20 border-4 border-background size-10" />}
                                        <div className="absolute bottom-2 right-2 bg-primary text-white rounded-xl size-10 shadow-xl border-4 border-background flex items-center justify-center z-30 hover:scale-110 transition-transform">
                                            {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                        </div>
                                    </Label>
                                </div>
                                
                                <div className="mt-8 space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{agency.name}</h3>
                                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 py-1">Verified Fleet Partner</Badge>
                                </div>
                                <div className="w-full h-px bg-border/50 my-10"></div>
                                <div className="w-full space-y-6">
                                    <div className="flex items-center gap-4 px-4 py-3 rounded-2xl bg-secondary/30 border border-border/50">
                                        <Mail className="size-4 text-primary" />
                                        <div className="flex flex-col items-start min-w-0">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Digital Terminal</span>
                                            <span className="text-xs font-bold truncate max-w-[180px]">{agency.email}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 px-4 py-3 rounded-2xl bg-secondary/30 border border-border/50">
                                        <Phone className="size-4 text-primary" />
                                        <div className="flex flex-col items-start min-w-0">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Direct Proxy</span>
                                            <span className="text-xs font-bold">{agency.phoneNumber}</span>
                                        </div>
                                    </div>
                                </div>

                                {!isStandalone && isInstallable && (
                                    <Button
                                        variant="outline"
                                        onClick={promptInstall}
                                        className="w-full h-16 rounded-[1.5rem] border-primary/20 bg-primary/5 text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary hover:text-white shadow-sm mt-4 transition-all active:scale-95"
                                    >
                                        Install EataLyft
                                    </Button>
                                )}
                                <Button variant="outline" className="w-full h-16 rounded-[1.5rem] border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white shadow-sm mt-4 transition-all active:scale-95" onClick={handleLogout}>
                                    <LogOut size={18} className="mr-2" /> Terminate Session
                                </Button>
                            </CardContent>
                        </Card>

                        {/* Fleet Snapshot Node */}
                        <section className="bg-card rounded-[2.5rem] border border-border/50 shadow-sm overflow-hidden">
                            <div className="p-6 bg-secondary/30 border-b border-border/10 flex items-center justify-between">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em]">Fleet Hub Summary</h3>
                                <Truck size={16} className="text-primary" />
                            </div>
                            <div className="p-6 space-y-4">
                                {[
                                    { label: '75-Seater', count: fleetHub?.bus75 || 0 },
                                    { label: '65-Seater', count: fleetHub?.bus65 || 0 },
                                    { label: '50-Seater', count: fleetHub?.bus50 || 0 },
                                    { label: '30-Seater', count: fleetHub?.bus30 || 0 },
                                    { label: '18-Seater', count: fleetHub?.bus18 || 0 },
                                ].map(item => (
                                    <div key={item.label} className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                        <span>{item.label}</span>
                                        <span className="font-black text-foreground">{item.count} Nodes</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </aside>

                    <div className="lg:col-span-8 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <MenuNode icon={FileText} label="Company Intelligence" sub="Audit legal and registration data" href="/agency/intelligence" />
                            <MenuNode icon={Bus} label="Fleet Inventory" sub={`${totalFleet} Total verified assets`} href="/agency/fleet" />
                            <MenuNode icon={MapPin} label="Office Hubs" sub={`${agency.officeHubs?.length || 0} Operational cities`} href="/agency/hubs" />
                            <MenuNode icon={BarChart3} label="Audit Analytics" sub="Review growth and revenue streams" href="/agency/insights" />
                            <MenuNode icon={Wallet} label="Earnings Hub" sub="Manage wallet and request payouts" href="/agency/wallet" />
                            <MenuNode icon={Ticket} label="Ticket Registry" sub="View and manage all bookings" href="/agency/tickets" />
                        </section>

                        {/* Station Office Hubs Section */}
                        {stations.length > 0 && (
                            <section className="bg-card border border-border/50 rounded-[2.5rem] overflow-hidden shadow-sm">
                                <div className="p-6 bg-secondary/30 border-b border-border/10 flex items-center justify-between">
                                    <div>
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em]">Station Office Hubs</h3>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{stations.length} operational location{stations.length !== 1 ? 's' : ''}</p>
                                    </div>
                                    <Building2 size={16} className="text-primary" />
                                </div>
                                <div className="divide-y divide-border/30">
                                    {stations.map(station => {
                                        const ticketCount = stationTicketCounts[station.id] || 0;
                                        const revenue = stationRevenue[station.id] || 0;
                                        return (
                                            <div key={station.id} className="p-5 flex items-center gap-4 hover:bg-secondary/20 transition-colors">
                                                <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                                                    <Building2 size={16} className="text-primary" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-black text-sm uppercase tracking-tighter truncate">{station.name}</p>
                                                    {station.location && (
                                                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 flex items-center gap-1">
                                                            <MapPin size={8} /> {station.location}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-3 shrink-0">
                                                    <div className="text-right">
                                                        <p className="font-black text-sm text-foreground">{ticketCount}</p>
                                                        <p className="text-[7px] font-bold text-muted-foreground uppercase tracking-widest">Tickets</p>
                                                    </div>
                                                    <div className="w-px h-8 bg-border/30" />
                                                    <div className="text-right">
                                                        <p className="font-black text-sm text-primary">{revenue.toLocaleString()}</p>
                                                        <p className="text-[7px] font-bold text-muted-foreground uppercase tracking-widest">XAF Rev.</p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {/* Audit Log Section */}
                        {recentAuditLogs.length > 0 && (
                            <section className="bg-card border border-border/50 rounded-[2.5rem] overflow-hidden shadow-sm">
                                <div className="p-6 bg-secondary/30 border-b border-border/10 flex items-center justify-between">
                                    <div>
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em]">Recent Audit Activity</h3>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">Tamper-proof ticket operation log</p>
                                    </div>
                                    <button onClick={() => setIsAuditExpanded(!isAuditExpanded)}
                                        className="flex items-center gap-1.5 text-[8px] font-black text-primary uppercase tracking-widest">
                                        {isAuditExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                        {isAuditExpanded ? 'Show Less' : 'Show All'}
                                    </button>
                                </div>
                                <div className="p-6 space-y-4">
                                    {(isAuditExpanded ? recentAuditLogs : recentAuditLogs.slice(0, 5)).map((log, i) => {
                                        const actionColor =
                                            log.actionType === 'CREATE' ? 'bg-emerald-500/10 text-emerald-600' :
                                            log.actionType === 'DELETE' ? 'bg-red-500/10 text-red-600' :
                                            log.actionType === 'STATUS_CHANGE' ? 'bg-blue-500/10 text-blue-600' :
                                            'bg-amber-500/10 text-amber-600';
                                        return (
                                            <div key={log.id} className="flex gap-3">
                                                <div className="flex flex-col items-center">
                                                    <div className={cn("size-7 rounded-full flex items-center justify-center text-[8px] font-black border flex-shrink-0", actionColor)}>
                                                        {log.actionType?.[0]}
                                                    </div>
                                                    {i < (isAuditExpanded ? recentAuditLogs.length : Math.min(5, recentAuditLogs.length)) - 1 && (
                                                        <div className="w-px flex-1 bg-border/30 my-1 min-h-[8px]" />
                                                    )}
                                                </div>
                                                <div className="flex-1 pb-1 min-w-0">
                                                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                                                        <span className={cn("text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md", actionColor)}>
                                                            {log.actionType}
                                                        </span>
                                                        <span className="text-[7px] font-bold text-muted-foreground uppercase tracking-widest">
                                                            by {log.performedByRole}
                                                        </span>
                                                        <span className="text-[7px] font-bold text-muted-foreground/50 ml-auto">
                                                            {log.timestamp?.toDate ? (() => { try { return dateFnsFormat(log.timestamp.toDate(), 'MMM d, HH:mm'); } catch { return '—'; } })() : '—'}
                                                        </span>
                                                    </div>
                                                    <p className="text-[9px] font-bold truncate">{log.customerName || 'Ticket Operation'}</p>
                                                    {log.changes?.length > 0 && (
                                                        <p className="text-[7px] font-bold text-muted-foreground mt-0.5">
                                                            {log.changes.map((c: any) => `${c.field}: ${c.from} → ${c.to}`).join(' · ')}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                    <Link href="/agency/tickets" className="flex items-center justify-center gap-2 h-10 rounded-2xl bg-primary/5 border border-primary/20 text-primary text-[9px] font-black uppercase tracking-widest hover:bg-primary/10 transition-all">
                                        <Ticket size={12} /> View Full Registry
                                    </Link>
                                </div>
                            </section>
                        )}
                    </div>
                </div>
            </main>

            <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Edit className="text-primary" /> Intelligence Update
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Refine your organizational node parameters</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(handleSaveProfile)} className="p-8 space-y-8 max-h-[70vh] overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Agency Brand Name</FormLabel><FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold" {...field} /></FormControl></FormItem>
                                )}/>
                                <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Operational Proxy</FormLabel><FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold" {...field} /></FormControl></FormItem>
                                )}/>
                            </div>
                            <FormField control={form.control} name="headOffice" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase">Headquarters Node</FormLabel><FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold" {...field} /></FormControl></FormItem>
                            )}/>
                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Globe size={14} /> Operational Jurisdictions</h4>
                                <ScrollArea className="h-48 rounded-2xl border border-border/50 bg-secondary/30 p-4">
                                    <div className="grid grid-cols-2 gap-3">
                                        {CAMEROON_CITIES.map(city => (
                                            <label key={city} className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all">
                                                <Checkbox checked={form.watch('operatingCities').includes(city)} onCheckedChange={(checked) => {
                                                    const current = form.getValues('operatingCities') || [];
                                                    if (checked) form.setValue('operatingCities', [...current, city]);
                                                    else form.setValue('operatingCities', current.filter(c => c !== city));
                                                }} />
                                                <span className="text-[10px] font-black uppercase tracking-widest truncate">{city}</span>
                                            </label>
                                        ))}
                                    </div>
                                </ScrollArea>
                            </div>
                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Bus size={14} /> Fleet Asset Composition</h4>
                                <div className="grid grid-cols-5 gap-4">
                                    {['bus75', 'bus65', 'bus50', 'bus30', 'bus18'].map((type) => (
                                        <div key={type} className="space-y-2">
                                            <Label className="text-[8px] font-black uppercase text-muted-foreground block text-center truncate">{type.replace('bus', '')} Seat</Label>
                                            <Input type="number" {...form.register(type as any)} className="h-12 rounded-xl bg-secondary/50 border-none font-black text-center" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <Button type="submit" disabled={isSaving} className="w-full h-16 rounded-2xl bg-primary text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 transition-all active:scale-95">
                                {isSaving ? 'Synchronizing...' : 'Save Strategy'}
                            </Button>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="px-4 max-w-4xl mx-auto pb-10">
              <PWAInstallCard />
            </div>
        </div>
    );
}
