

'use client';

import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, CartesianGrid } from 'recharts';
import {
  Bell,
  Search,
  DollarSign,
  TrendingUp,
  Users,
  Car,
  TrendingDown,
  Menu,
  FileText,
  UserX,
  Megaphone,
  Store,
  Receipt,
  UserPlus,
  AlertTriangle,
  Truck,
  ChevronDown
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { Badge } from '@/components/ui/badge';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { collection, collectionGroup, query, where } from 'firebase/firestore';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

type Ride = {
  id: string;
  fare: number;
};

type Order = {
  id: string;
  totalAmount: number;
};

export default function MobileAdminDashboard() {
    const { user } = useUser();
    const firestore = useFirestore();

    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users')) : null, [firestore]);
    const ridesQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'rides'), where('status', '==', 'completed')) : null, [firestore]);
    const foodOrdersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders'), where('status', '==', 'delivered')) : null, [firestore]);
    const activeRidesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', '==', 'in_progress')) : null, [firestore]);

    const { data: usersData } = useCollection(usersQuery);
    const { data: completedRidesData } = useCollection<Ride>(ridesQuery);
    const { data: deliveredOrdersData } = useCollection<Order>(foodOrdersQuery);
    const { data: activeRidesData } = useCollection(activeRidesQuery);

    const { totalRevenue, totalUsers, activeRides } = useMemo(() => {
        const rideRevenue = completedRidesData?.reduce((sum, ride) => sum + (ride.fare || 0), 0) || 0;
        const orderRevenue = deliveredOrdersData?.reduce((sum, order) => sum + (order.totalAmount || 0), 0) || 0;
        return {
            totalRevenue: rideRevenue + orderRevenue,
            totalUsers: usersData?.length || 0,
            activeRides: activeRidesData?.length || 0
        };
    }, [completedRidesData, deliveredOrdersData, usersData, activeRidesData]);

    const recentActivity = [
        { type: 'Ride #4092', user: 'Alex M.', amount: 45.00, status: 'Completed', icon: Receipt, statusColor: 'text-green-500', bgColor: 'bg-green-500/10' },
        { type: 'New User Signup', user: 'Sarah J.', amount: null, status: 'Verified', icon: UserPlus, statusColor: 'text-blue-500', bgColor: 'bg-blue-500/10' },
        { type: 'Payment Failed', user: 'Order #8821', amount: 12.50, status: 'Failed', icon: AlertTriangle, statusColor: 'text-primary', bgColor: 'bg-primary/10' },
        { type: 'Fleet Update', user: 'System', amount: null, status: 'High Demand', icon: Truck, statusColor: 'text-orange-500', bgColor: 'bg-orange-500/10' },
    ];

    return (
        <div className="w-full max-w-md mx-auto font-display bg-background-dark text-white">
            <header className="sticky top-0 z-50 flex items-center justify-between px-4 py-3 bg-background-dark/95 backdrop-blur-md border-b border-card-border shadow-sm">
                <div className="flex items-center gap-3">
                    <SidebarTrigger>
                        <Menu />
                    </SidebarTrigger>
                    <div className="flex flex-col">
                        <h1 className="text-xl font-extrabold tracking-tighter text-primary leading-none">EATALYFT</h1>
                        <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none mt-0.5">Admin</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative flex items-center justify-center size-9 rounded-full hover:bg-white/10 active:scale-95 transition-all text-white">
                        <Bell className="text-[22px]" />
                        <span className="absolute top-2 right-2.5 size-2 rounded-full bg-primary ring-2 ring-background-dark animate-pulse"></span>
                    </div>
                    <div className="size-9 rounded-full overflow-hidden border-2 border-card-border shadow-md">
                        <Avatar>
                            <AvatarImage src={user?.photoURL || ''} />
                            <AvatarFallback>{user?.displayName?.[0]}</AvatarFallback>
                        </Avatar>
                    </div>
                </div>
            </header>
            
            <main>
                <div className="px-5 pt-6 pb-2">
                    <div className="flex justify-between items-end mb-4">
                        <div>
                            <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wide mb-1">Overview</p>
                            <h2 className="text-2xl font-bold dark:text-white leading-tight">Dashboard</h2>
                        </div>
                         <div className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 shadow-sm">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                            </span>
                            <span>System Live</span>
                        </div>
                    </div>
                </div>

                <div className="flex gap-4 px-5 overflow-x-auto no-scrollbar pb-4 snap-x snap-mandatory scroll-pl-5">
                    <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20"><DollarSign /></div>
                            <Badge variant="secondary" className="bg-green-500/10 text-green-400 border-green-500/20 gap-1"><TrendingUp className="h-3 w-3"/>12.5%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Total Revenue</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">₣{totalRevenue.toLocaleString()}</p>
                        </div>
                    </div>
                     <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500 ring-1 ring-blue-500/20"><Users /></div>
                             <Badge variant="secondary" className="bg-green-500/10 text-green-400 border-green-500/20 gap-1"><TrendingUp className="h-3 w-3"/>5.2%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Active Users</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalUsers}</p>
                        </div>
                    </div>
                    <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 ring-1 ring-orange-500/20"><Car /></div>
                             <Badge variant="secondary" className="bg-destructive/10 text-destructive border-destructive/20 gap-1"><TrendingDown className="h-3 w-3"/>1.4%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Active Rides</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{activeRides}</p>
                        </div>
                    </div>
                 </div>

                 <div className="mt-4 px-5">
                    <Accordion type="single" collapsible defaultValue="analytics">
                        <AccordionItem value="analytics" className="bg-card-dark rounded-2xl border border-card-border overflow-hidden shadow-sm">
                            <AccordionTrigger className="p-4 hover:no-underline">
                                <div className="flex items-center justify-between w-full">
                                    <div>
                                        <h3 className="text-lg font-bold text-white">Analytics</h3>
                                        <p className="text-xs text-gray-400">Transaction Volume</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                             <AccordionContent className="px-4 pb-4">
                                <div className="relative w-full h-44">
                                    {/* Placeholder for chart */}
                                     <p className="text-center text-muted-foreground">Chart data disabled</p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </div>
                
                 <div className="mt-6 px-5">
                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wide mb-3">Quick Actions</h3>
                    <div className="grid grid-cols-2 gap-3">
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-primary/10 text-primary mb-2 group-hover:scale-110 transition-transform">
                                <UserX />
                            </div>
                            <span className="text-xs font-bold text-white">Suspend User</span>
                        </button>
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-primary/10 text-primary mb-2 group-hover:scale-110 transition-transform">
                                <Megaphone />
                            </div>
                            <span className="text-xs font-bold text-white">Push Alert</span>
                        </button>
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-primary/10 text-primary mb-2 group-hover:scale-110 transition-transform">
                                <Store />
                            </div>
                            <span className="text-xs font-bold text-white">Add Service</span>
                        </button>
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-primary/10 text-primary mb-2 group-hover:scale-110 transition-transform">
                                <FileText />
                            </div>
                            <span className="text-xs font-bold text-white">Export Report</span>
                        </button>
                    </div>
                </div>

                <div className="mt-8 px-5">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-white">Recent Activity</h3>
                        <button className="text-xs font-bold text-primary hover:text-primary/80 transition-colors">View All</button>
                    </div>
                    <div className="flex flex-col gap-3">
                       {recentActivity.map((activity, index) => (
                         <div key={index} className="relative overflow-hidden flex items-center justify-between p-3.5 rounded-xl bg-card-dark border border-card-border shadow-sm active:scale-[0.99] transition-transform">
                           <div className={cn("absolute left-0 top-0 bottom-0 w-1", activity.statusColor.replace('text-', 'bg-'))}></div>
                           <div className="flex items-center gap-3 pl-2">
                             <div className="size-10 rounded-full bg-[#3a2222] flex items-center justify-center text-white border border-white/5">
                               <activity.icon className="h-5 w-5" />
                             </div>
                             <div>
                               <p className="text-sm font-bold text-white">{activity.type}</p>
                               <p className="text-[10px] text-gray-400 font-medium mt-0.5">{activity.user}</p>
                             </div>
                           </div>
                           <div className="text-right">
                             {activity.amount && <p className="text-sm font-bold text-white">₣{activity.amount.toFixed(2)}</p>}
                              <Badge variant="outline" className={cn("mt-0.5", activity.bgColor, activity.statusColor, activity.statusColor.replace('text-', 'border-'))}>
                               {activity.status}
                             </Badge>
                           </div>
                         </div>
                       ))}
                    </div>
                </div>

                <div className="h-8"></div>
            </main>
        </div>
    );
};

    
