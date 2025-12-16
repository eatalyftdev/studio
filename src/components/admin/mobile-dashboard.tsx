
'use client';

import React, { useMemo } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, collectionGroup, query, where } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { SidebarTrigger } from '@/components/ui/sidebar';
import DispatchPanel from '@/components/admin/dispatch-panel';
import LoadingSpinner from '../loading-spinner';

type Ride = {
  id: string;
  fare: number;
  status: string;
};


const MobileAdminDashboard = () => {
    const { user, isUserLoading: isAuthLoading } = useUser();
    const firestore = useFirestore();

    const usersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'users'));
    }, [firestore]);

    const completedRidesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'rides'), where('status', '==', 'completed'));
    }, [firestore]);

    const activeRidesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'rides'), where('status', 'in', ['requested', 'accepted', 'in_progress']));
    }, [firestore]);

    const { data: users, isLoading: areUsersLoading } = useCollection(usersQuery);
    const { data: completedRides, isLoading: areRidesLoading } = useCollection<Ride>(completedRidesQuery);
    const { data: activeRides, isLoading: areActiveRidesLoading } = useCollection<Ride>(activeRidesQuery);

    const { totalRevenue, totalUsers, totalActiveRides } = useMemo(() => {
        const revenue = completedRides?.reduce((sum, ride) => sum + (ride.fare || 0), 0) || 0;
        return {
            totalRevenue: revenue,
            totalUsers: users?.length || 0,
            totalActiveRides: activeRides?.length || 0,
        };
    }, [completedRides, users, activeRides]);

    const isLoading = isAuthLoading || areUsersLoading || areRidesLoading || areActiveRidesLoading;

    if (isLoading) {
        return <LoadingSpinner />;
    }

    const pendingApprovals = [
        { name: 'D. Johnson', type: 'License Renewal', time: '2h ago' },
        { name: 'M. Kova', type: 'Vehicle Insp.', time: '5h ago' },
        { name: 'A. Smith', type: 'Profile Edit', time: '1d ago' },
    ];

    const recentActivity = [
        { type: 'Ride', icon: Car, id: '#4092', user: 'Alex M.', amount: '₣4500', status: 'Completed', statusColor: 'bg-green-500', time: '2 mins ago' },
        { type: 'New User', icon: Users, id: 'Sarah J.', user: 'Basic', amount: 'Verified', statusColor: 'bg-blue-500', time: '15 mins ago' },
        { type: 'Payment', icon: DollarSign, id: 'Order #8821', user: 'Failed', amount: '₣1250', statusColor: 'bg-red-500', time: '42 mins ago' },
        { type: 'Fleet', icon: Car, id: 'Zone B', user: 'System', amount: 'High Demand', statusColor: 'bg-orange-500', time: '1 hr ago' },
    ];
    
    return (
        <div className="w-full max-w-md mx-auto font-display bg-background">
            <header className="sticky top-0 z-50 flex items-center justify-between px-4 py-3 bg-background/95 backdrop-blur-md border-b border-card-border shadow-sm">
                <div className="flex items-center gap-3">
                    <SidebarTrigger className="text-white flex items-center justify-center rounded-full p-2 hover:bg-white/10 active:scale-95 transition-all"/>
                    <div className="flex flex-col">
                        <h1 className="text-xl font-extrabold tracking-tighter text-primary leading-none">EATALYFT</h1>
                        <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none mt-0.5">Admin</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <button className="relative flex items-center justify-center size-9 rounded-full hover:bg-white/10 active:scale-95 transition-all text-white">
                        <Bell className="text-[22px]" />
                        <span className="absolute top-2 right-2.5 size-2 rounded-full bg-primary ring-2 ring-background animate-pulse"></span>
                    </button>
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
                            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 ring-1 ring-orange-500/20"><Car /></div>
                             <Badge variant="secondary" className="bg-destructive/10 text-destructive border-destructive/20 gap-1"><TrendingDown className="h-3 w-3"/>1.4%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Active Rides</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">{totalActiveRides.toLocaleString()}</p>
                        </div>
                    </div>
                </div>

                <div className="mt-4 px-5">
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
                     <details className="group bg-card-dark rounded-2xl border border-card-border overflow-hidden shadow-sm">
                        <summary className="flex items-center justify-between p-4 cursor-pointer active:bg-white/5 transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center justify-center size-8 rounded-full bg-orange-500/10 text-orange-500"><Clock/></div>
                                <span className="font-bold text-sm text-white">Pending Approvals ({pendingApprovals.length})</span>
                            </div>
                            <ChevronDown className="text-gray-400 group-open:rotate-180 transition-transform" />
                        </summary>
                         <div className="border-t border-card-border">
                            <div className="overflow-x-auto no-scrollbar">
                               <table className="w-full text-left text-sm whitespace-nowrap">
                                    <thead className="bg-black/20 text-xs font-semibold text-gray-400 uppercase tracking-wide">
                                        <tr>
                                            <th className="px-4 py-3">Driver</th>
                                            <th className="px-4 py-3">Type</th>
                                            <th className="px-4 py-3 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-card-border">
                                        {pendingApprovals.map(item => (
                                            <tr key={item.name}>
                                                <td className="px-4 py-3 font-medium text-white">{item.name}</td>
                                                <td className="px-4 py-3 text-gray-500">{item.type}</td>
                                                <td className="px-4 py-3 text-right">
                                                    <button className="text-primary font-bold text-xs bg-primary/10 px-3 py-1.5 rounded-full">Review</button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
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
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-white">Recent Activity</h3>
                        <button className="text-xs font-bold text-primary hover:text-primary/80 transition-colors">View All</button>
                    </div>
                    <div className="flex flex-col gap-3">
                        {recentActivity.map((activity, i) => (
                             <div key={i} className="relative overflow-hidden flex items-center justify-between p-3.5 rounded-xl bg-card-dark border border-card-border shadow-sm active:scale-[0.99] transition-transform">
                                <div className={`absolute left-0 top-0 bottom-0 w-1 ${activity.statusColor}`}></div>
                                <div className="flex items-center gap-3 pl-2">
                                    <div className="size-10 rounded-full bg-[#3a2222] flex items-center justify-center text-white border border-white/5">
                                        <activity.icon className="text-lg" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-white">{activity.type} {activity.id}</p>
                                        <p className="text-[10px] text-gray-400 font-medium mt-0.5">{activity.time} • {activity.user}</p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-bold text-white">{activity.amount}</p>
                                    <Badge variant="default" className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 mt-0.5 ${activity.statusColor} text-white`}>{activity.status}</Badge>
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

export default MobileAdminDashboard;

    