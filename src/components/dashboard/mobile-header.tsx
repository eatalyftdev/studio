'use client';

/**
 * Mobile Dashboard Header — matches the new design system.
 * Logo + notification bell (with badge) + EataPay wallet pill.
 * Includes location selector + search bar in a second row.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, MapPin, Search, ChevronDown, Wallet as WalletIcon, X } from 'lucide-react';
import { useUser } from '@/firebase';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

type MobileHeaderProps = {
  walletBalance: number;
};

export function MobileHeader({ walletBalance }: MobileHeaderProps) {
  const { user } = useUser();
  const router = useRouter();
  const { location } = useGeolocation();
  const [cityName, setCityName] = useState('Cameroon');
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
  const [searchValue, setSearchValue] = useState('');

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    router.push(q ? `/services?search=${encodeURIComponent(q)}` : '/services');
  };

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const hasValidKey = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
    if (location && hasValidKey) {
      fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${location.latitude},${location.longitude}&key=${apiKey}`)
        .then(r => r.json())
        .then(data => {
          if (data.results?.length) {
            const city = data.results[0].address_components.find((c: any) => c.types.includes('locality'));
            const country = data.results[0].address_components.find((c: any) => c.types.includes('country'));
            setCityName(`${city?.long_name || 'City'}, ${country?.long_name || 'Cameroon'}`);
          }
        }).catch(() => {});
    }
  }, [location]);

  const unreadCount = useMemo(
    () => activities.filter(a => a.timestamp.getTime() > lastReadTimestamp).length,
    [activities, lastReadTimestamp]
  );

  const formattedBalance = useMemo(() => {
    if (walletBalance >= 1000) return `${(walletBalance / 1000).toFixed(0)}K`;
    return walletBalance.toFixed(0);
  }, [walletBalance]);

  return (
    <header
      className="sticky top-0 z-40 bg-background/95 backdrop-blur-xl border-b border-border/30"
      style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}
    >
      <div className="px-5 pt-3 pb-3 space-y-3">
        {/* Top row: Logo + Bell + EataPay pill */}
        <div className="flex items-center justify-between">
          <Link href="/user/dashboard" className="flex items-center gap-0.5 active:scale-95 transition-transform">
            <span className="text-foreground text-2xl font-black tracking-tighter">EATA</span>
            <span className="text-primary text-2xl font-black tracking-tighter">LYFT</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/user/notifications"
              className="relative size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[9px] font-black flex items-center justify-center border-2 border-background">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <Link
              href="/profile/wallet"
              className="flex items-center gap-2 h-10 px-3 rounded-full bg-foreground text-background hover:opacity-90 active:scale-95 transition-all shadow-sm"
            >
              <WalletIcon size={14} />
              <span className="text-xs font-black tracking-tight">XAF {formattedBalance}</span>
            </Link>
          </div>
        </div>

        {/* Second row: Location + Search */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex items-center gap-2 h-11 px-3 rounded-2xl bg-card border border-border/50 hover:border-primary/30 transition-colors active:scale-[0.98] max-w-[40%] shrink-0"
          >
            <MapPin size={14} className="text-primary shrink-0" />
            <span className="text-foreground text-xs font-bold truncate">{cityName}</span>
            <ChevronDown size={12} className="text-muted-foreground shrink-0" />
          </button>
          <form
            onSubmit={submitSearch}
            className="flex-1 flex items-center gap-2 h-11 px-4 rounded-2xl bg-card border border-border/50 focus-within:border-primary/40 transition-colors min-w-0"
          >
            <Search size={14} className="text-muted-foreground shrink-0" />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search buses, hotels, care, and Agents..."
              className="flex-1 bg-transparent border-none outline-none text-xs font-medium text-foreground placeholder:text-muted-foreground/60 min-w-0"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => setSearchValue('')}
                aria-label="Clear search"
                className="text-muted-foreground hover:text-foreground"
              >
                <X size={12} />
              </button>
            )}
          </form>
        </div>
      </div>
    </header>
  );
}
