'use client';

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { doc, serverTimestamp, updateDoc, collection, query, where, orderBy, limit, getDoc } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp, useCollection } from '@/firebase';
import { getDatabase, ref, onChildAdded, onChildRemoved, off, remove } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { playNotificationSound } from '@/lib/sound';
import { useGeolocation } from '@/hooks/use-geolocation';
import { haversineDistance, cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    Bell, 
    Star, 
    Package, 
    ShieldCheck, 
    Check, 
    Navigation,
    Clock,
    Activity,
    Camera,
    Loader2,
    ArrowRight,
    TrendingUp,
    Zap,
    CircleDot,
    Car,
    Wallet,
    LayoutDashboard,
    Search,
    Sun,
    Moon
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import { isToday } from 'date-fns';

type AgentProfile = {
  id: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  photoUrl?: string;
  currentJobId?: string;
};

type DeliveryRequest = {
    id: string;
    userId: string;
    pickupLocation: string;
    dropoffLocation: string;
    price: number;
    userName?: string;
    userPhoto?: string;
    status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
    orderType: 'parcel' | 'food';
    pickupCoords?: { lat: number; lng: number };
    createdAt: any;
}

const StatCard = ({ title, value, trend, icon: Icon, color, subValue }: { title: string, value: string, trend: string, icon: any, color: string, subValue?: string }) => (
    <div className="flex min-w-[160px] flex-1 flex-col gap-3 rounded-[2.5rem] p-6 bg-card border border-border/50 shadow-sm hover:border-primary/30 transition-all duration-500 group">
        <div className="flex items-center justify-between">
            <div className={cn("p-2 rounded-xl bg-secondary group-hover:bg-primary/10 transition-colors", color)}>
                <Icon size={20} />
            </div>
            <span className="text-emerald-500 text-[9px] font-black uppercase tracking-widest bg-emerald-500/10 px-2 py-0.5 rounded-md">{trend}</span>
        </div>
        <div className="space-y-1">
            <p className="text-muted-foreground text-[9px] font-black uppercase tracking-[0.2em]">{title}</p>
            <p className="text-foreground text-2xl font-black tracking-tighter leading-none">{value}</p>
            {subValue && <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">{subValue}</p>}
        </div>
    </div>
);

export default function AgentDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const { location: agentLocation } = useGeolocation();

  const [allRequests, setAllRequests] = useState<DeliveryRequest[]>([]);
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());
  const [isDark, setIsDark] = useState(false);
  const presenceStopperRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    setIsDark(theme === 'dark');
  }, []);

  const toggleTheme = () => {
    const newTheme = isDark ? 'light' : 'dark';
    setIsDark(!isDark);
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

  const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentProfileRef);

  // REAL WALLET AUDIT QUERIES
  const foodOrdersQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(collection(firestore, 'food_orders'), where('agentId', '==', user.uid), where('status', '==', 'delivered'));
  }, [user, firestore]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(collection(firestore, 'parcels'), where('agentId', '==', user.uid), where('status', '==', 'delivered'));
  }, [user, firestore]);

  const payoutsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(collection(firestore, 'payout_requests'), where('userId', '==', user.uid));
  }, [user, firestore]);

  const { data: foodOrders } = useCollection<any>(foodOrdersQuery);
  const { data: parcels } = useCollection<any>(parcelsQuery);
  const { data: payouts } = useCollection<any>(payoutsQuery);

  const { currentBalance, earningsToday } = useMemo(() => {
      const deliveredFood = foodOrders?.filter(o => o.id !== '_init') || [];
      const deliveredParcels = parcels?.filter(p => p.id !== '_init') || [];
      const paidOut = payouts?.filter(p => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0) || 0;

      const totalRevenue = 
        deliveredFood.reduce((sum, o) => sum + (o.totalAmount || 0), 0) +
        deliveredParcels.reduce((sum, p) => sum + (p.price || 0), 0);

      const todayRevenue = 
        deliveredFood.filter(o => o.orderDate && isToday(o.orderDate.toDate())).reduce((sum, o) => sum + (o.totalAmount || 0), 0) +
        deliveredParcels.filter(p => p.createdAt && isToday(p.createdAt.toDate())).reduce((sum, p) => sum + (p.price || 0), 0);

      return {
          currentBalance: totalRevenue - paidOut,
          earningsToday: todayRevenue
      };
  }, [foodOrders, parcels, payouts]);

  // RTDB Presence Sync
  useEffect(() => {
    if (!rtdb || !firestore || !user || !agent) return;

    if (agent.isOnline) {
      if (!presenceStopperRef.current) {
        const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });
        presenceStopperRef.current = stop;
      }
    } else {
      if (presenceStopperRef.current) {
        presenceStopperRef.current();
        presenceStopperRef.current = null;
      }
    }
    
    if (agent.isOnline && agentLocation && agentProfileRef) {
        updateDoc(agentProfileRef, {
            currentLocation: {
                latitude: agentLocation.latitude,
                longitude: agentLocation.longitude
            },
            lastSeen: serverTimestamp()
        }).catch(console.error);
    }
  }, [agent?.isOnline, agentLocation, rtdb, firestore, user, agent]);

  useEffect(() => {
    if (!rtdb || !agent?.isOnline) {
      setAllRequests([]);
      return;
    }

    const pendingParcelsRef = ref(rtdb, 'pending_parcels');
    
    const addListener = onChildAdded(pendingParcelsRef, (snapshot) => {
      const newParcel = { id: snapshot.key, ...snapshot.val() } as DeliveryRequest;
      setAllRequests(prev => [newParcel, ...prev.filter(r => r.id !== newParcel.id)]);
    });

    const removeListener = onChildRemoved(pendingParcelsRef, (snapshot) => {
        setAllRequests(prev => prev.filter(r => r.id !== snapshot.key));
    });

    return () => {
      off(pendingParcelsRef, 'child_added', addListener);
      off(pendingParcelsRef, 'child_removed', removeListener);
    };
  }, [rtdb, agent?.isOnline]);

  const availableRequests = useMemo(() => {
    return allRequests.filter(req => {
        if (rejectedIds.has(req.id)) return false;
        if (!agentLocation || !req.pickupCoords) return true;

        const distance = haversineDistance(
            { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
            { latitude: req.pickupCoords.lat, longitude: req.pickupCoords.lng }
        );

        return distance <= 20; 
    });
  }, [allRequests, agentLocation, rejectedIds]);

  useEffect(() => {
      if (availableRequests.length > 0) {
          playNotificationSound();
      }
  }, [availableRequests.length]);

  const handleStatusChange = (isOnline: boolean) => {
    if (!agentProfileRef) return;
    const availability = isOnline ? 'available' : 'offline';
    updateDoc(agentProfileRef, { isOnline, availability, lastSeen: serverTimestamp() })
        .then(() => toast({ title: `Status: ${availability.toUpperCase()}` }))
        .catch(e => toast({ variant: 'destructive', title: 'Status Error', description: e.message }));
  };

  const handleReject = (id: string) => {
      setRejectedIds(prev => new Set(prev).add(id));
      toast({ title: "Request Dismissed" });
  };

  async function acceptParcel(request: DeliveryRequest) {
    if (!firestore || !user || !agentProfileRef || !rtdb) return;

    try {
      const { runTransaction } = await import('firebase/firestore');
      await runTransaction(firestore, async (tx) => {
        const parcelRef = doc(firestore, 'parcels', request.id);
        const parcelSnap = await tx.get(parcelRef);
        const agentSnap = await tx.get(agentProfileRef);

        if (!parcelSnap.exists()) throw new Error('Mission node expired.');
        const parcelData = parcelSnap.data();
        if (parcelData.status !== 'requested') throw new Error('Mission already claimed.');

        const agentData = agentSnap.data();
        if (!agentData || agentData.availability !== 'available') {
            throw new Error('You are currently on another mission.');
        }

        tx.update(parcelRef, {
          status: 'assigned',
          agentId: user.uid,
          assignedBy: 'agent',
          assignedAt: serverTimestamp(),
          publicToAgents: false,
        });

        tx.update(agentProfileRef, {
          availability: 'busy',
          currentJobId: request.id,
          lastSeen: serverTimestamp(),
        });
      });
      
      await remove(ref(rtdb, `pending_parcels/${request.id}`));
      toast({ title: 'Mission Accepted', description: 'Proceed to pickup node.' });
      router.push(`/agent/delivery/${request.id}`);

    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Sync Failure', description: err.message });
    }
  }

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  if (agent?.currentJobId) {
      return (
          <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-10 animate-in fade-in duration-1000">
              <div className="relative">
                  <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-3xl animate-pulse"></div>
                  <div className="relative size-24 rounded-[2.2rem] bg-primary/10 flex items-center justify-center text-primary border-2 border-primary/20 shadow-2xl">
                    <Package size={48} className="animate-bounce" />
                  </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Mission Active</h2>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em] opacity-60">Logistics terminal locked.</p>
              </div>
              <Button onClick={() => router.push(`/agent/delivery/${agent.currentJobId}`)} className="h-16 px-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-[0.98] transition-all">
                  Return to Manifest
              </Button>
          </div>
      )
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-background text-foreground font-display antialiased transition-colors duration-700">
        <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 md:px-10 py-4">
            <div className="max-w-7xl mx-auto flex items-center justify-between">
                <div className="flex items-center gap-5">
                    <Link href="/agent/profile" className="relative group active:scale-95 transition-transform">
                        <Avatar className="size-14 border-2 border-primary/20 p-0.5 shadow-xl relative z-10 rounded-2xl">
                            <AvatarImage src={agent?.photoUrl || PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary">{agent?.firstName[0]}</AvatarFallback>
                        </Avatar>
                        <div className={cn("absolute -bottom-1 -right-1 size-4.5 rounded-full border-2 border-background shadow-lg z-20", agent?.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                    </Link>
                    <div className="flex flex-col">
                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Fleet Terminal</span>
                        <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter leading-none">{agent?.firstName} {agent?.lastName}</h1>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <div className="hidden sm:flex items-center gap-3 bg-secondary/50 px-5 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em]">{agent?.isOnline ? 'Online' : 'Offline'}</span>
                        <Switch checked={agent?.isOnline} onCheckedChange={handleStatusChange} />
                    </div>
                    <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary border border-border/50">
                        <Bell size={20} />
                        {availableRequests.length > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-lg"></span>}
                    </Button>
                </div>
            </div>
        </header>

        <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                
                <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                    <section className="bg-card border border-border/50 rounded-[2.5rem] p-8 shadow-sm flex flex-col gap-8 relative overflow-hidden group">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                        <div className="flex items-center justify-between relative z-10">
                            <div className="space-y-1">
                                <p className="text-2xl font-black uppercase tracking-tighter">{agent?.isOnline ? 'Node Active' : 'Node Passive'}</p>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                    {agent?.isOnline ? 'Broadcasting to mission radar...' : 'Go online to sync manifests'}
                                </p>
                            </div>
                            <Switch checked={agent?.isOnline} onCheckedChange={handleStatusChange} className="sm:hidden" />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4 relative z-10">
                            <StatCard title="Pilot Score" value={agent?.rating?.toFixed(1) || '5.0'} trend="High" icon={Star} color="text-amber-500" />
                            <StatCard title="Daily Yield" value={`₣${earningsToday.toLocaleString()}`} trend="Stable" icon={TrendingUp} color="text-primary" />
                        </div>

                        <Link href="/agent/wallet" className="p-8 rounded-[2rem] bg-primary text-white shadow-2xl shadow-primary/20 relative overflow-hidden group/wallet">
                            <div className="relative z-10 space-y-6">
                                <div className="flex justify-between items-start">
                                    <div className="size-12 rounded-2xl bg-white/20 flex items-center justify-center shadow-xl border border-white/10 group-hover/wallet:rotate-6 transition-transform"><Wallet size={24}/></div>
                                    <Badge className="bg-white/20 text-white border-none font-black text-[8px] uppercase tracking-widest h-5 px-3">LEDGER SYNC</Badge>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[9px] font-black uppercase tracking-[0.4em] text-white/60">Withdrawable Pool</span>
                                    <h3 className="text-4xl font-black tracking-tighter leading-none">₣ {currentBalance.toLocaleString()}</h3>
                                </div>
                                <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-[0.3em] group-hover/wallet:gap-5 transition-all">
                                    Manage Funds <ArrowRight size={16} />
                                </div>
                            </div>
                            <ShieldCheck className="absolute -right-6 -bottom-6 size-32 opacity-10 rotate-12 group-hover/wallet:rotate-0 transition-transform duration-700" />
                        </Link>
                    </section>

                    <div className="hidden lg:block p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                        <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border/50 shadow-sm text-primary">
                            <ShieldCheck size={32} />
                        </div>
                        <div className="space-y-2">
                            <h4 className="text-lg font-black uppercase tracking-tighter">Protocol AM-04 Active</h4>
                            <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                Real-time logistics node synchronized with the national grid. Mission manifests are end-to-end secured.
                            </p>
                        </div>
                    </div>
                </aside>

                <div className="lg:col-span-8 space-y-10 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-3xl font-black uppercase tracking-tighter">Mission Radar</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">High-Fidelity Logistics Corridors</p>
                        </div>
                        {agent?.isOnline && (
                            <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] bg-primary/5 border-primary/20 text-primary uppercase tracking-[0.2em] animate-pulse">
                                <Activity size={14} className="mr-2 animate-pulse" /> Live Dispatch Sync
                            </Badge>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {availableRequests.length > 0 ? (
                            availableRequests.map((request) => (
                                <div key={request.id} className="bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl overflow-hidden relative group active:scale-[0.99] animate-in zoom-in-95">
                                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                    
                                    <div className="flex justify-between items-start mb-10 relative z-10">
                                        <div className="flex items-center gap-5">
                                            <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/50">
                                                <Package size={32} />
                                            </div>
                                            <div>
                                                <Badge className="bg-primary text-white border-none font-black text-[9px] uppercase px-2.5 h-5 tracking-widest mb-2 shadow-lg shadow-primary/20">₣{request.price.toLocaleString()}</Badge>
                                                <h4 className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-40">#{request.id.substring(0,8).toUpperCase()}</h4>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-2xl font-black text-foreground tracking-tighter leading-none">
                                                {agentLocation && request.pickupCoords ? 
                                                    `${haversineDistance(
                                                        { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
                                                        { latitude: request.pickupCoords.lat, longitude: request.pickupCoords.lng }
                                                    ).toFixed(1)}km` 
                                                : '--'}
                                            </p>
                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mt-2 opacity-60">Proximity</p>
                                        </div>
                                    </div>

                                    <div className="space-y-10 mb-12 relative pl-2">
                                        <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                                        <div className="flex gap-6 items-center relative z-10">
                                            <div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg shadow-primary/40"></div>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-[9px] font-black uppercase text-primary tracking-widest block mb-1">Pickup Hub</span>
                                                <p className="text-sm font-bold uppercase truncate pr-4 text-foreground/80">{request.pickupLocation}</p>
                                            </div>
                                        </div>
                                        <div className="flex gap-6 items-center relative z-10">
                                            <div className="size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background shadow-lg"></div>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Target Destination</span>
                                                <p className="text-sm font-bold uppercase truncate pr-4 text-foreground/80">{request.dropoffLocation}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex gap-4 relative z-10">
                                        <Button variant="ghost" onClick={() => handleReject(request.id)} className="flex-1 h-16 rounded-2xl bg-secondary/50 hover:bg-destructive/10 text-muted-foreground hover:text-destructive font-black uppercase tracking-widest text-[11px] border border-border/50 transition-all">Decline</Button>
                                        <Button onClick={() => acceptParcel(request)} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group overflow-hidden relative">
                                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                            <span className="relative z-10">Authorize Mission</span>
                                            <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform relative z-10" />
                                        </Button>
                                    </div>
                                    <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                                </div>
                            ))
                        ) : (
                            <div className="col-span-full py-40 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                <div className="relative mb-8">
                                    <CircleDot className="size-16 text-muted-foreground animate-ping absolute inset-0 opacity-20" />
                                    <Navigation size={64} className="text-muted-foreground relative z-10" />
                                </div>
                                <div className="space-y-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Radar Passive</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[280px] mx-auto leading-relaxed">
                                        {agent?.isOnline ? 'Scanning logistics grid for incoming manifests...' : 'Go online to synchronize with the mission pool.'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </main>

        <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-40">
            <div className="bg-card/80 backdrop-blur-xl border border-border/50 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/10">
                <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="text-primary" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Node AM-04-Secure</span>
                </div>
                <div className="w-px h-3 bg-border"></div>
                <div className="flex items-center gap-2">
                    <Activity size={14} className="text-primary animate-pulse" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Grid Verified</span>
                </div>
            </div>
        </div>
    </div>
  );
}
