'use client';

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User } from "firebase/auth";
import { Bell, MapPin } from "lucide-react";
import { useGeolocation } from "@/hooks/use-geolocation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "../ui/button";

type DashboardHeaderProps = {
  user: User;
};

export function DashboardHeader({ user }: DashboardHeaderProps) {
  const { location } = useGeolocation();
  const [cityName, setCityName] = useState<string | null>(null);

  useEffect(() => {
    if (location) {
      // Basic reverse geocoding
      fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${location.latitude},${location.longitude}&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`)
        .then(response => response.json())
        .then(data => {
          if (data.results && data.results.length > 0) {
            const city = data.results[0].address_components.find(
              (c: any) => c.types.includes("locality")
            );
            setCityName(city?.long_name || 'Current Location');
          }
        }).catch(console.error);
    }
  }, [location]);


  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };

  const getFirstName = () => {
    if (!user.displayName) return "User";
    return user.displayName.split(' ')[0];
  }

  return (
    <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md transition-colors duration-300">
      <div className="flex items-center p-4 pb-2 justify-between">
        <div className="flex items-center gap-3">
          <div className="relative group cursor-pointer">
            <Avatar className="size-10 ring-2 ring-primary/50">
              <AvatarImage src={user.photoURL || ''} alt={user.displayName || 'User'} />
              <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
            </Avatar>
            <div className="absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background"></div>
          </div>
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Welcome Back, {getFirstName()}</span>
            {cityName && (
              <div className="flex items-center gap-1 text-primary">
                <MapPin className="h-4 w-4" />
                <h2 className="text-sm font-bold leading-none tracking-tight">{cityName}</h2>
              </div>
            )}
          </div>
        </div>
        <Button asChild variant="ghost" className="relative flex items-center justify-center rounded-full size-10 bg-secondary text-foreground hover:bg-muted transition-colors">
          <Link href="/notifications">
            <Bell className="h-6 w-6" />
            <span className="absolute top-2 right-2.5 size-2 bg-primary rounded-full animate-pulse"></span>
          </Link>
        </Button>
      </div>
    </header>
  );
}
