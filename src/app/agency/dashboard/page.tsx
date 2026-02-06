'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    Bus, 
    Calendar, 
    ConfirmationNumber, 
    Payments, 
    Search, 
    Notifications, 
    TrendingFlat, 
    Add, 
    Dashboard as DashboardIcon, 
    BarChart, 
    Settings,
    ShieldCheck,
    ChevronRight
} from '@/components/icons-material'; // Assuming material icons or similar wrappers
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';

// Helper for Material Icons since we are mimicking the provided HTML structure
const MaterialIcon = ({ children, className }: { children: string, className?: string }) => (
    <span className={cn("material-symbols-outlined", className)}>
        {children}
    </span>
);

type AgencyProfile = {
    id: string;
    name: string;
    operatingCities: string[];
    fleet: { bus70: number; bus50: number; bus30: number; };
    isVerified: boolean;
};

type Ticket = {
    id: string;
    from: string;
    to: string;
    price: number;
    seatNumber: string;
    status: string;
    departureDate: any;
};

export default function AgencyDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();

    const agencyRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agencies', user.uid);
    }, [user, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'bus'), 
            where('agencyId', '==', user.uid), 
            orderBy('departureDate', 'desc'),
            limit(10)
        );
    }, [user, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsQuery);

    if (isUserLoading || isAgencyLoading) return <LoadingSpinner />;

    if (!agency) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background-light dark:bg-background-dark text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <MaterialIcon className="text-4xl">directions_bus</MaterialIcon>
                </div>
                <h2 className="text-2xl font-bold uppercase tracking-tighter">Agency Node Uninitialized</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest max-w-xs leading-relaxed">
                    Awaiting operational authorization from the platform core.
                </p>
                <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Retry Protocol
                </Button>
            </div>
        );
    }

    return (
        <div className="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden pb-32 bg-background-light dark:bg-background-dark max-w-md mx-auto shadow-2xl border-x border-border/50 animate-in fade-in duration-700">
            
            {/* Top App Bar */}
            <div className="flex items-center bg-white dark:bg-background-dark p-4 pb-2 justify-between sticky top-0 z-30 border-b border-gray-100 dark:border-gray-800">
                <div className="flex size-10 shrink-0 items-center overflow-hidden rounded-full">
                    <div className="bg-primary/20 flex items-center justify-center size-full text-primary">
                        <MaterialIcon>directions_bus</MaterialIcon>
                    </div>
                </div>
                <div className="flex-1 px-3">
                    <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataLyft Pro</p>
                    <h2 className="text-[#111418] dark:text-white text-lg font-black leading-tight tracking-tighter uppercase">{agency.name}</h2>
                </div>
                <div className="flex items-center gap-2">
                    <button className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-gray-50 dark:bg-gray-800 text-[#111418] dark:text-white transition-all active:scale-95">
                        <MaterialIcon>search</MaterialIcon>
                    </button>
                    <button className="relative flex size-10 cursor-pointer items-center justify-center rounded-full bg-gray-50 dark:bg-gray-800 text-[#111418] dark:text-white transition-all active:scale-95">
                        <MaterialIcon>notifications</MaterialIcon>
                        <span className="absolute top-2 right-2 flex h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>
                    </button>
                </div>
            </div>

            {/* KPI Stats Section */}
            <div className="flex overflow-x-auto gap-3 p-4 no-scrollbar">
                <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-white dark:bg-gray-800 shadow-sm border border-gray-100 dark:border-gray-700">
                    <div className="flex items-center justify-between mb-1">
                        <MaterialIcon className="text-primary text-xl">calendar_today</MaterialIcon>
                        <span className="text-emerald-500 text-xs font-bold">+2</span>
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 text-[10px] font-black uppercase tracking-widest">Today's Trips</p>
                    <p className="text-[#111418] dark:text-white text-xl font-black">12</p>
                </div>
                <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-white dark:bg-gray-800 shadow-sm border border-gray-100 dark:border-gray-700">
                    <div className="flex items-center justify-between mb-1">
                        <MaterialIcon className="text-primary text-xl">confirmation_number</MaterialIcon>
                        <span className="text-emerald-500 text-xs font-bold">+12%</span>
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 text-[10px] font-black uppercase tracking-widest">Seats Sold</p>
                    <p className="text-[#111418] dark:text-white text-xl font-black">450<span className="text-sm font-normal text-gray-400">/600</span></p>
                </div>
                <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-white dark:bg-gray-800 shadow-sm border border-gray-100 dark:border-gray-700">
                    <div className="flex items-center justify-between mb-1">
                        <MaterialIcon className="text-primary text-xl">payments</MaterialIcon>
                        <span className="text-emerald-500 text-xs font-bold">+8%</span>
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 text-[10px] font-black uppercase tracking-widest">Revenue</p>
                    <p className="text-[#111418] dark:text-white text-xl font-black">₣1.2M</p>
                </div>
            </div>

            {/* Section Title */}
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <h2 className="text-[#111418] dark:text-white text-lg font-black uppercase tracking-tighter">Upcoming Departures</h2>
                <button className="text-primary text-xs font-black uppercase tracking-widest">See all</button>
            </div>

            {/* Departures List */}
            <div className="flex flex-col gap-4 px-5 py-2">
                {/* Simulated Real Data or Mock if empty */}
                {[
                    { from: 'Douala', to: 'Yaoundé', plate: 'LT-123-BC', time: '08:30 AM', occupancy: 75, seats: '52/70', color: 'bg-primary' },
                    { from: 'Kribi', to: 'Douala', plate: 'CE-998-XY', time: '10:45 AM', occupancy: 40, seats: '18/45', color: 'bg-orange-500' },
                    { from: 'Bafoussam', to: 'Foumban', plate: 'OU-045-BK', time: '01:15 PM', occupancy: 90, seats: '45/50', color: 'bg-emerald-500' }
                ].map((trip, idx) => (
                    <div key={idx} className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 group hover:border-primary/30 transition-all duration-500">
                        <div className="flex justify-between items-start mb-4">
                            <div className="flex flex-col">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-black uppercase tracking-tighter text-[#111418] dark:text-white">{trip.from}</span>
                                    <MaterialIcon className="text-gray-400 text-sm">trending_flat</MaterialIcon>
                                    <span className="text-sm font-black uppercase tracking-tighter text-[#111418] dark:text-white">{trip.to}</span>
                                </div>
                                <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mt-1 uppercase tracking-widest">Plate: <span className="font-mono text-[#111418] dark:text-gray-200">#{trip.plate}</span></p>
                            </div>
                            <div className="bg-primary/10 text-primary px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border border-primary/10">
                                {trip.time}
                            </div>
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between items-end">
                                <span className="text-[9px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">Occupancy ({trip.occupancy}%)</span>
                                <span className="text-[10px] font-black text-[#111418] dark:text-white uppercase tracking-tighter">{trip.seats} Nodes</span>
                            </div>
                            <div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden shadow-inner">
                                <div className={cn("h-full rounded-full transition-all duration-[2000ms]", trip.color)} style={{ width: `${trip.occupancy}%` }}></div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Floating Action Button */}
            <button className="fixed right-6 bottom-28 flex h-14 w-auto px-8 items-center justify-center gap-3 rounded-2xl bg-primary text-white shadow-2xl shadow-primary/40 hover:bg-blue-600 active:scale-95 transition-all z-40 border border-white/10 group">
                <MaterialIcon className="group-hover:rotate-90 transition-transform duration-500">add</MaterialIcon>
                <span className="font-black text-[10px] uppercase tracking-[0.3em]">Create New Trip</span>
            </button>

            {/* Bottom Navigation */}
            <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white dark:bg-background-dark border-t border-gray-100 dark:border-gray-800 px-6 py-4 flex justify-between items-center z-50 rounded-t-[2.5rem] shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
                <div className="flex flex-col items-center gap-1.5 text-primary">
                    <MaterialIcon className="font-bold text-2xl">dashboard</MaterialIcon>
                    <span className="text-[8px] font-black uppercase tracking-widest">Overview</span>
                </div>
                <div className="flex flex-col items-center gap-1.5 text-gray-400 hover:text-primary transition-colors">
                    <MaterialIcon className="text-2xl">directions_bus</MaterialIcon>
                    <span className="text-[8px] font-black uppercase tracking-widest">Fleet</span>
                </div>
                <div className="flex flex-col items-center gap-1.5 text-gray-400 hover:text-primary transition-colors">
                    <MaterialIcon className="text-2xl">bar_chart</MaterialIcon>
                    <span className="text-[8px] font-black uppercase tracking-widest">Reports</span>
                </div>
                <div className="flex flex-col items-center gap-1.5 text-gray-400 hover:text-primary transition-colors">
                    <MaterialIcon className="text-2xl">settings</MaterialIcon>
                    <span className="text-[8px] font-black uppercase tracking-widest">Config</span>
                </div>
            </div>
        </div>
    );
}
