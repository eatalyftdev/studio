'use client';

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { BorderAvatar } from '@/components/shadcn-space/avatar/avatar-04';
import type { User } from "@firebase/auth";
import { Bell, MapPin } from "lucide-react";
import { useGeolocation } from "@/hooks/use-geolocation";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import { useUserNotifications } from "@/hooks/use-user-notifications";
import { useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";

type DashboardHeaderProps = {
  user: User;
};

export function DashboardHeader({ user }: DashboardHeaderProps) {
  const { location } = useGeolocation();
  const firestore = useFirestore();
  const [cityName, setCityName] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const { activities } = useUserNotifications(user.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  // Real-time synchronization with the Identity Hub (Firestore)
  const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', user.uid) : null, [firestore, user.uid]);
  const { data: profile } = useDoc(userRef);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const hasValidKey = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

    if (location && hasValidKey) {
      fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${location.latitude},${location.longitude}&key=${apiKey}`)
        .then(response => response.json())
        .then(data => {
          if (data.results && data.results.length > 0) {
            const city = data.results[0].address_components.find(
              (c: any) => c.types.includes("locality")
            );
            setCityName(city?.long_name || 'Cameroon Hub');
          }
        }).catch(console.error);
    }

    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location]);

  const hasUnread = useMemo(() => {
    return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
  }, [activities, lastReadTimestamp]);

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };

  const displayName = profile?.firstName ? `${profile.firstName} ${profile.lastName || ''}` : user.displayName;
  const photoURL = profile?.photoURL || user.photoURL || '';

  return (
    <header className={cn(
        "sticky top-0 z-50 transition-all duration-500 w-full",
        isScrolled ? "bg-background/80 backdrop-blur-xl border-b border-border/50 pt-4 pb-3" : "bg-transparent pt-4 pb-4"
    )}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/profile" className="relative group active:scale-95 transition-transform shrink-0">
            {photoURL ? (
              <BorderAvatar
                className="size-12 md:size-14"
                src={photoURL}
                alt={displayName || 'User'}
                fallback={getInitials(displayName)}
              />
            ) : (
              <Avatar className="size-12 border-2 border-primary/20 shadow-sm md:size-14">
                <AvatarFallback className="bg-secondary font-black text-primary">{getInitials(displayName)}</AvatarFallback>
              </Avatar>
            )}
            <div className="absolute -bottom-1 -right-1 size-4 rounded-full border-4 border-background bg-green-500 md:size-5"></div>
          </Link>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] text-muted-foreground font-black uppercase tracking-[0.2em] mb-0.5 opacity-60">Horizon Core Identity</span>
            <div className="flex items-center gap-2.5 text-foreground">
                <h2 className="text-xl md:text-2xl font-black tracking-tighter uppercase leading-none truncate">
                    {profile?.firstName || user.displayName?.split(' ')[0] || 'User'}
                </h2>
                {cityName && (
                    <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary border border-border/50">
                        <MapPin className="size-3 text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-widest">{cityName}</span>
                    </div>
                )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-6 mr-6">
                {['Rides', 'Eatz', 'Send', 'Travey'].map(link => (
                    <Link key={link} href={`/${link.toLowerCase()}`} className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground hover:text-primary transition-colors">{link}</Link>
                ))}
            </div>
            <Button asChild variant="ghost" size="icon" className="relative size-11 md:size-12 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground transition-all border border-border/50">
                <Link href="/user/notifications">
                    <Bell className="size-5 md:size-6" />
                    {hasUnread && (
                        <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>
                    )}
                </Link>
            </Button>
        </div>
      </div>
    </header>
  );
}
