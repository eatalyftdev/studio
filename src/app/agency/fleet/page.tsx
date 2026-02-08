
'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    Bus, 
    Search, 
    Bell, 
    SlidersHorizontal, 
    ArrowLeft, 
    Plus, 
    ChevronRight,
    Car,
    Truck,
    Settings,
    LayoutDashboard,
    BarChart3,
    Activity,
    MoreHorizontal,
    ShieldCheck,
    QrCode
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

type AgencyProfile = {
    id: string;
    name: string;
    fleet: { bus75: number; bus65: number; bus50: number; bus30: number; bus18: number; };
    isVerified: boolean;
};

const VehicleCard = ({ title, count, seater, image, status, statusColor }: { 
    title: string, 
    count: number, 
    seater: number, 
    image: string,
    status: string,
    statusColor: string
}) => (
    <div className="flex flex-col gap-4 rounded-[2.5rem] bg-card border border-border/50 p-6 shadow-sm hover:border-primary/30 transition-all duration-700 group overflow-hidden active:scale-[0.99]">
        <div className="flex items-start justify-between gap-4">
            <div className="flex flex-1 flex-col gap-1">
                <div className="flex items-center gap-2 mb-1">
                    <span className={cn("flex h-2 w-2 rounded-full animate-pulse", statusColor)}></span>
                    <p className={cn("text-[9px] font-black uppercase tracking-[0.2em]", statusColor.replace('bg-', 'text-'))}>{status}</p>
                </div>
                <h3 className="text-foreground text-xl font-black uppercase tracking-tighter leading-tight group-hover:text-primary transition-colors">{title}</h3>
                <div className="flex items-center gap-3 mt-2">
                    <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary h-5 px-3">
                        {seater} SEATS
                    </Badge>
                    <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest opacity-60">{count} Active Assets</span>
                </div>
            </div>
            <div className="size-32 relative rounded-[2rem] overflow-hidden border border-border/50 shrink-0 shadow-2xl group-hover:scale-105 transition-transform duration-700">
                <Image src={image} alt={title} fill className="object-cover transition-all duration-700 group-hover:grayscale-0" />
                <div className="absolute inset-0 bg-black/10 mix-blend-multiply group-hover:bg-transparent transition-colors"></div>
            </div>
        </div>
        <div className="flex gap-3 pt-2">
            <Button variant="secondary" className="flex-1 h-12 rounded-2xl bg-secondary/50 font-black uppercase tracking-[0.2em] text-[10px] group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm">
                Audit Logs
            </Button>
            <Button variant="outline" size="icon" className="h-12 w-12 rounded-2xl border-border/50 bg-transparent hover:bg-secondary transition-all">
                <MoreHorizontal size={18} />
            </Button>
        </div>
    </div>
);

