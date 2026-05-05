'use client';

/**
 * @fileOverview Redefined Agent Command Hub.
 * Implements Transparency Protocol: Displays Gross Mission Volume alongside Net Earnings.
 * Enforces One-Active-Job rule: Automatically scans for and assigns both Food and Parcel missions.
 */

import { apiClient } from '@/lib/api-client';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { doc, serverTimestamp, updateDoc, collection, query, where, orderBy, limit, getDocs, getDoc, onSnapshot } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp, useCollection } from '@/firebase';
import { useAuthV2 } from '@/hooks/use-auth-v2';
import { V2AuthBadge } from '@/components/auth/v2-auth-badge';
import { getDatabase, ref, onChildAdded, onChildRemoved, off, remove } from 'firebase/database';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { playNotificationSound } from '@/lib/sound';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useBackgroundLocation } from '@/hooks/use-background-location';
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
    Moon,
    Filter,
    ShieldAlert,
    Utensils,
    Layers
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { isToday, startOfDay } from 'date-fns';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';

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
    status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
    orderType: 'parcel' | 'food';
    pickupCoords?: { lat: number; lng: number };
    createdAt: any;
}

const StatNode = ({ title, value, icon: Icon, color }: { title: string, value: string, icon: any, color: string }) => (
    <div className="flex flex-col gap-2 rounded-[2.5rem] p-6 bg-card border border-border/50 shadow-sm transition-all hover:border-primary/30 group relative overflow-hidden">
        <div className="flex items-center justify-between relative z-10">
            <p className="text-muted-foreground text-[9px] font-black uppercase tracking-[0.2em]">{title}</p>
            <div className={cn("p-2 rounded-xl bg-secondary group-hover:bg-primary/10 transition-colors", color)}>
                <Icon size={16} />
            </div>
        </div>
        <p className="text-foreground text-2xl font-black tracking-tighter relative z-10 leading-none">{value}</p>
        <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

export default function AgentDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const authV2 = useAuthV2();
  const { location: agentLocation } = useGeolocation();

  const [allRequests, setAllRequests] = useState<DeliveryRequest[]>([]);
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    setIsDark(theme === 'dark');
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    localStorage.setItem('theme', newTheme ? 'dark' : 'light');
    if (newTheme) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

  const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentProfileRef);

  useBackgroundLocation({
    enabled: !!(agent?.isOnline && user?.uid),
    userId: user?.uid || '',
    role: 'agent',
    minDistanceMetres: 10,
    maxIntervalMs: 5000,
  });

  // FINANCIAL AUDIT ENGINE (Transparency Mode)
  const foodOrdersQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(collection(firestore, 'food_orders'), where('agentId', '==', user.uid), where('status', '==', 'delivered'));
  }, [user, firestore]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(collection(firestore, 'parcels'), where('agentId', '==', user.uid), where('status', '==', 'delivered'));
  }, [user, firestore]);

  const reviewsQuery = useMemoFirebase(() => {
      if (!user || !firestore) return null;
      return query(collection(firestore, 'reviews'), where('targetId', '==', user.uid));
  }, [user, firestore]);

  const { data: foodOrders } = useCollection<any>(foodOrdersQuery);
  const { data: parcels } = useCollection<any>(parcelsQuery);
  const { data: reviews } = useCollection<any>(reviewsQuery);

  const { walletBalance, missionVolume, earningsToday, averageRating } = useMemo(() => {
      const deliveredFood = foodOrders?.filter(o => o.id !== '_init') || [];
      const deliveredParcels = parcels?.filter(p => p.id !== '_init') || [];
      const validReviews = reviews?.filter(r => r.id !== '_init') || [];
      
      const totalVolume = 
        deliveredFood.reduce((sum, o) => sum + (o.totalAmount || 0), 0) +
        deliveredParcels.reduce((sum, p) => sum + (p.price || 0), 0);

      const netEarnings = Math.floor(totalVolume * 0.8);

      const today = startOfDay(new Date());
      const todayVolume = 
        deliveredFood.filter(o => o.orderDate?.toDate() >= today).reduce((sum, o) => sum + (o.totalAmount || 0), 0) +
        deliveredParcels.filter(p => p.createdAt?.toDate() >= today).reduce((sum, p) => sum + (p.price || 0), 0);

      const avgRating = validReviews.length > 0 
        ? validReviews.reduce((sum, r) => sum + (r.rating || 0), 0) / validReviews.length 
        : (agent?.rating || 5.0);

      return {
          walletBalance: netEarnings,
          missionVolume: totalVolume,
          earningsToday: Math.floor(todayVolume * 0.8),
          averageRating: avgRating
      };
  }, [foodOrders, parcels, reviews, agent]);

  // Geospatial Heartbeat
  useEffect(() => {
      if (agent?.isOnline && agentLocation && agentProfileRef) {
          updateDoc(agentProfileRef, {
              location: {
                  latitude: agentLocation.latitude,
                  longitude: agentLocation.longitude
              },
              lastSeen: serverTimestamp()
          }).catch(console.error);
      }
  }, [agent?.isOnline, agentLocation, agentProfileRef]);

  // Mission Radar Sync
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
        return distance <= 25; 
    });
  }, [allRequests, agentLocation, rejectedIds]);

  useEffect(() => {
      if (availableRequests.length > 0) playNotificationSound();
  }, [availableRequests.length]);

  const handleStatusChange = async (isOnline: boolean) => {
    if (!agentProfileRef || !firestore || !user) return;
    const availability = isOnline ? 'available' : 'offline';
    
    try {
        await updateDoc(agentProfileRef, { isOnline, availability, lastSeen: serverTimestamp() });
        toast({ title: `EataSync Node: ${availability.toUpperCase()}` });

        if (isOnline) {
            // ONE-ACTIVE-JOB Protocol: Search for available manifests in both pools
            const parcelsQuery = query(collection(firestore, 'parcels'), where('status', '==', 'requested'), limit(1));
            const foodQuery = query(collection(firestore, 'food_orders'), where('status', '==', 'ready'), limit(1));
            
            const [pSnap, fSnap] = await Promise.all([getDocs(parcelsQuery), getDocs(foodQuery)]);
            
            if (!pSnap.empty) {
                autoAssignParcel({ parcelId: pSnap.docs[0].id }).catch(console.error);
            } else if (!fSnap.empty) {
                // Trigger dispatch authority for food
                const token = await user.getIdToken();
                apiClient('/api/services/assign', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ serviceId: fSnap.docs[0].id, type: 'food' })
                }).catch(console.error);
            }
        }
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
    }
  };

  const handleAcceptMission = async (request: DeliveryRequest) => {
    if (!firestore || !user || !agentProfileRef || !rtdb) return;
    try {
      const { runTransaction } = await import('firebase/firestore');
      await runTransaction(firestore, async (tx) => {
        const parcelRef = doc(firestore, request.orderType === 'food' ? 'food_orders' : 'parcels', request.id);
        const parcelSnap = await tx.get(parcelRef);
        const agentSnap = await tx.get(agentProfileRef);

        if (!parcelSnap.exists()) throw new Error('Mission node expired.');
        if (parcelSnap.data()?.agentId) throw new Error('Mission already claimed.');
        if (agentSnap.data()?.availability !== 'available') throw new Error('Terminal busy. You can only handle one mission at a time.');

        tx.update(parcelRef, {
          status: request.orderType === 'food' ? 'out_for_delivery' : 'assigned',
          agentId: user.uid,
          assignedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(agentProfileRef, {
          availability: 'busy',
          currentJobId: request.id,
          lastSeen: serverTimestamp(),
        });
      });
      
      await remove(ref(rtdb, `pending_parcels/${request.id}`));
      toast({ title: 'Mission Authorized', description: 'Proceed to pickup hub.' });
      router.push(`/agent/delivery/${request.id}?type=${request.orderType}`);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Sync Failure', description: err.message });
    }
  };

  const [activeJobStatus, setActiveJobStatus] = useState<string | null>(null);

  // Watch currentJobId in both food_orders and parcels to auto-clear stale lock
  useEffect(() => {
      if (!agent?.currentJobId || !firestore) {
          setActiveJobStatus(null);
          return;
      }
      const jobId = agent.currentJobId;
      const onStatusUpdate = (status: string | undefined) => {
          if (!status) return;
          if (status === 'delivered' || status === 'cancelled') {
              if (agentProfileRef) {
                  updateDoc(agentProfileRef, {
                      currentJobId: null,
                      availability: 'available',
                      updatedAt: serverTimestamp()
                  });
              }
              setActiveJobStatus(null);
          } else {
              setActiveJobStatus(status);
          }
      };
      const unsubFood = onSnapshot(doc(firestore, 'food_orders', jobId), (snap) => {
          if (snap.exists()) onStatusUpdate(snap.data()?.status);
      });
      const unsubParcel = onSnapshot(doc(firestore, 'parcels', jobId), (snap) => {
          if (snap.exists()) onStatusUpdate(snap.data()?.status);
      });
      return () => { unsubFood(); unsubParcel(); };
  }, [agent?.currentJobId, firestore, agentProfileRef]);

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  if (agent?.currentJobId && activeJobStatus && activeJobStatus !== 'delivered' && activeJobStatus !== 'cancelled') {
      return (
          <div className={cn("flex h-screen flex-col items-center justify-center p-8 pb-32 text-center gap-10 animate-in fade-in duration-1000", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
              <div className="relative">
                  <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-3xl animate-pulse"></div>
                  <div className="relative size-24 rounded-[2.2rem] bg-primary/10 flex items-center justify-center text-primary border-2 border-primary/20 shadow-2xl">
                    <Package size={48} className="animate-bounce" />
                  </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Mission Locked</h2>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em] opacity-60">Logistics terminal AM-04 occupied. Complete current manifest to unlock radar.</p>
              </div>
              <Button onClick={() => router.push(`/agent/delivery/${agent.currentJobId}`)} className="h-16 px-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-[0.98] transition-all">
                  Return to Manifest
              </Button>
          </div>
      )
  }

  return (
    <div className={cn("flex min-h-screen w-full flex-col text-foreground font-display transition-colors duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
        <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-5">
                <Link href="/agent/profile" className="relative group active:scale-95 transition-transform">
                    <Avatar className="size-14 border-2 border-primary/20 p-0.5 shadow-xl relative z-10 rounded-2xl">
                        <AvatarImage src={agent?.photoUrl || PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl} className="object-cover" />
                        <AvatarFallback className="font-black bg-secondary text-primary">{agent?.firstName[0]}</AvatarFallback>
                    </Avatar>
                    <div className={cn("absolute -bottom-1 -right-1 size-4.5 rounded-full border-2 border-background shadow-lg z-20", agent?.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                </Link>
                <div className="flex flex-col">
                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Operational Hub</span>
                    <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter leading-none">{agent?.firstName} {agent?.lastName}</h1>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <V2AuthBadge authV2={authV2} className="hidden md:flex" />
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all" onClick={toggleTheme}>
                    {isDark ? <Sun size={20} /> : <Moon size={20} />}
                </Button>
                <div className="hidden sm:flex items-center gap-3 bg-secondary/50 px-5 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">{agent?.isOnline ? 'Online' : 'Offline'}</span>
                    <Switch checked={agent?.isOnline || false} onCheckedChange={handleStatusChange} />
                </div>
                <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary border border-border/50 transition-all">
                    <Bell size={20} />
                    {availableRequests.length > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-lg"></span>}
                </Button>
            </div>
        </header>

        <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                
                <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                    <div className="p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-primary to-red-900 text-white shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-64 bg-white/10 rounded-full blur-[80px] group-hover:scale-110 transition-transform duration-1000"></div>
                        
                        <div className="relative z-10 space-y-10">
                            <div className="space-y-2">
                                <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Settlement Balance</p>
                                <div className="flex items-baseline gap-3">
                                    <span className="text-white/60 text-2xl font-black">₣</span>
                                    <h2 className="text-5xl md:text-6xl font-black tracking-tighter leading-none">
                                        {walletBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </h2>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 rounded-2xl bg-white/10 border border-white/10 backdrop-blur-md">
                                    <span className="text-white/40 text-[8px] font-black uppercase tracking-widest">Today</span>
                                    <p className="text-xl font-black text-white mt-1">₣{earningsToday.toLocaleString()}</p>
                                </div>
                                <div className="p-4 rounded-2xl bg-white/10 border border-white/10 backdrop-blur-md">
                                    <span className="text-white/40 text-[8px] font-black uppercase tracking-widest">Rating</span>
                                    <p className="text-xl font-black text-white mt-1 flex items-center gap-1.5">{averageRating.toFixed(1)} <Star size={12} className="fill-current text-amber-400" /></p>
                                </div>
                            </div>

                            <Button asChild className="w-full h-16 bg-white text-primary hover:bg-slate-100 font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-xl transition-all group/btn">
                                <Link href="/agent/wallet">
                                    Execute Payout
                                    <ArrowRight size={18} className="ml-2 group-hover/btn:translate-x-1 transition-transform" />
                                </Link>
                            </Button>
                        </div>
                    </div>

                    <section className="grid grid-cols-2 gap-4">
                        <StatNode title="Mission Volume" value={`₣${missionVolume.toLocaleString()}`} icon={Layers} color="text-primary" />
                        <StatNode title="Hub Proximity" value="25 KM" icon={Navigation} color="text-blue-500" />
                    </section>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest">Protocol Guard Active</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Identity and mission manifests are end-to-end secured. Node AM-04 verified.
                        </p>
                    </div>
                </aside>

                <div className="lg:col-span-8 space-y-10 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Mission Radar</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">High-Fidelity Grid Synchronization</p>
                        </div>
                        {agent?.isOnline && (
                            <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] bg-primary/5 border-primary/20 text-primary uppercase tracking-[0.2em] animate-pulse">
                                <Activity size={14} className="mr-2 animate-pulse" /> Live Dispatch
                            </Badge>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {availableRequests.length > 0 ? (
                            availableRequests.map((request) => (
                                <div key={request.id} className="bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl overflow-hidden relative group active:scale-[0.99]">
                                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                    
                                    <div className="flex justify-between items-start mb-10 relative z-10">
                                        <div className="flex items-center gap-5">
                                            <div className={cn(
                                                "size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/50",
                                                request.orderType === 'food' ? "bg-primary/10 text-primary" : "bg-orange-500/10 text-orange-500"
                                            )}>
                                                {request.orderType === 'food' ? <Utensils size={28} /> : <Package size={28} />}
                                            </div>
                                            <div>
                                                <Badge className="bg-primary text-white border-none font-black text-[9px] uppercase px-3 py-1 tracking-widest mb-2 shadow-lg shadow-primary/20">₣{request.price?.toLocaleString() || '0'}</Badge>
                                                <h4 className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-40">Ref: #{request.id.substring(0,8).toUpperCase()}</h4>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-2xl font-black text-foreground tracking-tighter leading-none">
                                                {request.orderType === 'food' ? 'HOT' : 'LOGS'}
                                            </p>
                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mt-2 opacity-60">Category</p>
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
                                                <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Destination Node</span>
                                                <p className="text-sm font-bold uppercase truncate pr-4 text-foreground/80">{request.dropoffLocation}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex gap-4 relative z-10">
                                        <button onClick={() => setRejectedIds(prev => new Set(prev).add(request.id))} className="flex-1 h-16 rounded-2xl bg-secondary/50 hover:bg-destructive/10 text-muted-foreground hover:text-destructive font-black uppercase tracking-widest text-[11px] border border-border/50 transition-all">Dismiss</button>
                                        <Button onClick={() => handleAcceptMission(request)} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group overflow-hidden relative">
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
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Terminal Passive</h3>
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
    </div>
  );
}
