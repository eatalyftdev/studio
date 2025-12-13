
'use client';

import { Area, AreaChart } from 'recharts';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartConfig,
} from '@/components/ui/chart';
import {
    CheckCircle,
    TrendingUp,
    Bell,
    Wallet,
    PersonStanding,
    Plus,
    Check,
    ChevronRight,
    Star, 
    Package,
    Hourglass,
    Phone,
    MessageSquare,
} from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Image from 'next/image';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const chartData = [
    { month: "Jan", earnings: 186 },
    { month: "Feb", earnings: 305 },
    { month: "Mar", earnings: 237 },
    { month: "Apr", earnings: 200 },
    { month: "May", earnings: 280 },
    { month: "Jun", earnings: 320 },
]

const chartConfig = {
  earnings: {
    label: 'Earnings',
    color: 'hsl(var(--primary))',
  },
} satisfies ChartConfig;

const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
const vehicleImage = PlaceHolderImages.find(p => p.id === 'vehicle-image-red');

type DriverProfile = {
  id: string;
  firstName: string;
  isVerified: boolean;
  status: 'online' | 'offline' | 'pending_approval';
};


export default function DriverDashboardPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isDriver, setIsDriver] = useState<boolean | null>(null);

    const driverProfileRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'drivers', user.uid);
    }, [firestore, user]);

    const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);

    useEffect(() => {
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
                router.replace('/dashboard'); // Not a driver, send to user dashboard
            }
        };
        checkRoleAndRedirect();

    }, [user, isUserLoading, firestore, router]);

    const handleStatusChange = (isOnline: boolean) => {
        if (!driverProfileRef) return;
        const newStatus = isOnline ? 'online' : 'offline';
        setDocumentNonBlocking(driverProfileRef, { status: newStatus }, { merge: true });
        toast({
            title: `You are now ${newStatus}`,
        });
    };
    
    // Hardcoded rideId for demonstration. In a real app, this would come from a query of active ride requests.
    const mockRideId = 'ride-1';

    if (isUserLoading || isDriverLoading || isDriver === null) {
        return <LoadingSpinner />;
    }
    
    // Fallback if driver doc doesn't exist for some reason
    if (!driver || !isDriver) {
        // The useEffect above will handle redirection
        return <LoadingSpinner />;
    }

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-20">
      {/* Top App Bar */}
      <header className="sticky top-0 z-20 flex items-center bg-background/90 p-4 pb-2 justify-between border-b border-surface-highlight/20 backdrop-blur-md dark:bg-opacity-90">
        <div className="flex items-center gap-3">
          <div className="relative">
             {driverPortrait && (
                <Avatar className="size-10 border-2 border-primary">
                    <AvatarImage src={driverPortrait.imageUrl} alt={driverPortrait.description} />
                    <AvatarFallback>{driver.firstName?.[0] || 'D'}</AvatarFallback>
                </Avatar>
             )}
            <div className="absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background-dark"></div>
          </div>
          <div className="flex flex-col">
            <h2 className="text-lg font-bold leading-tight tracking-tight">
              Hello, {driver.firstName}
            </h2>
            <span className="text-xs text-white/60 font-medium flex items-center">
              Pro Driver • 4.9 <Star className="text-yellow-500 text-[10px] align-middle inline-block fill-yellow-500 ml-1" />
            </span>
          </div>
        </div>
        <div className="flex items-center justify-end">
          <Button variant="ghost" size="icon" className="flex items-center justify-center rounded-full size-10 bg-surface-highlight hover:bg-surface-highlight/80 transition-colors text-white relative">
            <Bell />
            <span className="absolute top-2 right-2 size-2 bg-primary rounded-full"></span>
          </Button>
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4">
        {/* Status & Availability */}
        <div className="px-4 pt-4 pb-2">
            <div className="flex flex-col gap-4 rounded-xl border border-surface-highlight bg-surface-dark p-5 shadow-lg relative overflow-hidden">
                <div className="absolute -right-10 -top-10 w-32 h-32 bg-primary/10 rounded-full blur-2xl pointer-events-none"></div>
                <div className="flex items-center justify-between z-10">
                    <div className="flex flex-col gap-1">
                        <p className="text-white text-lg font-bold leading-tight capitalize">
                             {driver.status === 'pending_approval' ? 'Pending Approval' : `You are ${driver.status}`}
                        </p>
                        <p className="text-white/60 text-sm font-normal">
                             {driver.isVerified ? (driver.status === 'online' ? 'Looking for rides nearby...' : 'You are not accepting rides.') : 'Your account is under review.'}
                        </p>
                    </div>
                    <Switch 
                        checked={driver.status === 'online'} 
                        onCheckedChange={handleStatusChange}
                        disabled={!driver.isVerified} 
                        className="data-[state=checked]:bg-primary data-[state=unchecked]:bg-surface-highlight" />
                </div>
            </div>
        </div>

        {driver.isVerified ? (
            <div className="px-4 py-2">
              <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Current Request</h3>
              <div className="rounded-xl bg-gradient-to-br from-surface-highlight to-surface-dark border border-surface-highlight/50 p-5 shadow-xl">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex gap-3 items-center">
                    <div className="bg-white/10 p-2 rounded-lg">
                      <Package />
                    </div>
                    <div>
                      <p className="font-bold text-lg">Eata-X</p>
                      <p className="text-xs text-white/50">4 min away</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-display font-bold text-white">₣2,450</p>
                    <p className="text-xs text-white/50">Est. Fare</p>
                  </div>
                </div>
                <div className="space-y-4 relative">
                  <div className="absolute left-[11px] top-3 bottom-8 w-0.5 bg-white/10 border-l border-dashed border-white/20 h-[40px]"></div>
                  <div className="flex gap-3 items-center">
                    <div className="size-6 rounded-full border-2 border-primary bg-transparent shrink-0"></div>
                    <div className="flex-1">
                      <p className="text-xs text-white/50">Pickup</p>
                      <p className="font-medium text-sm truncate">
                        Italian Bistro, 5th Ave
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="size-6 rounded-full bg-primary flex items-center justify-center shrink-0">
                      <div className="size-2 bg-white rounded-full"></div>
                    </div>
                    <div className="flex-1">
                      <p className="text-xs text-white/50">Dropoff</p>
                      <p className="font-medium text-sm truncate">
                        405 Tech Park, Block B
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex gap-3 mt-6">
                    <Button variant="outline" size="icon" asChild>
                        <a href="tel:+237676998732">
                           <Phone />
                        </a>
                    </Button>
                     <Button variant="outline" size="icon" asChild>
                        <Link href="/chat/ride-123">
                           <MessageSquare />
                        </Link>
                    </Button>
                  <Button className="flex-[2] py-3 h-auto rounded-lg text-white font-bold text-sm shadow-[0_0_15px_rgba(242,13,13,0.4)] hover:shadow-[0_0_20px_rgba(242,13,13,0.6)] transition" onClick={() => router.push(`/driver/ride/${mockRideId}`)}>
                    Accept Ride
                  </Button>
                </div>
              </div>
            </div>
        ) : (
             <div className="px-4 py-2">
                <div className="rounded-xl bg-gradient-to-br from-yellow-500/10 to-yellow-700/10 border border-yellow-500/30 p-5 text-center">
                    <Hourglass className="mx-auto h-10 w-10 text-yellow-400 mb-3" />
                    <h3 className="text-lg font-bold text-white">Verification Pending</h3>
                    <p className="text-sm text-yellow-200/80 mt-1">
                        Your account is currently under review by our team. You will be notified once your profile is verified. You cannot accept rides until you are verified.
                    </p>
                </div>
            </div>
        )}
        
        {/* Earnings Chart */}
        <div className="px-4 py-4">
            <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Income Trend</h3>
            <div className="flex flex-col gap-2 rounded-xl bg-surface-dark border border-surface-highlight/50 p-5">
                <div className="flex justify-between items-end">
                    <div>
                        <p className="text-white/60 text-sm font-medium">Today's Earnings</p>
                        <p className="text-white tracking-tight text-3xl font-bold mt-1">₣14,250</p>
                    </div>
                    <div className="flex items-center gap-1 bg-green-500/10 px-2 py-1 rounded text-green-400 text-sm font-bold">
                        <TrendingUp className="h-4 w-4" />
                        <span>+15%</span>
                    </div>
                </div>
                 <ChartContainer config={chartConfig} className="w-full h-[120px] mt-4">
                    <AreaChart
                        accessibilityLayer
                        data={chartData}
                        margin={{ left: 0, right: 0, top: 0, bottom: 0 }}
                    >
                        <defs>
                        <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-earnings)" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="var(--color-earnings)" stopOpacity={0}/>
                        </linearGradient>
                        </defs>
                        <ChartTooltip
                            cursor={false}
                            content={<ChartTooltipContent indicator="dot" hideLabel />}
                        />
                        <Area dataKey="earnings" type="natural" fill="url(#chartGradient)" stroke="var(--color-earnings)" stackId="a" />
                    </AreaChart>
                </ChartContainer>
                <div className="flex justify-between text-xs text-white/30 font-medium mt-2">
                    <span>8 AM</span>
                    <span>10 AM</span>
                    <span>12 PM</span>
                    <span>2 PM</span>
                    <span>4 PM</span>
                </div>
            </div>
        </div>

        {/* Stats Grid */}
        <div className="px-4 py-2">
            <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-yellow-500/20 p-2 rounded-full mb-2"><Star className="text-yellow-500" /></div>
                    <p className="text-xl font-bold text-white">4.95</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">Rating</p>
                </div>
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                     <div className="bg-green-500/20 p-2 rounded-full mb-2"><CheckCircle className="text-green-500" /></div>
                    <p className="text-xl font-bold text-white">98%</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">Acceptance</p>
                </div>
                 <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-blue-500/20 p-2 rounded-full mb-2"><Package className="text-blue-500" /></div>
                    <p className="text-xl font-bold text-white">1,240</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">Total Trips</p>
                </div>
                <div className="bg-surface-highlight/40 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                    <div className="bg-purple-500/20 p-2 rounded-full mb-2"><Wallet className="text-purple-500" /></div>
                    <p className="text-xl font-bold text-white">99%</p>
                    <p className="text-xs text-white/50 uppercase tracking-wide">On-Time</p>
                </div>
            </div>
        </div>
        
        {/* Management Menu */}
        <div className="px-4 py-4 mb-4">
            <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Management</h3>
            <div className="flex flex-col gap-2">
                 <button className="flex items-center gap-4 p-4 rounded-xl bg-surface-dark border border-surface-highlight/30 hover:bg-surface-highlight/50 transition w-full text-left group">
                    <div className="relative size-12 shrink-0 rounded-lg overflow-hidden bg-white/5">
                        {vehicleImage && <Image src={vehicleImage.imageUrl} alt={vehicleImage.description} fill className="object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm">Tesla Model 3</p>
                        <p className="text-white/50 text-xs">Red • EATA-99</p>
                    </div>
                    <ChevronRight className="text-white/30 group-hover:text-primary transition-colors" />
                </button>
                <button className="flex items-center gap-4 p-4 rounded-xl bg-surface-dark border border-surface-highlight/30 hover:bg-surface-highlight/50 transition w-full text-left group">
                    <div className="size-12 shrink-0 rounded-lg bg-surface-highlight flex items-center justify-center">
                        <PersonStanding className="text-white/80" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm">Profile Settings</p>
                        <p className="text-white/50 text-xs">Personal info, Bio</p>
                    </div>
                    <ChevronRight className="text-white/30 group-hover:text-primary transition-colors" />
                </button>
            </div>
        </div>
      </main>
    </div>
  );
}
