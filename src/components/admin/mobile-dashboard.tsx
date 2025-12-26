
'use client';

import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  CartesianGrid
} from 'recharts';
import {
  Bell,
  Search,
  SlidersHorizontal,
  DollarSign,
  TrendingUp,
  Users,
  Car,
  TrendingDown,
  Clock,
  ChevronDown,
  UserX,
  Megaphone,
  FileText,
  Package,
  Wrench,
  ShoppingCart,
  Truck,
  BedDouble,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useCollection, useFirestore, useMemoFirebase, setDocumentNonBlocking } from '@/firebase';
import { collection, collectionGroup, query, where, doc } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { SidebarTrigger } from '@/components/ui/sidebar';
import DispatchPanel from '@/components/admin/dispatch-panel';
import LoadingSpinner from '../loading-spinner';
import ActivityFeed from './activity-feed';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNow, format, subDays } from 'date-fns';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartConfig,
} from '@/components/ui/chart';
import Link from 'next/link';

type Ride = {
  id: string;
  fare: number;
  status: string;
  createdAt: { toDate: () => Date };
};

type Order = {
  id: string;
  totalAmount: number;
  status: string;
  orderDate: { toDate: () => Date };
};

type PendingPartner = {
    id: string;
    type: 'Driver' | 'Agent' | 'Vendor' | 'Handyman';
    name: string;
    createdAt?: { toDate: () => Date };
};

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

