
'use client';

import React, { useMemo, useEffect, useState, useRef } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import {
  Bell,
  Star,
  CheckCircle,
  TrendingUp,
  MapPin,
  ChevronRight,
  Car,
  User,
  Settings,
  Wallet,
  Home,
  Map,
  X,
} from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { doc, getDoc, serverTimestamp, updateDoc, query, collection, where, orderBy, limit, collectionGroup, writeBatch, runTransaction } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { format, subDays, isToday } from 'date-fns';
import {
  ChartContainer,
} from '@/components/ui/chart';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';

const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
const vehicleImageRed = PlaceHolderImages.find(p => p.id === 'vehicle-image-red');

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
};

type Ride = {
    id: string;
    userId: string;
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    userName?: string;
    userPhoto?: string;
    status: 'searching' | 'matched' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled' | 'paid';
    createdAt: {
        toDate: () => Date;
    };
};


export default function DriverDashboardPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isDriver, setIsDriver] = React.useState<boolean | null>(null);
    const [incomingRide, setIncomingRide] = useState<Ride | null>(null);
    const notificationSoundRef = useRef<HTMLAudioElement>(null);
    const onlineSoundRef = useRef<HTMLAudioElement>(null);
    const offlineSoundRef = useRef<HTMLAudioElement>(null);

    const driverProfileRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'drivers', user.uid);
    }, [firestore, user]);

    const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);
    
    const rideRequestQuery = useMemoFirebase(() => {
        if (!firestore || !user || !driver?.isOnline || driver?.availability !== 'available') return null;
        return query(
            collection(firestore, 'rides'), 
            where('publicToDrivers', '==', true),
            orderBy('createdAt', 'desc'),
            limit(1)
        );
    }, [firestore, user, driver?.isOnline, driver?.availability]);
    
    const allRidesQuery = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return query(collection(firestore, 'rides'), where('driverId', '==', user.uid), orderBy('createdAt', 'desc'));
    }, [firestore, user]);

    const { data: rideRequests, isLoading: areRidesLoading } = useCollection<Ride>(rideRequestQuery);
    const { data: allRides, isLoading: areAllRidesLoading } = useCollection<Ride>(allRidesQuery);

     useEffect(() => {
        const fetchRideDetails = async () => {
            if (rideRequests && rideRequests.length > 0) {
                const ride = rideRequests[0];
                if (!firestore) return;
                
                if (ride.id !== incomingRide?.id) {
                    notificationSoundRef.current?.play().catch(e => console.error("Audio play failed:", e));
                }

                const userDocRef = doc(firestore, 'users', ride.userId);
                const userDoc = await getDoc(userDocRef);
                if (userDoc.exists()) {
                    const userData = userDoc.data();
                    setIncomingRide({
                        ...ride,
                        userName: `${userData.firstName} ${userData.lastName?.[0]}.`,
                        userPhoto: userData.photoURL
                    });
                } else {
                    setIncomingRide(ride);
                }
            } else {
                setIncomingRide(null);
            }
        };
        fetchRideDetails();
    }, [rideRequests, firestore, incomingRide?.id]);

    React.useEffect(() => {
        if (isUserLoading) return;
        if (!user) {
            router.replace('/login');
            return;
        }

        const checkRoleAndRedirect = async () => {
            if (!firestore) return;
            const driverDoc = await getDoc(doc(firestore, 'drivers', user.uid));
            if (driverDoc.exists()) {
                setIsDriver(true);
            } else {
                setIsDriver(false);
                router.replace('/dashboard');
            }
        };
        checkRoleAndRedirect();

    }, [user, isUserLoading, firestore, router]);

    const { todaysEarnings, totalTrips, incomeTrendData, acceptanceRate } = useMemo(() => {
        if (!allRides) {
            return { todaysEarnings: 0, totalTrips: 0, incomeTrendData: [], acceptanceRate: 100 };
        }

        const completedRides = allRides.filter(r => r.status === 'completed' && r.createdAt?.toDate);
        
        const earnings = completedRides
            .filter(r => isToday(r.createdAt.toDate()))
            .reduce((sum, r) => sum + r.fare, 0);

        const trips = completedRides.length;
        
        const salesByDay: { [key: string]: number } = {};
        const daysToShow = 7;
        for (let i = 0; i < daysToShow; i++) {
            const date = subDays(new Date(), i);
            salesByDay[format(date, 'eee')] = 0;
        }

        completedRides.forEach(ride => {
            const rideDate = ride.createdAt.toDate();
            if (rideDate >= subDays(new Date(), daysToShow - 1)) {
                const dayKey = format(rideDate, 'eee');
                salesByDay[dayKey] = (salesByDay[dayKey] || 0) + ride.fare;
            }
        });
        
        const trendData = Object.keys(salesByDay).map(day => ({
            day,
            uv: salesByDay[day]
        })).reverse();
        
        return {
            todaysEarnings: earnings,
            totalTrips: trips,
            incomeTrendData: trendData,
            acceptanceRate: 98 // Static for now, as decline logic is not in place
        };
    }, [allRides]);

    const handleStatusChange = (isOnline: boolean) => {
        if (!driverProfileRef) return;
        const availability = isOnline ? 'available' : 'offline';
        if (isOnline) {
            onlineSoundRef.current?.play().catch(e => console.error("Audio play failed:", e));
        } else {
            offlineSoundRef.current?.play().catch(e => console.error("Audio play failed:", e));
        }
        setDocumentNonBlocking(driverProfileRef, { isOnline, availability, lastSeen: serverTimestamp() }, { merge: true });
        toast({
            title: `You are now ${availability}`,
        });
    };
    
    const handleRideAccept = async () => {
        if (!incomingRide || !firestore || !user || !driver || !driverProfileRef) return;
        
        const rideRef = doc(firestore, 'rides', incomingRide.id);

        try {
            await runTransaction(firestore, async (tx) => {
                const rideSnap = await tx.get(rideRef);

                if (!rideSnap.exists() || rideSnap.data().status !== 'searching' || rideSnap.data().driverId) {
                    throw new Error("This ride is no longer available.");
                }

                tx.update(rideRef, { 
                    driverId: user.uid,
                    status: 'matched',
                    publicToDrivers: false,
                });
                tx.update(driverProfileRef, { availability: 'busy', currentJobId: incomingRide.id, jobType: 'ride' });
            });

            // Notify user in the background
            sendRideAcceptedNotification({
                userId: incomingRide.userId,
                rideId: incomingRide.id,
                driverName: driver.firstName,
            }).catch(console.error);


            toast({ title: 'Ride Accepted!', description: "Navigating to map..."});
            router.push(`/ride/${incomingRide.id}`);
        } catch (error: any) {
            toast({ title: 'Error accepting ride', description: error.message, variant: 'destructive'});
        }
    };

    const handleRideDecline = async () => {
        if (!incomingRide || !firestore) return;
        setIncomingRide(null); 
    }
    
    if (isUserLoading || isDriverLoading || isDriver === null || areRidesLoading || areAllRidesLoading) {
        return <LoadingSpinner />;
    }
    
    if (!driver || !isDriver) {
        return <LoadingSpinner />;
    }

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-24">
      <audio ref={notificationSoundRef} src="/notification.mp3" preload="auto" playsInline></audio>
      <audio ref={onlineSoundRef} src="/online.mp3" preload="auto" playsInline></audio>
      <audio ref={offlineSoundRef} src="/offline.mp3" preload="auto" playsInline></audio>
      <header className="sticky top-0 z-20 flex items-center bg-background-dark p-4 pb-2 justify-between border-b border-surface-highlight/20 backdrop-blur-md bg-opacity-90 dark:bg-opacity-90">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Avatar className="size-10 border-2 border-primary">
                <AvatarImage src={driver.photoUrl || driverPortrait?.imageUrl} />
                <AvatarFallback>{driver.firstName?.[0]}{driver.lastName?.[0]}</AvatarFallback>
            </Avatar>
            <div className="absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background-dark"></div>
          </div>
          <div className="flex flex-col">
            <h2 className="text-lg font-bold leading-tight tracking-tight">Hello, {driver.firstName}</h2>
            <span className="text-xs text-white/60 font-medium">Pro Driver • {driver.rating.toFixed(1)} <Star className="text-yellow-500 text-[10px] align-middle inline-block fill-current" /></span>
          </div>
        </div>
        <div className="flex items-center justify-end">
          <Link href="/notifications" className="flex items-center justify-center rounded-full size-10 bg-surface-highlight hover:bg-surface-highlight/80 transition-colors text-white relative">
            <Bell />
            <span className="absolute top-2 right-2 size-2 bg-primary rounded-full"></span>
          </Link>
        </div>
      </header>

    <main className="flex-1">
        <div className="px-4 pt-4 pb-2">
            <div className="flex flex-col gap-4 rounded-xl border border-surface-highlight bg-surface-dark p-5 shadow-lg relative overflow-hidden">
                <div className="absolute -right-10 -top-10 w-32 h-32 bg-primary/10 rounded-full blur-2xl pointer-events-none"></div>
                <div className="flex items-center justify-between z-10">
                    <div className="flex flex-col gap-1">
                        <p className="text-white text-lg font-bold leading-tight">You are {driver.isOnline ? 'Online' : 'Offline'}</p>
                        <p className="text-white/60 text-sm font-normal">{driver.isOnline ? 'Looking for rides nearby...' : 'You are not receiving ride requests.'}</p>
                    </div>
                    <Switch
                        checked={driver.isOnline}
                        onCheckedChange={handleStatusChange}
                        className="peer sr-only"
                        id="status-toggle"
                    />
                    <label htmlFor="status-toggle" className="relative flex h-[32px] w-[56px] cursor-pointer items-center rounded-full border-none bg-surface-highlight p-1 transition-colors has-[:checked]:bg-primary">
                        <div className="h-6 w-6 rounded-full bg-white shadow-sm transition-all peer-checked:translate-x-6"></div>
                    </label>
                </div>
            </div>
        </div>

        <div className="px-4 py-2">
            <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Current Request</h3>
             {incomingRide ? (
                <div className="rounded-xl bg-gradient-to-br from-surface-highlight to-surface-dark border border-surface-highlight/50 p-5 shadow-xl">
                    <div className="flex justify-between items-start mb-4">
                        <div className="flex gap-3 items-center">
                            <Avatar>
                                <AvatarImage src={incomingRide.userPhoto}/>
                                <AvatarFallback>{incomingRide.userName?.[0]}</AvatarFallback>
                            </Avatar>
                            <div>
                                <p className="font-bold text-lg">{incomingRide.userName}</p>
                                <p className="text-xs text-white/50">4 min away</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-2xl font-display font-bold text-white">₣{incomingRide.fare.toFixed(2)}</p>
                            <p className="text-xs text-white/50">Est. Fare</p>
                        </div>
                    </div>
                    <div className="space-y-4 relative">
                        <div className="absolute left-[11px] top-3 bottom-8 w-0.5 bg-white/10 border-l border-dashed border-white/20 h-[40px]"></div>
                        <div className="flex gap-3 items-center">
                            <div className="size-6 rounded-full border-2 border-primary bg-transparent shrink-0"></div>
                            <div className="flex-1">
                                <p className="text-xs text-white/50">Pickup</p>
                                <p className="font-medium text-sm truncate">{incomingRide.pickupAddress}</p>
                            </div>
                        </div>
                        <div className="flex gap-3 items-center">
                            <div className="size-6 rounded-full bg-primary flex items-center justify-center shrink-0">
                                <div className="size-2 bg-white rounded-full"></div>
                            </div>
                            <div className="flex-1">
                                <p className="text-xs text-white/50">Dropoff</p>
                                <p className="font-medium text-sm truncate">{incomingRide.dropoffAddress}</p>
                            </div>
                        </div>
                    </div>
                    <div className="flex gap-3 mt-6">
                        <Button onClick={handleRideDecline} variant="outline" className="flex-1 py-3 rounded-lg bg-white/5 text-white font-bold text-sm hover:bg-white/10 transition border-none">Decline</Button>
                        <Button onClick={handleRideAccept} className="flex-[2] py-3 rounded-lg bg-primary text-white font-bold text-sm shadow-[0_0_15px_rgba(242,13,13,0.4)] hover:shadow-[0_0_20px_rgba(242,13,13,0.6)] transition">Accept Ride</Button>
                    </div>
                </div>
            ) : (
                <div className="text-center text-white/40 py-10">No rides available</div>
            )}
        </div>

        <div className="px-4 py-4">
            <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Income Trend</h3>
            <div className="flex flex-col gap-2 rounded-xl bg-surface-dark border border-surface-highlight/50 p-5">
                <div className="flex justify-between items-end">
                    <div>
                        <p className="text-white/60 text-sm font-medium">Today's Earnings</p>
                        <p className="text-white tracking-tight text-3xl font-bold mt-1">₣{todaysEarnings.toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-1 bg-green-500/10 px-2 py-1 rounded text-green-400 text-sm font-bold">
                        <TrendingUp className="text-sm" />
                        <span>+15%</span>
                    </div>
                </div>
                <div className="w-full h-[120px] mt-4">
                    <ResponsiveContainer width="100%" height="100%">
                       <AreaChart data={incomeTrendData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#f20d0d" stopOpacity={0.3} />
                                    <stop offset="100%" stopColor="#f20d0d" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <Area type="monotone" dataKey="uv" stroke="#f20d0d" fill="url(#chartGradient)" strokeWidth={3} dot={false} activeDot={{r: 4, stroke: 'white', strokeWidth: 2}}/>
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex justify-between text-xs text-white/30 font-medium mt-2">
                    {incomeTrendData.map(d => <span key={d.day}>{d.day}</span>)}
                </div>
            </div>
        </div>

        <div className="px-4 py-2">
            <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-yellow-500/20 p-2 rounded-full mb-2 text-yellow-500"><Star/></div>
                    <p className="text-xl font-bold text-white">{driver.rating.toFixed(2)}</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">Rating</p>
                </div>
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-green-500/20 p-2 rounded-full mb-2 text-green-500"><CheckCircle/></div>
                    <p className="text-xl font-bold text-white">{acceptanceRate}%</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">Acceptance</p>
                </div>
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-blue-500/20 p-2 rounded-full mb-2 text-blue-500"><Car/></div>
                    <p className="text-xl font-bold text-white">{totalTrips}</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">Total Trips</p>
                </div>
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-purple-500/20 p-2 rounded-full mb-2 text-purple-500"><TrendingUp/></div>
                    <p className="text-xl font-bold text-white">99%</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">On-Time</p>
                </div>
            </div>
        </div>
        
         <div className="px-4 py-4 mb-4">
            <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Management</h3>
            <div className="flex flex-col gap-2">
                <button className="flex items-center gap-4 p-4 rounded-xl bg-surface-dark border border-surface-highlight/30 hover:bg-surface-highlight/50 transition w-full text-left group">
                    <div className="relative size-12 shrink-0 rounded-lg overflow-hidden bg-white/5">
                        {vehicleImageRed && <div className="w-full h-full bg-center bg-cover" style={{backgroundImage: `url("${vehicleImageRed.imageUrl}")`}}></div>}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm">{driver.vehicleDetails.model}</p>
                        <p className="text-white/50 text-xs">{driver.vehicleDetails.licensePlate}</p>
                    </div>
                    <ChevronRight className="text-white/30 group-hover:text-primary transition-colors"/>
                </button>
                 <button className="flex items-center gap-4 p-4 rounded-xl bg-surface-dark border border-surface-highlight/30 hover:bg-surface-highlight/50 transition w-full text-left group">
                    <div className="size-12 shrink-0 rounded-lg bg-surface-highlight flex items-center justify-center text-white/80"><User /></div>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm">Profile Settings</p>
                        <p className="text-white/50 text-xs">Personal info, Bio</p>
                    </div>
                    <ChevronRight className="text-white/30 group-hover:text-primary transition-colors"/>
                </button>
            </div>
        </div>
    </main>
    </div>
  );
}

  

    