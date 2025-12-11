'use client';

import React from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import {
  ArrowLeft,
  Bell,
  Search,
  SlidersHorizontal,
  List,
  Map,
  ChevronDown,
  X,
  Maximize,
  Flame,
  Heart,
  Car,
  Bed,
  Bath,
  Fullscreen,
  Home,
  Star,
  Users,
  MessageSquare,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';

const mockProperties = [
    {
        id: 1,
        price: '$1,250,000',
        address: '123 Innovation Blvd, Tech District',
        rating: 4.9,
        beds: 3,
        baths: 2,
        sqft: 1500,
        isTrending: true,
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuA3x_fOIVXfKNoU_YfVM3G2S5byL9_Ce5-KRvqDMRWB1334YHAbtmqBf5eyfOhWSoUy712mm6JO_7Cw2AZJn7--0T2A8shx5Grx3k2NlhoU78D6XmctjRBw_T1daepDpq-Gjx3E8P0O8aZ1aB_SkoJAx9U8V21eyGhPwvXroqLctppqhRIbZkFVoXlI2RGnnbXYJPGDOOQ6AMLVPIm42ESEw7w6NoYNYE7lnS-KnLQSW8Q67B9ULRINzKlHvZsYbzC01m3iKQWxOg",
        mobility: '5 min via EATALYFT'
    },
    {
        id: 2,
        price: '$850,000',
        address: '88 Skyway Ave, Downtown',
        rating: 4.7,
        beds: 2,
        baths: 2,
        sqft: 1100,
        isNew: true,
        imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBU5aBxn0uDNczy9qVYicblPUEde3KPQdn_DrHcf1np8dCEU4j3jZ9ejEDimFMBhUCTbyOl0D24p8U2jdp9xM_iSZf21BjpdeR83_v5RnuvWQn-PWtJAh9AwdjdVxVCh0VCh5wgh4H17iRXgTqwoQ8JukP8qyN6m21pP0I3Mw3rT8D2zc95OpdMjmQsPG0maQsR6nwBDvD6lYk_0M6vSpr8lFix_9Abe1TxPCwoQYuTryuVk-FGZrvWcAZlcbPsy7TkQYhycf_VEg',
        mobility: '12 min to Airport'
    }
]


export default function RealtyPage() {
    const [viewMode, setViewMode] = React.useState('list');

    return (
        <div className="relative flex min-h-screen w-full flex-col max-w-md mx-auto bg-background shadow-2xl border-x border-border">
            <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-md border-b border-border pb-2">
                <div className="flex items-center justify-between p-4 pb-2">
                    <Button variant="ghost" size="icon">
                        <ArrowLeft />
                    </Button>
                    <h1 className="text-lg font-bold tracking-tight">EATALYFT Realty</h1>
                    <Button variant="ghost" size="icon">
                        <Bell />
                    </Button>
                </div>
                <div className="px-4 py-2">
                    <div className="group flex w-full items-center rounded-xl bg-card border border-border focus-within:border-primary/50 transition-all shadow-sm">
                        <Search className="ml-3 text-muted-foreground" />
                        <Input className="w-full bg-transparent border-none py-3 px-3 text-sm placeholder:text-muted-foreground focus:ring-0" placeholder="Find your future home..." type="text"/>
                        <Button variant="ghost" size="icon" className="mr-1.5 p-2 text-muted-foreground hover:text-primary">
                            <SlidersHorizontal />
                        </Button>
                    </div>
                </div>
                <div className="px-4 py-2">
                    <div className="flex h-10 w-full items-center justify-center rounded-lg bg-card p-1">
                        <label className={cn("flex cursor-pointer h-full flex-1 items-center justify-center rounded-md text-xs font-semibold transition-all", viewMode === 'list' ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground')}>
                            <List className="mr-1.5 h-4 w-4"/> List View
                            <input checked={viewMode === 'list'} onChange={() => setViewMode('list')} className="hidden" name="view_mode" type="radio" />
                        </label>
                        <label className={cn("flex cursor-pointer h-full flex-1 items-center justify-center rounded-md text-xs font-semibold transition-all", viewMode === 'map' ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground')}>
                            <Map className="mr-1.5 h-4 w-4"/> Map View
                            <input checked={viewMode === 'map'} onChange={() => setViewMode('map')} className="hidden" name="view_mode" type="radio" />
                        </label>
                    </div>
                </div>
                 <div className="flex gap-2 px-4 py-2 overflow-x-auto no-scrollbar">
                    <Button variant="secondary" size="sm" className="h-8 shrink-0 rounded-full gap-1.5">Price Range <ChevronDown/></Button>
                    <Button size="sm" className="h-8 shrink-0 rounded-full gap-1.5">Any Type <X className="h-3 w-3"/></Button>
                    <Button variant="secondary" size="sm" className="h-8 shrink-0 rounded-full">3+ Bed</Button>
                    <Button variant="secondary" size="sm" className="h-8 shrink-0 rounded-full">Smart Home</Button>
                </div>
            </header>

            <main className="flex-1 pb-24">
                <div className="px-4 py-4">
                    <div className="relative w-full h-48 rounded-2xl overflow-hidden shadow-lg border border-border group">
                        <Image src="https://lh3.googleusercontent.com/aida-public/AB6AXuB7QPJKzUwMJ9zpe4ShBA31yOvKOyn5Y0qd23uivYakRJby-v4BU7nECapyGoJFiaC-mvNVXnQl3jNE3c297mKJkT8aAXi1AIZAW5gsyXdNcZCpcX_OF0XeBltq20RilsL9rrCrj-5NtaAkQqL4gI3p3f1FS6YHUeQ0dUMWFlr8HE3HcxUbWR0St_GozYRsnskYQ-mtrs5151Gjh-UzhfBhQSOR1Sm3psnH2wxofSgsRoAoKSkFcaibeM8N3hx6UVhiy0Lv8MTljA" alt="Map" fill className="object-cover" />
                        <div className="absolute inset-0 bg-slate-900/60 mix-blend-multiply"></div>
                        <div className="absolute top-1/2 left-1/3 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                            <div className="h-3 w-3 rounded-full bg-primary pulse-marker"></div>
                            <div className="mt-1 bg-surface-dark/90 backdrop-blur text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow-sm">$1.2M</div>
                        </div>
                        <div className="absolute top-1/3 left-2/3 transform -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-white"></div>
                        <Button size="sm" variant="secondary" className="absolute bottom-3 right-3 shadow-lg gap-1 active:scale-95">
                           <Maximize className="h-4 w-4"/> Expand
                        </Button>
                    </div>
                </div>

                <div className="px-4 pb-2 flex items-end justify-between">
                    <h2 className="text-xl font-bold">New on EATALYFT</h2>
                    <a className="text-primary text-sm font-semibold hover:underline" href="#">See All</a>
                </div>

                {mockProperties.map(prop => (
                <div key={prop.id} className="px-4 py-3">
                    <Card className="group relative flex flex-col overflow-hidden rounded-2xl shadow-md border-border transition-all hover:shadow-xl active:scale-[0.99]">
                        <div className="relative h-56 w-full overflow-hidden">
                            <div className="absolute top-3 left-3 z-10 flex gap-2">
                                {prop.isTrending && <span className="inline-flex items-center rounded-md bg-black/60 backdrop-blur-sm px-2 py-1 text-xs font-medium text-white ring-1 ring-inset ring-white/10">
                                    <Flame className="text-sm mr-1 text-primary"/> Trending
                                </span>}
                                 {prop.isNew && <span className="inline-flex items-center rounded-md bg-primary/90 backdrop-blur-sm px-2 py-1 text-xs font-medium text-white shadow-lg shadow-primary/20">
                                    New Listed
                                </span>}
                            </div>
                            <Button size="icon" variant="secondary" className="absolute top-3 right-3 z-10 rounded-full bg-black/40 p-1.5 text-white backdrop-blur-sm transition hover:bg-primary h-8 w-8">
                                <Heart className="h-5 w-5" />
                            </Button>
                            <Image alt="Property" fill className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-90 hover:opacity-100" src={prop.imageUrl}/>
                            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg bg-black/70 px-2 py-1 backdrop-blur-md">
                                <Car className="text-primary h-4 w-4" />
                                <span className="text-[10px] font-semibold text-white">{prop.mobility}</span>
                            </div>
                        </div>
                        <div className="p-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <h3 className="text-lg font-bold">{prop.price}</h3>
                                    <p className="text-sm font-medium text-muted-foreground">{prop.address}</p>
                                </div>
                                <div className="flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5">
                                    <Star className="text-yellow-500 h-4 w-4" />
                                    <span className="text-xs font-bold">{prop.rating}</span>
                                </div>
                            </div>
                            <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5 text-muted-foreground">
                                        <Bed className="h-5 w-5" />
                                        <span className="text-xs font-semibold">{prop.beds} Bed</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-muted-foreground">
                                        <Bath className="h-5 w-5" />
                                        <span className="text-xs font-semibold">{prop.baths} Bath</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-muted-foreground">
                                        <Fullscreen className="h-5 w-5" />
                                        <span className="text-xs font-semibold">{prop.sqft} sqft</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </Card>
                </div>
                ))}
                 <div className="px-4 py-2 mt-2">
                    <div className="bg-gradient-to-r from-card to-background border border-border rounded-xl p-4 flex items-center justify-between relative overflow-hidden">
                        <div className="absolute right-0 top-0 bottom-0 w-32 bg-primary/5 -skew-x-12 transform translate-x-8"></div>
                        <div className="relative z-10 max-w-[70%]">
                            <h4 className="text-white font-bold text-sm mb-1">Need a mover?</h4>
                            <p className="text-muted-foreground text-xs">Book EATALYFT Cargo for your moving day instantly.</p>
                        </div>
                        <Button className="relative z-10 size-10 flex items-center justify-center bg-primary rounded-lg text-white shadow-lg shadow-primary/30">
                           <Car/>
                        </Button>
                    </div>
                </div>
            </main>
            
            <nav className="fixed bottom-0 z-40 w-full max-w-md bg-background/95 backdrop-blur-lg border-t border-border pb-safe">
                <div className="grid grid-cols-4 h-16 items-center px-2">
                     <a className="flex flex-col items-center justify-center gap-1 text-primary" href="#">
                        <Home className="h-6 w-6"/>
                        <span className="text-[10px] font-medium">Realty</span>
                    </a>
                    <a className="flex flex-col items-center justify-center gap-1 text-muted-foreground" href="#">
                        <Heart className="h-6 w-6"/>
                        <span className="text-[10px] font-medium">Saved</span>
                    </a>
                    <a className="flex flex-col items-center justify-center gap-1 text-muted-foreground" href="#">
                        <MessageSquare className="h-6 w-6"/>
                        <span className="text-[10px] font-medium">Chat</span>
                    </a>
                    <a className="flex flex-col items-center justify-center gap-1 text-muted-foreground" href="#">
                        <Users className="h-6 w-6"/>
                        <span className="text-[10px] font-medium">Profile</span>
                    </a>
                </div>
            </nav>
        </div>
    );
}
