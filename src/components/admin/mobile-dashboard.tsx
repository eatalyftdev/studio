
'use client';

import React from 'react';
import { AreaChart, Area, XAxis, CartesianGrid } from 'recharts';
import {
  Bell,
  Search,
  SlidersHorizontal,
  DollarSign,
  TrendingUp,
  Users,
  Car,
  TrendingDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser } from '@/firebase';
import { Badge } from '@/components/ui/badge';
import { SidebarTrigger } from '@/components/ui/sidebar';

const chartData = [
  { day: 'Mon', sales: 4000 },
  { day: 'Tue', sales: 3000 },
  { day: 'Wed', sales: 2000 },
  { day: 'Thu', sales: 2780 },
  { day: 'Fri', sales: 1890 },
  { day: 'Sat', sales: 2390 },
  { day: 'Sun', sales: 3490 },
];

export default function MobileAdminDashboard() {
    const { user } = useUser();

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
                    <div className="relative flex items-center justify-center size-9 rounded-full hover:bg-white/10 active:scale-95 transition-all text-white">
                        <Bell className="text-[22px]" />
                        <span className="absolute top-2 right-2.5 size-2 rounded-full bg-primary ring-2 ring-background"></span>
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
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">₣4,523</p>
                        </div>
                    </div>
                     <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500 ring-1 ring-blue-500/20"><Users /></div>
                             <Badge variant="secondary" className="bg-green-500/10 text-green-400 border-green-500/20 gap-1"><TrendingUp className="h-3 w-3"/>5.2%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Total Users</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">1,204</p>
                        </div>
                    </div>
                    <div className="snap-center min-w-[240px] bg-gradient-to-br from-card-dark to-[#251616] p-5 rounded-2xl border border-card-border shadow-sm flex flex-col justify-between h-[140px] shrink-0">
                        <div className="flex justify-between items-start">
                            <div className="p-2 rounded-xl bg-destructive/10 text-destructive ring-1 ring-destructive/20"><Car /></div>
                             <Badge variant="secondary" className="bg-destructive/10 text-destructive border-destructive/20 gap-1"><TrendingDown className="h-3 w-3"/>2.1%</Badge>
                        </div>
                        <div>
                            <span className="text-sm font-medium text-gray-400">Active Rides</span>
                            <p className="text-3xl font-extrabold tracking-tight text-white mt-1">86</p>
                        </div>
                    </div>
                 </div>

                 <div className="mt-4 px-5">
                    <Card className="bg-card-dark rounded-2xl border-card-border shadow-sm">
                        <CardHeader>
                            <CardTitle>Analytics</CardTitle>
                        </CardHeader>
                        <CardContent className="h-[200px] w-full p-0 pr-4">
                            <AreaChart data={chartData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#f20d0d" stopOpacity={0.4} />
                                        <stop offset="100%" stopColor="#f20d0d" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <XAxis dataKey="day" hide />
                                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-card-border" />
                                <Area type="monotone" dataKey="sales" stroke="#f20d0d" fill="url(#chartGradient)" strokeWidth={3} />
                            </AreaChart>
                        </CardContent>
                    </Card>
                </div>
            </main>
        </div>
    );
};
