'use client';

import React from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronRight,
  Settings,
  Car,
  Utensils,
  Percent,
  CreditCard,
  CheckCircle,
  Star,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';

const NotificationIcon = ({ iconName }: { iconName: string }) => {
    switch (iconName) {
        case 'directions_car':
        case 'local_taxi':
            return <Car className="text-[24px]" />;
        case 'restaurant':
        case 'restaurant_menu':
            return <Utensils className="text-[24px]" />;
        case 'campaign':
        case 'percent':
            return <Percent className="text-[24px]" />;
        case 'credit_card':
            return <CreditCard className="text-[24px]" />;
        case 'check_circle':
            return <CheckCircle className="text-[24px]" />;
        default:
            return null;
    }
};

export default function NotificationsPage() {
    const router = useRouter();

  return (
    <div className="relative mx-auto h-full min-h-screen w-full max-w-md flex flex-col overflow-hidden bg-background shadow-2xl">
      <div className="sticky top-0 z-20 flex flex-col gap-2 bg-background/95 backdrop-blur-md p-4 pb-2 border-b border-border">
        <div className="flex items-center h-8 justify-between">
            <Button variant="ghost" size="icon" className="text-foreground" onClick={() => router.back()}>
                <ArrowLeft />
            </Button>
            <Button variant="link" className="group flex items-center justify-end gap-1 px-2 py-1 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <CheckCheck className="text-primary text-[18px]" />
                <p className="text-primary text-sm font-bold leading-normal tracking-wide shrink-0">Mark all read</p>
            </Button>
        </div>
        <div className="flex justify-between items-end">
            <h1 className="text-foreground tracking-tight text-[32px] font-bold leading-tight">Notifications</h1>
            <div className="relative p-2">
                <Settings className="text-foreground text-2xl" />
            </div>
        </div>
      </div>
      
      <div className="sticky top-[124px] z-10 bg-background py-3 border-b border-border">
        <div className="flex gap-3 px-4 overflow-x-auto no-scrollbar">
          <Button className="h-9 shrink-0 px-5 shadow-lg shadow-primary/20">All</Button>
          <Button variant="secondary" className="h-9 shrink-0 gap-x-2 px-5">
            <Car className="text-primary text-[18px]" />
            Rides
          </Button>
          <Button variant="secondary" className="h-9 shrink-0 gap-x-2 px-5">
            <Utensils className="text-primary text-[18px]" />
            Orders
          </Button>
          <Button variant="secondary" className="h-9 shrink-0 gap-x-2 px-5">
            <Percent className="text-primary text-[18px]" />
            Promos
          </Button>
        </div>
      </div>

      <div className="flex-1 flex flex-col pb-20">
        <div className="flex items-center justify-between px-4 pt-6 pb-2">
            <p className="text-primary text-xs font-bold uppercase tracking-wider">New</p>
            <span className="bg-primary/20 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">2</span>
        </div>

        <div className="relative group cursor-pointer">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r-full"></div>
            <div className="flex gap-4 px-4 py-4 justify-between items-start hover:bg-muted/50 transition-colors">
                <div className="flex items-start gap-4 flex-1">
                    <div className="relative flex items-center justify-center rounded-2xl bg-surface-dark border border-white/10 shrink-0 size-12 shadow-inner">
                        <NotificationIcon iconName="local_taxi" />
                        <div className="absolute -top-1 -right-1 size-3 bg-primary rounded-full border-2 border-background"></div>
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex justify-between items-start">
                            <p className="text-foreground text-base font-semibold leading-tight">Driver Arriving</p>
                            <p className="text-primary text-xs font-medium whitespace-nowrap ml-2">2m ago</p>
                        </div>
                        <p className="text-muted-foreground text-sm font-normal leading-snug">Marco is 2 minutes away in a White Tesla Model 3 (8XF-229).</p>
                        <div className="mt-2 flex items-center gap-2">
                            <Button size="sm" className="text-xs font-bold px-3 py-1.5 rounded-lg h-auto">Track Ride</Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div className="h-px w-full bg-border ml-[72px]"></div>

        <div className="relative group cursor-pointer">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r-full"></div>
            <div className="flex gap-4 px-4 py-4 justify-between items-start hover:bg-muted/50 transition-colors">
                <div className="flex items-start gap-4 flex-1">
                    <div className="relative flex items-center justify-center rounded-2xl bg-surface-dark border border-white/10 shrink-0 size-12 shadow-inner">
                        <NotificationIcon iconName="restaurant_menu" />
                        <div className="absolute -top-1 -right-1 size-3 bg-primary rounded-full border-2 border-background"></div>
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex justify-between items-start">
                            <p className="text-foreground text-base font-semibold leading-tight">Order Preparing</p>
                            <p className="text-primary text-xs font-medium whitespace-nowrap ml-2">15m ago</p>
                        </div>
                        <p className="text-muted-foreground text-sm font-normal leading-snug">Pizza Palace has started preparing your order #2204.</p>
                    </div>
                </div>
            </div>
        </div>
        
        <div className="flex items-center justify-between px-4 pt-8 pb-2">
            <p className="text-muted-foreground text-xs font-bold uppercase tracking-wider">Earlier</p>
        </div>

        <div className="relative group cursor-pointer opacity-80 hover:opacity-100 transition-opacity">
            <div className="flex gap-4 px-4 py-4 justify-between items-start hover:bg-muted/50 transition-colors">
                <div className="flex items-start gap-4 flex-1">
                    <div className="flex items-center justify-center rounded-2xl bg-secondary border shrink-0 size-12">
                        <NotificationIcon iconName="percent" />
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex justify-between items-start">
                            <p className="text-secondary-foreground text-base font-medium leading-tight">Weekend Special</p>
                            <p className="text-muted-foreground text-xs font-medium whitespace-nowrap ml-2">1d ago</p>
                        </div>
                        <p className="text-muted-foreground text-sm font-normal leading-snug">Get 50% off your next ride! Use code FUTURE50 at checkout.</p>
                    </div>
                </div>
            </div>
        </div>
        <div className="h-px w-full bg-border ml-[72px]"></div>

        <div className="relative group cursor-pointer opacity-80 hover:opacity-100 transition-opacity">
            <div className="flex gap-4 px-4 py-4 justify-between items-start hover:bg-muted/50 transition-colors">
                <div className="flex items-start gap-4 flex-1">
                    <div className="flex items-center justify-center rounded-2xl bg-secondary border shrink-0 size-12">
                        <NotificationIcon iconName="credit_card" />
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex justify-between items-start">
                            <p className="text-secondary-foreground text-base font-medium leading-tight">Payment Method</p>
                            <p className="text-muted-foreground text-xs font-medium whitespace-nowrap ml-2">2d ago</p>
                        </div>
                        <p className="text-muted-foreground text-sm font-normal leading-snug">Your default payment method was successfully updated.</p>
                    </div>
                </div>
            </div>
        </div>
        <div className="h-px w-full bg-border ml-[72px]"></div>

        <div className="relative group cursor-pointer opacity-80 hover:opacity-100 transition-opacity">
            <div className="flex gap-4 px-4 py-4 justify-between items-start hover:bg-muted/50 transition-colors">
                <div className="flex items-start gap-4 flex-1">
                    <div className="flex items-center justify-center rounded-2xl bg-secondary border shrink-0 size-12">
                        <NotificationIcon iconName="check_circle" />
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex justify-between items-start">
                            <p className="text-secondary-foreground text-base font-medium leading-tight">Ride Completed</p>
                            <p className="text-muted-foreground text-xs font-medium whitespace-nowrap ml-2">3d ago</p>
                        </div>
                        <p className="text-muted-foreground text-sm font-normal leading-snug">Thanks for riding with Sarah. Rate your trip to help us improve.</p>
                        <div className="flex gap-1 mt-1">
                            <Star className="text-primary text-[16px] fill-current" />
                            <Star className="text-primary text-[16px] fill-current" />
                            <Star className="text-primary text-[16px] fill-current" />
                            <Star className="text-primary text-[16px] fill-current" />
                            <Star className="text-muted text-[16px]" />
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div className="h-12 flex items-center justify-center mt-4">
            <div className="h-1 w-1 bg-border rounded-full mx-1"></div>
            <div className="h-1 w-1 bg-border rounded-full mx-1"></div>
            <div className="h-1 w-1 bg-border rounded-full mx-1"></div>
        </div>
      </div>
    </div>
  );
}
