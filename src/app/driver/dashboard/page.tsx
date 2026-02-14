'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, where, orderBy, limit, doc, onSnapshot, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Bell, Star, Car, CheckCircle, Clock, ChevronRight, Activity, X, ArrowRight, ShieldCheck, MapPin, Navigation, LayoutDashboard, Wallet, Settings } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { playNotificationSound } from '@/lib/sound';
import { useDriverActions } from '@/hooks/useDriverActions';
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

type RideRequest = {
    id: string;
    rideId: string;
    status: 'pending' | 'accepted' | 'expired';
};

type RideDetails = {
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
  const { acceptRide, isActionLoading } = useDriverActions();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  const [activeRequest, setActiveRequest] = useState<RideRequest | null>(null);
  const [rideDetails, setRideDetails] = useState<RideDetails | null>(null);
  const [presenceStopper, setPresenceStopper] = useState<(() => void) | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));
  }, []);

  const hasUnread = useMemo(() => activities.some(a => a.timestamp.getTime() > lastReadTimestamp), [activities, lastReadTimestamp]);

  const driverProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'drivers', user.uid);
  }, [firestore, user]);

  const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);

  // --- Real-time RTDB Presence Sync ---
  useEffect(() => {
    if (!rtdb || !firestore || !user || !driver) return;

    if (driver.isOnline && !presenceStopper) {
      const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'driver' });
      setPresenceStopper(() => stop);
    } else if (!driver.isOnline && presenceStopper) {
      presenceStopper();
      setPresenceStopper(null);
    }

    return () => {
      if (presenceStopper) presenceStopper();
    };
  }, [driver?.isOnline, rtdb, firestore, user, driver]);

  // --- Real-time Request Node Sync ---
  useEffect(() => {
    if (!firestore || !user || !driver?.isOnline || driver?.availability !== 'available') return;

    const q = query(
        collection(firestore, 'driver_requests'),
        where('driverId', '==', user.uid),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc'),
        limit(1)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
        if (!snapshot.empty) {
            const reqData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as RideRequest;
            setActiveRequest(reqData);
            
            const rSnap = await getDoc(doc(firestore, 'rides', reqData.rideId));
            if (rSnap.exists()) setRideDetails({ id: rSnap.id, ...rSnap.data() } as RideDetails);
            
            playNotificationSound();
        } else {
            setActiveRequest(null);
            setRideDetails(null);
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
    toast({ title: `Hub Protocol: ${checked ? 'ACTIVE' : 'PASSIVE'}` });
  };

  const handleAccept = async () => {
    if (!activeRequest || !user) return;
    const success = await acceptRide(activeRequest.rideId);
    if (success) {
        router.push(`/driver/ride/${activeRequest.rideId}`);
    }
  };

  if (isUserLoading || isDriverLoading) return <LoadingSpinner />;
  
  if (driver?.currentJobId) {
      return (
          <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-8 animate-in fade-in duration-700">
              <div className="relative">
                  <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-3xl animate-pulse"></div>
                  <div className="relative size-24 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary border-2 border-primary/20 shadow-2xl">
                    <Car size={48} className="animate-bounce" />
                  </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-black uppercase tracking-tighter">Active Mission</h2>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-[0.3em] opacity-60">Manifest node currently locked.</p>
              </div>
              <Button onClick={() => router.push(`/driver/ride/${driver.currentJobId}`)} className="h-16 px-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-95 transition-all">
                  Resume Mission
              </Button>
          </div>
      )
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-32 bg-background text-foreground font-display transition-all duration-700">
        <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-4">
                <Link href="/driver/profile" className="relative group active:scale-95 transition-transform">
                    <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 group-hover:border-primary transition-all overflow-hidden shadow-xl">
                        <Avatar className="size-full rounded-xl">
                            <AvatarImage src={driver?.photoUrl} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary">{driver?.firstName[0]}</AvatarFallback>
                        </Avatar>
                    </div>
                    <div className={cn("absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background", driver?.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                </Link>
                <div>
                    <h2 className="text-lg font-black uppercase tracking-tighter leading-none">Pilot Terminal</h2>
                    <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-[10px] text-primary font-black uppercase tracking-[0.2em]">Node AM-04</span>
                        {driver?.isVerified && <ShieldCheck size={12} className="text-primary" />}
                    </div>
                </div>
            </div>
            <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary transition-all">
                <Link href="/notifications">
                    <Bell size={20} />
                    {hasUnread && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>}
                </Link>
            </Button>
        </header>

        <main className="p-6 space-y-10 max-w-5xl mx-auto w-full">
            <section className="bg-secondary/30 rounded-[2.5rem] p-8 border border-border/50 shadow-inner flex items-center justify-between group">
                <div className="space-y-1">
                    <p className="text-xl font-black uppercase tracking-tighter">{driver?.isOnline ? 'Broadcasting Identity' : 'Passive Protocol'}</p>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                        {driver?.isOnline ? 'Synchronizing with the mobility grid...' : 'Reconnect to receive missions'}
                    </p>
                </div>
                <Switch checked={driver?.isOnline || false} onCheckedChange={handleStatusChange} />
            </section>

            {activeRequest && rideDetails ? (
                <section className="animate-in zoom-in-95 duration-500">
                    <div className="bg-card border-2 border-primary rounded-[3rem] p-10 shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-64 bg-primary/5 rounded-full blur-[80px]"></div>
                        
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 mb-10 relative z-10">
                            <div className="flex items-center gap-6 flex-1">
                                <div className="size-16 rounded-3xl bg-primary flex items-center justify-center text-white shadow-2xl shadow-primary/30 relative">
                                    <Car size={32} />
                                    <div className="absolute inset-0 bg-white/10 rounded-3xl animate-pulse"></div>
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center gap-3">
                                        <h3 className="text-2xl font-black uppercase tracking-tighter leading-none">New Mission</h3>
                                        <Badge className="bg-primary/10 text-primary border-primary/20 font-black text-[9px] uppercase px-2.5 h-5 animate-pulse">URGENT</Badge>
                                    </div>
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Estimated 4 mins away</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-4xl font-black tracking-tighter text-foreground leading-none">₣{rideDetails.fare.toLocaleString()}</p>
                                <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mt-2">Verified Yield</p>
                            </div>
                        </div>

                        <div className="space-y-8 mb-12 relative pl-2">
                            <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border"></div>
                            <div className="flex gap-5 items-center relative z-10">
                                <div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg shadow-primary/40"></div>
                                <div className="flex-1 min-w-0">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Pick-Up Node</span>
                                    <p className="text-sm font-bold uppercase truncate pr-4 text-foreground">{rideDetails.pickupAddress}</p>
                                </div>
                            </div>
                            <div className="flex gap-5 items-center relative z-10">
                                <div className="size-3 rounded-full bg-foreground ring-4 ring-background"></div>
                                <div className="flex-1 min-w-0">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Drop-Off Node</span>
                                    <p className="text-sm font-bold uppercase truncate pr-4 text-foreground">{rideDetails.dropoffAddress}</p>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4 relative z-10">
                            <Button variant="ghost" onClick={() => setActiveRequest(null)} className="flex-1 h-16 rounded-2xl bg-secondary/50 hover:bg-destructive/10 text-muted-foreground hover:text-destructive font-black uppercase tracking-widest text-[11px] transition-all">Decline</Button>
                            <Button onClick={handleAccept} disabled={isActionLoading} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group overflow-hidden relative">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <span className="relative z-10">{isActionLoading ? 'Authorizing...' : 'Authorize Mission'}</span>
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
                            Scanning the mobility cluster for incoming manifests...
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
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Pilot Score</p>
                        <p className="text-3xl font-black tracking-tighter text-foreground">{driver?.rating?.toFixed(1) || '5.0'}</p>
                    </div>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-card border border-border/50 flex flex-col gap-2 shadow-sm group hover:border-primary/30 transition-all active:scale-[0.98]">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                        <Activity size={24} />
                    </div>
                    <div className="mt-4">
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Efficiency</p>
                        <p className="text-3xl font-black tracking-tighter text-foreground">98.4%</p>
                    </div>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-primary text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                    <div className="relative z-10 flex flex-col gap-2 h-full justify-between">
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-60">Status</p>
                            <p className="text-2xl font-black tracking-tighter">CERTIFIED</p>
                        </div>
                        <Badge variant="outline" className="w-fit border-white/20 text-white font-black text-[8px] uppercase tracking-widest px-2 h-5">Verified AM-04</Badge>
                    </div>
                    <ShieldCheck className="absolute -right-4 -bottom-4 size-24 opacity-10 rotate-12 group-hover:rotate-0 transition-transform duration-700" />
                </div>
            </div>
        </main>

        <nav className="fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2.5 flex items-center justify-around h-20 max-w-lg mx-auto transition-all duration-700">
            <Link href="/driver/dashboard" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-primary scale-110">
                <div className="bg-primary/10 p-2.5 rounded-2xl shadow-inner">
                    <LayoutDashboard size={20} className="stroke-[2.5px]" />
                </div>
                <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
            </Link>
            <Link href="/driver/wallet" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-muted-foreground opacity-60 hover:opacity-100 transition-all">
                <div className="p-2.5 rounded-2xl">
                    <Wallet size={20} />
                </div>
                <span className="text-[8px] font-black uppercase tracking-[0.2em]">Wallet</span>
            </Link>
            <Link href="/driver/profile" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-muted-foreground opacity-60 hover:opacity-100 transition-all">
                <div className="p-2.5 rounded-2xl">
                    <Settings size={20} />
                </div>
                <span className="text-[8px] font-black uppercase tracking-[0.2em]">Config</span>
            </Link>
        </nav>
    </div>
  );
}