const MobileAdminDashboard = () => {
    const { user, isUserLoading: isAuthLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    // --- Data for Stats Cards ---
    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users')) : null, [firestore]);
    const completedRidesQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'rides'), where('status', '==', 'completed')) : null, [firestore]);
    const deliveredOrdersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders'), where('status', '==', 'delivered')) : null, [firestore]);
    const allOrdersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders')) : null, [firestore]);
    const activeRidesQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'rides'), where('status', 'in', ['requested', 'accepted', 'in_progress'])) : null, [firestore]);
    const vendorsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);
    const handymenQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'handymen')) : null, [firestore]);
    const hotelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'hotels')) : null, [firestore]);

    // --- Data for Pending Approvals ---
    const pendingDriversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers'), where('status', '==', 'pending_approval')) : null, [firestore]);
    const pendingAgentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents'), where('status', '==', 'pending_approval')) : null, [firestore]);
    const pendingVendorsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors'), where('status', '==', 'pending_approval')) : null, [firestore]);

    const { data: users, isLoading: areUsersLoading } = useCollection(usersQuery);
    const { data: completedRides, isLoading: areRidesLoading } = useCollection<Ride>(completedRidesQuery);
    const { data: deliveredOrders, isLoading: areDeliveredOrdersLoading } = useCollection<Order>(deliveredOrdersQuery);
    const { data: allOrders, isLoading: areAllOrdersLoading } = useCollection(allOrdersQuery);
    const { data: activeRides, isLoading: areActiveRidesLoading } = useCollection<Ride>(activeRidesQuery);
    const { data: vendors, isLoading: areVendorsLoading } = useCollection(vendorsQuery);
    const { data: agents, isLoading: areAgentsLoading } = useCollection(agentsQuery);
    const { data: handymen, isLoading: areHandymenLoading } = useCollection(handymenQuery);
    const { data: hotels, isLoading: areHotelsLoading } = useCollection(hotelsQuery);

    const { data: pendingDrivers, isLoading: driversPendingLoading } = useCollection(pendingDriversQuery);
    const { data: pendingAgents, isLoading: agentsPendingLoading } = useCollection(pendingAgentsQuery);
    const { data: pendingVendors, isLoading: vendorsPendingLoading } = useCollection(pendingVendorsQuery);

    const { totalRevenue, totalUsers, totalActiveRides, totalVendors, totalOrders, totalAgents, totalHandymen, totalHotels } = useMemo(() => {
        const rideRevenue = completedRides?.reduce((sum, ride) => sum + (ride.fare || 0), 0) || 0;
        const orderRevenue = deliveredOrders?.reduce((sum, order) => sum + (order.totalAmount || 0), 0) || 0;
        const ordersCount = allOrders?.filter(o => o.id !== '_init').length || 0;
        return {
            totalRevenue: rideRevenue + orderRevenue,
            totalUsers: users?.length || 0,
            totalActiveRides: activeRides?.length || 0,
            totalOrders: ordersCount,
            totalVendors: vendors?.filter(v => v.id !== '_init').length || 0,
            totalAgents: agents?.filter(a => a.id !== '_init').length || 0,
            totalHandymen: handymen?.filter(h => h.id !== '_init').length || 0,
            totalHotels: hotels?.length || 0,
        };
    }, [completedRides, deliveredOrders, allOrders, users, activeRides, vendors, agents, handymen, hotels]);
    
     const analyticsChartData = useMemo(() => {
        const combinedTransactions = [
            ...(completedRides || []).map(r => ({ date: r.createdAt?.toDate(), amount: r.fare })),
            ...(deliveredOrders || []).map(o => ({ date: o.orderDate?.toDate(), amount: o.totalAmount })),
        ].filter(t => t.date);

        const salesByDay: { [key: string]: number } = {};
        const now = new Date();
        const daysToShow = 7;

        combinedTransactions.forEach(tx => {
            if (tx.date >= subDays(now, daysToShow - 1)) {
                const day = format(tx.date, 'eee'); // M, T, W...
                salesByDay[day] = (salesByDay[day] || 0) + tx.amount;
            }
        });
        
        return Array.from({ length: 7 }, (_, i) => {
            const date = subDays(now, 6 - i);
            const day = format(date, 'eee');
            return { day, sales: salesByDay[day] || 0 };
        });

    }, [completedRides, deliveredOrders]);

    const pendingApprovals: PendingPartner[] = useMemo(() => {
        const drivers = pendingDrivers?.map(d => ({ id: d.id, type: 'Driver' as const, name: `${d.firstName} ${d.lastName}`, createdAt: d.createdAt })) || [];
        const agents = pendingAgents?.map(a => ({ id: a.id, type: 'Agent' as const, name: `${a.firstName} ${a.lastName}`, createdAt: a.createdAt })) || [];
        const vendors = pendingVendors?.map(v => ({ id: v.id, type: 'Vendor' as const, name: v.name, createdAt: v.createdAt })) || [];
        return [...drivers, ...agents, ...vendors].sort((a,b) => (b.createdAt?.toDate()?.getTime() || 0) - (a.createdAt?.toDate()?.getTime() || 0));
    }, [pendingDrivers, pendingAgents, pendingVendors]);

    const handleApprove = (partner: PendingPartner) => {
        if (!firestore) return;
        
        let collectionName: 'drivers' | 'agents' | 'vendors' | 'handymen' | undefined;
        let newStatus: string;

        switch(partner.type) {
            case 'Driver':
                collectionName = 'drivers';
                newStatus = 'offline';
                break;
            case 'Agent':
                collectionName = 'agents';
                newStatus = 'offline';
                break;
            case 'Vendor':
                collectionName = 'vendors';
                newStatus = 'active'; 
                break;
            case 'Handyman':
                collectionName = 'handymen';
                newStatus = 'available';
                break;
            default:
                toast({
                    title: 'Error',
                    description: `Unknown partner type: ${partner.type}`,
                    variant: 'destructive',
                });
                return;
        }

        if (!collectionName) return;
        const partnerRef = doc(firestore, collectionName, partner.id);
        setDocumentNonBlocking(partnerRef, { status: newStatus, isVerified: true }, { merge: true });
        
        toast({
            title: `${partner.type} Approved!`,
            description: `${partner.name} is now a verified partner.`,
        });
    };
    
    const isLoading = isAuthLoading || areUsersLoading || areRidesLoading || areActiveRidesLoading || driversPendingLoading || agentsPendingLoading || vendorsPendingLoading || areVendorsLoading || areAgentsLoading || areHandymenLoading || areHotelsLoading || areDeliveredOrdersLoading || areAllOrdersLoading;

    if (isLoading) {
        return <LoadingSpinner />;
    }
    
    return (
        <div className="w-full max-w-md mx-auto font-display bg-background">
            <header className="sticky top-0 z-50 flex items-center justify-between px-4 py-3 bg-background/95 backdrop-blur-md border-b border-card-border shadow-sm">
                <div className="flex items-center gap-3">
                    <SidebarTrigger />
                    <div className="flex flex-col">
                        <h1 className="text-xl font-extrabold tracking-tighter text-primary leading-none">EATALYFT</h1>
                        <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none mt-0.5">Admin</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/notifications" className="relative flex items-center justify-center size-9 rounded-full hover:bg-white/10 active:scale-95 transition-all text-white">
                        <Bell className="text-[22px]" />
                        <span className="absolute top-2 right-2.5 size-2 rounded-full bg-primary ring-2 ring-background animate-pulse"></span>
                    </Link>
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
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-1">Overview</p>
                            <h2 className="text-2xl font-bold text-white leading-tight">Dashboard</h2>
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

                <div className="px-5 mb-6">
                    <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <Search className="text-gray-400 group-focus-within:text-primary transition-colors text-[20px]" />
                        </div>
                        <Input className="block w-full pl-10 pr-4 py-3.5 bg-card-dark border-2 border-card-border rounded-xl text-sm font-medium text-white placeholder-gray-400 focus:outline-none focus:border-primary/50 focus:ring-0 shadow-sm transition-all" placeholder="Search users, rides, or services..." type="text" />
                         <div className="absolute inset-y-0 right-0 pr-2 flex items-center">
                            <button className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
                                <SlidersHorizontal className="text-[20px]" />
                            </button>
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
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalUsers.toLocaleString()}</p>
                        </div>
                    </div>
                    <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-red-500/10 text-red-500 ring-1 ring-red-500/20"><ShoppingCart /></div>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Total Orders</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalOrders.toLocaleString()}</p>
                        </div>
                    </div>
                     <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 ring-1 ring-orange-500/20"><Car /></div>
                             <Badge variant="secondary" className="bg-destructive/10 text-destructive border-destructive/20 gap-1"><TrendingDown className="h-3 w-3"/>1.4%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Active Rides</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalActiveRides.toLocaleString()}</p>
                        </div>
                    </div>
                    <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500 ring-1 ring-purple-500/20"><Package /></div>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Total Vendors</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalVendors.toLocaleString()}</p>
                        </div>
                    </div>
                     <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-yellow-500/10 text-yellow-500 ring-1 ring-yellow-500/20"><Wrench /></div>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Handymen</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalHandymen.toLocaleString()}</p>
                        </div>
                    </div>
                     <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 ring-1 ring-indigo-500/20"><BedDouble /></div>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Hotels</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalHotels.toLocaleString()}</p>
                        </div>
                    </div>
                </div>

                 <div className="mt-4 px-5">
                    <Card className="bg-card-dark rounded-2xl border-card-border shadow-sm">
                        <CardHeader>
                            <CardTitle>Analytics (Daily)</CardTitle>
                        </CardHeader>
                        <CardContent className="h-[200px] p-0 pr-4">
                            <ChartContainer config={chartConfig} className="w-full h-full">
                                <AreaChart
                                    data={analyticsChartData}
                                    margin={{ top: 5, right: 0, left: 0, bottom: 0 }}
                                >
                                    <defs>
                                        <linearGradient id="fillSalesMobile" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.1}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-card-border" />
                                    <XAxis
                                        dataKey="day"
                                        tickLine={false}
                                        axisLine={false}
                                        tickMargin={8}
                                        tickFormatter={(value) => value.charAt(0)}
                                        className="text-xs fill-gray-400"
                                    />
                                    <ChartTooltip
                                        cursor={false}
                                        content={<ChartTooltipContent indicator="dot" formatter={(value) => `₣${(Number(value) / 1000).toFixed(1)}k`} className="bg-black/80 backdrop-blur-sm" />}
                                    />
                                    <Area dataKey="sales" type="monotone" fill="url(#fillSalesMobile)" stroke="hsl(var(--primary))" strokeWidth={2} />
                                </AreaChart>
                            </ChartContainer>
                        </CardContent>
                    </Card>
                </div>

                <div className="mt-6 px-5">
                    <Card className="bg-card-dark rounded-2xl border-card-border shadow-sm">
                        <CardHeader>
                            <CardTitle>Live Dispatch Panel</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <DispatchPanel />
                        </CardContent>
                    </Card>
                </div>

                <div className="mt-6 px-5">
                     <details className="group bg-card-dark rounded-2xl border border-card-border overflow-hidden shadow-sm" open={pendingApprovals.length > 0}>
                        <summary className="flex items-center justify-between p-4 cursor-pointer active:bg-white/5 transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center justify-center size-8 rounded-full bg-orange-500/10 text-orange-500"><Clock/></div>
                                <span className="font-bold text-sm text-white">Pending Approvals ({pendingApprovals.length})</span>
                            </div>
                            <ChevronDown className="text-gray-400 group-open:rotate-180 transition-transform" />
                        </summary>
                         <div className="border-t border-card-border">
                             {pendingApprovals.length > 0 ? (
                                <div className="overflow-x-auto no-scrollbar">
                                <table className="w-full text-left text-sm whitespace-nowrap">
                                        <thead className="bg-black/20 text-xs font-semibold text-gray-400 uppercase tracking-wide">
                                            <tr>
                                                <th className="px-4 py-3">Partner</th>
                                                <th className="px-4 py-3">Type</th>
                                                <th className="px-4 py-3 text-right">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-card-border">
                                            {pendingApprovals.map(item => (
                                                <tr key={item.id}>
                                                    <td className="px-4 py-3 font-medium text-white">{item.name}</td>
                                                    <td className="px-4 py-3 text-gray-500">{item.type}</td>
                                                    <td className="px-4 py-3 text-right">
                                                        <Button size="sm" variant="secondary" onClick={() => handleApprove(item)}>Approve</Button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                             ) : (
                                <p className="text-center text-gray-500 p-6">No pending approvals.</p>
                             )}
                        </div>
                    </details>
                </div>
                
                 <div className="mt-6 px-5">
                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wide mb-3">Quick Actions</h3>
                    <div className="grid grid-cols-2 gap-3">
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-red-500/10 text-primary mb-2 group-hover:scale-110 transition-transform"><UserX /></div>
                            <span className="text-xs font-bold text-white">Suspend User</span>
                        </button>
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-red-500/10 text-primary mb-2 group-hover:scale-110 transition-transform"><Megaphone /></div>
                            <span className="text-xs font-bold text-white">Push Alert</span>
                        </button>
                        <button className="flex flex-col items-center justify-center p-4 rounded-xl bg-card-dark border border-card-border hover:border-primary/50 active:bg-white/5 transition-all group shadow-sm">
                            <div className="p-3 rounded-full bg-red-500/10 text-primary mb-2 group-hover:scale-110 transition-transform"><FileText /></div>
                            <span className="text-xs font-bold text-white">Export Report</span>
                        </button>
                    </div>
                </div>

                <div className="mt-8 px-5">
                   <ActivityFeed />
                </div>
                <div className="h-8"></div>
            </main>
        </div>
    );
};

export default MobileAdminDashboard;


    