export default function AgencyFleetPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();
    const [searchQuery, setSearchQuery] = useState('');

    const agencyRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agencies', user.uid);
    }, [user, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    const fleetAssets = useMemo(() => {
        if (!agency?.fleet) return [];
        return [
            { 
                id: 'bus75', 
                title: 'Horizon S-Class Coach', 
                count: Number(agency.fleet.bus75) || 0, 
                seater: 75, 
                image: PlaceHolderImages.find(p => p.id === 'bus-70-seater')?.imageUrl || 'https://picsum.photos/seed/coach/400/300',
                status: 'In Transit',
                statusColor: 'bg-primary'
            },
            { 
                id: 'bus65', 
                title: 'VIP Hub Pro', 
                count: Number(agency.fleet.bus65) || 0, 
                seater: 65, 
                image: PlaceHolderImages.find(p => p.id === 'bus-50-seater')?.imageUrl || 'https://picsum.photos/seed/bus/400/300',
                status: 'Verified VIP',
                statusColor: 'bg-amber-500'
            },
            { 
                id: 'bus50', 
                title: 'Business Liner Pro', 
                count: Number(agency.fleet.bus50) || 0, 
                seater: 50, 
                image: PlaceHolderImages.find(p => p.id === 'bus-50-seater')?.imageUrl || 'https://picsum.photos/seed/bus/400/300',
                status: 'Ready at Hub',
                statusColor: 'bg-emerald-500'
            },
            { 
                id: 'bus30', 
                title: 'Urban Swift Shuttle', 
                count: Number(agency.fleet.bus30) || 0, 
                seater: 30, 
                image: PlaceHolderImages.find(p => p.id === 'bus-30-seater')?.imageUrl || 'https://picsum.photos/seed/shuttle/400/300',
                status: 'Active Deployment',
                statusColor: 'bg-blue-500'
            }
        ].filter(asset => asset.count > 0);
    }, [agency]);

    if (isUserLoading || isAgencyLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground selection:bg-primary selection:text-white">
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/agency/dashboard')}>
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">Agency Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Overview', href: '/agency/dashboard' },
                        { icon: QrCode, label: 'Ticket Scanner', href: '/agency/scan' },
                        { icon: Activity, label: 'Manage Missions', href: '/agency/trips' },
                        { icon: Bus, label: 'Fleet Management', active: pathname === '/agency/fleet', href: '/agency/fleet' },
                        { icon: Settings, label: 'Configurations', href: '/agency/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Asset Audit</span>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Fleet Inventory</h1>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary">
                            <SlidersHorizontal size={20} />
                        </Button>
                        <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={20} />
                            <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                        </Button>
                    </div>
                </header>

                <div className="p-6 space-y-8 max-w-5xl mx-auto w-full">
                    <section className="space-y-6">
                        <div className="relative group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
                            <Input 
                                className="h-14 pl-12 pr-6 rounded-2xl bg-secondary/50 border-none shadow-inner font-black uppercase tracking-[0.3em] text-[10px] focus-visible:ring-primary/20" 
                                placeholder="Search asset model or plate number..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>

                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                            {['Global Fleet', 'Coaches', 'Liner Shuttles', 'Executive Vans'].map((label, i) => (
                                <Button 
                                    key={label} 
                                    variant={i === 0 ? 'default' : 'secondary'} 
                                    className={cn(
                                        "h-10 shrink-0 px-6 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                                        i === 0 ? "shadow-lg shadow-primary/20" : "bg-secondary/50 border border-border/50 text-muted-foreground hover:bg-secondary"
                                    )}
                                >
                                    {label}
                                </Button>
                            ))}
                        </div>
                    </section>

                    <section className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                        {fleetAssets.length > 0 ? (
                            fleetAssets.map(asset => (
                                <VehicleCard 
                                    key={asset.id}
                                    title={asset.title}
                                    count={asset.count}
                                    seater={asset.seater}
                                    image={asset.image}
                                    status={asset.status}
                                    statusColor={asset.statusColor}
                                />
                            ))
                        ) : (
                            <div className="col-span-full py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale">
                                <Bus size={64} className="text-muted-foreground" />
                                <div className="space-y-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Inventory Empty</h3>
                                    <p className="text-[10px] font-bold uppercase tracking-widest">Awaiting organizational node configuration</p>
                                </div>
                                <Button variant="outline" className="rounded-xl px-8 h-12 font-black uppercase tracking-widest text-[10px]" asChild>
                                    <Link href="/agency/profile">Configure Fleet</Link>
                                </Button>
                            </div>
                        )}
                    </section>
                </div>
            </main>

            <Link href="/agency/fleet/new" className="fixed right-6 bottom-32 lg:bottom-10 lg:right-10 flex h-16 w-auto px-8 items-center justify-center gap-3 rounded-[2rem] bg-primary text-white shadow-2xl shadow-primary/40 hover:bg-red-600 active:scale-95 transition-all z-50 border border-white/10 group overflow-hidden">
                <Plus className="group-hover:rotate-90 transition-transform duration-500" />
                <span className="font-black text-[11px] uppercase tracking-[0.3em]">Deploy New Asset</span>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
            </Link>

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
