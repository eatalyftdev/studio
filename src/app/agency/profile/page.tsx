
'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query, where } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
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
    Globe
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
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';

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
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const agencyRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agencies', user.uid);
    }, [user, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    // Fetch all trips to calculate completed missions count
    const tripsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'trips'), where('agencyId', '==', user.uid));
    }, [user, firestore]);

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
            updateDocumentNonBlocking(agencyRef, {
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
            toast({ title: "Intelligence Synchronized", description: "Agency profile has been updated across the network." });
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

    const hubsCount = agency?.officeHubs?.length || 0;

    if (isUserLoading || isAgencyLoading || isTripsLoading) return <LoadingSpinner />;

    if (!agency) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-[2.5rem] bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <Briefcase size={40} />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tighter">Agency Node Inactive</h2>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs leading-relaxed opacity-60">
                    Your profile node could not be synchronized with the fleet cluster.
                </p>
                <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8" onClick={() => router.back()}>
                    Return to Hub
                </Button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-white font-display">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Partner Node</span>
                        <h1 className="text-lg font-black uppercase tracking-tighter leading-none">Administrative Profile</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => setIsEditDialogOpen(true)}>
                        <Settings size={20} />
                    </Button>
                </div>
            </header>

            <main className="max-w-7xl mx-auto p-6 md:p-10 lg:p-12 pb-32">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className="border-none shadow-2xl bg-card overflow-hidden rounded-[3rem] relative group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative mb-8">
                                    <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse"></div>
                                    <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10">
                                        <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                                        <AvatarFallback className="font-black text-4xl bg-secondary text-primary">{agency.name[0]}</AvatarFallback>
                                    </Avatar>
                                    {agency.isVerified && (
                                        <div className="absolute bottom-2 right-2 bg-primary text-white rounded-full p-1.5 border-4 border-background z-20 shadow-lg">
                                            <ShieldCheck size={20} strokeWidth={3} />
                                        </div>
                                    )}
                                </div>
                                
                                <div className="space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{agency.name}</h3>
                                    <div className="flex flex-col items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                                            Verified Fleet Partner
                                        </Badge>
                                        <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center justify-center gap-2">
                                            <Building2 size={12} /> {agency.country} HQ Hub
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
                                    <Button className="w-full bg-primary hover:bg-red-600 text-white font-black h-14 rounded-2xl shadow-xl shadow-primary/20 transition-all active:scale-[0.98] uppercase tracking-widest text-xs gap-3" onClick={() => setIsEditDialogOpen(true)}>
                                        <Edit size={18} /> Edit Business Profile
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
                                <MenuNode icon={Info} label="Company Intelligence" sub="Audit legal and registration data" />
                                <MenuNode icon={Bus} label="Fleet Inventory" sub={`${totalFleet} Total verified assets`} href="/agency/fleet" />
                                <MenuNode icon={MapPin} label="Office Hubs" sub={`${hubsCount} Operational cities`} href="/agency/hubs" />
                                <MenuNode icon={Clock} label="Operational Hours" sub="Manage service availability" />
                                <MenuNode icon={BarChart3} label="Audit Analytics" sub="Review growth and revenue streams" href="/agency/insights" />
                                <MenuNode icon={Lock} label="Security Core" sub="Configure encrypted access" />
                            </div>
                        </section>

                        <section className="pt-8">
                            <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">System Node: eatalyft-travey-01-cm</p>
                                <div className="flex items-center justify-center gap-6 opacity-30 grayscale">
                                    <ShieldCheck className="size-5" />
                                    <Activity className="size-5" />
                                    <Building2 className="size-5" />
                                </div>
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
                                            <FormField
                                                key={city}
                                                control={form.control}
                                                name="operatingCities"
                                                render={({ field }) => (
                                                    <label className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all">
                                                        <Checkbox
                                                            checked={field.value?.includes(city)}
                                                            onCheckedChange={(checked) => {
                                                                const current = field.value || [];
                                                                if (checked) field.onChange([...current, city]);
                                                                else field.onChange(current.filter(c => c !== city));
                                                            }}
                                                        />
                                                        <span className="text-[10px] font-black uppercase tracking-widest truncate">{city}</span>
                                                    </label>
                                                )}
                                            />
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

            <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20">
                <Link href="/agency/dashboard" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/dashboard' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <LayoutDashboard size={20} className={cn(pathname === '/agency/dashboard' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
                </Link>
                <Link href="/agency/trips" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/trips' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Activity size={20} className={cn(pathname === '/agency/trips' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Missions</span>
                </Link>

                <Link href="/agency/scan" className="relative -top-10 group transition-all">
                    <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                    <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                        <QrCode size={28} />
                    </div>
                </Link>

                <Link href="/agency/fleet" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/fleet' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Bus size={20} className={cn(pathname === '/agency/fleet' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Fleet</span>
                </Link>
                <Link href="/agency/profile" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/profile' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Settings size={20} className={cn(pathname === '/agency/profile' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Config</span>
                </Link>
            </nav>
        </div>
    );
}
