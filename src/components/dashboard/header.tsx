'use client';

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User } from "firebase/auth";
import { Bell, MapPin } from "lucide-react";
import { useGeolocation } from "@/hooks/use-geolocation";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import { useUserNotifications } from "@/hooks/use-user-notifications";

type DashboardHeaderProps = {
  user: User;
};

export function DashboardHeader({ user }: DashboardHeaderProps) {
  const { location } = useGeolocation();
  const [cityName, setCityName] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const { activities } = useUserNotifications(user.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));

    if (location && process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
      fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${location.latitude},${location.longitude}&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`)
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

  return (
    <header className={cn(
        "sticky top-0 z-50 transition-all duration-500 px-6 py-4",
        isScrolled ? "bg-background/80 backdrop-blur-xl border-b border-border/50" : "bg-transparent"
    )}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/profile" className="relative group active:scale-95 transition-transform">
            <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 group-hover:border-primary transition-all overflow-hidden">
                <Avatar className="size-full rounded-xl">
                    <AvatarImage src={user.photoURL || ''} alt={user.displayName || 'User'} />
                    <AvatarFallback className="font-black bg-secondary text-primary">{getInitials(user.displayName)}</AvatarFallback>
                </Avatar>
            </div>
            <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-4 border-background"></div>
          </Link>
          <div className="flex flex-col">
            <span className="text-[10px] text-muted-foreground font-black uppercase tracking-[0.2em] mb-0.5">Welcome Hub</span>
            <div className="flex items-center gap-1.5 text-foreground">
                <h2 className="text-lg font-black tracking-tighter uppercase leading-none">
                    {user.displayName?.split(' ')[0] || 'User'}
                </h2>
                {cityName && (
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary border border-border/50 scale-90 origin-left">
                        <MapPin className="size-2.5 text-primary" />
                        <span className="text-[8px] font-black uppercase tracking-widest">{cityName}</span>
                    </div>
                )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground transition-all">
                <Link href="/notifications">
                    <Bell className="size-5" />
                    {hasUnread && (
                        <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>
                    )}
                </Link>
            </Button>
        </div>
      </div>
    </header>
  );
}
