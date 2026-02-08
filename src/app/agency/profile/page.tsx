'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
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
    Star,
    TrendingUp,
    Briefcase
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';

type AgencyProfile = {
    id: string;
    name: string;
    operatingCities: string[];
    fleet: { bus70: number; bus50: number; bus30: number; };
    isVerified: boolean;
    headOffice: string;
    country: string;
    email: string;
    phoneNumber: string;
};

const StatNode = ({ title, value, delta, color }: { title: string, value: string, delta?: string, color?: string }) => (
    <div className="flex min-w-[100px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-white dark:bg-black/20 border border-[#e6dbdb] dark:border-gray-800 shadow-sm transition-all hover:border-primary/30 group">
        <p className="text-gray-500 dark:text-gray-400 text-[10px] font-black uppercase tracking-widest">{title}</p>
        <div className="flex items-baseline gap-1.5">
            <p className="text-[#181111] dark:text-white text-xl font-black tracking-tighter">{value}</p>
            {delta && <span className={cn("text-[10px] font-black uppercase", color || "text-green-600")}>{delta}</span>}
        </div>
    </div>
);

const MenuNode = ({ icon: Icon, label, href = "#" }: { icon: any, label: string, href?: string }) => (
    <Link href={href} className="flex items-center gap-4 bg-white dark:bg-transparent px-4 min-h-[64px] justify-between cursor-pointer active:bg-gray-50 dark:active:bg-white/5 transition-all border-b border-[#f4f0f0] dark:border-gray-800 last:border-b-0 group">
        <div className="flex items-center gap-4">
            <div className="text-primary flex items-center justify-center rounded-xl bg-primary/10 shrink-0 size-11 transition-transform group-hover:scale-110">
                <Icon size={20} />
            </div>
            <p className="text-[#181111] dark:text-white text-sm font-bold uppercase tracking-tight flex-1 truncate">{label}</p>
        </div>
        <ChevronRight className="text-gray-400 size-5 transition-transform group-hover:translate-x-1" />
    </Link>
);

export default function AgencyProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();

    const agencyRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agencies', user.uid);
    }, [user, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/login');
        }
    };

    const totalFleet = useMemo(() => {
        if (!agency?.fleet) return 0;
        return (agency.fleet.bus70 || 0) + (agency.fleet.bus50 || 0) + (agency.fleet.bus30 || 0);
    }, [agency]);

    if (isUserLoading || isAgencyLoading) return <LoadingSpinner />;

    if (!agency) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background-dark text-center gap-6">
                <div className="size-20 rounded-[2.5rem] bg-primary/10 flex items-center justify-center text-primary">
                    <Briefcase size={40} />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tighter text-white">Agency Node Inactive</h2>
                <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12" onClick={() => router.back()}>
                    Return to Hub
                </Button>
            </div>
        );
    }

    return (
        <div className="relative flex h-auto min-h-screen w-full flex-col bg-background-light dark:bg-background-dark group/design-root overflow-x-hidden pb-40 max-w-md mx-auto border-x border-border/50 shadow-2xl animate-in fade-in duration-1000">
            {/* Top Navigation Bar */}
            <header className="flex items-center bg-white dark:bg-black/20 p-4 pb-2 justify-between sticky top-0 z-50 backdrop-blur-md border-b border-border/10">
                <Button variant="ghost" size="icon" className="text-[#181111] dark:text-white" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <h2 className="text-[#181111] dark:text-white text-sm font-black uppercase tracking-[0.3em] flex-1 text-center pr-10">Agency Profile</h2>
                <div className="flex items-center justify-end">
                    <Button variant="ghost" size="icon" className="text-[#181111] dark:text-white">
                        <Settings size={20} />
                    </Button>
                </div>
            </header>

            {/* Agency Identity Section */}
            <section className="flex p-8">
                <div className="flex w-full flex-col gap-6 items-center">
                    <div className="relative">
                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-2xl"></div>
                        <Avatar className="size-32 border-4 border-white dark:border-gray-800 shadow-2xl relative z-10">
                            <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                            <AvatarFallback className="font-black text-3xl bg-secondary text-primary">{agency.name[0]}</AvatarFallback>
                        </Avatar>
                        {agency.isVerified && (
                            <div className="absolute bottom-1 right-1 bg-primary text-white rounded-full p-1 border-2 border-white dark:border-gray-800 z-20 shadow-lg">
                                <ShieldCheck size={16} strokeWidth={3} />
                            </div>
                        )}
                    </div>
                    <div className="flex flex-col items-center justify-center text-center space-y-2">
                        <h3 className="text-[#181111] dark:text-white text-3xl font-black uppercase tracking-tighter">{agency.name}</h3>
                        <div className="flex items-center gap-2">
                            <span className="text-primary text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20">Verified Partner</span>
                            <span className="size-1 bg-gray-400 rounded-full opacity-40"></span>
                            <p className="text-gray-500 dark:text-gray-400 text-[10px] font-black uppercase tracking-widest">{agency.country} Core</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Stats Row */}
            <section className="grid grid-cols-3 gap-3 px-6 mb-8">
                <StatNode title="Total Trips" value="1.2k" delta="+12%" />
                <StatNode title="Fleet Size" value={totalFleet.toString()} delta="0%" color="text-gray-400" />
                <StatNode title="Avg Rating" value="4.8" delta="+2%" />
            </section>

            {/* Management Menu List */}
            <section className="px-6 space-y-8">
                <div>
                    <h3 className="text-[#181111] dark:text-white text-[10px] font-black uppercase tracking-[0.3em] px-2 pb-4 opacity-40">Operational Management</h3>
                    <div className="bg-white dark:bg-black/20 rounded-[2rem] overflow-hidden border border-[#e6dbdb] dark:border-gray-800 shadow-sm">
                        <MenuNode icon={Info} label="Company Details" />
                        <MenuNode icon={Bus} label="Fleet Inventory" />
                        <MenuNode icon={MapPin} label="Office Locations" />
                        <MenuNode icon={Clock} label="Operating Hours" />
                        <MenuNode icon={BarChart3} label="Review Analytics" />
                    </div>
                </div>

                <div className="space-y-4">
                    <Button variant="outline" className="w-full h-14 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white transition-all" onClick={handleLogout}>
                        <LogOut className="size-4 mr-2" /> Disconnect Session
                    </Button>
                    <p className="text-center text-[9px] font-black text-gray-400 uppercase tracking-[0.4em] opacity-40">EataLyft for Partners v2.4.1</p>
                </div>
            </section>

            {/* Primary Action Button (Fixed Bottom) */}
            <div className="fixed bottom-0 left-0 right-0 w-full max-w-md mx-auto p-6 bg-gradient-to-t from-background-light dark:from-background-dark via-background-light dark:via-background-dark to-transparent z-40 pb-10">
                <Button className="w-full bg-primary hover:bg-red-600 text-white font-black h-16 rounded-2xl shadow-2xl shadow-primary/30 transition-all active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-[0.2em] text-sm">
                    <Edit size={20} />
                    Edit Agency Profile
                </Button>
            </div>
        </div>
    );
}
