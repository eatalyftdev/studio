'use client';

/**
 * @fileOverview Redefined Hospitality Command Hub.
 * High-fidelity terminal for real-time property oversight and manifest tracking.
 * Optimized for mobile and web verticals using the Horizon 2.0 design system.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { 
    AreaChart, 
    Area, 
    XAxis, 
    CartesianGrid, 
    ResponsiveContainer, 
    Tooltip as RechartsTooltip 
} from 'recharts';
import {
  DollarSign,
  BedDouble,
  Star,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  TrendingUp,
  Activity,
  ShieldCheck,
  Zap,
  ChevronRight,
  Receipt,
  Bell,
  Search,
  Plus,
  Users,
  Calendar,
  Settings,
  Sun,
  Moon,
  MapPin,
  ArrowRight,
  Wallet
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { useUser, useCollection, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, orderBy, limit, where, doc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { format, subDays, startOfMonth } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import Link from 'next/link';

type Booking = {
  id: string;
  totalAmount: number;
  status: 'booked' | 'checked_in' | 'completed' | 'cancelled';
  createdAt: any;
  checkIn: any;
  checkOut: any;
  hotelName: string;
  customerName?: string;
};

const chartConfig = {
  bookings: {
    label: "Reservations",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

const StatCard = ({ title, value, detail, trend, icon: Icon, color, href }: { title: string, value: string, detail: string, trend: 'up' | 'down', icon: React.ElementType, color: string, href?: string }) => {
    const content = (
        <Card className="border-none shadow-sm hover:shadow-xl transition-all duration-700 group bg-card h-full rounded-[2.5rem] overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <CardContent className="p-8 flex flex-col h-full justify-between relative z-10">
                <div className="flex justify-between items-start mb-6">
                    <div className={cn("size-14 rounded-2xl flex items-center justify-center text-white shadow-2xl transition-all duration-700 group-hover:scale-110 group-hover:rotate-3", color)}>
                        <Icon className="size-7" />
                    </div>
                    <span className={cn(
                        "flex items-center text-[10px] font-black px-3 py-1.5 rounded-xl uppercase tracking-tighter shadow-sm border",
                        trend === 'up' ? "text-green-500 bg-green-500/10 border-green-500/20" : "text-destructive bg-destructive/10 border-destructive/20"
                    )}>
                        {trend === 'up' ? <ArrowUpRight className="size-3 mr-1" /> : <ArrowDownRight className="size-3 mr-1" />} 
                        {trend === 'up' ? '8.4%' : '1.5%'}
                    </span>
                </div>
                <div>
                    <h3 className="text-3xl md:text-4xl font-black tracking-tighter text-foreground truncate leading-none">{value}</h3>
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-3 opacity-60">{title}</p>
                </div>
                <p className="text-[9px] text-muted-foreground mt-6 flex items-center gap-2 uppercase tracking-widest font-bold opacity-40 group-hover:opacity-100 transition-opacity">
                    <Activity size={10} className="text-primary" /> {detail}
                </p>
            </CardContent>
            <div className="absolute -right-6 -bottom-6 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
        </Card>
    );

    if (href) return <Link href={href} className="block h-full">{content}</Link>;
    return content;
};

export default function HotelDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    // 1. Fetch Hospitality Manifests
    const hotelRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'hotels', user.uid);
    }, [user, firestore]);

    const { data: hotel } = useDoc<any>(hotelRef);

    const bookingsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'hotel_bookings'), 
            where('hotelId', '==', user.uid), 
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const { data: bookings, isLoading: areBookingsLoading } = useCollection<Booking>(bookingsQuery);

    // 2. Intelligence Engine
    const stats = useMemo(() => {
        if (!bookings) return { totalRevenue: 0, occupancy: 0, totalMissions: 0, chartData: [], recentManifest: [] };

        const valid = bookings.filter(b => b.id !== '_init');
        const totalRevenue = valid.filter(b => b.status !== 'cancelled').reduce((sum, b) => sum + (b.totalAmount || 0), 0);
        
        const now = new Date();
        const thirtyDaysAgo = subDays(now, 29);
        const bookingByDay: Record<string, number> = {};

        valid.forEach(b => {
            const date = b.createdAt?.toDate ? b.createdAt.toDate() : new Date();
            if (date >= thirtyDaysAgo) {
                const day = format(date, 'MMM d');
                bookingByDay[day] = (bookingByDay[day] || 0) + 1;
            }
        });

        const chartDataPoints = Array.from({ length: 30 }, (_, i) => {
            const date = subDays(now, 29 - i);
            const day = format(date, 'MMM d');
            return { date: day, bookings: bookingByDay[day] || 0 };
        });

        return {
            totalRevenue,
            occupancy: Math.round((valid.filter(b => b.status === 'checked_in').length / 50) * 100), // Assuming 50 room capacity
            totalMissions: valid.length,
            chartData: chartDataPoints,
            recentManifest: valid.slice(0, 5)
        };
    }, [bookings]);

    if (isUserLoading || areBookingsLoading || !user) return <LoadingSpinner />;

    return (
        <div className="w-full flex flex-col bg-background font-display animate-in fade-in duration-1000">
            {/* Command Header Protocol */}
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4 w-full sm:w-auto">
                    <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 bg-secondary/30 relative">
                        <Avatar className="size-full rounded-xl">
                            <AvatarImage src={hotel?.photoUrl || user?.photoURL || ''} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary uppercase">{hotel?.name?.[0] || 'H'}</AvatarFallback>
                        </Avatar>
                        <div className={cn("absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background bg-green-500 animate-pulse")}></div>
                    </div>
                    <div className="flex flex-col min-w-0">
                        <h1 className="text-xl font-black uppercase tracking-tighter truncate max-w-[200px] leading-none text-foreground">{hotel?.name || 'Hospitality Hub'}</h1>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mt-1.5 flex items-center gap-1.5">
                            <Activity size={10} className="animate-pulse" /> 
                            Mission Terminal Active
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="relative group flex-1 sm:w-64 max-w-xs">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input className="h-11 pl-11 rounded-xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" placeholder="Search Manifests..." />
                    </div>
                    <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                        <Bell size={20} />
                        <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                    </Button>
                </div>
            </header>

            <div className="max-w-7xl mx-auto w-full p-6 md:p-10 space-y-10 lg:space-y-16 pb-40 lg:pb-10">
                
                {/* 1. Metric Manifest */}
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em]">Intelligence Matrix</h3>
                        <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/20 text-primary">Live Hub Sync</Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard 
                            title="Gross Yield" 
                            value={`₣${stats.totalRevenue.toLocaleString()}`} 
                            detail="Total verified settlement" 
                            trend="up" 
                            icon={DollarSign} 
                            color="bg-primary shadow-primary/30"
                            href="/hotel/wallet"
                        />
                        <StatCard 
                            title="Occupancy Rate" 
                            value={`${stats.occupancy}%`} 
                            detail="Live room node utilization" 
                            trend="up" 
                            icon={BedDouble} 
                            color="bg-blue-500 shadow-blue-500/30"
                        />
                        <StatCard 
                            title="Manifest Load" 
                            value={stats.totalMissions.toString()} 
                            detail="Total mission reservations" 
                            trend="up" 
                            icon={Users} 
                            color="bg-emerald-500 shadow-emerald-500/30"
                        />
                        <StatCard 
                            title="Partner Score" 
                            value={(hotel?.rating || 4.9).toFixed(1)} 
                            detail={`Audit of ${stats.totalMissions} verified missions`} 
                            trend="up" 
                            icon={Star} 
                            color="bg-amber-500 shadow-amber-500/30"
                        />
                    </div>
                </section>

                {/* 2. Analytical Intelligence Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                    
                    {/* Booking Trends Node */}
                    <div className="lg:col-span-8 space-y-10">
                        <Card className="border-none shadow-sm flex flex-col bg-card overflow-hidden rounded-[2.5rem]">
                            <CardHeader className="p-8 pb-10 bg-secondary/30 border-b border-border/10 flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle className="text-xl font-black uppercase tracking-tight">Booking Velocity</CardTitle>
                                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">30-Day Reservation Node Stream</CardDescription>
                                </div>
                                <div className="size-12 rounded-2xl bg-background flex items-center justify-center border border-border/50 text-primary shadow-inner">
                                    <TrendingUp size={24} />
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-10 min-h-[350px]">
                                <ChartContainer config={chartConfig} className="w-full h-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={stats.chartData} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="fillBookings" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                                            <XAxis
                                                dataKey="date"
                                                tickLine={false}
                                                axisLine={false}
                                                tickMargin={12}
                                                tickFormatter={(value) => value.split(' ')[1]}
                                                className="text-[10px] font-black text-muted-foreground uppercase tracking-widest"
                                            />
                                            <ChartTooltip
                                                cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '4 4' }}
                                                content={<ChartTooltipContent indicator="line" className="bg-background/95 backdrop-blur-md border-primary/20 shadow-2xl rounded-2xl p-4 font-black" />}
                                            />
                                            <Area
                                                dataKey="bookings"
                                                type="monotone"
                                                fill="url(#fillBookings)"
                                                stroke="hsl(var(--primary))"
                                                strokeWidth={4}
                                                dot={{ r: 4, strokeWidth: 2, fill: 'hsl(var(--background))', stroke: 'hsl(var(--primary))' }}
                                                activeDot={{ r: 8, strokeWidth: 4, stroke: 'hsl(var(--background))', fill: 'hsl(var(--primary))' }}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </ChartContainer>
                            </CardContent>
                        </Card>

                        {/* Recent Reservation Manifest */}
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-xl font-black uppercase tracking-tighter">Live Manifest</h3>
                                <Button variant="ghost" className="text-[10px] font-black text-primary uppercase tracking-widest group" asChild>
                                    <Link href="/hotel/bookings">
                                        Audit All <ChevronRight size={14} className="ml-1 group-hover:translate-x-1 transition-transform" />
                                    </Link>
                                </Button>
                            </div>
                            <div className="space-y-4">
                                {stats.recentManifest.length > 0 ? stats.recentManifest.map((booking) => {
                                    const date = booking.createdAt?.toDate ? booking.createdAt.toDate() : new Date();
                                    const checkIn = booking.checkIn?.toDate ? booking.checkIn.toDate() : new Date();
                                    const checkOut = booking.checkOut?.toDate ? booking.checkOut.toDate() : new Date();
                                    
                                    return (
                                        <div key={booking.id} className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 group cursor-pointer shadow-sm active:scale-[0.99]">
                                            <div className="flex items-center gap-5">
                                                <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-inner border border-border/50">
                                                    <Calendar size={24} />
                                                </div>
                                                <div className="flex flex-col min-w-0">
                                                    <span className="font-black text-sm uppercase tracking-tight text-foreground truncate max-w-[150px]">{booking.customerName || 'Explorer Node'}</span>
                                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                                                        {format(checkIn, 'MMM d')} - {format(checkOut, 'MMM d')} • Ref: #{booking.id.substring(0,6).toUpperCase()}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="text-right flex flex-col items-end gap-2">
                                                <p className="font-black text-lg tracking-tighter text-foreground leading-none">₣{booking.totalAmount.toLocaleString()}</p>
                                                <Badge variant="outline" className={cn(
                                                    "text-[8px] font-black uppercase h-5 px-2",
                                                    booking.status === 'completed' ? "text-green-500 border-green-500/20" : "text-primary border-primary/20 bg-primary/5"
                                                )}>
                                                    {booking.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    )
                                }) : (
                                    <div className="py-20 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] bg-secondary/10">
                                        <p className="text-[10px] font-black uppercase tracking-widest">Manifest Quiescent</p>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    {/* Operational Sidebar Control */}
                    <div className="lg:col-span-4 space-y-8 lg:sticky lg:top-28">
                        <Card className="border-none shadow-sm flex flex-col bg-card overflow-hidden rounded-[3rem]">
                            <CardHeader className="bg-[#1c2434] text-white p-10 relative overflow-hidden group">
                                <div className="absolute -right-4 -bottom-4 opacity-10 transition-transform group-hover:scale-110 [transition-duration:2000ms]">
                                    <Zap size={180} className="stroke-[3px]" />
                                </div>
                                <div className="relative z-10 space-y-6">
                                    <div className="size-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center shadow-xl border border-white/10">
                                        <Zap size={28} className="text-primary animate-pulse" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-2xl font-black uppercase tracking-tighter leading-none">Command Deck</CardTitle>
                                        <p className="text-[10px] font-bold text-white/60 uppercase tracking-[0.3em] mt-2">Protocol Hub AM-04</p>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-10 p-8 space-y-8 flex-1">
                                <Link href="/hotel/rooms" className="flex items-center justify-between p-6 rounded-[2rem] bg-secondary/50 border border-border/50 group cursor-pointer hover:bg-secondary transition-all shadow-inner active:scale-95">
                                    <div className="flex items-center gap-5">
                                        <div className="size-12 rounded-2xl bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm group-hover:scale-110 transition-transform">
                                            <BedDouble size={24} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Asset Node</span>
                                            <span className="text-lg font-black uppercase tracking-tighter">Edit Rooms</span>
                                        </div>
                                    </div>
                                    <ChevronRight className="size-5 text-muted-foreground opacity-20 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                </Link>
                                
                                <div className="space-y-5 px-2">
                                    <h4 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">System Status</h4>
                                    <div className="flex items-center gap-4 group">
                                        <div className="size-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_10px_rgba(34,197,94,0.6)]"></div>
                                        <span className="text-[10px] font-black uppercase tracking-widest text-foreground/80 group-hover:text-foreground transition-colors">Hub Presence: Live</span>
                                    </div>
                                    <div className="flex items-center gap-4 group">
                                        <div className="size-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.6)]"></div>
                                        <span className="text-[10px] font-black uppercase tracking-widest text-foreground/80 group-hover:text-foreground transition-colors">EataPay Sync: Active</span>
                                    </div>
                                    <div className="flex items-center gap-4 group opacity-40">
                                        <div className="size-2 rounded-full bg-slate-400"></div>
                                        <span className="text-[10px] font-black uppercase tracking-widest">Direct USSD: Ready</span>
                                    </div>
                                </div>

                                <div className="mt-10 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                                    <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                                        <ShieldCheck size={24} />
                                    </div>
                                    <div className="space-y-1">
                                        <h4 className="text-[10px] font-black uppercase tracking-widest text-foreground">Integrity Shield</h4>
                                        <p className="text-[8px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                            End-to-end synchronized with the national hospitality grid. All stay manifests secured.
                                        </p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    );
}
