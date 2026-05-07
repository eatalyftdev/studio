'use client';

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { collection, query, where, orderBy, limit, doc, onSnapshot, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useUser, useDoc, useMemoFirebase, useFirebaseApp, useCollection, useFirestore } from '@/firebase';
import { useAuthV2 } from '@/hooks/use-auth-v2';
import { V2AuthBadge } from '@/components/auth/v2-auth-badge';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    Bell, 
    Star, 
    Car, 
    CheckCircle, 
    Clock, 
    ChevronRight, 
    Activity, 
    X, 
    ArrowRight, 
    ShieldCheck, 
    MapPin, 
    Navigation, 
    LayoutDashboard, 
    Wallet, 
    Settings 
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { playNotificationSound } from '@/lib/sound';
import { useDriverActions } from '@/hooks/use-driver-actions';
import { cn } from '@/lib/utils';

type DriverProfile = {
  id: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  currentJobId?: string;
  photoUrl?: string;
};

type RideRequestNode = {
    id: string;
    rideId: string;
    status: 'pending' | 'accepted' | 'expired';
};

type RideManifest = {
    id: string;
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
};

export default function DriverDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const authV2 = useAuthV2();
  const { acceptRide, isActionLoading } = useDriverActions();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  const [activeRequestNode, setActiveRequestNode] = useState<RideRequestNode | null>(null);
  const [rideManifest, setRideManifest] = useState<RideManifest | null>(null);
  const presenceStopperRef = useRef<(() => void) | null>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
      const theme = localStorage.getItem('theme') || 'dark';
      setIsDark(theme === 'dark');
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));
  }, []);

  const hasUnread = useMemo(() => activities.some(a => a.timestamp.getTime() > lastReadTimestamp), [activities, lastReadTimestamp]);

  const driverProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'drivers', user.uid);
  }, [firestore, user]);

  const reviewsQuery = useMemoFirebase(() => {
      if (!user || !firestore) return null;
      return query(collection(firestore, 'reviews'), where('targetId', '==', user.uid));
  }, [user, firestore]);

  const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);
  const { data: reviews, isLoading: areReviewsLoading } = useCollection<any>(reviewsQuery);

  const averageRating = useMemo(() => {
      const valid = reviews?.filter(r => r.id !== '_init') || [];
      if (valid.length === 0) return driver?.rating || 5.0;
      return valid.reduce((sum, r) => sum + (r.rating || 0), 0) / valid.length;
  }, [reviews, driver]);

  // RTDB Presence Sync
  useEffect(() => {
    if (!rtdb || !firestore || !user || !driver) return;

    if (driver.isOnline) {
      if (!presenceStopperRef.current) {
        const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'driver' });
        presenceStopperRef.current = stop;
      }
    } else {
      if (presenceStopperRef.current) {
        presenceStopperRef.current();
        presenceStopperRef.current = null;
      }
    }
  }, [driver?.isOnline, rtdb, firestore, user, driver]);

  // Mission Dispatch Sync
  useEffect(() => {
    if (!firestore || !user || !driver?.isOnline || driver?.availability !== 'available') {
        setActiveRequestNode(null);
        setRideManifest(null);
        return;
    }

    const q = query(
        collection(firestore, 'driver_requests'),
        where('driverId', '==', user.uid),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc'),
        limit(1)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
        if (!snapshot.empty) {
            const reqData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as RideRequestNode;
            setActiveRequestNode(reqData);
            
            try {
                const rSnap = await getDoc(doc(firestore, 'rides', reqData.rideId));
                if (rSnap.exists()) {
                    setRideManifest({ id: rSnap.id, ...rSnap.data() } as RideManifest);
                    playNotificationSound();
                }
            } catch (err) {
                console.error("Authority node failure: Could not retrieve mission details.", err);
            }
        } else {
            setActiveRequestNode(null);
            setRideManifest(null);
        }
    });

    return () => unsubscribe();
  }, [firestore, user, driver?.isOnline, driver?.availability]);

  const handleStatusChange = (checked: boolean) => {
    if (!driverProfileRef) return;
    updateDoc(driverProfileRef, { 
        isOnline: checked, 
        availability: checked ? 'available' : 'offline',
        updatedAt: serverTimestamp() 
    });
    toast({ title: `EataSync Node: ${checked ? 'ACTIVE' : 'PASSIVE'}` });
  };

  const handleAcceptMission = async () => {
    if (!activeRequestNode || !user) return;
    const success = await acceptRide(activeRequestNode.rideId);
    if (success) {
        router.push(`/driver/ride/${activeRequestNode.rideId}`);
    }
  };

  const [activeMissionStatus, setActiveMissionStatus] = useState<string | null>(null);

  // Check if the currentJobId ride is actually still active (not cancelled/completed)
  useEffect(() => {
      if (!driver?.currentJobId || !firestore) {
          setActiveMissionStatus(null);
          return;
      }
      const rideRef = doc(firestore, 'rides', driver.currentJobId);
      const unsub = onSnapshot(rideRef, async (snap) => {
          if (!snap.exists()) {
              setActiveMissionStatus(null);
              return;
          }
          const status = snap.data()?.status;
          if (status === 'cancelled' || status === 'completed') {
              // Ride ended — clear driver lock
              if (driverProfileRef) {
                  updateDoc(driverProfileRef, {
                      currentJobId: null,
                      availability: 'available',
                      updatedAt: serverTimestamp()
                  });
              }
              setActiveMissionStatus(null);
          } else {
              setActiveMissionStatus(status);
          }
      });
      return () => unsub();
  }, [driver?.currentJobId, firestore, driverProfileRef]);

  if (isUserLoading || isDriverLoading || areReviewsLoading) return <LoadingSpinner />;
  
  if (driver?.currentJobId && activeMissionStatus && activeMissionStatus !== 'cancelled' && activeMissionStatus !== 'completed') {
      return (
          <div className={cn("flex h-screen flex-col items-center justify-center p-8 pb-32 text-center gap-8 animate-in fade-in duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
              <div className="relative">
                  <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-3xl animate-pulse"></div>
                  <div className="relative size-24 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary border-2 border-primary/20 shadow-2xl">
                    <Car size={48} className="animate-bounce" />
                  </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-black uppercase tracking-tighter">Active Mission</h2>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-[0.3em] opacity-60">Fleet logic node currently locked.</p>
              </div>
              <Button onClick={() => router.push(`/driver/ride/${driver.currentJobId}`)} className="h-16 px-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-[0.98] transition-all">
                  Return to Manifest
              </Button>
          </div>
      )
  }

  return (
    <div className={cn("w-full max-w-7xl mx-auto flex flex-col min-h-screen text-foreground font-display animate-in fade-in duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
        <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-4">
                <div className="relative group active:scale-95 transition-transform md:hidden">
                    <Link href="/driver/profile">
                        <Avatar className="size-11 border-2 border-primary/20 shadow-xl rounded-xl">
                            <AvatarImage src={driver?.photoUrl} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary">{driver?.firstName[0]}</AvatarFallback>
                        </Avatar>
                    </Link>
                    <div className={cn("absolute -bottom-1 -right-1 size-3.5 rounded-full border-2 border-background", driver?.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                </div>
                <div className="flex flex-col">
                    <h2 className="text-xl font-black uppercase tracking-tighter leading-none">Dispatcher Hub</h2>
                    <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-[10px] text-primary font-black uppercase tracking-[0.2em]">Pilot Authority Active</span>
                        {driver?.isVerified && <ShieldCheck size={12} className="text-primary" />}
                    </div>
                </div>
            </div>
            <div className="flex items-center gap-3">
                <V2AuthBadge authV2={authV2} className="hidden md:flex" />
                <div className="hidden sm:flex items-center gap-3 bg-secondary/50 px-4 py-2 rounded-2xl border border-border/50 shadow-inner">
                    <span className="text-[10px] font-black uppercase tracking-widest text-foreground">{driver?.isOnline ? 'Online' : 'Offline'}</span>
                    <Switch checked={driver?.isOnline || false} onCheckedChange={handleStatusChange} />
                </div>
                <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary transition-all border border-border/50">
                    <Link href="/notifications">
                        <Bell size={20} />
                        {hasUnread && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>}
                    </Link>
                </Button>
            </div>
        </header>

        <main className="p-6 md:p-10 lg:p-12 space-y-12">
            <section className="sm:hidden bg-secondary/30 rounded-[2.5rem] p-8 border border-border/50 shadow-inner flex items-center justify-between group">
                <div className="space-y-1">
                    <p className="text-xl font-black uppercase tracking-tighter">{driver?.isOnline ? 'Active Status' : 'Passive Status'}</p>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Synchronized Discovery</p>
                </div>
                <Switch checked={driver?.isOnline || false} onCheckedChange={handleStatusChange} />
            </section>

            {activeRequestNode && rideManifest ? (
                <section className="animate-in zoom-in-95 duration-500 max-w-2xl mx-auto w-full">
                    <div className="bg-card border-2 border-primary rounded-[3rem] p-10 pb-32 md:pb-10 shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-64 bg-primary/5 rounded-full blur-[80px]"></div>
                        
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 mb-10 relative z-10">
                            <div className="flex items-center gap-6 flex-1">
                                <div className="size-16 rounded-3xl bg-primary flex items-center justify-center text-white shadow-2xl shadow-primary/30 relative">
                                    <Car size={32} />
                                    <div className="absolute inset-0 bg-white/10 rounded-3xl animate-pulse"></div>
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center gap-3">
                                        <h3 className="text-2xl font-black uppercase tracking-tighter leading-none">Incoming Mission</h3>
                                        <Badge className="bg-primary/10 text-primary border-primary/20 font-black text-[9px] uppercase px-2.5 h-5 animate-pulse">MATCHED</Badge>
                                    </div>
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Authority Node</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-4xl font-black tracking-tighter text-foreground leading-none">₣{rideManifest.fare.toLocaleString()}</p>
                                <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mt-2">Verified Yield</p>
                            </div>
                        </div>

                        <div className="space-y-8 mb-12 relative pl-2">
                            <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border"></div>
                            <div className="flex gap-5 items-center relative z-10">
                                <div className="relative z-10 size-3 rounded-full bg-primary ring-4 ring-background shadow-lg shadow-primary/40"></div>
                                <div className="flex-1 min-w-0">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Start Hub</span>
                                    <p className="text-sm font-bold uppercase truncate pr-4 text-foreground">{rideManifest.pickupAddress}</p>
                                </div>
                            </div>
                            <div className="flex gap-5 items-center relative z-10">
                                <div className="relative z-10 size-3 rounded-full bg-foreground ring-4 ring-background"></div>
                                <div className="flex-1 min-w-0">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">End Hub</span>
                                    <p className="text-sm font-bold uppercase truncate pr-4 text-foreground">{rideManifest.dropoffAddress}</p>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4 relative z-10">
                            <Button variant="ghost" onClick={() => setActiveRequestNode(null)} className="flex-1 h-16 rounded-[1.5rem] bg-secondary/50 hover:bg-destructive/10 text-muted-foreground hover:text-destructive font-black uppercase tracking-widest text-[11px] transition-all">Decline</Button>
                            <Button onClick={handleAcceptMission} disabled={isActionLoading} className="flex-[2] h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group overflow-hidden relative">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <span className="relative z-10">{isActionLoading ? 'SYNCING...' : 'AUTHORIZE MISSION'}</span>
                                <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform relative z-10" />
                            </Button>
                        </div>
                    </div>
                </section>
            ) : (
                <section className="py-24 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                    <Activity size={64} className="text-muted-foreground mb-2" />
                    <div className="space-y-2">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Radar Passive</h3>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] max-w-[250px] mx-auto leading-relaxed">
                            Scanning the mobility grid for incoming mission manifests...
                        </p>
                    </div>
                </section>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="p-8 rounded-[2.5rem] bg-card border border-border/50 flex flex-col gap-2 shadow-sm group hover:border-primary/30 transition-all active:scale-[0.98]">
                    <div className="size-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500 group-hover:bg-amber-500 group-hover:text-white transition-all shadow-sm">
                        <Star size={24} className="fill-current" />
                    </div>
                    <div className="mt-4">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Pilot Score</p>
                        <p className="text-3xl font-black tracking-tighter text-foreground">{averageRating.toFixed(1)}</p>
                    </div>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-card border border-border/50 flex flex-col gap-2 shadow-sm group hover:border-primary/30 transition-all active:scale-[0.98]">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                        <Activity size={24} />
                    </div>
                    <div className="mt-4">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Network Logic</p>
                        <p className="text-3xl font-black tracking-tighter text-foreground">Verified</p>
                    </div>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-primary text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                    <div className="relative z-10 flex flex-col gap-2 h-full justify-between">
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-60">Status</p>
                            <p className="text-2xl font-black tracking-tighter uppercase">Authorized</p>
                        </div>
                        <Badge variant="outline" className="w-fit border-white/20 text-white font-black text-[8px] uppercase tracking-widest px-2 h-5">AM-04 Grid</Badge>
                    </div>
                    <ShieldCheck className="absolute -right-4 -bottom-4 size-24 opacity-10 rotate-12 group-hover:rotate-0 transition-transform duration-700" />
                </div>
            </div>
        </main>
    </div>
  );
}
