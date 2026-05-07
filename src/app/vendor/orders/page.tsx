'use client';

/**
 * @fileOverview Universal Vendor Mission Control.
 * Re-engineered to use the Railway Food Processing API for manifest retrieval.
 * Synchronized with the EataSync matching grid and RTDB presence.
 */

import { apiClient } from '@/lib/api-client';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useUser, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { getDatabase, ref, onChildAdded, off, remove } from 'firebase/database';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { 
    User, 
    MoreVertical, 
    Bell, 
    BellRing, 
    CheckCircle, 
    Package, 
    Truck, 
    Clock, 
    Activity, 
    Receipt, 
    ArrowRight, 
    Volume2, 
    VolumeX,
    Search,
    X,
    Filter,
    PackageCheck,
    PackageX,
    ChevronRight,
    MapPin,
    ShieldCheck,
    RefreshCw
} from 'lucide-react';
import { 
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { playNotificationSound } from '@/lib/sound';
import { format } from 'date-fns';
import Link from 'next/link';
import { Input } from '@/components/ui/input';

type Order = {
  id: string;
  userId: string;
  vendorId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  items?: { name: string; quantity: number }[];
  customerName?: string;
  orderDate: any;
};

const OrderCard = ({ order, onStatusChange }: { order: Order, onStatusChange: (orderId: string, status: Order['status']) => void }) => {
    const firestore = useFirestore();
    const [customerName, setCustomerName] = useState(order.customerName || 'Customer');

    useEffect(() => {
        if (!firestore || !order.userId || order.customerName) return;

        const fetchUserName = async () => {
            const userRef = doc(firestore, 'users', order.userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setCustomerName(userData.firstName || 'Customer');
            }
        };

        fetchUserName();
    }, [firestore, order.userId, order.customerName]);
    
    const nextStatusMap: Record<string, Order['status']> = {
        pending: 'preparing',
        preparing: 'ready',
        ready: 'out_for_delivery',
    };

    const nextActionText: Record<string, string> = {
        pending: 'ACCEPT ORDER',
        preparing: 'MARK READY',
        ready: 'DISPATCH',
    }

    const nextStatus = nextStatusMap[order.status];
    const actionText = nextActionText[order.status];
    
    const statusConfig: Record<string, { color: string; icon: any; pulse?: boolean }> = {
        pending: { color: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20', icon: Clock, pulse: true },
        preparing: { color: 'bg-blue-500/10 text-blue-500 border-blue-500/20', icon: BellRing, pulse: true },
        ready: { color: 'bg-purple-500/10 text-purple-500 border-purple-500/20', icon: CheckCircle },
        out_for_delivery: { color: 'bg-orange-500/10 text-orange-500 border-orange-500/20', icon: Truck },
        delivered: { color: 'bg-green-500/10 text-green-500 border-green-500/20', icon: PackageCheck },
        cancelled: { color: 'bg-destructive/10 text-destructive border-destructive/20', icon: PackageX },
    }

    const StatusIcon = statusConfig[order.status]?.icon || Clock;
    
    const dateVal = useMemo(() => {
        if (!order.orderDate) return new Date();
        if (order.orderDate.toDate) return order.orderDate.toDate();
        if (order.orderDate.seconds) return new Date(order.orderDate.seconds * 1000);
        return new Date(order.orderDate);
    }, [order.orderDate]);

    const isArchived = order.status === 'delivered' || order.status === 'cancelled';

    return (
        <Card className={cn(
            "overflow-hidden border-border/50 hover:border-primary/30 transition-all duration-700 bg-card rounded-[2.5rem] shadow-sm group",
            isArchived && "opacity-80 grayscale-[0.2]"
        )}>
            <CardHeader className="pb-4 border-b border-border/10 bg-secondary/30 relative">
                <div className="flex justify-between items-start">
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest">ID: #{order.id.substring(0, 8).toUpperCase()}</span>
                            <div className={cn("px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 border", statusConfig[order.status]?.color)}>
                                {statusConfig[order.status]?.pulse && <span className="size-1 rounded-full bg-current animate-pulse"></span>}
                                <StatusIcon size={10} />
                                {order.status.replace('_', ' ')}
                            </div>
                        </div>
                        <CardTitle className="text-xl flex items-center gap-2 font-black uppercase tracking-tighter text-foreground group-hover:text-primary transition-colors">
                            <User className="size-5 text-primary shrink-0"/> {customerName}
                        </CardTitle>
                    </div>
                    <div className="text-right">
                        <p className="text-primary font-black text-2xl tracking-tighter leading-none">₣{order.totalAmount.toLocaleString()}</p>
                        <p className="text-[9px] text-muted-foreground font-black uppercase tracking-[0.2em] mt-1 opacity-60">Settlement</p>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex-1 space-y-4">
                    <div className="bg-secondary/20 rounded-2xl p-4 border border-border/50 group-hover:bg-secondary/40 transition-colors shadow-inner">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Order Contents</p>
                        <div className="space-y-2">
                            {order.items?.map((item, i) => (
                                <div key={i} className="flex justify-between items-center text-sm font-bold text-foreground">
                                    <span>{item.quantity}x {item.name}</span>
                                    <span className="text-[10px] text-muted-foreground uppercase opacity-40">Unit Verified</span>
                                </div>
                            )) || <p className="text-xs font-medium text-muted-foreground">Standard Culinary Hub Service</p>}
                        </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest flex items-center gap-2 opacity-60">
                        <Clock size={12} className="text-primary" />
                        Placed {format(dateVal, 'p')} • {format(dateVal, 'MMM d, yyyy')}
                    </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    {!isArchived && nextStatus && actionText && (
                        <Button className="h-14 px-8 font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 gap-2 group transition-all active:scale-[0.98] relative overflow-hidden" onClick={() => onStatusChange(order.id, nextStatus)}>
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <span className="relative z-10">{actionText}</span>
                            <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform relative z-10" />
                        </Button>
                    )}
                    
                    {isArchived ? (
                        <Button variant="outline" className="h-14 px-6 rounded-2xl border-border/50 font-black uppercase tracking-widest text-[9px] hover:bg-secondary transition-all" asChild>
                            <Link href={`/history/food/${order.id}`}>
                                <Receipt size={14} className="mr-2" />
                                Audit Invoice
                            </Link>
                        </Button>
                    ) : (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="outline" className="h-14 w-14 rounded-2xl border-border/50 hover:bg-secondary transition-all">
                                    <MoreVertical size={20} />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 rounded-[1.5rem] p-2 shadow-2xl border-border/50">
                                <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'preparing')} className="gap-3 py-3 rounded-xl cursor-pointer">
                                    <BellRing size={16} className="text-blue-500" />
                                    <span className="font-bold text-xs uppercase tracking-widest">Set Preparing</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'ready')} className="gap-3 py-3 rounded-xl cursor-pointer">
                                    <CheckCircle size={16} className="text-purple-500" />
                                    <span className="font-bold text-xs uppercase tracking-widest">Set Ready</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'out_for_delivery')} className="gap-3 py-3 rounded-xl cursor-pointer">
                                    <Truck size={16} className="text-orange-500" />
                                    <span className="font-bold text-xs uppercase tracking-widest text-primary">Dispatch Pilot</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'delivered')} className="gap-3 py-3 rounded-xl cursor-pointer text-green-500">
                                    <PackageCheck size={16} />
                                    <span className="font-black text-xs uppercase tracking-widest">Mark Delivered</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'cancelled')} className="gap-3 py-3 rounded-xl cursor-pointer text-destructive">
                                    <X size={16} />
                                    <span className="font-black text-xs uppercase tracking-widest">Abort Order</span>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </CardContent>
        </Card>
    );
};

