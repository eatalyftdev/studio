
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { doc, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase, ref, onChildAdded, off, remove, set } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Bell, Star, Car, CheckCircle, Clock, ChevronRight, Camera, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { playNotificationSound } from '@/lib/sound';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import { updateProfile } from 'firebase/auth';

type DriverProfile = {
  id: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  vehicleDetails: {
    model: string;
    licensePlate: string;
  };
  photoUrl?: string;
  currentJobId?: string;
};

type Ride = {
    id: string;
    userId: string;
    pickupLocation: string;
    dropoffLocation: string;
    fare: number;
    userName?: string;
    status: string;
    createdAt: any;
};

export default function DriverDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const { uploadFile, isUploading } = useS3Upload();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  const [availableRequests, setAvailableRequests] = useState<Ride[]>([]);
  const [presenceStopper, setPresenceStopper] = useState<(() => void) | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));
  }, []);

  const hasUnread = useMemo(() => {
    return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
  }, [activities, lastReadTimestamp]);

  const driverProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'drivers', user.uid);
  }, [firestore, user]);

  const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);
  
  const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
  const vehicleImage = PlaceHolderImages.find(p => p.id === 'vehicle-image-red');

  useEffect(() => {
    if (!driver || !rtdb || !firestore || !user) return;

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

  useEffect(() => {
    if (!rtdb || !driver?.isOnline) {
      setAvailableRequests([]);
      return;
    }

    const pendingRidesRef = ref(rtdb, 'pending_rides');
    const listener = onChildAdded(pendingRidesRef, (snapshot) => {
      const newRide = { id: snapshot.key, ...snapshot.val() } as Ride;
      setAvailableRequests((prev) => [newRide, ...prev.filter(r => r.id !== newRide.id)]);
      
      // Trigger platform notification sound for incoming mission
      playNotificationSound();
    });

    return () => {
      off(pendingRidesRef, 'child_added', listener);
    };
  }, [rtdb, driver?.isOnline]);

  const handleStatusChange = (isOnline: boolean) => {
    if (!driverProfileRef) return;
    const availability = isOnline ? 'available' : 'offline';
    runTransaction(firestore, async (tx) => {
      tx.update(driverProfileRef, { isOnline, availability, lastSeen: serverTimestamp() });
    }).then(() => {
      toast({ title: `You are now ${availability}` });
    }).catch((err) => {
      console.error("Failed to update status:", err);
      toast({ title: 'Status update failed', variant: 'destructive' });
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !user || !driverProfileRef) return;

      const result = await uploadFile(file, 'drivers');
      if (result) {
          // Sync to Driver Doc
          await updateDoc(driverProfileRef, { 
              photoUrl: result.publicUrl,
              updatedAt: serverTimestamp() 
          });
          // Sync to Central User Doc
          const userRef = doc(firestore!, 'users', user.uid);
          await updateDoc(userRef, { photoURL: result.publicUrl });
          // Sync to Auth Profile
          await updateProfile(user, { photoURL: result.publicUrl });
          
          toast({ title: "Pilot Node Synced", description: "Profile portrait updated." });
      }
  };

  async function acceptRide(ride: Ride) {
    if (!firestore || !user || !driverProfileRef || !driver || !rtdb) return;

    const rideRef = doc(firestore, 'rides', ride.id);
    const pendingRideRtdbRef = ref(rtdb, `pending_rides/${ride.id}`);
    const activeRideRtdbRef = ref(rtdb, `active_rides/${user.uid}/${ride.id}`);
    
    try {
        await set(activeRideRtdbRef, ride);
        await remove(pendingRideRtdbRef);

        await runTransaction(firestore, async (tx) => {
            const rideSnap = await tx.get(rideRef);
            if (!rideSnap.exists()) throw new Error('Ride not found');
            const rideData = rideSnap.data();
            if (rideData.status !== 'searching' || rideData.driverId) {
                throw new Error('Ride no longer available');
            }

            tx.update(rideRef, {
                driverId: user.uid,
                status: 'matched',
                publicToDrivers: false,
                assignedAt: serverTimestamp(),
            });

            tx.update(driverProfileRef, {
                availability: 'busy',
                currentJobId: ride.id,
                lastSeen: serverTimestamp(),
            });
        });
      
        setAvailableRequests(prev => prev.filter(r => r.id !== ride.id));
      
        await sendRideAcceptedNotification({
            userId: ride.userId,
            rideId: ride.id,
            driverName: driver.firstName
        });

        toast({ title: 'Ride accepted', description: 'Heading to pickup...' });
        router.push(`/driver/ride/${ride.id}`);

    } catch (err: any) {
        await set(pendingRideRtdbRef, ride);
        await remove(activeRideRtdbRef);
        console.error("Failed to accept ride:", err);
        toast({ title: 'Could not accept ride', description: err?.message || String(err), variant: 'destructive' });
    }
  }

  if (isUserLoading || isDriverLoading) return <LoadingSpinner />;
  
  if (driver?.currentJobId) {
      return (
          <div className="flex flex-col items-center justify-center min-h-screen text-center p-4 bg-background-dark text-white">
              <Car className="size-16 text-primary mb-4 animate-bounce" />
              <h2 className="text-2xl font-bold mb-2">Active Mission</h2>
              <p className="text-gray-400 mb-6">You have an ongoing ride request.</p>
              <Button onClick={() => router.push(`/driver/ride/${driver.currentJobId}`)} className="bg-primary hover:bg-red-600 px-8 py-6 text-lg font-bold rounded-xl shadow-lg shadow-primary/20">
                  Return to Active Ride
              </Button>
          </div>
      )
  }

  const currentRequest = availableRequests[0] || null;

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-20 bg-background-dark text-white font-display">
        {/* Top App Bar */}
        <div className="sticky top-0 z-50 flex items-center bg-background-dark/95 p-4 pb-2 justify-between border-b border-surface-highlight/20 backdrop-blur-md">
            <div className="flex items-center gap-3">
                <div className="relative group/avatar">
                    <Avatar className="size-10 border-2 border-primary">
                        <AvatarImage src={driver?.photoUrl || driverPortrait?.imageUrl} data-ai-hint="driver portrait" className="object-cover" />
                        <AvatarFallback>{driver?.firstName?.[0]}</AvatarFallback>
                    </Avatar>
                    <div className={cn("absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background-dark shadow-sm")}></div>
                    <input type="file" id="driver-avatar" className="sr-only" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                    <Label htmlFor="driver-avatar" className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer">
                        {isUploading ? <Loader2 className="size-4 animate-spin text-white" /> : <Camera className="size-4 text-white" />}
                    </Label>
                </div>
                <div className="flex flex-col">
                    <h2 className="text-lg font-bold leading-tight tracking-tight">Hello, {driver?.firstName || 'Driver'}</h2>
                    <span className="text-xs text-white/60 font-medium">Pro Driver • {driver?.rating?.toFixed(1) || '4.9'} <Star className="inline size-2.5 text-yellow-500 fill-current" /></span>
                </div>
            </div>
            <div className="flex items-center justify-end">
                <Button asChild variant="ghost" size="icon" className="relative flex items-center justify-center rounded-full size-10 bg-surface-highlight hover:bg-surface-highlight/80 transition-colors text-white">
                    <Link href="/notifications">
                        <Bell className="size-5" />
                        {hasUnread && (
                            <span className="absolute top-2 right-2.5 size-2 bg-primary rounded-full ring-2 ring-background-dark animate-pulse"></span>
                        )}
                    </Link>
                </Button>
            </div>
        </div>

        {/* Status & Availability */}
        <div className="px-4 pt-4 pb-2">
            <div className="flex flex-col gap-4 rounded-xl border border-surface-highlight bg-surface-dark p-5 shadow-lg relative overflow-hidden group">
                <div className="absolute -right-10 -top-10 w-32 h-32 bg-primary/10 rounded-full blur-2xl pointer-events-none group-hover:bg-primary/20 transition-all duration-500"></div>
                <div className="flex items-center justify-between z-10">
                    <div className="flex flex-col gap-1">
                        <p className="text-white text-lg font-bold leading-tight">{driver?.isOnline ? 'You are Online' : 'You are Offline'}</p>
                        <p className="text-white/60 text-sm font-normal">{driver?.isOnline ? 'Looking for missions nearby...' : 'Go online to receive requests.'}</p>
                    </div>
                    <Switch checked={driver?.isOnline || false} onCheckedChange={handleStatusChange} />
                </div>
            </div>
        </div>

        {/* Active Request Card */}
        {currentRequest ? (
            <div className="px-4 py-2 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <h3 className="text-white/80 text-xs font-bold uppercase tracking-widest mb-3 ml-1">Current Request</h3>
                <div className="rounded-2xl bg-gradient-to-br from-surface-highlight to-surface-dark border border-surface-highlight/50 p-5 shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                        <Car className="size-20" />
                    </div>
                    <div className="flex justify-between items-start mb-4 relative z-10">
                        <div className="flex gap-3 items-center">
                            <div className="bg-primary/20 p-2 rounded-xl text-primary border border-primary/20">
                                <Car className="size-6" />
                            </div>
                            <div>
                                <p className="font-bold text-lg leading-none">LyftGo</p>
                                <p className="text-xs text-white/50 mt-1.5 flex items-center gap-1"><Clock className="size-3"/> 4 min away</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-2xl font-bold text-white tracking-tighter">₣{currentRequest.fare.toLocaleString()}</p>
                            <p className="text-[10px] text-white/40 uppercase font-bold tracking-widest">Est. Revenue</p>
                        </div>
                    </div>
                    <div className="space-y-5 relative pl-2">
                        <div className="absolute left-[15px] top-3 bottom-8 w-0.5 border-l-2 border-dashed border-white/10 h-[45px]"></div>
                        <div className="flex gap-4 items-center relative z-10">
                            <div className="size-3 rounded-full border-2 border-primary bg-background-dark shrink-0"></div>
                            <div className="flex-1 min-w-0">
                                <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Pickup</p>
                                <p className="font-medium text-sm truncate text-white/90">{currentRequest.pickupLocation}</p>
                            </div>
                        </div>
                        <div className="flex gap-4 items-center relative z-10">
                            <div className="size-3 rounded-none rotate-45 bg-primary shrink-0"></div>
                            <div className="flex-1 min-w-0">
                                <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Dropoff</p>
                                <p className="font-medium text-sm truncate text-white/90">{currentRequest.dropoffLocation}</p>
                            </div>
                        </div>
                    </div>
                    <div className="flex gap-3 mt-8 relative z-10">
                        <Button variant="ghost" onClick={() => setAvailableRequests(prev => prev.slice(1))} className="flex-1 py-6 rounded-xl bg-white/5 text-white font-bold text-sm hover:bg-white/10 active:scale-95 transition-all">Decline</Button>
                        <Button onClick={() => acceptRide(currentRequest)} className="flex-[2] py-6 rounded-xl bg-primary text-white font-bold text-sm shadow-xl shadow-primary/30 active:scale-[0.98] transition-all group">
                            Accept Mission
                            <ChevronRight className="size-4 group-hover:translate-x-1 transition-transform" />
                        </Button>
                    </div>
                </div>
            </div>
        ) : (
             <div className="px-4 py-12 text-center text-white/20 flex flex-col items-center justify-center">
                <div className="size-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
                    <Car className="size-8 opacity-20" />
                </div>
                <p className="text-sm font-medium tracking-wide">Scanning for available missions...</p>
            </div>
        )}

        {/* Performance Grid */}
        <div className="px-4 py-4">
            <h3 className="text-white/80 text-xs font-bold uppercase tracking-widest mb-4 ml-1">Performance</h3>
            <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-dark border border-white/5 rounded-2xl p-4 flex flex-col items-start gap-3 shadow-sm group hover:border-primary/30 transition-colors">
                    <div className="bg-yellow-500/10 p-2 rounded-xl text-yellow-500 border border-yellow-500/20">
                        <Star className="size-5 fill-current" />
                    </div>
                    <div>
                        <p className="text-2xl font-bold text-white tracking-tighter">4.95</p>
                        <p className="text-[10px] text-white/40 uppercase font-bold tracking-widest">Global Rating</p>
                    </div>
                </div>
                <div className="bg-surface-dark border border-white/5 rounded-2xl p-4 flex flex-col items-start gap-3 shadow-sm group hover:border-primary/30 transition-colors">
                    <div className="bg-green-500/10 p-2 rounded-xl text-green-500 border border-green-500/20">
                        <CheckCircle className="size-5" />
                    </div>
                    <div>
                        <p className="text-2xl font-bold text-white tracking-tighter">98%</p>
                        <p className="text-[10px] text-white/40 uppercase font-bold tracking-widest">Acceptance</p>
                    </div>
                </div>
            </div>
        </div>

        {/* Management Menu */}
        <div className="px-4 py-4 mb-4">
            <h3 className="text-white/80 text-xs font-bold uppercase tracking-widest mb-4 ml-1">Management</h3>
            <div className="flex flex-col gap-2">
                <button className="flex items-center gap-4 p-4 rounded-2xl bg-surface-dark border border-white/5 hover:border-primary/30 transition-all w-full text-left group">
                    <div className="relative size-12 shrink-0 rounded-xl overflow-hidden border border-white/10">
                        <Avatar className="size-full rounded-none">
                            <AvatarImage src={vehicleImage?.imageUrl} className="object-cover" data-ai-hint="red tesla" />
                        </Avatar>
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm">Tesla Model 3</p>
                        <p className="text-white/40 text-[10px] font-bold uppercase tracking-wider mt-0.5">Red • {driver?.vehicleDetails?.licensePlate || 'EATA-99'}</p>
                    </div>
                    <ChevronRight className="size-5 text-white/20 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </button>
                <button className="flex items-center gap-4 p-4 rounded-2xl bg-surface-dark border border-white/5 hover:border-primary/30 transition-all w-full text-left group">
                    <div className="size-12 shrink-0 rounded-xl bg-surface-highlight flex items-center justify-center text-white/60 border border-white/5">
                        <Star className="size-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm">Profile Settings</p>
                        <p className="text-white/40 text-[10px] font-bold uppercase tracking-wider mt-0.5">Personal info, Documents</p>
                    </div>
                    <ChevronRight className="size-5 text-white/20 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </button>
            </div>
        </div>
    </div>
  );
}
