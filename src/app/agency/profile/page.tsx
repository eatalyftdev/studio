'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query, where, updateDoc, getDoc } from 'firebase/firestore';
import { signOut, updateProfile } from 'firebase/auth';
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
    Briefcase,
    TrendingUp,
    Building2,
    Lock,
    Star,
    Mail,
    Phone,
    Plus,
    Save,
    X,
    LayoutDashboard,
    QrCode,
    Globe,
    Sun,
    Moon,
    Camera,
    Loader2,
    Wallet,
    FileText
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
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { VerifiedBadge } from '@/components/ui/verified-badge';

const CAMEROON_CITIES = [
    'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua', 
    'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe', 
    'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo'
];

type OfficeHub = {
    city: string;
    address: string;
    phoneNumber: string;
    managerName: string;
};

type AgencyProfile = {
    id: string;
    name: string;
    operatingCities: string[];
    officeHubs?: OfficeHub[];
    fleet: { bus75: number; bus65: number; bus50: number; bus30: number; bus18: number; };
    isVerified: boolean;
    headOffice: string;
    country: string;
    email: string;
    phoneNumber: string;
    logoUrl?: string;
};

type Trip = {
    id: string;
    status: string;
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

const StatNode = ({ title, value, delta, color, icon: Icon }: { title: string, value: string, delta?: string, color?: string, icon: any }) => (
    <div className="flex flex-col gap-2 rounded-[2rem] p-6 bg-card border border-border/50 shadow-sm transition-all hover:border-primary/30 group relative overflow-hidden">
        <div className="flex items-center justify-between relative z-10">
            <p className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em]">{title}</p>
            <div className={cn("p-2 rounded-xl bg-secondary group-hover:bg-primary/10 transition-colors", color)}>
                <Icon size={16} />
            </div>
        </div>
        <div className="flex items-baseline gap-2 relative z-10">
            <p className="text-foreground text-3xl font-black tracking-tighter">{value}</p>
            {delta && <span className={cn("text-[10px] font-black uppercase", delta.startsWith('+') ? "text-green-500" : "text-muted-foreground")}>{delta}</span>}
        </div>
        <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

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
    const pathname = usePathname();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();

    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isDarkTheme, setIsDarkTheme] = useState(false);
    const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);

    // Resolve the Agency ID (Owner UID) even if the user is a sub-agent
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

    const agencyRef = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return doc(firestore, 'agencies', resolvedAgencyId);
    }, [resolvedAgencyId, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    const tripsQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(collection(firestore, 'trips'), where('agencyId', '==', resolvedAgencyId));
    }, [resolvedAgencyId, firestore]);

    const { data: trips, isLoading: isTripsLoading } = useCollection<Trip>(tripsQuery);

    const form = useForm<EditProfileValues>({
        resolver: zodResolver(editProfileSchema),
        values: {
            name: agency?.name || '',
            phoneNumber: agency?.phoneNumber || '',
            headOffice: agency?.headOffice || '',
            operatingCities: agency?.operatingCities || [],
            bus75: agency?.fleet?.bus75 || 0,
            bus65: agency?.fleet?.bus65 || 0,
            bus50: agency?.fleet?.bus50 || 0,
            bus30: agency?.fleet?.bus30 || 0,
            bus18: agency?.fleet?.bus18 || 0,
        }
    });

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !agencyRef) return;

        const result = await uploadFile(file, 'agencies');
        if (result) {
            await updateDoc(agencyRef, {
                logoUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            toast({ title: "Identity Synchronized", description: "Agency brand logo has been updated." });
        }
    };

    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/signup/agency/login');
        }
    };

    const handleSaveProfile = async (data: EditProfileValues) => {
        if (!agencyRef) return;
        setIsSaving(true);
        try {
            await updateDoc(agencyRef, {
                name: data.name,
                phoneNumber: data.phoneNumber,
                headOffice: data.headOffice,
                operatingCities: data.operatingCities,
                fleet: {
                    bus75: data.bus75,
                    bus65: data.bus65,
                    bus50: data.bus50,
                    bus30: data.bus30,
                    bus18: data.bus18,
                },
                updatedAt: serverTimestamp(),
            });
            toast({ title: "Intelligence Synchronized", description: "Agency profile has been updated." });
            setIsEditDialogOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const { totalFleet, completedMissions } = useMemo(() => {
        const fleetCount = agency?.fleet ? (
            (Number(agency.fleet.bus75) || 0) + 
            (Number(agency.fleet.bus65) || 0) + 
            (Number(agency.fleet.bus50) || 0) + 
            (Number(agency.fleet.bus30) || 0) + 
            (Number(agency.fleet.bus18) || 0)
        ) : 0;

        const completedCount = trips?.filter(t => t.status === 'completed').length || 0;

        return { totalFleet: fleetCount, completedMissions: completedCount };
    }, [agency, trips]);

    if (isUserLoading || isAgencyLoading || isTripsLoading) return <LoadingSpinner />;

    if (!agency) return null;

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
                                            <AvatarImage src={agency.logoUrl || user?.photoURL || ''} className="object-cover" />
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
                                    <div className="flex flex-col items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                                            Verified Fleet Partner
                                        </Badge>
                                        <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center justify-center gap-2 mt-1">
                                            <MapPin size={12} className="text-primary" /> {agency.country} HQ Hub
                                        </p>
                                    </div>
                                </div>

                                <div className="w-full h-px bg-border/50 my-10"></div>

                                <div className="w-full space-y-6">
                                    <div className="flex items-center gap-4 px-4 py-3 rounded-2xl bg-secondary/30 border border-border/50">
                                        <Mail className="size-4 text-primary" />
                                        <div className="flex flex-col items-start">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Digital Terminal</span>
                                            <span className="text-xs font-bold truncate max-w-[180px]">{agency.email}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 px-4 py-3 rounded-2xl bg-secondary/30 border border-border/50">
                                        <Phone className="size-4 text-primary" />
                                        <div className="flex flex-col items-start">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Direct Proxy</span>
                                            <span className="text-xs font-bold">{agency.phoneNumber}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="hidden lg:flex w-full flex-col gap-4 mt-10 pt-10 border-t border-border/10">
                                    <Button asChild className="w-full bg-primary hover:bg-red-600 text-white font-black h-14 rounded-2xl shadow-xl shadow-primary/20 transition-all active:scale-[0.98] uppercase tracking-widest text-xs gap-3">
                                        <Link href="/agency/wallet">
                                            <Wallet size={18} /> EataPay Earnings Ledger
                                        </Link>
                                    </Button>
                                    <Button variant="outline" className="w-full h-14 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white" onClick={handleLogout}>
                                        <LogOut size={16} className="mr-2" /> Disconnect Session
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </aside>

                    <div className="lg:col-span-8 space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                        
                        <section>
                            <div className="flex items-center justify-between mb-6 px-1">
                                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Operational Metrics</h3>
                                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">Real-time Sync</Badge>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                                <StatNode title="Total Missions" value={completedMissions.toString()} icon={TrendingUp} color="text-primary" />
                                <StatNode title="Fleet Assets" value={totalFleet.toString()} delta="0%" color="text-blue-500" icon={Bus} />
                                <StatNode title="Network Rating" value="4.8" delta="+2%" color="text-amber-500" icon={Star} />
                            </div>
                        </section>

                        <section>
                            <div className="flex items-center justify-between mb-6 px-1">
                                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Operational Config</h3>
                                <Activity size={14} className="text-primary animate-pulse" />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <MenuNode icon={FileText} label="Company Intelligence" sub="Audit legal and registration data" href="/agency/intelligence" />
                                <MenuNode icon={Bus} label="Fleet Inventory" sub={`${totalFleet} Total verified assets`} href="/agency/fleet" />
                                <MenuNode icon={MapPin} label="Office Hubs" sub={`${agency.officeHubs?.length || 0} Operational cities`} href="/agency/hubs" />
                                <MenuNode icon={Clock} label="Operational Hours" sub="Manage service availability" />
                                <MenuNode icon={BarChart3} label="Audit Analytics" sub="Review growth and revenue streams" href="/agency/insights" />
                                <MenuNode icon={Wallet} label="Earnings Hub" sub="Manage wallet and request payouts" href="/agency/wallet" />
                            </div>
                        </section>
                    </div>
                </div>
            </main>

            <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Edit className="text-primary" /> Intelligence Update
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Refine your organizational node parameters
                        </DialogDescription>
                    </DialogHeader>
                    
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(handleSaveProfile)} className="p-8 space-y-8 max-h-[70vh] overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Agency Brand Name</FormLabel>
                                        <FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}/>
                                <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Operational Proxy</FormLabel>
                                        <FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}/>
                            </div>

                            <FormField control={form.control} name="headOffice" render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Headquarters Node</FormLabel>
                                    <FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}/>

                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2">
                                    <Globe size={14} /> Operational Jurisdictions
                                </h4>
                                <ScrollArea className="h-48 rounded-2xl border border-border/50 bg-secondary/30 p-4">
                                    <div className="grid grid-cols-2 gap-3">
                                        {CAMEROON_CITIES.map(city => (
                                            <label key={city} className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all">
                                                <Checkbox
                                                    checked={form.watch('operatingCities').includes(city)}
                                                    onCheckedChange={(checked) => {
                                                        const current = form.getValues('operatingCities') || [];
                                                        if (checked) form.setValue('operatingCities', [...current, city]);
                                                        else form.setValue('operatingCities', current.filter(c => c !== city));
                                                    }}
                                                />
                                                <span className="text-[10px] font-black uppercase tracking-widest truncate">{city}</span>
                                            </label>
                                        ))}
                                    </div>
                                </ScrollArea>
                            </div>

                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2">
                                    <Bus size={14} /> Fleet Asset Composition
                                </h4>
                                <div className="grid grid-cols-5 gap-4">
                                    <FormField control={form.control} name="bus75" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] font-black uppercase text-muted-foreground">75 Seat</FormLabel>
                                            <FormControl><Input type="number" className="h-12 rounded-xl bg-secondary/50 border-none font-black text-center" {...field} /></FormControl>
                                        </FormItem>
                                    )}/>
                                    <FormField control={form.control} name="bus65" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] font-black uppercase text-muted-foreground">65 Seat</FormLabel>
                                            <FormControl><Input type="number" className="h-12 rounded-xl bg-secondary/50 border-none font-black text-center" {...field} /></FormControl>
                                        </FormItem>
                                    )}/>
                                    <FormField control={form.control} name="bus50" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] font-black uppercase text-muted-foreground">50 Seat</FormLabel>
                                            <FormControl><Input type="number" className="h-12 rounded-xl bg-secondary/50 border-none font-black text-center" {...field} /></FormControl>
                                        </FormItem>
                                    )}/>
                                    <FormField control={form.control} name="bus30" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] font-black uppercase text-muted-foreground">30 Seat</FormLabel>
                                            <FormControl><Input type="number" className="h-12 rounded-xl bg-secondary/50 border-none font-black text-center" {...field} /></FormControl>
                                        </FormItem>
                                    )}/>
                                    <FormField control={form.control} name="bus18" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] font-black uppercase text-muted-foreground">18 Seat</FormLabel>
                                            <FormControl><Input type="number" className="h-12 rounded-xl bg-secondary/50 border-none font-black text-center" {...field} /></FormControl>
                                        </FormItem>
                                    )}/>
                                </div>
                            </div>

                            <div className="flex gap-4 pt-4">
                                <Button type="button" variant="ghost" className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-xs" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSaving} className="flex-1 h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 gap-3 group">
                                    <Save className="size-4 group-hover:scale-110 transition-transform" />
                                    {isSaving ? 'Synchronizing...' : 'Save Strategy'}
                                </Button>
                            </div>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