export default function VendorOrdersPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const firebaseApp = useFirebaseApp();
    const router = useRouter();
    const { toast } = useToast();
    
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    useEffect(() => {
        if (!isUserLoading && !user) {
            router.push('/vendor/login');
        }
    }, [user, isUserLoading, router]);

    const fetchOrders = useCallback(async (manual = false) => {
        if (!user) return;
        if (manual) setIsRefreshing(true);
        else setIsLoading(true);

        try {
            const response = await apiClient(`/api/services/food/fetch?vendorId=${user.uid}`);
            const result = await response.json();
            
            if (response.ok) {
                setOrders(result.orders || []);
                if (manual) toast({ title: "Manifest Synchronized", description: "Kitchen node updated from processing API." });
            } else {
                throw new Error((result as { error?: string }).error || "API Handshake failed.");
            }
        } catch (error) {
            console.error("Fetch Error:", error);
            toast({ variant: 'destructive', title: "Fetch Failure", description: (error as Error).message });
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user, toast]);

    useEffect(() => {
        if (user) fetchOrders();
    }, [user, fetchOrders]);

    const pendingOrdersCount = useMemo(() => {
        return orders.filter(o => o.status === 'pending').length || 0;
    }, [orders]);

    useEffect(() => {
        if (pendingOrdersCount > 0 && !isMuted) {
            const interval = setInterval(() => {
                playNotificationSound();
            }, 5000);
            return () => clearInterval(interval);
        }
    }, [pendingOrdersCount, isMuted]);

    useEffect(() => {
        if (!user || !firebaseApp) return;

        const rtdb = getDatabase(firebaseApp);
        const pendingOrdersRef = ref(rtdb, `pending_orders/${user.uid}`);

        const listener = onChildAdded(pendingOrdersRef, (snapshot) => {
            const newOrder = snapshot.val();
            toast({
                title: "🔔 NEW MISSION ALERT",
                description: `Received a new order for ₣${newOrder.totalAmount?.toLocaleString()}.`,
            });
            playNotificationSound();
            fetchOrders(); 
        });

        return () => off(pendingOrdersRef, 'child_added', listener);
    }, [user, firebaseApp, toast, fetchOrders]);

     const { activeOrders, pastOrders } = useMemo(() => {
        const active = ['pending', 'preparing', 'ready', 'out_for_delivery'];
        const validOrders = orders.filter(o => o.id !== '_init');
        
        const filteredBySearch = validOrders.filter(order => {
            const q = searchQuery.toLowerCase();
            const idMatch = (order.id || '').toLowerCase().includes(q);
            const statusMatch = (order.status || '').toLowerCase().includes(q);
            const itemMatch = order.items?.some(i => (i.name || '').toLowerCase().includes(q));
            return idMatch || statusMatch || itemMatch;
        });

        return {
            activeOrders: filteredBySearch.filter(o => active.includes(o.status)),
            pastOrders: filteredBySearch.filter(o => !active.includes(o.status)),
        };
    }, [orders, searchQuery]);

    const handleStatusChange = async (orderId: string, status: Order['status']) => {
        if (!user || !firestore || !firebaseApp) return;
        const orderRef = doc(firestore, 'food_orders', orderId);
        
        try {
            // IF DISPATCHING: Trigger actual assignment protocol instead of just setting a ghost status
            if (status === 'out_for_delivery') {
                const token = await user.getIdToken();
                const response = await apiClient('/api/services/assign', {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ serviceId: orderId, type: 'food' })
                });
                
                const result = await response.json();
                if (!response.ok) throw new Error(result.message || 'No agents available on the grid.');
                
                toast({ title: "Authority Dispatched", description: "A logistics agent has been assigned to this order." });
                fetchOrders(); // Refresh to see the new status and agent
                return;
            }

            updateDocumentNonBlocking(orderRef, { status });
            
            // UI optimistic update
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));

            if (status !== 'pending') {
                const rtdb = getDatabase(firebaseApp);
                await remove(ref(rtdb, `pending_orders/${user.uid}/${orderId}`));
            }
            
            toast({ title: "Status Synchronized", description: `Manifest state updated to ${status}.` });
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        }
    };

    if (isUserLoading || isLoading || !user) return <LoadingSpinner />;

    return (
        <div className={cn("flex-1 flex flex-col animate-in fade-in duration-700 min-h-screen", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-6 md:py-8 space-y-6">
                <div className="max-w-7xl mx-auto w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-lg shadow-primary/5 border border-primary/20">
                            <Activity size={28} className={cn(pendingOrdersCount > 0 && "animate-pulse")} />
                        </div>
                        <div>
                            <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground leading-none">Mission Control</h2>
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-2">Railway Processing API Sync</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                        <div className="relative group flex-1 sm:w-80">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input 
                                className="h-14 pl-12 pr-12 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all" 
                                placeholder="Search Mission ID or Items..." 
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                                    <X size={18} />
                                </button>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <Button 
                                variant="outline" 
                                size="icon" 
                                onClick={() => fetchOrders(true)}
                                disabled={isRefreshing}
                                className="rounded-2xl border-border/50 h-14 w-14 bg-secondary/50 hover:bg-secondary transition-all"
                            >
                                <RefreshCw size={24} className={cn(isRefreshing && "animate-spin")} />
                            </Button>
                            <Button 
                                variant="outline" 
                                size="icon" 
                                onClick={() => setIsMuted(!isMuted)}
                                className={cn(
                                    "rounded-2xl border-border/50 h-14 w-14 shrink-0 transition-all",
                                    pendingOrdersCount > 0 && !isMuted ? "bg-primary text-white border-primary animate-bounce shadow-xl shadow-primary/30" : "bg-secondary/50"
                                )}
                            >
                                {isMuted ? <VolumeX size={24}/> : <Volume2 size={24} />}
                            </Button>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
                <Tabs defaultValue="active" className="w-full">
                    <div className="flex items-center justify-between mb-8 px-1">
                        <TabsList className="bg-secondary/30 h-14 p-1.5 rounded-[1.5rem] border border-border/50 w-full sm:w-auto inline-flex gap-1">
                            <TabsTrigger value="active" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-8 data-[state=active]:shadow-lg h-full transition-all">
                                Active Hub ({activeOrders.length})
                            </TabsTrigger>
                            <TabsTrigger value="history" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-8 data-[state=active]:shadow-lg h-full transition-all">
                                Archive Log ({pastOrders.length})
                            </TabsTrigger>
                        </TabsList>
                        <Badge variant="outline" className="hidden sm:flex h-10 px-5 rounded-xl font-black text-[9px] bg-green-500/5 border-green-500/20 text-green-500 uppercase tracking-[0.2em] animate-pulse shadow-sm">
                            <ShieldCheck size={14} className="mr-2" /> Terminal Active
                        </Badge>
                    </div>

                    <TabsContent value="active" className="m-0 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {activeOrders.length > 0 ? (
                            activeOrders.map(order => <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />)
                        ) : (
                            <div className="flex flex-col items-center justify-center p-20 py-32 border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 opacity-40 grayscale group hover:opacity-100 transition-all duration-700">
                                <div className="relative mb-8">
                                    <Clock size={64} className="text-muted-foreground relative z-10" />
                                    <div className="absolute inset-0 bg-primary/10 blur-3xl rounded-full"></div>
                                </div>
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Kitchen Passive</h3>
                                <p className="mt-3 text-xs font-bold text-muted-foreground uppercase tracking-widest text-center max-w-[280px] leading-relaxed">
                                    {searchQuery ? "No active missions match your search query." : "Scanning the grid for incoming culinary missions..."}
                                </p>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="history" className="m-0 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {pastOrders.length > 0 ? (
                            <div className="grid gap-6">
                                {pastOrders.map(order => <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />)}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center p-20 py-32 border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 opacity-40 grayscale group hover:opacity-100 transition-all duration-700">
                                <div className="relative mb-8">
                                    <Receipt size={64} className="text-muted-foreground relative z-10" />
                                    <div className="absolute inset-0 bg-primary/10 blur-3xl rounded-full"></div>
                                </div>
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Archive Quiescent</h3>
                                <p className="mt-3 text-xs font-bold text-muted-foreground uppercase tracking-widest text-center max-w-[280px] leading-relaxed">
                                    {searchQuery ? "No archived records match your search criteria." : "Your mission history log is currently empty."}
                                </p>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </main>

            <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-40 lg:hidden">
                <div className="bg-background/80 backdrop-blur-xl border border-border/50 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/10 transition-all duration-700">
                    <div className="flex items-center gap-2">
                        <ShieldCheck size={14} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Audit Node: AM-04</span>
                    </div>
                    <div className="w-px h-3 bg-border"></div>
                    <div className="flex items-center gap-2">
                        <Activity size={14} className="text-primary animate-pulse" />
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Hub Sync Active</span>
                    </div>
                </div>
            </div>
        </div>
    )
}
