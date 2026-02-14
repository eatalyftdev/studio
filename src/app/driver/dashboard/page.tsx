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
import { Bell, Star, Car, CheckCircle, Clock, ChevronRight, Activity, X, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { playNotificationSound } from '@/lib/sound';
import { useDriverActions } from '@/hooks/useDriverActions';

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
          <div className="flex h-screen flex-col items-center justify-center p-8 bg-background-dark text-center gap-6">
              <Car className="size-16 text-primary animate-bounce shadow-2xl shadow-primary/20" />
              <div className="space-y-2">
                <h2 className="text-2xl font-black uppercase tracking-tighter text-white">Active Mission</h2>
                <p className="text-xs text-[#cb9090] font-bold uppercase tracking-widest opacity-60">Return to your ongoing route manifest.</p>
              </div>
              <Button onClick={() => router.push(`/driver/ride/${driver.currentJobId}`)} className="h-16 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest">
                  Resume Mission
              </Button>
          </div>
      )
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-32 bg-background-dark text-white font-display">
        <header className="sticky top-0 z-50 bg-background-dark/95 p-6 pb-4 border-b border-white/5 backdrop-blur-md flex items-center justify-between">
            <div className="flex items-center gap-4">
                <Avatar className="size-12 border-2 border-primary p-0.5 shadow-xl">
                    <AvatarImage src={driver?.photoUrl} className="object-cover" />
                    <AvatarFallback className="font-black bg-secondary text-primary">{driver?.firstName[0]}</AvatarFallback>
                </Avatar>
                <div>
                    <h2 className="text-lg font-black uppercase tracking-tighter leading-none">Pilot Dashboard</h2>
                    <span className="text-[10px] text-primary font-black uppercase tracking-[0.2em] mt-1.5 block">Node ID: {user?.uid.substring(0,8).toUpperCase()}</span>
                </div>
            </div>
            <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-white/5 hover:bg-white/10 transition-all">
                <Link href="/notifications">
                    <Bell size={20} />
                    {hasUnread && <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background-dark"></span>}
                </Link>
            </Button>
        </header>

        <main className="p-6 space-y-8 max-w-md mx-auto w-full">
            <section className="bg-white/5 rounded-[2.5rem] p-8 border border-white/10 shadow-inner flex items-center justify-between group">
                <div className="space-y-1">
                    <p className="text-lg font-black uppercase tracking-tighter">{driver?.isOnline ? 'Broadcasting Presence' : 'Passive Node'}</p>
                    <p className="text-[9px] font-bold text-[#cb9090] uppercase tracking-widest opacity-60">
                        {driver?.isOnline ? 'Scanning for mission manifests...' : 'Go online to receive assignments'}
                    </p>
                </div>
                <Switch checked={driver?.isOnline || false} onCheckedChange={handleStatusChange} />
            </section>

            {activeRequest && rideDetails ? (
                <section className="animate-in zoom-in-95 duration-500">
                    <div className="bg-primary/10 rounded-[2.5rem] border-2 border-primary p-8 shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-4 -bottom-4 size-32 bg-primary opacity-5 rounded-full blur-3xl"></div>
                        <div className="flex justify-between items-start mb-8 relative z-10">
                            <div className="flex items-center gap-4">
                                <div className="size-14 rounded-2xl bg-primary flex items-center justify-center text-white shadow-xl shadow-primary/30">
                                    <Car size={28} />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-xl font-black uppercase tracking-tighter leading-none">New Ride</h3>
                                    <Badge className="bg-primary text-white border-none font-black text-[8px] uppercase px-2 h-4">4 mins away</Badge>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-3xl font-black tracking-tighter text-white leading-none">₣{rideDetails.fare.toLocaleString()}</p>
                                <p className="text-[9px] font-bold text-[#cb9090] uppercase tracking-widest mt-1">Est. Revenue</p>
                            </div>
                        </div>

                        <div className="space-y-6 relative pl-2 mb-10">
                            <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-white/10"></div>
                            <div className="flex gap-4 items-center relative z-10">
                                <div className="size-2 rounded-full bg-primary ring-4 ring-background-dark shadow-[0_0_10px_rgba(242,13,13,0.6)]"></div>
                                <p className="text-xs font-bold uppercase truncate pr-4 text-white/80">{rideDetails.pickupAddress}</p>
                            </div>
                            <div className="flex gap-4 items-center relative z-10">
                                <div className="size-2 rounded-full bg-white ring-4 ring-background-dark"></div>
                                <p className="text-xs font-bold uppercase truncate pr-4 text-white/80">{rideDetails.dropoffAddress}</p>
                            </div>
                        </div>

                        <div className="flex gap-3 relative z-10">
                            <Button variant="ghost" onClick={() => setActiveRequest(null)} className="flex-1 h-16 rounded-2xl bg-white/5 hover:bg-destructive/10 text-white/60 hover:text-destructive font-black uppercase tracking-widest text-[10px]">Decline</Button>
                            <Button onClick={handleAccept} disabled={isActionLoading} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-2xl shadow-primary/40 group">
                                {isActionLoading ? 'Authorizing...' : 'Accept Mission'}
                                <ArrowRight size={16} className="ml-2 group-hover:translate-x-1 transition-transform" />
                            </Button>
                        </div>
                    </div>
                </section>
            ) : (
                <section className="py-24 text-center flex flex-col items-center gap-4 opacity-20 grayscale border-2 border-dashed border-white/10 rounded-[3rem] bg-white/5">
                    <Activity size={48} className="text-muted-foreground mb-6" />
                    <h3 className="text-xl font-black uppercase tracking-tighter text-white">Passive State</h3>
                    <p className="mt-2 text-[10px] font-bold text-[#cb9090] uppercase tracking-widest max-w-[200px] text-center leading-relaxed">
                        Scanning the local grid for incoming mobility requests...
                    </p>
                </section>
            )}

            <div className="grid grid-cols-2 gap-4">
                <div className="p-6 rounded-[2rem] bg-white/5 border border-white/5 flex flex-col gap-1 shadow-sm group hover:border-primary/20 transition-all">
                    <Star className="size-5 text-amber-500 mb-2 fill-current" />
                    <p className="text-2xl font-black tracking-tighter text-white">{driver?.rating?.toFixed(1) || '5.0'}</p>
                    <p className="text-[8px] font-black text-[#cb9090] uppercase tracking-widest">Pilot Score</p>
                </div>
                <div className="p-6 rounded-[2rem] bg-white/5 border border-white/5 flex flex-col gap-1 shadow-sm group hover:border-primary/20 transition-all">
                    <Activity size={20} className="text-primary mb-2" />
                    <p className="text-2xl font-black tracking-tighter text-white">98%</p>
                    <p className="text-[8px] font-black text-[#cb9090] uppercase tracking-widest">Accuracy</p>
                </div>
            </div>
        </main>

        <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6">
            <div className="bg-primary/10 backdrop-blur-xl border border-primary/20 rounded-full px-6 py-2 pointer-events-auto flex items-center gap-3 shadow-2xl">
                <div className="size-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[9px] font-black uppercase tracking-[0.3em] text-primary">Authority: Node AM-04</span>
            </div>
        </div>
    </div>
  );
}
